/**
 * Groupes de messages et vie des messages, sur une base locale migrée.
 *
 *   DATABASE_URL=postgres://…@127.0.0.1:55432/devnet npm run test:private-groups
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { readNews } from "../lib/news/server";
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
const paths: string[] = [];
async function member(prenom: string): Promise<string> {
  const id = randomUUID();
  made.push(id);
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@essai.test`]);
  await db.query("update public.users set prenom = $2, pseudo = $3 where id = $1", [id, prenom, `x${id.slice(0, 8)}`]);
  return id;
}
const friends = (a: string, b: string) =>
  db.query("insert into public.follows (follower_id, followee_id) values ($1, $2), ($2, $1) on conflict do nothing", [a, b]);
const as = <T extends Record<string, unknown>>(who: string, sql: string, values: unknown[] = []) => withUser(who, (query) => query<T>(sql, values));
const refused = (work: Promise<unknown>) => work.then(() => false, () => true);
const said = async (who: string, conversation: string, text: string, more: Record<string, unknown> = {}) => {
  const id = randomUUID();
  const row: Record<string, unknown> = { id, conversation_id: conversation, author_id: who, author_name: "Faux nom", text, ...more };
  const names = Object.keys(row);
  await as(who, `insert into public.direct_messages (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")})`, Object.values(row));
  return id;
};
const read = async (who: string, conversation: string) =>
  (await as<{ text: string }>(who, "select text from public.direct_messages where conversation_id = $1 and event = '' order by created_at", [conversation])).map((row) => row.text);
const inbox = async (who: string, conversation: string) =>
  (await as<{ v: { id: string; unread: number; mentions: number; hidden: boolean }[] }>(who, "select public.private_inbox() as v"))[0].v.find((one) => one.id === conversation);

async function main() {
  await db.connect();
  const [ana, bob, chloe, dan, eve] = [await member("Ana"), await member("Bob"), await member("Chloé"), await member("Dan"), await member("Ève")];
  for (const one of [bob, chloe, dan]) await friends(ana, one);

  // ── Créer ──
  check("un groupe sans nom est refusé", await refused(as(ana, "select public.create_conversation_group(' ', $1::uuid[])", [[bob]])));
  check("un groupe sans personne est refusé", await refused(as(ana, "select public.create_conversation_group('Projet', '{}'::uuid[])")));
  await as(dan, "select public.set_privacy_settings(p_who_can_add => 'nobody')");
  const [{ v: born }] = await as<{ v: { id: string; added: string[]; invited: string[] } }>(ana, "select public.create_conversation_group('Projet compilateur', $1::uuid[]) as v", [[bob, chloe, dan, eve]]);
  const group = born.id;
  check("les contacts entrent tout de suite", [...born.added].sort(), [bob, chloe].sort());
  check("les autres reçoivent une invitation", [...born.invited].sort(), [dan, eve].sort());
  const [invite] = (await db.query("select link_path, mention_message from public.notifications where recipient_id = $1 and kind = 'demande'", [eve])).rows;
  check("l'invitation dit quel groupe", invite.mention_message, "t'invite dans le groupe Projet compilateur");
  check("Ana administre", (await as<{ admins: string[] }>(bob, "select admins from public.conversations where id = $1", [group]))[0].admins, [ana]);
  check("Ève ne voit pas le groupe", (await as(eve, "select 1 as x from public.conversations where id = $1", [group])).length, 0);
  check("le code d'invitation ne se lit pas dans la table", await refused(as(bob, "select invite_code from public.conversations where id = $1", [group])));

  // ── Écrire ──
  const first = await said(ana, group, "Bonjour à tous");
  check("tout le monde le lit", [await read(bob, group), await read(chloe, group)], [["Bonjour à tous"], ["Bonjour à tous"]]);
  check("le nom vient du compte, pas de l'appelant", (await db.query("select author_name from public.direct_messages where id = $1", [first])).rows[0].author_name, "Ana");
  check("quelqu'un d'extérieur ne lit rien", await read(eve, group), []);
  check("quelqu'un d'extérieur n'écrit pas", await refused(said(eve, group, "coucou")));
  check("on n'écrit pas au nom d'un autre", await refused(as(bob, "insert into public.direct_messages (conversation_id, author_id, author_name, text) values ($1, $2, 'Ana', 'faux')", [group, ana])));
  check("on ne se pose pas une date de fin", await refused(said(bob, group, "x", { expires_at: new Date(Date.now() + 9e8).toISOString() })));
  check("on n'invente pas un événement", await refused(said(bob, group, "x", { event: "titre" })));
  check("les participants ne se réécrivent pas", await refused(as(bob, "update public.conversations set participants = array_append(participants, $2::uuid) where id = $1", [group, eve])));
  check("on ne se nomme pas administrateur", await refused(as(bob, "update public.conversations set admins = array[$2::uuid] where id = $1", [group, bob])));
  check("deux non lus chez Bob après un second message", (await said(ana, group, "On commence demain"), (await inbox(bob, group))?.unread), 2);

  // ── Citer, notifier ──
  await as(chloe, "update public.conversation_members set notify_level = 'mentions' where conversation_id = $1 and user_id = $2", [group, chloe]);
  await db.query("delete from public.notifications where conversation_id = $1", [group]);
  await said(ana, group, "Sans citer personne");
  const bells = async (who: string) => Number((await db.query("select count(*)::int as n from public.notifications where recipient_id = $1 and conversation_id = $2 and read_at is null", [who, group])).rows[0].n);
  check("« mentions seulement » reste muet", [await bells(bob), await bells(chloe)], [1, 0]);
  const cited = await said(ana, group, "@chloe tu peux relire ?", { mentions: [chloe, eve] });
  check("une personne citée est prévenue", await bells(chloe), 1);
  check("on ne cite que les membres", (await db.query("select mentions from public.direct_messages where id = $1", [cited])).rows[0].mentions, [chloe]);
  check("la liste compte les citations", (await inbox(chloe, group))?.mentions, 1);

  // ── Lire ──
  await as(bob, "update public.conversation_members set last_read_at = now() where conversation_id = $1 and user_id = $2", [group, bob]);
  const reads = async (who: string) => (await as<{ v: { user_id: string; at: string | null }[] }>(who, "select public.conversation_reads($1) as v", [group]))[0].v;
  check("Ana voit que Bob a lu", Boolean((await reads(ana)).find((one) => one.user_id === bob)?.at));
  check("plus rien de non lu chez Bob", (await inbox(bob, group))?.unread, 0);
  check("l'heure de lecture ne se lit pas dans la table", await refused(as(ana, "select last_read_at from public.conversation_members where conversation_id = $1", [group])));
  await as(bob, "select public.set_privacy_settings(p_read_receipts => false)");
  check("Bob cache sa lecture", (await reads(ana)).some((one) => one.user_id === bob), false);
  check("et ne voit plus celle des autres", (await reads(bob)).map((one) => one.user_id), [bob]);
  check("quelqu'un d'extérieur n'apprend rien", await reads(eve), []);

  // ── En direct ──
  let point = (await readNews(ana, [["conversation_members", `conversation_id=eq.${group}`, null]])).c;
  await as(chloe, "update public.conversation_members set last_read_at = now() where conversation_id = $1 and user_id = $2", [group, chloe]);
  let news = await readNews(ana, [["conversation_members", `conversation_id=eq.${group}`, point]]);
  check("la lecture arrive en direct, sans son heure", news.e.map((one) => one[3]), [{ conversation_id: group, user_id: chloe }]);
  check("personne d'autre ne la suit", (await readNews(eve, [["conversation_members", `conversation_id=eq.${group}`, point]])).e, []);
  point = news.c;
  await as(bob, "insert into public.message_reactions (target_type, target_id, user_id, emoji) values ('direct_message', $1, $2, '🎉')", [first, bob]);
  news = await readNews(ana, [["direct_messages", `conversation_id=eq.${group}`, point]]);
  check("une réaction fait relire le message", news.e.map((one) => [one[1], one[3].id]), [["UPDATE", first]]);
  check("une réaction de l'extérieur est refusée", await refused(as(eve, "insert into public.message_reactions (target_type, target_id, user_id, emoji) values ('direct_message', $1, $2, '👍')", [first, eve])));
  check("l'extérieur ne lit pas les réactions", (await as(eve, "select 1 as x from public.message_reactions where target_id = $1", [first])).length, 0);
  check("du texte n'est pas une réaction", await refused(as(bob, "insert into public.message_reactions (target_type, target_id, user_id, emoji) values ('direct_message', $1, $2, 'nul')", [first, bob])));

  // ── Sondage ──
  const poll = await said(ana, group, "Quel jour ?\nLundi\nMardi", { poll: "un" });
  await as(bob, "select public.vote_message('direct_message', $1, 0, true)", [poll]);
  await as(bob, "select public.vote_message('direct_message', $1, 1, true)", [poll]);
  await as(chloe, "select public.vote_message('direct_message', $1, 1, true)", [poll]);
  const votes = async (who: string) => (await as<{ choice: number }>(who, "select choice from public.message_votes where target_id = $1 order by choice", [poll])).map((one) => one.choice);
  check("un seul choix par personne", await votes(ana), [1, 1]);
  check("l'extérieur ne vote pas", await refused(as(eve, "select public.vote_message('direct_message', $1, 0, true)", [poll])));
  check("l'extérieur ne lit pas les votes", await votes(eve), []);
  check("seule l'auteure ferme le sondage", await refused(as(bob, "select public.close_message_poll('direct_message', $1)", [poll])));
  await as(ana, "select public.close_message_poll('direct_message', $1)", [poll]);
  check("un sondage fermé ne prend plus de vote", await refused(as(bob, "select public.vote_message('direct_message', $1, 0, true)", [poll])));

  // ── Épingler ──
  const pinned: string[] = [];
  for (const text of ["un", "deux", "trois", "quatre"]) {
    const id = await said(bob, group, text);
    pinned.push(id);
    await as(bob, "insert into public.conversation_pins (conversation_id, message_id, pinned_by) values ($1, $2, $3)", [group, id, bob]);
  }
  const kept = (await as<{ message_id: string }>(chloe, "select message_id from public.conversation_pins where conversation_id = $1 order by created_at", [group])).map((one) => one.message_id);
  check("trois épingles, les plus récentes", kept, pinned.slice(1));

  // ── Supprimer ──
  const path = `${randomUUID()}.webp`;
  paths.push(path);
  await db.query("insert into public.media_files (path, owner_id, mime, kind, bytes, byte_size) values ($1, $2, 'image/webp', 'image', $3, 4)", [path, ana, Buffer.from("abcd")]);
  const photo = await said(ana, group, "", { media_url: `/api/media/${path}`, media_type: "image" });
  const sees = async (who: string) => (await as<{ ok: boolean }>(who, "select public.can_read_media_file($1) as ok", [path]))[0].ok;
  check("la photo se voit dans le groupe seulement", [await sees(bob), await sees(eve)], [true, false]);
  await friends(bob, eve);
  const pair = [bob, eve].sort().join("|");
  await as(bob, "insert into public.conversations (id, participants) values ($1, $2)", [pair, [bob, eve].sort()]);
  check("transférer la photo d'un autre marche", await refused(said(bob, pair, "", { media_url: `/api/media/${path}`, media_type: "image", forwarded: true })), false);
  check("la personne qui la reçoit la voit", await sees(eve));
  check("joindre un fichier qu'on ne voit pas est refusé", await refused((async () => {
    const other = `${randomUUID()}.webp`;
    paths.push(other);
    await db.query("insert into public.media_files (path, owner_id, mime, kind, bytes, byte_size, retired) values ($1, $2, 'image/webp', 'image', $3, 4, true)", [other, ana, Buffer.from("abcd")]);
    await said(bob, group, "", { media_url: `/api/media/${other}`, media_type: "image" });
  })()));
  check("un membre ne supprime pas le message d'un autre", await refused(as(bob, "select public.delete_private_message($1)", [photo])));
  await as(ana, "select public.delete_private_message($1)", [photo]);
  const [gone] = (await db.query("select text, media_url, deleted_at is not null as deleted from public.direct_messages where id = $1", [photo])).rows;
  check("il ne reste que la trace", gone, { text: "", media_url: "", deleted: true });
  check("Chloé ne voit plus la photo", await sees(chloe), false);
  await as(ana, "select public.delete_private_message($1)", [pinned[3]]);
  check("un administrateur supprime le message d'un membre", (await db.query("select deleted_at is not null as ok from public.direct_messages where id = $1", [pinned[3]])).rows[0].ok);
  check("son épingle part avec", (await as(bob, "select 1 as x from public.conversation_pins where message_id = $1", [pinned[3]])).length, 0);
  await as(chloe, "insert into public.message_hidden (user_id, message_id) values ($1, $2)", [chloe, first]);
  check("« supprimer pour moi » ne touche que moi", [(await read(chloe, group)).includes("Bonjour à tous"), (await read(bob, group)).includes("Bonjour à tous")], [false, true]);

  // ── Règles et rôles ──
  check("un membre ne change pas les règles", await refused(as(bob, "select public.set_conversation_rules($1, true)", [group])));
  await as(ana, "select public.set_conversation_rules($1, true, true, true)", [group]);
  check("seuls les administrateurs écrivent", [await refused(said(bob, group, "chut")), await refused(said(ana, group, "Annonce"))], [true, false]);
  check("seuls les administrateurs modifient", await refused(as(bob, "select public.save_conversation_group($1, 'Autre nom')", [group])));
  check("seuls les administrateurs invitent", await refused(as(bob, "select public.conversation_invite($1)", [group])));
  await as(ana, "select public.set_conversation_admin($1, $2, true)", [group, bob]);
  await as(bob, "select public.save_conversation_group($1, 'Compilateur', 'On avance le mardi.')", [group]);
  check("un administrateur nommé peut", (await as<{ title: string; about: string }>(chloe, "select title, about from public.conversations where id = $1", [group]))[0], { title: "Compilateur", about: "On avance le mardi." });
  check("la créatrice ne se retire pas", await refused(as(bob, "select public.remove_from_conversation($1, $2)", [group, ana])));

  // ── Lien d'invitation ──
  const [{ v: code }] = await as<{ v: string }>(ana, "select public.conversation_invite($1) as v", [group]);
  const [{ v: seen }] = await as<{ v: { title: string; members: number; inside: boolean } }>(eve, "select public.conversation_preview($1) as v", [code]);
  check("l'aperçu du lien", [seen.title, seen.members, seen.inside], ["Compilateur", 3, false]);
  await as(eve, "select public.join_conversation($1)", [code]);
  check("Ève entre et ne lit pas l'avant", await read(eve, group), []);
  await said(ana, group, "Bienvenue");
  check("elle lit la suite", await read(eve, group), ["Bienvenue"]);
  await as(ana, "select public.conversation_invite($1, true)", [group]);
  check("l'ancien lien ne marche plus", await refused(as(dan, "select public.join_conversation($1)", [code])));

  // ── Disparaître ──
  await as(ana, "select public.set_conversation_duration($1, 3600)", [group]);
  const brief = await said(ana, group, "Pour une heure");
  check("le message porte sa fin", (await db.query("select expires_at > now() + interval '59 minutes' as ok from public.direct_messages where id = $1", [brief])).rows[0].ok);
  await db.query("update public.direct_messages set expires_at = now() - interval '1 second' where id = $1", [brief]);
  check("passé l'heure, plus personne ne le lit", (await read(bob, group)).includes("Pour une heure"), false);
  await db.query("select public.purge_private_messages()");
  check("puis il quitte la base", (await db.query("select 1 from public.direct_messages where id = $1", [brief])).rowCount, 0);
  check("une durée inventée est refusée", await refused(as(ana, "select public.set_conversation_duration($1, 12)", [group])));

  // ── Partir ──
  point = (await readNews(chloe, [["conversations", `participants=cs.{${chloe}}`, null]])).c;
  await as(ana, "select public.remove_from_conversation($1, $2)", [group, chloe]);
  news = await readNews(chloe, [["conversations", `participants=cs.{${chloe}}`, point]]);
  check("la personne retirée l'apprend", news.e.map((one) => one[1]), ["DELETE"]);
  check("elle ne lit plus rien", await read(chloe, group), []);
  await as(ana, "select public.remove_from_conversation($1, $2)", [group, ana]);
  await as(bob, "select public.remove_from_conversation($1, $2)", [group, bob]);
  check("sans administrateur, le plus ancien membre le devient", (await as<{ admins: string[] }>(eve, "select admins from public.conversations where id = $1", [group]))[0].admins, [eve]);
  await as(eve, "select public.remove_from_conversation($1, $2)", [group, eve]);
  check("un groupe vide disparaît", (await db.query("select 1 from public.conversations where id = $1", [group])).rowCount, 0);

  // ── À deux ──
  check("une conversation à deux ne s'ouvre pas à trois", await refused(as(ana, "insert into public.conversations (id, participants) values ('a|b|c', $1)", [[ana, bob, chloe]])));
  await said(eve, pair, "Merci !");
  await as(bob, "select public.clear_conversation($1, true)", [pair]);
  check("effacée chez Bob, intacte chez Ève", [(await read(bob, pair)).length, (await read(eve, pair)).length, (await inbox(bob, pair))?.hidden], [0, 2, true]);
  await said(eve, pair, "Tu es là ?");
  check("elle revient au message suivant", [await read(bob, pair), (await inbox(bob, pair))?.hidden], [["Tu es là ?"], false]);

  // ── Présence ──
  await db.query("insert into public.user_presence (user_id) values ($1), ($2)", [bob, eve]);
  const online = async (who: string, whom: string) => (await as<{ v: unknown[] }>(who, "select public.people_seen($1::uuid[]) as v", [[whom]]))[0].v.length;
  check("un contact voit la dernière connexion", await online(bob, eve), 1);
  check("un inconnu ne la voit pas", await online(dan, eve), 0);
  await as(eve, "select public.set_privacy_settings(p_show_seen => 'nobody')");
  check("cachée, elle ne se voit plus et cache celle des autres", [await online(bob, eve), await online(eve, bob)], [0, 0]);
}

main()
  .catch((error) => failures.push(`arrêt : ${error instanceof Error ? error.stack : String(error)}`))
  .finally(async () => {
    await db.query("delete from public.media_files where path = any($1::text[])", [paths]).catch(() => undefined);
    await db.query("delete from public.conversations where participants && $1::uuid[]", [made]).catch(() => undefined);
    await db.query("delete from auth.users where id = any($1::uuid[])", [made]).catch(() => undefined);
    await db.query("delete from public.users where id = any($1::uuid[])", [made]).catch(() => undefined);
    await db.end();
    await closePostgresPool();
    for (const failure of failures) console.error(`  ✗ ${failure}`);
    console.log(`${passed} vérifications passées, ${failures.length} en échec.`);
    process.exit(failures.length ? 1 : 0);
  });
