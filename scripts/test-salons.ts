/**
 * Les salons : canaux privés, annonces, forum, fils, notifications, robots.
 *
 *   DATABASE_URL=postgres://…@127.0.0.1:55432/devnet npm run test:salons
 */
import { createHash, randomUUID } from "node:crypto";
import { Client } from "pg";
import { closePostgresPool } from "../platform/infrastructure/postgres/pool";
import { withUser } from "../platform/infrastructure/postgres/with-user";

const url = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("Base locale requise (DATABASE_URL).");
  process.exit(1);
}
let passed = 0;
const failures: string[] = [];
function check(name: string, got: unknown, wanted: unknown = true): void {
  if (JSON.stringify(got) === JSON.stringify(wanted)) passed += 1;
  else failures.push(`${name} → ${JSON.stringify(got)}, attendu ${JSON.stringify(wanted)}`);
}
const db = new Client({ connectionString: url });
const made: string[] = [];
const groups: string[] = [];
async function member(prenom: string): Promise<string> {
  const id = randomUUID();
  made.push(id);
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@essai.test`]);
  await db.query("update public.users set prenom = $2, pseudo = $3 where id = $1", [id, prenom, `x${id.slice(0, 8)}`]);
  return id;
}
const as = <T extends Record<string, unknown>>(who: string, sql: string, values: unknown[] = []) => withUser(who, (query) => query<T>(sql, values));
const refused = (work: Promise<unknown>) => work.then(() => false, () => true);
const why = (work: Promise<unknown>) => work.then(() => "", (error: Error) => error.message);
const say = async (who: string, group: string, channel: string, text: string, more: Record<string, unknown> = {}) => {
  const row: Record<string, unknown> = { id: randomUUID(), group_id: group, channel_id: channel, author_id: who, author_name: "Faux nom", author_color: "#000000", text, ...more };
  const names = Object.keys(row);
  await as(who, `insert into public.group_messages (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")})`, Object.values(row));
  return row.id as string;
};
const reads = async (who: string, channel: string) =>
  (await as<{ text: string }>(who, "select text from public.group_messages where channel_id = $1 and event = '' order by created_at", [channel])).map((row) => row.text);
const bell = async (who: string, channel: string) =>
  (await db.query<{ kind: string }>("select kind from public.notifications where recipient_id = $1 and channel_id = $2 and read_at is null order by kind", [who, channel])).rows.map((row) => row.kind);
const board = async (who: string, group: string) =>
  (await as<{ v: { id: string; unread: number; mentions: number; voices: string[] }[] }>(who, "select public.group_board($1) as v", [group]))[0].v;
const join = (group: string, who: string, role = "member") => db.query("insert into public.group_members (group_id, user_id, role) values ($1, $2, $3)", [group, who, role]);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  await db.connect();
  const [ana, bob, chloe, dan, eve] = [await member("Ana"), await member("Bob"), await member("Chloé"), await member("Dan"), await member("Ève")];

  // ── Accès publics et règlement délégué (150) ──
  const [{ v: publicJoin }] = await as<{ v: string }>(ana, "select public.create_group('Salon ouvert de test', '', 'Groupe', 'public') as v");
  groups.push(publicJoin);
  await as(ana, "select public.ban_group_member($1, $2, 'test')", [publicJoin, eve]);
  check("un compte banni ne rejoint pas un salon public", await refused(as(eve, "select public.join_public_group($1)", [publicJoin])));
  await as(ana, "select public.unban_group_member($1, $2)", [publicJoin, eve]);
  check("un visiteur rejoint un salon public via le point d'entrée sécurisé", (await as<{ v: string }>(eve, "select public.join_public_group($1) as v", [publicJoin]))[0].v, publicJoin);
  await as(eve, "select public.join_public_group($1)", [publicJoin]);
  check("rejoindre deux fois ne crée pas de doublon", (await db.query("select count(*)::int as n from public.group_members where group_id = $1 and user_id = $2", [publicJoin, eve])).rows[0].n, 1);
  const [{ v: requestOnly }] = await as<{ v: string }>(ana, "select public.create_group('Salon sur demande de test', '', 'Groupe', 'demande') as v");
  groups.push(requestOnly);
  check("un salon sur demande refuse l'entrée publique directe", await refused(as(eve, "select public.join_public_group($1)", [requestOnly])));

  // ── Créer ──
  check("un nom trop court est refusé", await refused(as(ana, "select public.create_group('a', '', 'Projet', 'public')")));
  const [{ v: salon }] = await as<{ v: string }>(ana, "select public.create_group('Atelier Rust', 'On apprend ensemble', 'Projet', 'public', 'communaute') as v");
  groups.push(salon);
  const channels = async (who: string) => (await as<{ id: string; slug: string; kind: string; is_private: boolean }>(who, "select id, slug, kind, is_private from public.channels where group_id = $1 order by position", [salon]));
  const first = await channels(ana);
  check("le modèle pose ses canaux", first.map((one) => `${one.slug}:${one.kind}`), ["regles-et-annonces:annonces", "presentations:texte", "general:texte", "entraide:forum", "projets:texte", "le-comptoir:vocal"]);
  check("et ses catégories", (await as<{ name: string }>(ana, "select name from public.channel_categories where group_id = $1 order by position", [salon])).map((one) => one.name), ["Accueil", "Discussions", "Vocal"]);
  check("Ana en est propriétaire", (await db.query("select role from public.group_members where group_id = $1 and user_id = $2", [salon, ana])).rows, [{ role: "owner" }]);
  const [news, hello, general, help, , voice] = first.map((one) => one.id);

  // ── Entrer ──
  await join(salon, bob); await join(salon, chloe, "moderator"); await join(salon, dan);
  check("l'arrivée s'annonce dans le bon canal", (await as<{ author_id: string }>(ana, "select author_id from public.group_messages where channel_id = $1 and event = 'rejoint' order by created_at", [hello])).map((one) => one.author_id), [bob, chloe, dan]);
  check("un visiteur voit les canaux d'un salon public", (await channels(eve)).length, 6);
  await say(ana, salon, general, "Bonjour");
  check("mais pas ce qui s'y dit", await reads(eve, general), []);
  check("et il n'y écrit pas", await refused(say(eve, salon, general, "Coucou")));
  check("un membre lit", await reads(bob, general), ["Bonjour"]);
  check("le nom vient du compte", (await as<{ author_name: string }>(bob, "select author_name from public.group_messages where channel_id = $1", [general]))[0].author_name, "Ana");
  check("écrire sans canal est refusé", await refused(as(bob, "insert into public.group_messages (group_id, author_id, author_name, author_color, text) values ($1, $2, '', '', 'x')", [salon, bob])));
  check("écrire pour un autre est refusé", await refused(as(bob, "insert into public.group_messages (group_id, channel_id, author_id, author_name, author_color, text) values ($1, $2, $3, '', '', 'x')", [salon, general, ana])));
  check("se faire passer pour un robot est refusé", await refused(say(bob, salon, general, "x", { webhook_id: randomUUID() })));

  // ── Annonces ──
  check("un membre n'écrit pas dans les annonces", await refused(say(bob, salon, news, "Moi aussi")));
  await say(chloe, salon, news, "Réunion mardi");
  check("la modération si", await reads(bob, news), ["Réunion mardi"]);

  // ── Canaux ──
  check("un membre ne crée pas de canal", await refused(as(bob, "insert into public.channels (group_id, slug, name, topic, position, created_by) values ($1, 'pirate', 'pirate', '', 9, $2)", [salon, bob])));
  const secret = randomUUID();
  await as(chloe, "insert into public.channels (id, group_id, slug, name, topic, position, created_by) values ($1, $2, 'equipe', 'équipe', '', 9, $3)", [secret, salon, chloe]);
  await as(chloe, "select public.save_channel_access($1, true, '{}'::uuid[], $2::uuid[])", [secret, [dan]]);
  await say(chloe, salon, secret, "Entre nous");
  check("le canal privé n'existe pas pour Bob", [(await channels(bob)).some((one) => one.id === secret), await reads(bob, secret)], [false, []]);
  check("ni pour un visiteur", (await channels(eve)).some((one) => one.id === secret), false);
  check("Bob n'y écrit pas", await refused(say(bob, salon, secret, "x")));
  check("Dan y est invité", await reads(dan, secret), ["Entre nous"]);
  check("la propriétaire aussi", await reads(ana, secret), ["Entre nous"]);
  check("Bob ne lit pas qui y a accès", (await as(bob, "select user_id from public.channel_access where channel_id = $1", [secret])).length, 0);
  check("Bob ne se donne pas l'accès", await refused(as(bob, "select public.save_channel_access($1, true, '{}'::uuid[], $2::uuid[])", [secret, [bob]])));
  const role = randomUUID();
  await as(ana, "insert into public.group_roles (id, group_id, name, rights) values ($1, $2, 'Relecteurs', '{annoncer}')", [role, salon]);
  await db.query("update public.group_members set role_id = $3 where group_id = $1 and user_id = $2", [salon, bob, role]);
  await as(chloe, "select public.save_channel_access($1, true, $2::uuid[], $3::uuid[])", [secret, [role], [dan]]);
  check("le rôle ouvre le canal à Bob", await reads(bob, secret), ["Entre nous"]);
  check("et le droit d'annoncer", await refused(say(bob, salon, news, "Relecture ouverte")), false);
  const rulesRole = randomUUID();
  await as(ana, "insert into public.group_roles (id, group_id, name, rights) values ($1, $2, 'Rédacteurs', '{regles}')", [rulesRole, salon]);
  check("un modérateur ne change pas le règlement implicitement", await refused(as(chloe, "select public.set_group_rules($1, 'Règlement modifié')", [salon])));
  await db.query("update public.group_members set role_id = $3 where group_id = $1 and user_id = $2", [salon, bob, rulesRole]);
  await as(bob, "select public.set_group_rules($1, 'Règles rédigées par un rôle autorisé')", [salon]);
  check("un rôle explicitement autorisé peut modifier le règlement", (await as<{ rules: string }>(ana, "select rules from public.groups where id = $1", [salon]))[0].rules, "Règles rédigées par un rôle autorisé");
  await db.query("update public.group_members set role_id = null where group_id = $1 and user_id = $2", [salon, bob]);
  check("retirer le rôle retire le droit de modifier le règlement", await refused(as(bob, "select public.set_group_rules($1, 'Tentative')", [salon])));

  await db.query("update public.group_members set role_id = null where group_id = $1 and user_id = $2", [salon, bob]);
  check("le rôle retiré referme tout", [await reads(bob, secret), await refused(say(bob, salon, news, "x"))], [[], true]);
  check("un canal d'un autre salon ne se range pas ici", await why(as(bob, "select public.arrange_channels($1, '{}'::jsonb)", [salon])), "réservé à l'équipe du salon");
  await as(chloe, "select public.arrange_channels($1, $2::jsonb)", [salon, JSON.stringify({ channels: [{ id: general, position: 0, category_id: null }] })]);
  check("la modération range les canaux", (await channels(bob))[0].id, general);

  // ── Fils et forum ──
  const question = await say(bob, salon, help, "Pourquoi le compilateur refuse ?");
  await as(bob, "insert into public.group_threads (id, group_id, channel_id, title, created_by) values ($1, $2, $3, 'Emprunt mutable', $4)", [question, salon, help, bob]);
  await say(dan, salon, help, "Montre la ligne", { thread_id: question });
  const threads = await as<{ replies: number; title: string }>(ana, "select replies, title from public.group_threads where channel_id = $1", [help]);
  check("le sujet compte ses réponses", threads, [{ replies: 1, title: "Emprunt mutable" }]);
  check("le sujet d'un autre ne s'ouvre pas à sa place", await refused(as(dan, "insert into public.group_threads (id, group_id, channel_id, title, created_by) values ($1, $2, $3, 'x', $4)", [question, salon, help, dan])));
  await as(bob, "update public.group_threads set closed = true where id = $1", [question]);
  check("un fil fermé n'accepte plus de réponse", await why(say(dan, salon, help, "Et sinon", { thread_id: question })), "ce fil est fermé");
  check("épingler un sujet est à l'équipe", await refused(as(bob, "update public.group_threads set pinned = true where id = $1", [question])));
  await as(chloe, "update public.group_threads set pinned = true, closed = false where id = $1", [question]);
  check("un fil d'un autre canal est refusé", await why(say(dan, salon, general, "x", { thread_id: question })), "ce fil n'existe plus");

  // ── Prévenir ──
  await db.query("delete from public.notifications where channel_id is not null and recipient_id = any ($1::uuid[])", [made]);
  await say(ana, salon, general, "Rien de spécial");
  check("par défaut, un message ordinaire ne sonne pas", await bell(bob, general), []);
  await say(ana, salon, general, "Tu viens @Bob ?", { mentions: [bob, eve] });
  check("être cité prévient", await bell(bob, general), ["mention"]);
  check("citer quelqu'un d'extérieur ne fait rien", await bell(eve, general), []);
  await say(chloe, salon, secret, "Regarde @Bob", { mentions: [bob] });
  check("ni citer quelqu'un qui ne voit pas le canal", await bell(bob, secret), []);
  await as(dan, "select public.set_group_notify($1, 'tout', null)", [salon]);
  await say(ana, salon, general, "Pour tous");
  await say(ana, salon, general, "Encore");
  check("« tout » : une seule ligne par canal", await bell(dan, general), ["message"]);
  await as(dan, "select public.set_channel_notify($1, 'rien', null)", [general]);
  await as(dan, "select public.read_channel($1)", [general]);
  await say(ana, salon, general, "@Dan", { mentions: [dan] });
  check("le canal passe avant le salon", await bell(dan, general), []);
  await as(bob, "select public.set_group_notify($1, 'tout', $2::timestamptz)", [salon, new Date(Date.now() + 3_600_000).toISOString()]);
  await as(bob, "select public.read_channel($1)", [general]);
  await say(ana, salon, general, "@Bob encore", { mentions: [bob] });
  check("la sourdine tait même les citations", await bell(bob, general), []);
  await as(bob, "select public.set_group_notify($1, '', null)", [salon]);
  await as(bob, "select public.read_channel($1)", [general]);
  await pause(5);
  await say(dan, salon, general, "Un");
  await say(dan, salon, general, "Deux @Bob", { mentions: [bob] });
  const seen = (await board(bob, salon)).find((one) => one.id === general);
  check("le tableau compte le non-lu et les citations", [seen?.unread, seen?.mentions], [2, 1]);
  check("il ne montre pas le canal privé", (await board(bob, salon)).some((one) => one.id === secret), false);
  await as(bob, "select public.read_group($1)", [salon]);
  check("tout marquer comme lu", [(await board(bob, salon)).every((one) => one.unread === 0), await bell(bob, general)], [true, []]);
  check("personne d'autre ne lit mes repères", (await as(ana, "select 1 as x from public.channel_members where user_id = $1", [bob])).length, 0);
  const [{ v: marks }] = await as<{ v: { user_id: string }[] }>(ana, "select public.channel_reads($1) as v", [general]);
  check("mais on sait qui a lu", marks.some((one) => one.user_id === bob));
  await as(bob, "select public.set_privacy_settings(p_read_receipts => false)");
  const [{ v: hidden }] = await as<{ v: { user_id: string }[] }>(ana, "select public.channel_reads($1) as v", [general]);
  check("sauf s'il le cache", hidden.some((one) => one.user_id === bob), false);

  // ── Tenir le salon ──
  check("un membre ne fait taire personne", await refused(as(bob, "select public.silence_group_member($1, $2, 10)", [salon, dan])));
  await as(chloe, "select public.silence_group_member($1, $2, 10)", [salon, bob]);
  check("la parole est retirée", await refused(say(bob, salon, general, "x")));
  check("elle ne se retire pas à la propriétaire", await refused(as(chloe, "select public.silence_group_member($1, $2, 10)", [salon, ana])));
  await as(chloe, "select public.silence_group_member($1, $2, 0)", [salon, bob]);
  check("puis rendue", await refused(say(bob, salon, general, "Merci")), false);
  check("un membre ne change pas le surnom d'un autre", await refused(as(bob, "select public.set_group_nickname($1, $2, 'Zed')", [salon, dan])));
  await as(bob, "select public.set_group_nickname($1, $2, 'Bobby')", [salon, bob]);
  await say(bob, salon, general, "Mon surnom");
  check("le surnom signe les messages", (await as<{ author_name: string }>(ana, "select author_name from public.group_messages where channel_id = $1 order by created_at desc limit 1", [general]))[0].author_name, "Bobby");
  const target = await say(dan, salon, general, "À épingler");
  await as(chloe, "insert into public.group_message_pins (group_id, channel_id, message_id, pinned_by) values ($1, $2, $3, $4)", [salon, general, target, chloe]);
  check("épingler se dit dans le canal", (await as(ana, "select 1 as x from public.group_messages where channel_id = $1 and event = 'epingle' and reply_to_id = $2", [general, target])).length, 1);
  check("Bob n'efface pas le message de Dan", (await as(bob, "delete from public.group_messages where id = $1 returning id", [target])).length, 0);
  check("la modération oui", (await as(chloe, "delete from public.group_messages where id = $1 returning id", [target])).length, 1);
  check("le dernier canal de texte reste", await why(as(ana, "delete from public.channels where group_id = $1 and kind = 'texte'", [salon])), "un salon garde au moins un canal de texte");

  // ── Sondage, robot, vocal ──
  const poll = await say(ana, salon, secret, "Quel jour ?\nLundi\nMardi", { poll: "un" });
  check("on ne vote pas dans un canal qu'on ne voit pas", await refused(as(bob, "select public.vote_message('group_message', $1, 0, true)", [poll])));
  await as(dan, "select public.vote_message('group_message', $1, 1, true)", [poll]);
  check("le vote compte", (await as<{ choice: number }>(ana, "select choice from public.message_votes where target_id = $1", [poll])).map((one) => one.choice), [1]);
  check("un membre ne crée pas de robot", await refused(as(bob, "select public.create_channel_webhook($1, 'CI')", [general])));
  const [{ v: robot }] = await as<{ v: { id: string; token: string } }>(ana, "select public.create_channel_webhook($1, 'CI') as v", [general]);
  check("la base ne garde que l'empreinte du jeton", (await db.query("select token_hash from public.group_webhooks where id = $1", [robot.id])).rows[0].token_hash, createHash("sha256").update(robot.token).digest("hex"));
  check("l'empreinte ne se lit pas", await refused(as(ana, "select token_hash from public.group_webhooks where id = $1", [robot.id])));
  const call = randomUUID();
  await db.query("insert into public.calls (id, scope, context_id, kind, status, created_by) values ($1, 'vocal', $2, 'audio', 'active', $3)", [call, voice, dan]);
  await db.query("insert into public.call_participants (call_id, user_id, state, joined_at) values ($1, $2, 'joined', now())", [call, dan]);
  await db.query("insert into public.user_presence (user_id, seen_at) values ($1, now()) on conflict (user_id) do update set seen_at = now()", [dan]);
  check("on voit qui parle", (await board(bob, salon)).find((one) => one.id === voice)?.voices, [dan]);

  // ── Partir, céder ──
  await as(dan, "delete from public.group_members where group_id = $1 and user_id = $2", [salon, dan]);
  check("partir retire les accès particuliers", (await db.query("select 1 from public.channel_access where user_id = $1", [dan])).rowCount, 0);
  check("et la lecture", await reads(dan, general), []);
  check("seule la propriétaire cède", await refused(as(chloe, "select public.give_group($1, $2)", [salon, chloe])));
  await as(ana, "select public.give_group($1, $2)", [salon, bob]);
  check("le salon passe à Bob", (await db.query("select created_by, (select role from public.group_members where group_id = g.id and user_id = $2) as was from public.groups g where id = $1", [salon, ana])).rows, [{ created_by: bob, was: "moderator" }]);
  await db.query("update public.groups set created_by = null where id = $1", [salon]);
  check("sans créateur, la modération reprend", (await db.query("select created_by from public.groups where id = $1", [salon])).rows.map((one) => [ana, chloe].includes(one.created_by)), [true]);
  check("le journal garde trace", (await as<{ action: string }>(chloe, "select distinct action from public.group_log where group_id = $1 order by action", [salon])).map((one) => one.action).filter((one) => ["canal_cree", "cede", "parole", "robot", "silence"].includes(one)), ["canal_cree", "cede", "parole", "robot", "silence"]);
}

main()
  .catch((error) => failures.push(`arrêt : ${error instanceof Error ? error.stack : String(error)}`))
  .finally(async () => {
    await db.query("delete from public.calls where created_by = any ($1::uuid[])", [made]).catch(() => undefined);
    await db.query("delete from public.groups where id = any ($1::uuid[])", [groups]).catch((error) => failures.push(`ménage : ${error.message}`));
    await db.query("delete from auth.users where id = any ($1::uuid[])", [made]).catch(() => undefined);
    await db.end().catch(() => undefined);
    await closePostgresPool().catch(() => undefined);
    for (const line of failures) console.log(`FAIL ${line}`);
    console.log(`Salons : ${passed} vérifications, ${failures.length} échec(s).`);
    process.exit(failures.length > 0 ? 1 : 0);
  });
