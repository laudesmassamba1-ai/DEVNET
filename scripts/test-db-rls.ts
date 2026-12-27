/**
 * Tests RLS et du verrou `is_admin()` sur une base PostgreSQL migrée.
 *
 * Exécuter avec : `npm run test:db-rls` (base locale migrée requise), ou
 * `CONFIRM_REMOTE=devnet npm run test:db-rls` pour la cible distante
 * explicitement confirmée.
 *
 * Ce que ces tests prouvent, et que les tests de démonstration ne peuvent
 * pas prouver :
 *  · sans identité, `is_admin()` est faux ;
 *  · un membre ne peut pas s'auto-vérifier ni se nommer administrateur ;
 *  · un administrateur identifié le peut ;
 *  · une connexion de service (`current_user = session_user`) contourne le
 *    verrou pour les migrations et le serveur ;
 *  · `service_role` n'a plus aucun droit sur les tables (migration 080).
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import {
  checkDatabase,
  closePostgresPool,
  getPostgresPool,
} from "../platform/infrastructure/postgres/pool";
import { resolvePostgresConnection } from "../platform/infrastructure/postgres/tls";
import { withUser } from "../platform/infrastructure/postgres/with-user";
import { assertSafeTarget, readTarget } from "./db/guard";
import { isLocalHost, loadEnvFiles, resolveDatabaseUrl } from "./db/lib";

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}

async function isAdmin(client: Client): Promise<boolean> {
  const { rows } = await client.query<{ is_admin: boolean }>("select public.is_admin() as is_admin");
  return rows[0]?.is_admin === true;
}

async function inTransaction<T>(client: Client, run: () => Promise<T>): Promise<T> {
  await client.query("begin");
  try {
    return await run();
  } finally {
    await client.query("rollback");
  }
}

async function asUser<T>(client: Client, userId: string | null, run: () => Promise<T>): Promise<T> {
  return inTransaction(client, async () => {
    await client.query("set local role authenticated");
    await client.query("select set_config('request.jwt.claim.role', 'authenticated', true)");
    if (userId) {
      await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    }
    return run();
  });
}

async function expectPermissionDenied(name: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
    check(name, false, "aucune erreur levée");
  } catch (error) {
    const code = (error as { code?: string }).code;
    check(name, code === "42501", { code, message: (error as Error).message });
  }
}

/**
 * Supprimer un compte qui a notifié quelqu'un doit réussir.
 *
 * `notifications.actor_id` est `on delete set null` : effacer un compte ne
 * doit pas effacer le fait qu'un like ou un suivi a eu lieu, et l'écran
 * affiche « compte supprimé ». La migration 010 avait ajouté, dans le même
 * fichier, un `check (actor_id is not null)` qui rendait l'effacement
 * impossible (23514). Non-régression : la contrainte est devenue
 * `notifications_actor_distinct` (migration 045).
 */
async function verifyAccountDeletion(client: Client): Promise<void> {
  const actorId = randomUUID();
  const recipientId = randomUUID();

  await client.query(
    `insert into auth.users (id, email) values ($1, $2), ($3, $4)`,
    [
      actorId,
      `acteur-${actorId.slice(0, 8)}@devnet.test`,
      recipientId,
      `dest-${recipientId.slice(0, 8)}@devnet.test`,
    ],
  );
  await client.query(
    `insert into public.notifications (recipient_id, actor_id, kind)
     values ($1, $2, 'follow')`,
    [recipientId, actorId],
  );
  // L'abonnement tombe en cascade et émet un événement : c'est lui qui
  // bloquait la suppression avant la migration 115.
  await client.query(
    "insert into public.follows (follower_id, followee_id) values ($1, $2)",
    [actorId, recipientId],
  );

  let failure: unknown = null;
  try {
    await client.query("delete from auth.users where id = $1", [actorId]);
  } catch (error) {
    failure = error;
  }
  check(
    "supprimer un compte qui a notifié quelqu'un réussit",
    failure === null,
    failure instanceof Error ? failure.message : failure,
  );

  const { rows } = await client.query<{ n: string; actor: string | null }>(
    `select count(*)::text as n, min(actor_id::text) as actor
       from public.notifications where recipient_id = $1`,
    [recipientId],
  );
  check("la notification de l'acteur supprimé subsiste", rows[0]?.n === "1", rows[0]?.n);
  check("la notification n'a plus d'acteur", rows[0]?.actor === null, rows[0]?.actor);

  await client.query("delete from auth.users where id = $1", [recipientId]);
}

/**
 * Ce qu'un membre ne peut ni lire ni fixer lui-même (migration 118).
 *
 * La migration 062 avait redonné tous les droits de table : l'e-mail des
 * autres membres se lisait, et chacun pouvait écrire ses propres compteurs.
 */
async function verifyMemberLimits(client: Client, memberId: string, otherId: string): Promise<void> {
  await expectPermissionDenied("un membre ne lit pas l'e-mail d'un autre", () =>
    asUser(client, memberId, () => client.query("select email from public.users where id = $1", [otherId])),
  );
  for (const table of ["auth_handoffs", "schema_migrations"]) {
    await expectPermissionDenied(`un membre ne lit pas ${table}`, () =>
      asUser(client, memberId, () => client.query(`select 1 from public.${table}`)),
    );
  }
  for (const [table, column] of [
    ["direct_messages", "created_at"],
    ["notifications", "created_at"],
    ["conversation_members", "user_id"],
    ["channel_members", "user_id"],
  ] as const) {
    await expectPermissionDenied(`un membre ne modifie pas ${table}.${column}`, () =>
      asUser(client, memberId, () => client.query(`update public.${table} set ${column} = ${column}`)),
    );
  }

  await asUser(client, memberId, async () => {
    const { rows: users } = await client.query<{ followers: number; bio: string }>(
      "update public.users set followers = 99999, bio = 'limites' where id = $1 returning followers, bio",
      [memberId],
    );
    check("un membre ne fixe pas ses abonnés", users[0]?.followers === 0, users[0]);
    check("le reste de son profil s'enregistre", users[0]?.bio === "limites", users[0]);

    const { rows: posts } = await client.query<{ id: string; likes: number; reposts: number }>(
      "insert into public.posts (author_id, text, likes, reposts) values ($1, 'limites', 50, 50) returning id, likes, reposts",
      [memberId],
    );
    check("un post naît sans votes", posts[0]?.likes === 0 && posts[0]?.reposts === 0, posts[0]);
    await client.query("insert into public.post_likes (post_id, user_id) values ($1, $2)", [posts[0]?.id, memberId]);
    const { rows: voted } = await client.query<{ likes: number; text: string }>(
      "update public.posts set likes = 99999, text = 'corrigé' where id = $1 returning likes, text",
      [posts[0]?.id],
    );
    check("un vrai vote compte, un vote inventé non", voted[0]?.likes === 1, voted[0]);
    check("le texte d'un post se corrige", voted[0]?.text === "corrigé", voted[0]);
  });

  await inTransaction(client, async () => {
    const { rows } = await client.query<{ same: boolean }>(
      `with u as (update public.users set email = 'usurpe@devnet.test' where id = $1 returning id, email)
       select u.email = a.email as same from u join auth.users a on a.id = u.id`,
      [memberId],
    );
    check("l'e-mail affiché reste celui du compte", rows[0]?.same === true, rows[0]);
  });
}

/**
 * Monter sur scène (migration 122) : personne ne passe à l'antenne sans que
 * les deux aient dit oui, et l'invité seul ouvre son micro.
 */
async function verifyLiveGuests(client: Client): Promise<void> {
  const ids = Array.from({ length: 6 }, () => randomUUID());
  const [host, guest, ...others] = ids;
  const liveId = randomUUID();
  for (const id of ids) await client.query("insert into auth.users (id, email) values ($1, $2)", [id, `direct-${id.slice(0, 8)}@devnet.test`]);
  await client.query("insert into public.follows (follower_id, followee_id) values ($1, $2)", [guest, host]);
  await client.query("insert into public.lives (id, host_id, title, state, stage) values ($1, $2, 'Essai', 'en_direct', 'voix')", [liveId, host]);

  const as = async (user: string, sql: string, values: unknown[] = []) => {
    await client.query("begin");
    try {
      await client.query("set local role authenticated");
      await client.query("select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.sub', $1, true)", [user]);
      const result = await client.query(sql, values);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  };
  const refused = async (name: string, run: () => Promise<unknown>) => {
    try {
      await run();
      check(name, false, "accepté");
    } catch (error) {
      check(name, ["42501", "23514"].includes((error as { code?: string }).code ?? ""), (error as Error).message);
    }
  };
  const put = (who: string, user: string, state: string) =>
    as(who, "insert into public.live_guests (live_id, user_id, state) values ($1, $2, $3)", [liveId, user, state]);
  const move = (who: string, user: string, state: string) =>
    as(who, "update public.live_guests set state = $3 where live_id = $1 and user_id = $2", [liveId, user, state]);

  try {
    const { rows } = await client.query("select kind from public.notifications where recipient_id = $1 and live_id = $2", [guest, liveId]);
    check("un abonné apprend que le direct commence, une fois", rows.length === 1 && rows[0].kind === "live", rows);

    await refused("un spectateur ne monte pas sans demander", () => put(guest, guest, "scene"));
    await refused("un spectateur n'invite personne", () => put(guest, others[0], "invite"));
    await refused("l'hôte ne se place pas lui-même", () => put(host, host, "invite"));
    await refused("l'hôte ne met personne à l'antenne d'office", () => put(host, guest, "scene"));

    await put(guest, guest, "demande");
    await refused("une demande sans accord ne suffit pas", () => move(guest, guest, "scene"));
    const seen = await as(others[0], "select 1 from public.live_guests where live_id = $1", [liveId]);
    check("une demande ne se voit pas des autres", seen.rowCount === 0);
    await refused("l'hôte n'ouvre pas le micro à la place de l'invité", () => move(host, guest, "scene"));
    await move(host, guest, "accord");
    await move(guest, guest, "scene");
    const shown = await as(others[0], "select 1 from public.live_guests where live_id = $1", [liveId]);
    check("à l'antenne, l'invité est visible de tous", shown.rowCount === 1);

    await as(host, "update public.live_guests set hushed = true where live_id = $1 and user_id = $2", [liveId, guest]);
    await as(guest, "update public.live_guests set hushed = false where live_id = $1 and user_id = $2", [liveId, guest]);
    const { rows: [row] } = await client.query("select hushed from public.live_guests where user_id = $1", [guest]);
    check("un micro coupé par l'hôte reste coupé", row.hushed === true, row);

    for (const other of others.slice(0, 3)) await put(host, other, "invite");
    await move(others[0], others[0], "scene");
    await move(others[1], others[1], "scene");
    await refused("la scène a trois places", () => move(others[2], others[2], "scene"));

    await refused("une épingle ne sort pas de DevNet", () => as(host, "update public.lives set pin_href = 'https://exemple.test' where id = $1", [liveId]));
    await as(host, "update public.lives set pin_href = '/shift180/jour/12', pin_title = 'Jour 12' where id = $1", [liveId]);

    await client.query("insert into public.user_blocks (blocker_id, blocked_id) values ($1, $2)", [host, others[3]]);
    await refused("une personne bloquée ne demande pas à monter", () => put(others[3], others[3], "demande"));

    await as(guest, "delete from public.live_guests where live_id = $1 and user_id = $2", [liveId, guest]);
    const left = await client.query("select 1 from public.live_guests where user_id = $1", [guest]);
    check("l'invité descend quand il veut", left.rowCount === 0);
  } finally {
    await client.query("delete from public.event_outbox where actor = any($1::uuid[])", [ids]);
    await client.query("delete from public.users where id = any($1::uuid[])", [ids]);
    await client.query("delete from auth.users where id = any($1::uuid[])", [ids]);
  }
}

/**
 * Faire participer la salle (migration 123) : un vote reste secret, un compte ne
 * se fabrique pas, et l'hôte seul tient son chat.
 */
async function verifyLiveRounds(client: Client): Promise<void> {
  const ids = Array.from({ length: 4 }, () => randomUUID());
  const [host, ana, bob, eve] = ids;
  const liveId = randomUUID();
  for (const id of ids) await client.query("insert into auth.users (id, email) values ($1, $2)", [id, `manche-${id.slice(0, 8)}@devnet.test`]);
  await client.query("insert into public.lives (id, host_id, title, state, stage) values ($1, $2, 'Essai', 'en_direct', 'voix')", [liveId, host]);

  const as = async <T extends Record<string, unknown>>(user: string | null, sql: string, values: unknown[] = []) => {
    await client.query("begin");
    try {
      await client.query(`set local role ${user ? "authenticated" : "anon"}`);
      await client.query("select set_config('request.jwt.claim.role', $1, true), set_config('request.jwt.claim.sub', $2, true)", [user ? "authenticated" : "anon", user ?? ""]);
      const result = await client.query<T>(sql, values);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  };
  const refused = async (name: string, run: () => Promise<unknown>) => {
    try {
      await run();
      check(name, false, "accepté");
    } catch (error) {
      check(name, ["42501", "23514"].includes((error as { code?: string }).code ?? ""), (error as Error).message);
    }
  };
  /** Une écriture que la politique ignore ne touche aucune ligne. */
  const nothing = async (name: string, run: () => Promise<{ rowCount: number | null }>) => {
    const { rowCount } = await run();
    check(name, rowCount === 0, rowCount);
  };
  const open = async (kind: string, extra: { options?: string[]; target?: number; ends?: string } = {}, who = host) => {
    const { rows } = await as<{ id: string }>(
      who,
      "insert into public.live_rounds (live_id, kind, title, options, target, ends_at) values ($1, $2, 'On choisit ?', $3, $4, $5) returning id",
      [liveId, kind, extra.options ?? [], extra.target ?? 0, extra.ends ?? null],
    );
    return rows[0].id;
  };
  const answer = (who: string, round: string, choice: number | null, word: string | null = null) =>
    as(who, "insert into public.live_answers (round_id, user_id, choice, word) values ($1, $2, $3, $4)", [round, who, choice, word]);
  const close = (round: string) => as(host, "update public.live_rounds set state = 'ferme', tally = '[99, 99]', voters = 500 where id = $1", [round]);
  const say = (who: string, body: string) =>
    as<{ id: string }>(who, "insert into public.live_messages (live_id, author_id, body) values ($1, $2, $3) returning id", [liveId, who, body]);

  try {
    await refused("seul l'hôte lance une manche", () => open("sondage", { options: ["Oui", "Non"] }, ana));
    await refused("un sondage a au moins deux réponses", () => open("sondage", { options: ["Oui"] }));
    await refused("une manche ne dure pas une journée", () => open("sondage", { options: ["Oui", "Non"], ends: new Date(Date.now() + 86_400_000).toISOString() }));

    const poll = await open("sondage", { options: ["Oui", "Non"] });
    await answer(ana, poll, 0);
    await answer(bob, poll, 1);
    await refused("l'hôte ne vote pas chez lui", () => answer(host, poll, 0));
    await refused("on ne vote pas pour un autre", () => as(eve, "insert into public.live_answers (round_id, user_id, choice) values ($1, $2, 0)", [poll, bob]));
    await refused("une réponse inconnue est refusée", () => answer(eve, poll, 5));
    await as(bob, "update public.live_answers set choice = 0 where round_id = $1 and user_id = $2", [poll, bob]);
    const own = await as(ana, "select user_id from public.live_answers where round_id = $1", [poll]);
    check("un vote reste secret", own.rowCount === 1, own.rowCount);
    const all = await as(host, "select user_id from public.live_answers where round_id = $1", [poll]);
    check("l'hôte lit toutes les réponses", all.rowCount === 2, all.rowCount);
    await refused("une question lancée ne se réécrit pas", () => as(host, "update public.live_rounds set title = 'Autre chose' where id = $1", [poll]));
    await nothing("un spectateur ne ferme pas la manche", () => as(ana, "update public.live_rounds set state = 'ferme' where id = $1", [poll]));
    await close(poll);
    const { rows: [count] } = await client.query("select tally, voters from public.live_rounds where id = $1", [poll]);
    check("le compte vient des votes, pas de l'appareil de l'hôte", JSON.stringify(count.tally) === "[2, 0]" || JSON.stringify(count.tally) === "[2,0]", count);
    check("le nombre de votants aussi", count.voters === 2, count);
    await refused("on ne vote plus après la fermeture", () => answer(eve, poll, 0));
    await refused("une manche fermée ne se rouvre pas", () => as(host, "update public.live_rounds set state = 'ouvert' where id = $1", [poll]));

    const quiz = await open("quiz", { options: ["object", "null"] });
    await answer(ana, quiz, 0);
    await answer(bob, quiz, 1);
    await refused("une réponse de quiz est définitive", () => as(bob, "update public.live_answers set choice = 0 where round_id = $1", [quiz]));
    await refused("la bonne réponse ne sort pas pendant le quiz", () => as(host, "update public.live_rounds set answer = 0 where id = $1", [quiz]));
    await close(quiz);
    await refused("un perdant ne gagne pas", () => as(host, "update public.live_rounds set answer = 0, winners = $2 where id = $1", [quiz, [bob]]));
    await as(host, "update public.live_rounds set answer = 0, winners = $2 where id = $1", [quiz, [ana]]);
    await refused("la bonne réponse ne change plus", () => as(host, "update public.live_rounds set answer = 1 where id = $1", [quiz]));

    const lots = await open("tirage");
    await answer(ana, lots, 0);
    await close(lots);
    await refused("on ne gagne pas sans avoir participé", () => as(host, "update public.live_rounds set winners = $2 where id = $1", [lots, [eve]]));

    const first = await open("nuage");
    await answer(ana, first, null, "  Type   Script ");
    await answer(bob, first, null, "type script");
    const second = await open("sondage", { options: ["Oui", "Non"] });
    const { rows: states } = await client.query("select id, state, tally from public.live_rounds where id = any($1)", [[first, second]]);
    const cloud = states.find((row) => row.id === first);
    check("une manche ferme la précédente", cloud.state === "ferme" && states.find((row) => row.id === second).state === "ouvert", states);
    check("deux écritures d'un mot n'en font qu'un", JSON.stringify(cloud.tally).replace(/ /g, "") === '[["typescript",2]]', cloud.tally);

    const { rows: [question] } = await as<{ id: string }>(ana, "insert into public.live_questions (live_id, author_id, body, votes, state) values ($1, $2, 'Quel éditeur ?', 80, 'antenne') returning id", [liveId, ana]);
    await as(bob, "insert into public.live_question_votes (question_id, user_id) values ($1, $2)", [question.id, bob]);
    const { rows: [asked] } = await client.query("select votes, state from public.live_questions where id = $1", [question.id]);
    check("les appuis se comptent, ils ne se déclarent pas", asked.votes === 1 && asked.state === "attente", asked);
    await nothing("un spectateur ne passe pas sa question à l'antenne", () => as(ana, "update public.live_questions set state = 'antenne' where id = $1", [question.id]));
    await nothing("un spectateur ne retire pas la question d'un autre", () => as(bob, "delete from public.live_questions where id = $1", [question.id]));

    const { rows: [line] } = await say(ana, "un mot de trop");
    await nothing("un spectateur ne retire pas le message d'un autre", () => as(bob, "update public.live_messages set hidden_at = now() where id = $1", [line.id]));
    await as(host, "update public.live_messages set hidden_at = now() where id = $1", [line.id]);
    const { rows: [gone] } = await client.query("select body from public.live_messages where id = $1", [line.id]);
    check("un message retiré n'est plus lisible", gone.body === "·", gone);

    await refused("un spectateur ne fait taire personne", () => as(ana, "insert into public.live_mutes (live_id, user_id) values ($1, $2)", [liveId, bob]));
    await as(host, "insert into public.live_mutes (live_id, user_id) values ($1, $2)", [liveId, bob]);
    await refused("sans parole, on n'écrit pas", () => say(bob, "encore moi"));
    await refused("sans parole, on ne vote pas", () => answer(bob, second, 0));
    await nothing("on ne se rend pas la parole soi-même", () => as(bob, "delete from public.live_mutes where user_id = $1", [bob]));

    await as(host, "update public.lives set slow_s = 30 where id = $1", [liveId]);
    await say(eve, "premier");
    await refused("le chat ralenti attend", () => say(eve, "second"));
    await say(host, "l'hôte");
    await say(host, "n'attend pas");

    type Pulse = { pulse: { sig?: string; room?: { viewers: number; hushed: string[] }; answers?: unknown[]; lines: unknown[] } };
    const pulse = async (who: string | null, sig = "") => (await as<Pulse>(who, "select public.live_pulse($1, null, $2, true) as pulse", [liveId, sig])).rows[0].pulse;
    const mine = await pulse(ana);
    check("la salle se relit en un appel", Boolean(mine.sig && mine.room) && mine.lines.length > 0, Object.keys(mine));
    check("un spectateur ne reçoit pas les réponses des autres", !mine.answers, mine.answers);
    check("un spectateur ne sait pas qui est sans parole", mine.room?.hushed.length === 0, mine.room?.hushed);
    check("ce qui n'a pas changé ne repart pas", !(await pulse(ana, mine.sig)).room);
    check("l'hôte sait qui est sans parole", (await pulse(host)).room?.hushed.length === 1);
    check("un visiteur sans compte lit la salle", Boolean((await pulse(null)).room));

    await client.query("update public.lives set state = 'termine', ended_at = now() where id = $1", [liveId]);
    await refused("un direct terminé n'ouvre plus de manche", () => open("sondage", { options: ["Oui", "Non"] }));
    await refused("un direct terminé ne reçoit plus de vote", () => answer(eve, second, 0));
  } finally {
    await client.query("delete from public.event_outbox where actor = any($1::uuid[])", [ids]);
    await client.query("delete from public.users where id = any($1::uuid[])", [ids]);
    await client.query("delete from auth.users where id = any($1::uuid[])", [ids]);
  }
}

async function main(): Promise<void> {
  loadEnvFiles();
  const databaseUrl = resolveDatabaseUrl();
  const target = readTarget();
  const description = assertSafeTarget({
    databaseUrl,
    target,
    operation: "write",
    confirmRemote: process.env.CONFIRM_REMOTE,
  });
  const host = new URL(databaseUrl).hostname;
  if (!isLocalHost(host) && target !== "remote") {
    throw new Error(
      `Refus : test:db-rls écrit des lignes ; sur un hôte distant il exige DB_TARGET=remote et CONFIRM_REMOTE=${description.split("base=")[1] ?? "<base>"}.`,
    );
  }
  console.log(`Tests RLS — ${description}`);

  const connection = resolvePostgresConnection(databaseUrl);
  const client = new Client({
    connectionString: connection.connectionString,
    ssl: connection.ssl,
    application_name: "devnet-test-rls",
  });
  await client.connect();

  const adminId = randomUUID();
  const memberId = randomUUID();
  const ids = [adminId, memberId];

  try {
    await client.query(
      `insert into auth.users (id, email, raw_user_meta_data)
       values ($1, $2, $3), ($4, $5, $6)`,
      [
        adminId,
        `admin-${adminId}@devnet.test`,
        JSON.stringify({ prenom: "Admin", pseudo: `admin_${adminId.slice(0, 8)}` }),
        memberId,
        `member-${memberId}@devnet.test`,
        JSON.stringify({ prenom: "Membre", pseudo: `membre_${memberId.slice(0, 8)}` }),
      ],
    );
    await client.query("update public.users set is_admin = true where id = $1", [adminId]);

    check(
      "sans identité, is_admin() est faux",
      await inTransaction(client, async () => {
        await client.query("set local role authenticated");
        return isAdmin(client);
      }) === false,
    );
    check("un administrateur identifié est admin", await asUser(client, adminId, () => isAdmin(client)) === true);
    check("un membre identifié n'est pas admin", await asUser(client, memberId, () => isAdmin(client)) === false);

    await expectPermissionDenied(
      "un membre ne peut pas s'auto-vérifier",
      () => asUser(client, memberId, () => client.query("update public.users set verified = true where id = $1", [memberId])),
    );
    check(
      "sans identité, une écriture protégée ne touche aucune ligne",
      await asUser(client, null, async () => {
        const result = await client.query("update public.users set verified = true where id = $1", [memberId]);
        return result.rowCount === 0;
      }),
    );
    await expectPermissionDenied(
      "un membre ne peut pas se nommer administrateur",
      () => asUser(client, memberId, () => client.query("update public.users set is_admin = true where id = $1", [memberId])),
    );

    check(
      "un membre peut encore modifier son profil",
      await asUser(client, memberId, async () => {
        await client.query("update public.users set bio = 'test rls' where id = $1", [memberId]);
        return true;
      }),
    );
    check(
      "un administrateur identifié vérifie un membre",
      await asUser(client, adminId, async () => {
        await client.query("update public.users set verified = true where id = $1", [memberId]);
        return true;
      }),
    );
    check(
      "une connexion de service contourne le verrou",
      await inTransaction(client, async () => {
        await client.query("update public.users set verified = false where id = $1", [memberId]);
        return true;
      }),
    );
    await expectPermissionDenied("service_role n'a plus de droits sur les comptes", () =>
      inTransaction(client, async () => {
        await client.query("set local role service_role");
        await client.query("update public.users set verified = true where id = $1", [memberId]);
      }),
    );

    await verifyMemberLimits(client, memberId, adminId);
    await verifyLiveGuests(client);
    await verifyLiveRounds(client);
    await verifyAccountDeletion(client);

    const health = await checkDatabase(2_000);
    check("checkDatabase répond", health.ok, health);

    check(
      "withUser pose le rôle et l'identité",
      await withUser(adminId, async (query) => {
        const [row] = await query<{ current_user: string; uid: string; role: string; admin: boolean }>(
          "select current_user, auth.uid()::text as uid, auth.role() as role, public.is_admin() as admin",
        );
        return row.current_user === "authenticated"
          && row.uid === adminId
          && row.role === "authenticated"
          && row.admin === true;
      }),
    );
    check(
      "withUser distingue deux utilisateurs successifs",
      await withUser(memberId, async (query) => {
        const [row] = await query<{ uid: string; admin: boolean }>(
          "select auth.uid()::text as uid, public.is_admin() as admin",
        );
        return row.uid === memberId && row.admin === false;
      }),
    );
    const { rows: residual } = await getPostgresPool().query<{ current_user: string; sub: string | null }>(
      "select current_user, nullif(current_setting('request.jwt.claim.sub', true), '') as sub",
    );
    check(
      "withUser ne laisse pas d'identité dans le pool",
      residual[0]?.current_user !== "authenticated" && !residual[0]?.sub,
      residual[0],
    );
  } finally {
    // Un nettoyage qui échoue ne doit pas laisser la connexion ouverte : le
    // processus ne se terminait jamais, et le job avec lui.
    try {
      await client.query("delete from public.event_outbox where actor = any($1::uuid[])", [ids]);
      await client.query("delete from public.users where id = any($1::uuid[])", [ids]);
      await client.query("delete from auth.users where id = any($1::uuid[])", [ids]);
    } finally {
      await client.end();
      await closePostgresPool();
    }
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} vérification(s) en échec`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\n${passed} vérifications passent.`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`❌ ${message}`);
  process.exitCode = 1;
});
