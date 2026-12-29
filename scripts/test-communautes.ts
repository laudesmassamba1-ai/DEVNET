/**
 * Les communautés : accès, équipe, relecture, exclusions, votes, classements.
 *
 *   DATABASE_URL=postgres://…@127.0.0.1:55432/devnet npm run test:communautes
 */
import { randomUUID } from "node:crypto";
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
const spaces: string[] = [];
async function member(prenom: string): Promise<string> {
  const id = randomUUID();
  made.push(id);
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@essai.test`]);
  await db.query("update public.users set prenom = $2, pseudo = $3 where id = $1", [id, prenom, `x${id.slice(0, 8)}`]);
  return id;
}
const as = <T extends Record<string, unknown>>(who: string, sql: string, values: unknown[] = []) => withUser(who, (query) => query<T>(sql, values));
const one = async <T,>(who: string, sql: string, values: unknown[] = []) => (await as<{ v: T }>(who, `select ${sql} as v`, values))[0]?.v;
const why = (work: Promise<unknown>) => work.then(() => "", (error: Error) => error.message);
const refused = async (work: Promise<unknown>) => (await why(work)) !== "";
const insert = async (who: string, table: string, row: Record<string, unknown>) => {
  const names = Object.keys(row);
  await as(who, `insert into public.${table} (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")})`, Object.values(row));
  return row.id as string;
};
const publish = (who: string, community: string | null, title: string, more: Record<string, unknown> = {}) =>
  insert(who, "posts", { id: randomUUID(), author_id: who, author_name: "Faux", author_pseudo: "faux", author_color: "#000000", author_type: "student", community_id: community, title, text: `${title}, le texte`, ...more });
const comment = (who: string, post: string, text: string, more: Record<string, unknown> = {}) => insert(who, "comments", { id: randomUUID(), post_id: post, author_id: who, text, ...more });
const enter = (who: string, community: string) => insert(who, "community_members", { community_id: community, user_id: who, role: "member" });
const sees = async (who: string, post: string) => (await as(who, "select id from public.posts where id = $1", [post])).length === 1;
const post = async (id: string) => (await db.query("select state, state_note, locked, answer_id, flair_id from public.posts where id = $1", [id])).rows[0] as { state: string; state_note: string; locked: boolean; answer_id: string | null; flair_id: string | null };
const bell = async (who: string) => (await db.query<{ mention_message: string }>("select mention_message from public.notifications where recipient_id = $1 and mention_message is not null order by created_at", [who])).rows.map((row) => row.mention_message);
const moderate = (who: string, type: string, id: string, action: string, reason = "") => as(who, "select public.moderate_community($1, $2, $3, $4)", [type, id, action, reason]);
const roleOf = async (community: string, who: string) => (await db.query<{ role: string }>("select role from public.community_members where community_id = $1 and user_id = $2", [community, who])).rows[0]?.role ?? null;

async function create(who: string, name: string, access: string, model = "simple"): Promise<{ id: string; slug: string }> {
  const slug = await one<string>(who, "public.create_community($1, 'On apprend ensemble', 'Web', $2, $3)", [name, access, model]);
  const id = (await db.query<{ id: string }>("select id from public.communities where slug = $1", [slug])).rows[0].id;
  spaces.push(id);
  return { id, slug };
}

async function main() {
  await db.connect();
  const [ana, bob, chloe, dan, eve] = [await member("Ana"), await member("Bob"), await member("Chloé"), await member("Dan"), await member("Ève")];

  // ── Créer ──
  check("un nom trop court est refusé", await refused(as(ana, "select public.create_community('ab', '', '', 'public')")));
  const open = await create(ana, "Débutants en Rust", "public", "entraide");
  const twin = await create(ana, "Débutants en Rust", "public");
  check("l'adresse vient du nom", [open.slug.startsWith("debutants-en-rust"), twin.slug === open.slug], [true, false]);
  check("Ana en est créatrice", await roleOf(open.id, ana), "owner");
  check("le modèle pose règles et étiquettes", (await db.query("select (select count(*)::int from public.community_rules where community_id = $1) as r, (select count(*)::int from public.community_flairs where community_id = $1) as f", [open.id])).rows, [{ r: 3, f: 5 }]);

  // ── Une communauté privée est fermée ──
  const shut = await create(ana, "Bureau des élèves", "private");
  check("personne n'y entre sans invitation", await refused(enter(bob, shut.id)));
  check("ni en se nommant modérateur", await refused(insert(bob, "community_members", { community_id: shut.id, user_id: bob, role: "moderator" })));
  check("ni en se nommant créateur", await refused(insert(bob, "community_members", { community_id: shut.id, user_id: bob, role: "owner" })));
  const secret = await publish(ana, shut.id, "Budget de mars");
  check("ses publications ne se lisent pas de l'extérieur", await sees(bob, secret), false);
  check("ni comme publications publiques", (await db.query("select public.post_is_public(p) as v from public.posts p where id = $1", [secret])).rows[0].v, false);
  await comment(ana, secret, "Entre nous");
  check("ni leurs commentaires", (await as(bob, "select id from public.comments where post_id = $1", [secret])).length, 0);
  check("on en voit la carte", (await one<{ name: string; asked: boolean }>(bob, "public.community_card($1)", [shut.slug])).name, "Bureau des élèves");
  await as(bob, "select public.request_community($1, 'Je suis délégué')", [shut.id]);
  check("la demande est notée", (await one<{ asked: boolean }>(bob, "public.community_card($1)", [shut.slug])).asked);
  check("l'équipe est prévenue", (await bell(ana)).includes("demande à entrer dans Bureau des élèves"));
  check("un visiteur n'y répond pas", await refused(as(bob, "select public.answer_community_request($1, $2, true)", [shut.id, bob])));
  await as(ana, "select public.answer_community_request($1, $2, true)", [shut.id, bob]);
  check("accepté, Bob lit", [await roleOf(shut.id, bob), await sees(bob, secret)], ["member", true]);
  check("une publication privée ne se republie pas ailleurs", await refused(publish(bob, null, "Copie", { reposted_post_id: secret })));
  check("un membre n'invite pas dans une communauté privée", await refused(as(bob, "select public.invite_to_community($1, $2)", [shut.id, chloe])));
  await as(ana, "select public.invite_to_community($1, $2)", [shut.id, chloe]);
  check("Chloé est invitée", (await one<{ invited: boolean }>(chloe, "public.community_card($1)", [shut.slug])).invited);
  await enter(chloe, shut.id);
  check("et entre d'elle-même", await roleOf(shut.id, chloe), "member");
  check("l'invitation est consommée", (await db.query("select 1 from public.community_invites where community_id = $1", [shut.id])).rowCount, 0);

  // ── L'équipe ──
  for (const who of [bob, chloe, dan]) await enter(who, open.id);
  const setRole = (who: string, target: string, role: string) => as(who, "update public.community_members set role = $3 where community_id = $1 and user_id = $2", [open.id, target, role]);
  check("un membre ne se nomme pas", await refused(setRole(bob, bob, "moderator")));
  await setRole(ana, bob, "moderator");
  check("la créatrice nomme", await roleOf(open.id, bob), "moderator");
  check("un modérateur ne destitue pas la créatrice", await refused(setRole(bob, ana, "member")));
  check("ni ne la sort", await refused(as(bob, "delete from public.community_members where community_id = $1 and user_id = $2", [open.id, ana])));
  check("ni ne l'exclut", await refused(as(bob, "select public.ban_community_member($1, $2)", [open.id, ana])));
  check("ni ne nomme un autre modérateur", await refused(setRole(bob, chloe, "moderator")));
  check("la créatrice ne part pas sans passer la main", await why(as(ana, "delete from public.community_members where community_id = $1 and user_id = $2", [open.id, ana])), "donne d'abord la communauté à quelqu'un");

  // ── Étiquettes ──
  const flairs = (await db.query<{ id: string; name: string; kind: string }>("select id, name, kind from public.community_flairs where community_id = $1 order by kind desc, position", [open.id])).rows;
  const flair = (name: string) => flairs.find((row) => row.name === name)!.id;
  check("l'étiquette demandée est exigée", await why(publish(dan, open.id, "Sans étiquette")), "choisis une étiquette");
  check("celle d'un membre ne va pas sur une publication", await why(publish(dan, open.id, "Mauvaise", { flair_id: flair("Débutant") })), "choisis une étiquette");
  const asked = await publish(dan, open.id, "Pourquoi le compilateur refuse", { flair_id: flair("Question"), state: "retire", locked: true });
  check("l'état ne se choisit pas", [(await post(asked)).state, (await post(asked)).locked], ["", false]);
  await as(ana, "insert into public.community_flairs (community_id, kind, name, staff_only) values ($1, 'post', 'Annonce', true)", [open.id]);
  const reserved = (await db.query<{ id: string }>("select id from public.community_flairs where community_id = $1 and name = 'Annonce'", [open.id])).rows[0].id;
  check("une étiquette d'équipe est gardée", await refused(publish(dan, open.id, "Fausse annonce", { flair_id: reserved })));
  check("un membre n'en crée pas", await refused(as(dan, "insert into public.community_flairs (community_id, kind, name) values ($1, 'post', 'Moi')", [open.id])));
  await as(dan, "update public.community_members set flair_id = $3 where community_id = $1 and user_id = $2", [open.id, dan, flair("Débutant")]);
  check("chacun choisit la sienne", (await db.query("select flair_id from public.community_members where community_id = $1 and user_id = $2", [open.id, dan])).rows[0].flair_id, flair("Débutant"));

  // ── Commentaires : votes, correction, épingle, réponse retenue ──
  const answer = await comment(chloe, asked, "Il manque un emprunt", { score: 99, pinned: true });
  const other = await comment(bob, asked, "Lis la doc");
  const vote = (who: string, id: string, value: number) => as(who, "insert into public.comment_votes (comment_id, user_id, vote) values ($1, $2, $3) on conflict (comment_id, user_id) do update set vote = excluded.vote", [id, who, value]);
  await vote(dan, answer, 1); await vote(ana, answer, 1); await vote(ana, other, 1); await vote(ana, other, -1);
  const scores = async () => (await db.query<{ score: number }>("select score from public.comments where id = any($1) order by score desc", [[answer, other]])).rows.map((row) => row.score);
  check("les votes se comptent dans les deux sens", await scores(), [2, -1]);
  await as(ana, "delete from public.comment_votes where comment_id = $1 and user_id = $2", [other, ana]);
  check("et se retirent", await scores(), [2, 0]);
  check("on ne voit que ses votes", (await as(dan, "select user_id from public.comment_votes where comment_id = $1", [answer])).length, 1);
  check("voter pour un autre est refusé", await refused(insert(dan, "comment_votes", { comment_id: other, user_id: bob, vote: 1 })));
  await as(chloe, "update public.comments set text = 'Il manque un emprunt : &x', score = 50 where id = $1", [answer]);
  check("un commentaire se corrige, son score reste", (await db.query("select text, score, edited_at is not null as e, pinned from public.comments where id = $1", [answer])).rows, [{ text: "Il manque un emprunt : &x", score: 2, e: true, pinned: false }]);
  await as(dan, "update public.comments set text = 'volé' where id = $1", [answer]);
  check("celui d'un autre, non", (await db.query("select text from public.comments where id = $1", [answer])).rows[0].text, "Il manque un emprunt : &x");
  check("un passant ne retient pas la réponse", await refused(as(eve, "select public.keep_answer($1, $2)", [asked, answer])));
  await as(dan, "select public.keep_answer($1, $2)", [asked, answer]);
  check("l'auteur retient la réponse", (await post(asked)).answer_id, answer);
  check("et la personne l'apprend", (await bell(chloe)).includes("a retenu ta réponse"));
  await moderate(bob, "comment", other, "epingler"); await moderate(bob, "comment", answer, "epingler");
  check("un seul commentaire épinglé", (await db.query("select id from public.comments where post_id = $1 and pinned", [asked])).rows, [{ id: answer }]);

  // ── Fermer, retirer, remettre ──
  await moderate(bob, "post", asked, "fermer");
  check("fermée, on ne commente plus", await why(comment(dan, asked, "Encore")), "les commentaires sont fermés");
  check("l'équipe, si", await refused(comment(bob, asked, "Je ferme")), false);
  await moderate(bob, "post", asked, "rouvrir");
  check("rouverte, on commente", await refused(comment(dan, asked, "Merci")), false);
  check("un membre ne modère pas", await refused(moderate(dan, "post", asked, "retirer")));
  check("ni un modérateur d'ailleurs", await refused(moderate(bob, "post", secret, "retirer")));
  await as(chloe, "select public.report_to_community('post', $1, 'Une question par publication', 'Deux questions')", [asked]);
  await as(chloe, "select public.report_to_community('post', $1, 'Une question par publication')", [asked]);
  const queue = async (who: string) => one<{ waiting: { id: string }[]; reported: { id: string; count: number; why: { rule: string }[] }[]; requests: unknown[] } | null>(who, "public.community_queue($1)", [open.id]);
  check("le signalement arrive une fois", (await queue(bob))!.reported.map((row) => [row.id, row.count, row.why[0].rule]), [[asked, 1, "Une question par publication"]]);
  check("la file est à l'équipe", await queue(dan), null);
  check("un membre ne lit pas les signalements", (await as(dan, "select id from public.community_reports where community_id = $1", [open.id])).length, 0);
  await moderate(bob, "post", asked, "retirer", "Une question par publication");
  check("retirée, les autres ne la voient plus", [await sees(chloe, asked), await sees(dan, asked), await sees(bob, asked)], [false, true, true]);
  check("l'auteur sait pourquoi", (await bell(dan)).some((line) => line.includes("a retiré ta publication") && line.includes("Une question par publication")));
  check("le signalement est clos", (await queue(bob))!.reported.length, 0);
  check("elle n'est plus publique", (await db.query("select public.post_is_public(p) as v from public.posts p where id = $1", [asked])).rows[0].v, false);
  check("l'auteur ne la remet pas lui-même", [await why(as(dan, "update public.posts set state = '', text = 'Corrigée' where id = $1", [asked])), (await post(asked)).state], ["", "retire"]);
  await moderate(bob, "post", asked, "remettre");
  check("remise, tout le monde la revoit", await sees(chloe, asked));
  await moderate(bob, "comment", other, "retirer", "On répond sans se moquer");
  check("un commentaire retiré disparaît pour les autres", (await as(dan, "select id from public.comments where id = $1", [other])).length, 0);

  // ── Relecture avant parution ──
  await as(ana, "update public.communities set approval = 'nouveaux' where id = $1", [open.id]);
  await as(chloe, "update public.community_members set notify = true where community_id = $1 and user_id = $2", [open.id, chloe]);
  const first = await publish(dan, open.id, "Ma première boucle", { flair_id: flair("Question") });
  check("les premières publications attendent", [(await post(first)).state, await sees(chloe, first), await sees(dan, first)], ["attente", false, true]);
  check("l'équipe la trouve", (await queue(ana))!.waiting.map((row) => row.id), [first]);
  check("personne n'est prévenu trop tôt", (await bell(chloe)).some((line) => line.includes("Ma première boucle")), false);
  check("le compteur de l'équipe suit", (await one<{ id: string; waiting: number }[]>(ana, "public.my_communities()")).find((row) => row.id === open.id)!.waiting, 1);
  await moderate(ana, "post", first, "remettre");
  check("acceptée, elle paraît", await sees(chloe, first));
  check("et les abonnés l'apprennent", (await bell(chloe)).some((line) => line.includes("Ma première boucle")));
  const third = await publish(dan, open.id, "Un deuxième sujet", { flair_id: flair("Bug") });
  await moderate(ana, "post", third, "remettre");
  check("après trois publications acceptées, plus d'attente", (await post(await publish(dan, open.id, "Un troisième sujet", { flair_id: flair("Bug") }))).state, "");
  check("l'équipe n'attend pas", (await post(await publish(bob, open.id, "Bienvenue", { flair_id: flair("Ressource") }))).state, "");

  // ── Classements ──
  await db.query("update public.posts set likes = 40, created_at = now() - interval '40 days' where id = $1", [first]);
  await db.query("update public.posts set likes = 12 where id = $1", [third]);
  const feed = (who: string, ...args: unknown[]) => one<string[]>(who, "public.community_feed($1, $2, $3, $4, $5, $6, $7)", [args[0] ?? null, args[1] ?? "chaud", args[2] ?? null, args[3] ?? null, args[4] ?? null, args[5] ?? 0, args[6] ?? 20]);
  check("top : la plus aimée d'abord", (await feed(dan, open.id, "top"))[0], first);
  check("top de la semaine : pas les anciennes", (await feed(dan, open.id, "top", 7))[0], third);
  check("chaud : la récente passe devant l'ancienne", (await feed(dan, open.id))[0], third);
  check("nouveau : la dernière écrite", (await db.query("select title from public.posts where id = $1", [(await feed(dan, open.id, "nouveau"))[0]])).rows[0].title, "Bienvenue");
  check("par étiquette", (await feed(dan, open.id, "nouveau", null, flair("Ressource"))).length, 1);
  check("par mots", await feed(dan, open.id, "top", null, null, "BOUCLE"), [first]);
  check("par pages", [(await feed(dan, open.id, "nouveau", null, null, null, 0, 2)).length, (await feed(dan, open.id, "nouveau", null, null, null, 4, 2)).length], [2, 1]);
  check("le fil d'une communauté privée est vide dehors", await feed(eve, shut.id), []);
  check("mes communautés ensemble", (await feed(bob, null, "nouveau", null, null, null, 0, 50)).includes(secret));

  // ── Exclure ──
  await as(bob, "select public.ban_community_member($1, $2, 'Insultes', 7)", [open.id, dan]);
  check("exclu : sorti", await roleOf(open.id, dan), null);
  check("il ne revient pas", await refused(enter(dan, open.id)));
  check("il ne publie plus", await refused(publish(dan, open.id, "Encore moi", { flair_id: flair("Bug") })));
  check("il ne commente plus", await why(comment(dan, third, "Encore moi")), "tu es exclu de cette communauté");
  check("il sait pourquoi", (await one<{ ban: { reason: string } }>(dan, "public.community_card($1)", [open.slug])).ban.reason, "Insultes");
  await db.query("update public.community_bans set until = now() - interval '1 minute' where user_id = $1", [dan]);
  check("le délai passé, il revient", await refused(enter(dan, open.id)), false);
  await as(bob, "select public.unban_community_member($1, $2)", [open.id, dan]);

  // ── Épingles, règles, guides, journal, chiffres ──
  check("on n'épingle pas la publication d'ailleurs", await refused(insert(bob, "community_pinned_posts", { community_id: open.id, post_id: secret, pinned_by: bob })));
  check("celle d'ici, oui", await refused(insert(bob, "community_pinned_posts", { community_id: open.id, post_id: third, pinned_by: bob })), false);
  check("un modérateur ne gère pas les guides sans délégation", await refused(as(bob, "insert into public.community_pages (community_id, title, body) values ($1, 'Installer Rust', 'rustup')", [open.id])));
  await as(ana, "update public.community_members set can_manage_content = true where community_id = $1 and user_id = $2", [open.id, bob]);
  check("la délégation est visible dans mes communautés", (await one<{ can_manage_content: boolean }[]>(bob, "public.my_communities()")).find((row) => (row as unknown as { id: string }).id === open.id)?.can_manage_content, true);
  await as(bob, "insert into public.community_pages (community_id, title, body) values ($1, 'Installer Rust', 'rustup')", [open.id]);
  check("un responsable délégué peut gérer les guides", (await as<{ title: string }>(dan, "select title from public.community_pages where community_id = $1", [open.id])).map((row) => row.title), ["Installer Rust"]);
  check("un responsable délégué ne délègue pas ses droits", await refused(as(bob, "update public.community_members set can_manage_content = true where community_id = $1 and user_id = $2", [open.id, chloe])));
  await as(ana, "update public.community_members set can_manage_content = false where community_id = $1 and user_id = $2", [open.id, bob]);
  check("retirer la délégation retire le droit d'écrire", await refused(as(bob, "insert into public.community_pages (community_id, title) values ($1, 'Après révocation')", [open.id])));
  check("un membre ne l'écrit pas", await refused(as(dan, "insert into public.community_pages (community_id, title) values ($1, 'Faux')", [open.id])));
  for (let i = 0; i < 12; i++) await as(ana, "insert into public.community_rules (community_id, title, position) values ($1, $2, $3)", [open.id, `Règle ${i}`, 10 + i]);
  check("quinze règles au plus", await why(as(ana, "insert into public.community_rules (community_id, title) values ($1, 'De trop')", [open.id])), "15 au plus");
  const log = (await as<{ action: string }>(bob, "select action from public.community_log where community_id = $1", [open.id])).map((row) => row.action);
  check("le journal garde les gestes", ["role", "fermer", "retirer", "remettre", "exclu", "revient", "guide_plus", "reglages", "retirer_commentaire"].filter((action) => !log.includes(action)), []);
  check("les membres ne le lisent pas", (await as(dan, "select id from public.community_log where community_id = $1", [open.id])).length, 0);
  const stats = (await one<{ members: number; days: number[]; top: { prenom: string }[] }>(dan, "public.community_stats($1)", [open.id]));
  check("les chiffres", [stats.members, stats.days.length, stats.top.length > 0], [4, 30, true]);
  check("ceux d'une communauté privée restent dedans", await one(eve, "public.community_stats($1)", [shut.id]), null);

  // ── Un profil privé écrit aux membres ──
  await db.query("update public.users set is_private = true where id = $1", [chloe]);
  const shy = await publish(chloe, open.id, "Profil privé", { flair_id: flair("Bug") });
  check("les membres lisent un profil privé, pas les autres", [await sees(ana, shy), await sees(eve, shy)], [true, false]);
  await db.query("update public.users set is_private = false where id = $1", [chloe]);

  // ── Fermer une communauté privée ne publie rien ──
  const cellar = await create(ana, "Cave à idées", "private");
  const idea = await publish(ana, cellar.id, "Une idée à garder");
  await as(ana, "delete from public.communities where id = $1", [cellar.id]);
  check("fermée, ses publications restent à leur auteur", [await sees(ana, idea), await sees(eve, idea)], [true, false]);

  // ── Nouveautés et passage de main ──
  await as(chloe, "select public.see_community($1)", [open.id]);
  const fresh = async () => (await one<{ id: string; fresh: number }[]>(chloe, "public.my_communities()")).find((row) => row.id === open.id)!.fresh;
  check("tout est vu", await fresh(), 0);
  await publish(bob, open.id, "Du neuf", { flair_id: flair("Ressource") });
  check("puis une nouvelle publication", await fresh(), 1);
  check("un modérateur ne donne pas la communauté", await refused(as(bob, "select public.give_community($1, $2)", [open.id, bob])));
  await as(ana, "select public.give_community($1, $2)", [open.id, bob]);
  check("la main passe", [await roleOf(open.id, bob), await roleOf(open.id, ana)], ["owner", "moderator"]);
  await db.query("delete from auth.users where id = $1", [bob]);
  check("compte supprimé : le plus ancien modérateur hérite", [(await db.query("select created_by from public.communities where id = $1", [open.id])).rows[0]?.created_by, await roleOf(open.id, ana)], [ana, "owner"]);
}

main()
  .catch((error) => failures.push(`arrêt : ${(error as Error).stack ?? error}`))
  .finally(async () => {
    await db.query("delete from public.posts where community_id = any($1) or author_id = any($2)", [spaces, made]).catch(() => {});
    await db.query("delete from public.communities where id = any($1)", [spaces]).catch(() => {});
    await db.query("delete from auth.users where id = any($1)", [made]).catch(() => {});
    await db.end().catch(() => {});
    await closePostgresPool().catch(() => {});
    for (const line of failures) console.error(`  ✗ ${line}`);
    console.log(`Communautés : ${passed} réussis, ${failures.length} échecs`);
    process.exit(failures.length ? 1 : 0);
  });
