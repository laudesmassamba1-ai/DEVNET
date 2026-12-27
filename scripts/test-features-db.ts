/**
 * Les règles des migrations 124 à 129, vérifiées sur une base locale.
 *
 * Tout se passe dans une transaction annulée : rien ne reste. Chaque geste
 * joue l'identité d'un membre, comme la passerelle.
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { REST_FUNCTIONS, functionCall } from "../lib/rest/functions";

const url = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("Base locale requise (DATABASE_URL).");
  process.exit(1);
}

let passed = 0;
const failures: string[] = [];
const check = (name: string, ok: boolean, seen?: unknown) => {
  if (ok) passed += 1;
  else failures.push(`${name}${seen === undefined ? "" : ` → ${JSON.stringify(seen)}`}`);
};

const db = new Client({ connectionString: url });
type Row = Record<string, unknown>;

async function as<T = Row>(user: string | null, sql: string, values: unknown[] = []): Promise<T[]> {
  await db.query("savepoint pas");
  try {
    await db.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true)", [user ?? "", user ? "authenticated" : "anon"]);
    await db.query(`set local role ${user ? "authenticated" : "anon"}`);
    const { rows } = await db.query(sql, values);
    await db.query("reset role");
    await db.query("release savepoint pas");
    return rows as T[];
  } catch (error) {
    await db.query("rollback to savepoint pas");
    await db.query("reset role");
    throw error;
  }
}
async function refused(name: string, user: string | null, sql: string, values: unknown[] = []) {
  try {
    const rows = await as(user, sql, values);
    check(name, rows.length === 0 && /^(update|delete)/i.test(sql), rows);
  } catch {
    passed += 1;
  }
}
const one = async <T = unknown>(user: string | null, sql: string, values: unknown[] = []) =>
  Object.values((await as(user, sql, values))[0] ?? {})[0] as T;
const run = async <T = unknown>(user: string, name: string, args: Row = {}) => {
  const built = functionCall(name, args);
  if (!built) throw new Error(`appel impossible : ${name}`);
  return one<T>(user, built.sql, built.values);
};

async function member(prenom: string, extra: Row = {}): Promise<string> {
  const id = randomUUID();
  const mail = `${id}@essai.test`;
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, mail]);
  await db.query(
    "insert into public.users (id, prenom, pseudo, email) values ($1, $2, $3, $4) on conflict (id) do update set prenom = excluded.prenom, pseudo = excluded.pseudo",
    [id, prenom, `${prenom.toLowerCase()}${id.slice(0, 5)}`, mail],
  );
  for (const [key, value] of Object.entries(extra)) await db.query(`update public.users set ${key} = $2 where id = $1`, [id, value]);
  return id;
}

async function main() {
  await db.connect();
  await db.query("begin");
  const [ana, bob, cleo, dan] = [await member("Ana"), await member("Bob"), await member("Cleo"), await member("Dan")];

  // Toute fonction ouverte à la passerelle existe avec ces arguments.
  for (const [name, spec] of Object.entries(REST_FUNCTIONS)) {
    const { rows } = await db.query("select p.proargnames, has_function_privilege('authenticated', p.oid, 'execute') as ok from pg_proc p where p.proname = $1 and pronamespace = 'public'::regnamespace", [name]);
    check(`${name} existe`, rows.length === 1 && rows[0].ok && Object.keys(spec).every((key) => (rows[0].proargnames ?? []).includes(key)), rows);
  }
  check("une fonction hors liste est ignorée", functionCall("notify_member", {}) === null && functionCall("constructor", {}) === null);
  check("un argument mal typé est refusé", functionCall("join_team", { p_team: "1; drop table" }) === null);

  // ── Audience ──
  const post = (author: string, visibility: string, text = "mot") =>
    one<string>(author, "insert into posts (author_id, text, visibility) values ($1, $2, $3) returning id", [author, text, visibility]);
  const open = await post(ana, "public");
  const fans = await post(ana, "abonnes");
  const secret = await post(ana, "prive");
  await as(bob, "insert into follows (follower_id, followee_id) values ($1, $2)", [bob, ana]);
  const seen = async (who: string | null) => (await as<{ id: string }>(who, "select id from posts where author_id = $1", [ana])).map((r) => r.id).sort();
  const sorted = (...ids: string[]) => ids.sort().join();
  check("l'autrice voit tout", (await seen(ana)).join() === sorted(open, fans, secret));
  check("un abonné voit le public et l'abonné", (await seen(bob)).join() === sorted(open, fans));
  check("un inconnu voit le public", (await seen(cleo)).join() === open);
  check("un visiteur ne voit rien", (await seen(null)).length === 0);
  await as(bob, "insert into comments (post_id, author_id, text) values ($1, $2, 'oui')", [fans, bob]);
  check("un commentaire suit sa publication", (await as(cleo, "select 1 from comments where post_id = $1", [fans])).length === 0 && (await as(bob, "select 1 from comments where post_id = $1", [fans])).length === 1);
  await refused("on ne commente pas ce qu'on ne voit pas", cleo, "insert into comments (post_id, author_id, text) values ($1, $2, 'x')", [secret, cleo]);
  await as(ana, "update posts set text = 'autre' where id = $1", [open]);
  check("une version est gardée", (await one<string>(bob, "select text from post_versions where post_id = $1", [open])) === "mot");
  check("et la publication est marquée", (await one(bob, "select edited_at from posts where id = $1", [open])) !== null);
  await as(ana, "update posts set edited_at = null, likes = 99 where id = $1", [open]);
  check("la marque ne s'efface pas", (await one(bob, "select edited_at from posts where id = $1", [open])) !== null);
  const bobTag = await one<string>(bob, "select pseudo from users where id = $1", [cleo]);
  await post(ana, "prive", `coucou @${bobTag}`);
  check("une mention invisible ne prévient personne", Number(await one(cleo, "select count(*) from notifications")) === 0);

  // ── Compte privé ──
  await as(ana, "update users set is_private = true where id = $1", [ana]);
  check("compte privé : l'inconnu ne voit plus rien", (await seen(cleo)).length === 0);
  check("compte privé : l'abonné garde", (await seen(bob)).length === 2);
  await refused("on ne suit pas un compte privé d'office", cleo, "insert into follows (follower_id, followee_id) values ($1, $2)", [cleo, ana]);
  await as(cleo, "insert into follow_requests (follower_id, followee_id) values ($1, $2)", [cleo, ana]);
  check("la demande prévient", Number(await one(ana, "select count(*) from notifications where kind = 'demande' and actor_id = $1", [cleo])) === 1);
  await refused("un tiers n'accepte pas", dan, "select answer_follow_request($1, true)", [cleo]);
  await run(ana, "answer_follow_request", { p_follower: cleo, p_accept: true });
  check("acceptée, elle suit", (await seen(cleo)).length === 2);
  await as(ana, "delete from follows where follower_id = $1 and followee_id = $2", [cleo, ana]);
  check("on retire un abonné", (await seen(cleo)).length === 0);
  await as(dan, "insert into follow_requests (follower_id, followee_id) values ($1, $2)", [dan, ana]);
  await as(ana, "update users set is_private = false where id = $1", [ana]);
  check("redevenir public accepte les demandes", (await seen(dan)).includes(fans));

  // ── Sondage ──
  const pollId = await one<string>(ana, "insert into polls (post_id, author_id, question) values ($1, $2, 'Quoi ?') returning id", [open, ana]);
  const [yes, no] = (await as<{ id: string }>(ana, "insert into poll_options (poll_id, label, position) values ($1, 'oui', 0), ($1, 'non', 1) returning id", [pollId])).map((r) => r.id);
  type Poll = { voters: number; mine: string[]; options: { id: string; votes: number }[] };
  let poll = await run<Poll>(bob, "vote_poll", { p_poll: pollId, p_option: yes });
  check("un autre membre vote", poll.voters === 1 && poll.mine[0] === yes, poll);
  poll = await run<Poll>(bob, "vote_poll", { p_poll: pollId, p_option: no });
  check("il change d'avis", poll.voters === 1 && poll.mine.join() === no && poll.options[0].votes === 0, poll);
  poll = await run<Poll>(bob, "vote_poll", { p_poll: pollId, p_option: no });
  check("il retire sa voix", poll.voters === 0 && poll.mine.length === 0, poll);
  await run(bob, "vote_poll", { p_poll: pollId, p_option: yes });
  check("on ne lit pas le vote d'un autre", (await as(cleo, "select 1 from poll_votes")).length === 0);
  check("on lit le total", (await run<Poll[]>(cleo, "poll_results", { p_posts: [open] }))[0].voters === 1);
  await refused("on ne sonde pas la publication d'un autre", bob, "insert into polls (post_id, author_id, question) values ($1, $2, 'x')", [fans, bob]);

  // ── Brouillons, signets, listes ──
  await as(ana, "insert into post_drafts (author_id, payload) values ($1, '{}')", [ana]);
  check("un brouillon est à soi", (await as(bob, "select 1 from post_drafts")).length === 0);
  const folder = await one<string>(bob, "insert into bookmark_folders (user_id, name) values ($1, 'Lire') returning id", [bob]);
  await as(bob, "insert into bookmarks (user_id, post_id, folder_id) values ($1, $2, $3)", [bob, open, folder]);
  await as(cleo, "insert into bookmarks (user_id, post_id) values ($1, $2)", [cleo, open]);
  await refused("on ne range pas dans le dossier d'un autre", cleo, "update bookmarks set folder_id = $1 where user_id = $2 returning post_id", [folder, cleo]);
  const list = await one<string>(ana, "insert into user_lists (owner_id, name) values ($1, 'Rust') returning id", [ana]);
  await as(ana, "insert into user_list_members (list_id, user_id) values ($1, $2)", [list, bob]);
  check("une liste privée reste privée", (await as(bob, "select 1 from user_lists")).length === 0);
  await refused("on n'ajoute pas à la liste d'un autre", cleo, "insert into user_list_members (list_id, user_id) values ($1, $2)", [list, cleo]);

  // ── Notifications coupées ──
  await as(ana, "insert into notification_preferences (user_id, muted_kinds) values ($1, '{like}')", [ana]);
  await as(cleo, "insert into post_likes (post_id, user_id) values ($1, $2)", [open, cleo]);
  check("un genre coupé n'arrive pas", (await as(ana, "select 1 from notifications where kind = 'like'")).length === 0);

  // ── Tables du serveur ──
  for (const table of ["user_second_factor", "user_recovery_codes", "user_passkeys", "auth_challenges", "user_birth"]) {
    await refused(`${table} reste au serveur`, ana, `select * from ${table}`);
    await refused(`${table} ne s'écrit pas`, ana, `insert into ${table} default values`);
  }

  // ── Groupes ──
  const group = (visibility: string) =>
    one<string>(ana, "insert into groups (name, description, category, emoji, created_by, members, member_count, visibility) values ('Salon', '', 'Groupe', 'code', $1, array[$1]::uuid[], 1, $2) returning id", [ana, visibility]);
  const g = await group("demande");
  await as(ana, "insert into group_members (group_id, user_id, role) values ($1, $2, 'owner')", [g, ana]);
  const hidden = await group("secret");
  await as(ana, "insert into group_members (group_id, user_id, role) values ($1, $2, 'owner')", [hidden, ana]);
  check("un groupe secret ne se voit pas", (await as(bob, "select 1 from groups where id = $1", [hidden])).length === 0);
  await refused("ses membres non plus", bob, "delete from group_members where group_id = $1 returning user_id", [hidden]);
  await refused("on n'entre pas sans accord", bob, "insert into group_members (group_id, user_id, role) values ($1, $2, 'member')", [g, bob]);
  await run(bob, "request_group", { p_group: g, p_note: "Salut" });
  await refused("un non-membre n'accepte pas", cleo, "select answer_group_request($1, $2, true)", [g, bob]);
  await run(ana, "answer_group_request", { p_group: g, p_user: bob, p_accept: true });
  check("accepté, il est membre", (await as(cleo, "select 1 from group_members where group_id = $1 and user_id = $2", [g, bob])).length === 1);
  await run(ana, "invite_to_group", { p_group: hidden, p_user: cleo });
  const code = (await one<string>(cleo, "select link_path from notifications where kind = 'demande' order by created_at desc limit 1")).split("/").pop()!;
  check("l'invitation se présente", (await run<Row>(cleo, "group_invite_preview", { p_code: code })).name === "Salon");
  await run(cleo, "join_group_by_code", { p_code: code });
  check("invitée, elle voit le groupe secret", (await as(cleo, "select 1 from groups where id = $1", [hidden])).length === 1);
  await refused("une invitation nominative sert une fois", dan, "select join_group_by_code($1)", [code]);
  await refused("un membre n'exclut pas", cleo, "select ban_group_member($1, $2)", [hidden, ana]);
  await run(ana, "ban_group_member", { p_group: hidden, p_user: cleo, p_reason: "pub" });
  check("bannie, elle ne voit plus rien", (await as(cleo, "select 1 from groups where id = $1", [hidden])).length === 0);
  const open2 = await group("public");
  await as(bob, "insert into group_members (group_id, user_id, role) values ($1, $2, 'member')", [open2, bob]);
  await run(ana, "ban_group_member", { p_group: open2, p_user: bob });
  await refused("un banni ne revient pas", bob, "insert into group_members (group_id, user_id, role) values ($1, $2, 'member')", [open2, bob]);
  await run(ana, "unban_group_member", { p_group: open2, p_user: bob });
  await as(bob, "insert into group_members (group_id, user_id, role) values ($1, $2, 'member')", [open2, bob]);
  check("le journal garde tout", Number(await one(ana, "select count(*) from group_log where group_id = $1 and action in ('banni','debanni')", [open2])) === 2);
  check("le journal est à l'équipe", (await as(bob, "select 1 from group_log")).length === 0);
  check("les chiffres sont aux membres", (await run<Row | null>(dan, "group_stats", { p_group: g })) === null && Number((await run<Row>(bob, "group_stats", { p_group: g })).members) === 2);
  await run(bob, "mute_group", { p_group: g, p_until: "2099-01-01" });
  type Quiet = { groups: { id: string }[] };
  check("chacun retrouve ses sourdines", (await run<Quiet>(bob, "quiet_places")).groups.some((one) => one.id === g) && !(await run<Quiet>(ana, "quiet_places")).groups.some((one) => one.id === g));
  await refused("la sourdine d'un autre ne se lit pas", ana, "select muted_until from group_members where group_id = $1", [g]);
  await refused("une archive non plus", ana, "select archived_at, muted_until from conversation_members");

  // ── Projets ──
  const project = await one<string>(ana, "insert into projects (created_by, name, slug, description, emoji, language, visibility) values ($1, 'P', $2, '', 'code', 'Rust', 'private') returning id", [ana, `p-${randomUUID().slice(0, 6)}`]);
  await as(ana, "insert into git_files (project_id, branch, path, content, blob_sha) values ($1, 'main', 'a.rs', E'fn un() {}\\nfn cherche_moi() {}', 'x')", [project]);
  type Hit = { line: number; path: string };
  check("on trouve dans son code", (await run<Hit[]>(ana, "search_code", { p_query: "cherche_moi", p_project: project }))[0]?.line === 2);
  check("un projet privé ne sort pas", (await run<Hit[]>(bob, "search_code", { p_query: "cherche_moi", p_project: project })).length === 0 && (await run<Hit[]>(bob, "search_code", { p_query: "cherche_moi" })).length === 0);
  await as(ana, "update projects set archived_at = now(), license = 'MIT' where id = $1", [project]);
  await refused("archivé, on n'écrit plus", ana, "update git_files set content = 'x' where project_id = $1 returning path", [project]);
  check("mais on rouvre", (await as(ana, "update projects set archived_at = null where id = $1 returning id", [project])).length === 1);

  // ── Offres ──
  const offer = await one<string>(ana, "insert into job_offers (author_id, kind, title, company, place, description) values ($1, 'stage', 'Dev Rust', 'Acme', 'Brazzaville', 'Une mission de six mois sur un vrai produit.') returning id", [ana]);
  await refused("on ne postule pas chez soi", ana, "insert into job_applications (offer_id, user_id) values ($1, $2)", [offer, ana]);
  await as(bob, "insert into job_applications (offer_id, user_id, note) values ($1, $2, 'Bonjour')", [offer, bob]);
  check("une candidature reste entre deux", (await as(cleo, "select 1 from job_applications")).length === 0 && (await as(ana, "select 1 from job_applications")).length === 1);
  await refused("un tiers ne répond pas", cleo, "select answer_application($1, $2, true)", [offer, bob]);
  await run(ana, "answer_application", { p_offer: offer, p_user: bob, p_keep: true });
  await as(ana, "update job_offers set closed_at = now() where id = $1", [offer]);
  check("fermée, elle reste lisible par qui a postulé", (await as(bob, "select 1 from job_offers where id = $1", [offer])).length === 1 && (await as(cleo, "select 1 from job_offers where id = $1", [offer])).length === 0);
  await refused("fermée, on ne postule plus", cleo, "insert into job_applications (offer_id, user_id) values ($1, $2)", [offer, cleo]);

  // ── Hackathon ──
  const event = await one<string>(ana, "insert into events (host_id, title, kind, starts_at, ends_at, place) values ($1, 'Hack 48h', 'hackathon', now() - interval '1 hour', now() + interval '1 day', 'Ici') returning id", [ana]);
  const team = await one<string>(bob, "insert into event_teams (event_id, owner_id, name, seats) values ($1, $2, 'Les bits', 2) returning id", [event, bob]);
  await run(cleo, "join_team", { p_team: team });
  await refused("une équipe pleine est pleine", dan, "select join_team($1)", [team]);
  await refused("une équipe par personne", cleo, "insert into event_teams (event_id, owner_id, name) values ($1, $2, 'Autre')", [event, cleo]);
  await refused("on ne se classe pas soi-même", bob, "update event_teams set rank = 1 where id = $1", [team]);
  await refused("pas de rang sans rendu", ana, "select award_team($1, 1)", [team]);
  await run(bob, "submit_team", { p_team: team, p_demo: "https://exemple.dev" });
  await run(ana, "award_team", { p_team: team, p_rank: 1 });
  check("l'équipe est classée", Number(await one(dan, "select rank from event_teams where id = $1", [team])) === 1);

  // ── Mentorat ──
  await as(ana, "insert into mentors (user_id, topics, seats) values ($1, '{Rust}', 1)", [ana]);
  const ask = (who: string) => one<string>(who, "insert into mentor_requests (mentor_id, mentee_id, goal) values ($1, $2, 'Apprendre à écrire du Rust') returning id", [ana, who]);
  const first = await ask(bob);
  const second = await ask(cleo);
  await refused("une seule demande à la fois", bob, "insert into mentor_requests (mentor_id, mentee_id, goal) values ($1, $2, 'Encore une demande')", [ana, bob]);
  await refused("on n'accepte pas pour l'autre", bob, "select answer_mentor_request($1, 'acceptee')", [first]);
  await run(ana, "answer_mentor_request", { p_request: first, p_state: "acceptee" });
  await refused("les places comptent", ana, "select answer_mentor_request($1, 'acceptee')", [second]);
  await run(bob, "answer_mentor_request", { p_request: first, p_state: "terminee" });
  check("une demande reste entre deux", (await as(dan, "select 1 from mentor_requests")).length === 0);

  // ── Classement et récapitulatif ──
  type Board = { rows: { rank: number; points: number; me: boolean }[] };
  const board = await run<Board>(ana, "leaderboard", { p_days: 7 });
  check("le classement compte les publications publiques", board.rows.some((r) => r.me && r.points === 12), board);
  check("le récapitulatif compte la semaine", Number((await run<Row>(ana, "week_recap")).posts) === 4);
}

main()
  .catch((error) => failures.push(`arrêt : ${error instanceof Error ? error.message : String(error)}`))
  .finally(async () => {
    await db.query("rollback").catch(() => undefined);
    await db.end().catch(() => undefined);
    if (failures.length > 0) {
      console.error(failures.map((f) => `  - ${f}`).join("\n"));
      process.exit(1);
    }
    console.log(`features-db : ${passed} vérifications passent.`);
  });
