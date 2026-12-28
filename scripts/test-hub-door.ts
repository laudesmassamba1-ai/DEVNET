/**
 * Porte de KICHUB HQ sur une base locale migrée : qui entre, ce qui est refusé,
 * et au nom de qui le journal est signé.
 *
 *   DATABASE_URL=postgres://…@127.0.0.1:55432/devnet npm run test:hub-door
 */
import { randomBytes, randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { Client } from "pg";
import { API_SCOPES } from "../lib/api/scopes";
import { hashApiToken } from "../lib/api/token-auth";
import { hubActor } from "../lib/hub/actor";
import { openDoor, ROUTES } from "../lib/hub/door";
import { LISTED, SOURCES } from "../lib/moderation/browse";
import { closePostgresPool, getPostgresPool } from "../platform/infrastructure/postgres/pool";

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
const TOKEN = `devnet_pat_${randomBytes(24).toString("base64url")}`;
type Ask = { method?: string; token?: string | null; member?: string | null; body?: unknown; ip?: string };

async function ask(path: string, { method = "GET", token = TOKEN, member = null, body, ip = "10.0.0.1" }: Ask = {}) {
  const [name, query] = path.split("?");
  const headers = new Headers({ "x-forwarded-for": ip, cookie: "devnet_session=faux" });
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (member) headers.set("x-kichub-membre", member);
  const response = await openDoor(
    new Request(`http://localhost/api/v1/hub/admin/${name}${query ? `?${query}` : ""}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    name.split("/"),
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- 29 routes, autant de formes de réponse
  const json = (await response.json().catch(() => null)) as Record<string, any> | null;
  return { status: response.status, json, code: json?.error?.code as string | undefined, cache: response.headers.get("cache-control") };
}

async function person(name: string): Promise<{ id: string; email: string }> {
  const id = randomUUID();
  const email = `${name}-${id.slice(0, 8)}@essai.test`;
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  await db.query("update public.users set prenom = $2, pseudo = $3, email = $4 where id = $1", [id, name, `${name}${id.slice(0, 6)}`, email]);
  return { id, email };
}

async function main() {
  await db.connect();
  const [chef, second, modo, simple] = [await person("chef"), await person("second"), await person("modo"), await person("simple")];
  await db.query("update public.users set is_admin = true where id = any($1)", [[chef.id, second.id]]);
  await db.query("insert into public.moderation_roles (user_id, role) values ($1, 'moderator')", [modo.id]);

  // Le jeton.
  const all = API_SCOPES.map((scope) => scope.id);
  const issue = async (token: string, owner: string, scopes: string[]) => db.query("insert into public.api_tokens (user_id, name, prefix, token_hash, scopes) values ($1, 'essai', left($2, 16), $3, $4)", [owner, token, hashApiToken(token), scopes]);
  check("jeton jamais créé", (await ask("moi", { member: chef.email, ip: "10.0.0.4" })).code, "hub_token_refused");
  await issue(TOKEN, chef.id, all);
  await issue(`${TOKEN}-partiel`, chef.id, all.filter((scope) => scope !== "accounts:delete"));
  check("un accès manque au jeton", (await ask("moi", { token: `${TOKEN}-partiel`, member: chef.email })).code, "hub_token_partial");
  await issue(`${TOKEN}-simple`, simple.id, all);
  check("jeton d'un compte qui n'administre pas", (await ask("moi", { token: `${TOKEN}-simple`, member: chef.email })).code, "hub_token_refused");
  await issue(`${TOKEN}-perdu`, chef.id, all);
  check("jeton entier accepté", (await ask("moi", { token: `${TOKEN}-perdu`, member: chef.email })).status, 200);
  await db.query("update public.api_tokens set revoked_at = now() where token_hash = $1", [hashApiToken(`${TOKEN}-perdu`)]);
  check("jeton révoqué : la porte se ferme", (await ask("moi", { token: `${TOKEN}-perdu`, member: chef.email, ip: "10.0.0.4" })).code, "hub_token_refused");
  check("sans jeton", (await ask("moi", { token: null, member: chef.email, ip: "10.0.0.2" })).status, 401);
  check("mauvais jeton", (await ask("moi", { token: `${TOKEN}x`, member: chef.email, ip: "10.0.0.2" })).status, 401);
  const tries: number[] = [];
  for (let i = 0; i < 12; i++) tries.push((await ask("moi", { token: "faux", member: chef.email, ip: "10.0.0.3" })).status);
  check("les essais répétés sont bloqués", tries.at(-1), 429);
  check("le bon jeton passe toujours, même depuis cette adresse", (await ask("moi", { member: chef.email, ip: "10.0.0.3" })).status, 200);

  // Le membre.
  check("sans membre", (await ask("moi")).code, "member_missing");
  check("adresse inconnue", (await ask("moi", { member: "personne@essai.test" })).code, "member_not_admin");
  check("membre ordinaire", (await ask("moi", { member: simple.email })).code, "member_not_admin");
  check("membre ordinaire, analyses", (await ask("analytics", { member: simple.email })).status, 403);
  check("administrateur", (await ask("moi", { member: chef.email.toUpperCase() })).json?.is_admin, true);
  const helper = await ask("moi", { member: modo.email });
  check("modérateur reconnu, sans être administrateur", [helper.json?.is_admin, helper.json?.role], [false, "moderator"]);
  for (const path of ["accounts", "analytics", "audit", "security", "settings", "team"]) check(`modérateur refusé : ${path}`, (await ask(path, { member: modo.email })).status, 403);
  check("modérateur accepté : modération", (await ask("moderation", { member: modo.email })).status, 200);

  // Les connexions des autres sont comptées : la base les cache à tout membre.
  await db.query("insert into public.sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day'), ($3, $4, now() + interval '1 day')", [chef.id, randomUUID(), simple.id, randomUUID()]);
  const totals = (await ask("analytics", { member: chef.email })).json?.totals;
  const real = (await db.query("select count(*) filter (where expires_at > now())::int as open, count(distinct user_id) filter (where created_at > now() - interval '7 days')::int as week from public.sessions")).rows[0];
  check("analyses : toutes les connexions comptées", [totals?.sessions_active, totals?.users_7d], [real.open, real.week]);
  check("équipe : connexions de chaque administrateur", (await ask("team", { member: second.email })).json?.admins?.find((one: { id: string }) => one.id === chef.id)?.active_sessions, 1);

  // Toutes les lectures, au nom d'un administrateur.
  const reads = await Promise.all(Object.keys(ROUTES).filter((route) => !route.includes(":")).map(async (route) => {
    const handlers = await ROUTES[route]();
    return handlers.GET || route === "accounts" ? [route, await ask(route, { member: chef.email })] as const : null;
  }));
  for (const read of reads) if (read) check(`lecture : ${read[0]}`, [read[1].status, read[1].cache?.includes("no-store")], [200, true]);
  check("annuaire", (await ask(`accounts?q=${encodeURIComponent("simple")}`, { member: chef.email })).json?.accounts?.some((one: { id: string }) => one.id === simple.id));

  // Ce qui n'existe pas.
  check("route inconnue", (await ask("rest", { member: chef.email })).status, 404);
  check("remontée de dossier", (await ask("..", { member: chef.email })).status, 404);
  check("propriété héritée", (await ask("constructor", { member: chef.email })).status, 404);
  check("action absente", (await ask("audit", { method: "DELETE", member: chef.email, body: {} })).status, 405);
  check("demande trop grande", (await ask("announcements", { method: "POST", member: chef.email, body: { title: "x".repeat(70_000) } })).status, 413);

  // Les gestes sont signés, même à deux en même temps.
  const role = (who: { email: string }, target: string, grant: boolean) => ask("team", { method: "POST", member: who.email, body: { userId: target, id: target, grant, isAdmin: grant, action: grant ? "grant" : "revoke" } });
  const given = await role(chef, simple.id, true);
  check("nommer un administrateur", given.status, 200);
  const signed = await db.query("select actor_id::text as actor, details->>'via' as via from public.admin_audit_log where target_id = $1 and details->>'via' is not null order by created_at desc limit 1", [simple.id]);
  check("journal signé du membre, avec le hub", signed.rows[0], { actor: chef.id, via: "kichub-hq" });

  // Le pseudo d'un compte créé par l'administration ou par GitHub.
  const named = async (pseudo: string, email: string) => {
    const id = randomUUID();
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, email, JSON.stringify({ prenom: "Essai", pseudo })]);
    return (await db.query("select pseudo from public.users where id = $1", [id])).rows[0].pseudo as string;
  };
  const tag = randomUUID().slice(0, 6);
  check("pseudo : majuscule gardée", await named(`Nadia${tag}`, `n${tag}@essai.test`), `nadia${tag}`);
  check("pseudo : accents retirés, lettres gardées", await named(`GRÂCE_Élodie${tag}`, `g${tag}@essai.test`), `grace_elodie${tag}`);
  check("pseudo : autre alphabet, l'adresse sert", await named("李", `l${tag}@essai.test`), `l${tag}`);

  // Le journal s'enchaîne : lignes d'une même transaction, puis écritures simultanées.
  const write = (n: number) => `insert into public.admin_audit_log (actor_id, action, target_type, target_id) select '${chef.id}', 'essai.ordre.${tag}', 'essai', g::text from generate_series(1, ${n}) g`;
  await db.query(write(12));
  await Promise.all(Array.from({ length: 6 }, () => getPostgresPool().query(write(2))));
  const chain = (await db.query(`with l as (select action, prev_hash, lag(hash) over (order by created_at, id) as before from public.admin_audit_log where hash is not null)
    select count(*)::int as rows, count(*) filter (where prev_hash is distinct from before)::int as broken from l where action = $1`, [`essai.ordre.${tag}`])).rows[0];
  check("journal enchaîné, même à plusieurs", chain, { rows: 24, broken: 0 });
  const both = await Promise.all(Array.from({ length: 12 }, (_, i) => ask("moi", { member: (i % 2 ? chef : second).email })));
  check("deux membres ne se mélangent pas", both.every((one, i) => String(one.json?.pseudo).startsWith(i % 2 ? "chef" : "second")));
  check("personne ne reste au nom du hub", hubActor(), null);

  await moderation(chef, second, modo, simple);

  // Une route d'administration ajoutée sans être ouverte au hub doit se voir ici.
  const known = readdirSync("app/api/admin", { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("route.ts")).map((file) => file.replace(/\/route\.ts$/, "").replace("[id]", ":id")).sort();
  check("toutes les routes d'administration sont ouvertes au hub", Object.keys(ROUTES).sort(), known);
}

type Person = { id: string; email: string };
const one = async (sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0];

/** Lire, retirer, nommer, vérifier : la modération telle que le hub la pilote. */
async function moderation(chef: Person, second: Person, modo: Person, simple: Person) {
  await db.query("update public.users set is_admin = false where id = $1", [simple.id]);
  const mark = randomUUID().slice(0, 8);
  const post = async (visibility: string, community: string | null = null) => (await one("insert into public.posts (author_id, author_pseudo, author_name, text, visibility, community_id) values ($1, 'p', 'P', $2, $3, $4) returning id", [simple.id, `annonce ${mark} ${visibility}`, visibility, community])).id as string;
  const [open, closed] = [await post("public"), await post("prive")];
  const list = async (type: string, q = mark) => ((await ask(`content?type=${type}&q=${encodeURIComponent(q)}`, { member: modo.email })).json?.items ?? []) as { id: string; author_pseudo: string }[];
  const read = (type: string, id: string, who = modo) => ask(`content?type=${type}&id=${id}`, { member: who.email });

  check("la liste montre ce qui est public, pas ce qui est privé", (await list("post")).map((item) => item.id), [open]);
  for (const type of LISTED) check(`liste : ${type}`, (await ask(`content?type=${type}`, { member: modo.email })).status, 200);
  for (const type of Object.keys(SOURCES)) check(`détail, contenu absent : ${type}`, (await read(type, `${type === "sticker" ? "custom-" : ""}${randomUUID()}`)).status, 404);
  check("recherche par pseudo", (await list("post", `@${(await list("post"))[0].author_pseudo}`)).some((item) => item.id === open));
  check("les messages ne se listent jamais", [(await ask("content?type=direct_message", { member: chef.email })).status, (await ask("content?type=group_message", { member: chef.email })).status], [400, 400]);
  check("type inventé", (await ask("content?type=constructor", { member: chef.email })).status, 400);
  check("publication privée jamais signalée : fermée, même à un administrateur", (await read("post", closed, chef)).status, 403);
  const report = (await one("insert into public.reports (reporter_id, post_id, reason) values ($1, $2, 'scam') returning id", [second.id, closed])).id;
  const opened = await read("post", closed);
  check("signalée : lisible en entier", [opened.status, opened.json?.content?.text, opened.json?.content?.reports], [200, `annonce ${mark} prive`, 1]);
  check("le signalement donne le compte visé", ((await ask("reports", { member: chef.email })).json?.reports as { id: string; target_user_id: string }[]).find((r) => r.id === report)?.target_user_id, simple.id);

  const talk = (await one("insert into public.conversations (id, participants) values ($1, $2) returning id", [`c-${mark}`, [second.id, simple.id]])).id;
  const message = (await one("insert into public.direct_messages (conversation_id, author_id, text) values ($1, $2, 'secret entre nous') returning id", [talk, simple.id])).id;
  check("message privé jamais signalé : fermé", (await read("direct_message", message, chef)).status, 403);
  await db.query("insert into public.reports (reporter_id, direct_message_id, reason) values ($1, $2, 'harassment')", [second.id, message]);
  check("message privé signalé : lisible", (await read("direct_message", message)).json?.content?.text, "secret entre nous");

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await db.query("insert into public.media_files (path, owner_id, mime, kind, bytes, byte_size, phash) values ($1, $2, 'image/png', 'image', $3, $4, '00ff00ff00ff00ff')", [`${mark}.png`, simple.id, png, png.length]);
  await db.query("update public.posts set media_url = $2, media_type = 'image' where id = $1", [open, `/api/media/${mark}.png`]);
  const seen = (await read("post", open)).json?.content;
  check("image jointe et son empreinte", [seen?.image, seen?.phash], [`data:image/png;base64,${png.toString("base64")}`, "00ff00ff00ff00ff"]);

  check("un message se lit sans dire de quel genre il est", (await read("message", message)).json?.content?.type, "direct_message");
  check("média lu par son chemin", (await read("media", `${mark}.png`)).json?.content?.phash, "00ff00ff00ff00ff");
  check("chemin de média douteux", (await read("media", encodeURIComponent("../secret"))).status, 400);

  // Un dossier qu'on prend en charge reste dans la file.
  const file = (await one("insert into public.moderation_cases (target_type, target_id, content_author_id, status, summary) values ('post', $1, $2, 'open', 'essai') returning id", [open, simple.id])).id;
  const queue = async () => ((await ask("cases?status=active", { member: modo.email })).json?.cases as { id: string; status: string }[]).find((item) => item.id === file)?.status;
  check("dossier dans la file, avant et après prise en charge", [await queue(), (await ask(`cases/${file}`, { method: "PATCH", member: modo.email, body: { action: "assign", assigneeId: "me" } })).status, await queue()], ["open", 200, "triaged"]);
  check("note au dossier", [(await ask(`cases/${file}`, { method: "PATCH", member: modo.email, body: { action: "note", note: "vu avec le membre" } })).status, (await ask(`cases/${file}`, { member: modo.email })).json?.case?.internal_note], [200, "vu avec le membre"]);

  // Retirer sans effacer.
  const change = (method: string, targetType: string, targetId: string, who = chef) => ask("content", { method, member: who.email, body: { targetType, targetId, reason: "essai" } });
  const live = (await one("insert into public.lives (host_id, title, state) values ($1, $2, 'en_direct') returning id", [simple.id, `direct ${mark}`])).id;
  check("un modérateur n'efface pas à la place de l'administration", [(await change("PATCH", "live", live, modo)).status, (await change("DELETE", "post", open, modo)).status], [403, 403]);
  check("direct lu", [(await read("live", live)).json?.content?.state, (await list("live")).length], ["en_direct", 1]);
  check("direct arrêté", [(await change("PATCH", "live", live)).status, (await one("select state from public.lives where id = $1", [live])).state], [200, "termine"]);
  check("déjà arrêté : dit clairement", (await change("PATCH", "live", live)).status, 404);
  const room = (await one("insert into public.groups (name, created_by, visibility) values ($1, $2, 'public') returning id", [`salon ${mark}`, simple.id])).id;
  const project = (await one("insert into public.projects (name, slug, created_by, group_id, visibility) values ($1, $1, $2, $3, 'public') returning id", [`projet-${mark}`, simple.id, room])).id;
  check("projet trouvé puis dépublié", [(await list("project")).length, (await change("PATCH", "project", project)).status, (await list("project")).length], [1, 200, 0]);
  await db.query("update public.users set bio = 'texte à retirer', links = '[{\"url\":\"https://x.test\"}]' where id = $1", [simple.id]);
  check("profil vidé", [(await change("PATCH", "profile", simple.id)).status, await one("select bio, avatar_url, links from public.users where id = $1", [simple.id])], [200, { bio: "", avatar_url: "", links: [] }]);

  const sticker = (await one("insert into public.stickers (id, name, kind, glyph, owner_id, visibility) values ($1, $2, 'texte', 'ok', $3, 'public') returning id", [`custom-${randomUUID()}`, `sticker ${mark}`, simple.id])).id;
  check("sticker listé, lu, puis retiré", [(await list("sticker")).length, (await read("sticker", sticker)).status, (await change("PATCH", "sticker", sticker)).status, (await one("select status from public.stickers where id = $1", [sticker])).status], [1, 200, 200, "retire"]);

  // Effacer, sans emporter ce qui n'est pas en cause.
  check("salon supprimé", (await change("DELETE", "group", room)).status, 200);
  check("le projet du salon reste à son créateur", await one("select group_id, visibility from public.projects where id = $1", [project]), { group_id: null, visibility: "group" });
  const hall = (await one("insert into public.communities (slug, name, created_by, visibility) values ($1, $1, $2, 'restricted') returning id", [`cercle-${mark}`, simple.id])).id;
  const inside = await post("public", hall);
  check("communauté supprimée", (await change("DELETE", "community", hall)).status, 200);
  check("ses publications ne deviennent pas publiques", (await one("select visibility from public.posts where id = $1", [inside])).visibility, "prive");
  for (const [type, sql] of [["event", "insert into public.events (host_id, title, kind, starts_at, ends_at) values ($1, $2, 'atelier', now() + interval '1 day', now() + interval '25 hours') returning id"], ["job_offer", "insert into public.job_offers (author_id, title, kind, company, description, apply_url, place) values ($1, $2, 'stage', 'Essai', 'Trois mois à Brazzaville, dans une petite équipe.', 'https://exemple.test/offre', 'Brazzaville') returning id"]] as const) {
    const id = (await one(sql, [simple.id, `${type} ${mark}`]))?.id;
    check(`supprimer : ${type}`, [(await change("DELETE", type, id)).status, (await read(type, id)).status], [200, 404]);
  }
  check("publication supprimée", [(await change("DELETE", "post", open)).status, (await read("post", open)).status], [200, 404]);
  check("type inconnu à la suppression", (await change("DELETE", "users", simple.id)).status, 400);
  check("le journal dit qui a retiré", (await one("select actor_id::text as actor, target_type from public.admin_audit_log where action = 'moderation.withdraw' and target_id = $1", [project])), { actor: chef.id, target_type: "project" });

  // Rôles de modération.
  const name = (role: unknown, who = chef) => ask("team", { method: "POST", member: who.email, body: { action: "moderation", userId: simple.id, role } });
  check("nommer un modérateur", (await name("moderator")).json?.moderators?.find((m: { id: string }) => m.id === simple.id)?.role, "moderator");
  check("il entre aussitôt par le hub", (await ask("moi", { member: simple.email })).json?.role, "moderator");
  check("il ne nomme personne", (await name("lead_moderator", simple)).status, 403);
  check("pas d'administrateur par ce chemin", [(await name("owner")).status, (await name("admin")).status, (await name(undefined)).status], [400, 400, 400]);
  check("rôle retiré : il n'entre plus", [(await name(null)).status, (await ask("moi", { member: simple.email })).status], [200, 403]);

  // Badge vérifié.
  const badge = (decision: string, who = chef) => ask("verification", { method: "POST", member: who.email, body: { userId: simple.id, decision } });
  const status = async () => one("select verified, verification_status as s from public.users where id = $1", [simple.id]);
  await db.query("update public.users set verification_status = 'attente', verification_note = 'mon école' where id = $1", [simple.id]);
  check("demande de badge listée", ((await ask("verification", { member: chef.email })).json?.requests as { id: string; note: string }[]).find((r) => r.id === simple.id)?.note, "mon école");
  check("un modérateur ne décide pas du badge", (await badge("accept", modo)).status, 403);
  check("badge accordé", [(await badge("accept")).status, await status()], [200, { verified: true, s: "acceptee" }]);
  check("refuser ensuite ne le retire pas", [(await badge("refuse")).status, await status()], [200, { verified: true, s: "refusee" }]);
  check("badge retiré", [(await badge("revoke")).status, await status()], [200, { verified: false, s: "none" }]);
  check("décision inventée", (await badge("constructor")).status, 400);

  // Un compte qui a écrit et créé un salon se supprime ; le salon reste à ses membres.
  const place = (await one("insert into public.groups (name, created_by) values ($1, $2) returning id", [`reste ${mark}`, simple.id])).id;
  const canal = (await one("insert into public.channels (group_id, slug, name, created_by) values ($1, 'general', 'général', $2) returning id", [place, simple.id])).id;
  await db.query("insert into public.group_messages (group_id, channel_id, author_id, text) values ($1, $2, $3, 'au revoir')", [place, canal, simple.id]);
  const { pseudo } = await one("select pseudo from public.users where id = $1", [simple.id]);
  check("suppression sans le bon pseudo", (await ask(`accounts/${simple.id}`, { method: "DELETE", member: chef.email, body: { confirmPseudo: "autre" } })).status, 400);
  check("compte supprimé avec ses messages", [(await ask(`accounts/${simple.id}`, { method: "DELETE", member: chef.email, body: { confirmPseudo: pseudo } })).status, (await one("select count(*)::int as n from public.users where id = $1", [simple.id])).n, (await one("select count(*)::int as n from public.direct_messages where id = $1", [message])).n], [200, 0, 0]);
  check("son salon reste, sans créateur", await one("select created_by from public.groups where id = $1", [place]), { created_by: null });

  // Deux comptes effacés qui suivaient la même personne : une seule notification anonyme reste.
  const [suivi, un, deux] = [await person("suivi"), await person("un"), await person("deux")];
  for (const fan of [un, deux]) {
    await db.query("insert into public.follows (follower_id, followee_id) values ($1, $2)", [fan.id, suivi.id]);
    const name = (await one("select pseudo from public.users where id = $1", [fan.id])).pseudo;
    check("un abonné se supprime", (await ask(`accounts/${fan.id}`, { method: "DELETE", member: chef.email, body: { confirmPseudo: name } })).status, 200);
  }
  check("notification gardée, sans auteur", await one("select count(*)::int as n, count(actor_id)::int as auteurs from public.notifications where recipient_id = $1 and kind = 'follow'", [suivi.id]), { n: 1, auteurs: 0 });
}

main()
  .catch((error) => failures.push(String(error?.stack ?? error)))
  .finally(async () => {
    await db.end();
    await closePostgresPool();
    console.log(`${passed} vérification(s) réussie(s), ${failures.length} échec(s).`);
    for (const failure of failures) console.error(`  ✗ ${failure}`);
    process.exit(failures.length ? 1 : 0);
  });
