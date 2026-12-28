/**
 * « Quoi de neuf ? » sur une base locale migrée : ce qui arrive, à qui, et ce
 * qui ne doit jamais arriver.
 *
 *   DATABASE_URL=postgres://…@127.0.0.1:55432/devnet npx tsx scripts/test-news.ts
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { readNews as rawNews, readPoint } from "../lib/news/server";
import { convKey } from "../lib/conversations";
import { parseWatch, type NewsEvent } from "../lib/news/watched";
import { PACE, paceFor } from "../lib/news/watcher";
import { closePostgresPool, getPostgresPool } from "../platform/infrastructure/postgres/pool";

const url = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("Base locale requise (DATABASE_URL).");
  process.exit(1);
}

let passed = 0;
const failures: string[] = [];

/*
 * Une écriture en cours ailleurs sur le serveur peut faire redonner une ligne
 * déjà donnée : c'est voulu, et l'appareil l'écarte grâce à son numéro. Le
 * test lit donc comme l'appareil.
 */
const given = new Map<string, number>();
async function readNews(...args: Parameters<typeof rawNews>): ReturnType<typeof rawNews> {
  const news = await rawNews(...args);
  const fresh = news.e.flatMap(([i, kind, n, row, key]): NewsEvent[] => {
    if (n === 0) return [[i, kind, n, row, key]];
    const name = [args[0], args[1][i][0], JSON.stringify(row.id ?? key)].join("|");
    const before = given.get(name);
    if (before !== undefined && before >= n) return [];
    given.set(name, n);
    return [[i, before !== undefined && kind === "INSERT" ? "UPDATE" : kind, n, row, key]];
  });
  return { ...news, e: fresh };
}
const check = (name: string, ok: boolean, seen?: unknown) => {
  if (ok) passed += 1;
  else failures.push(`${name}${seen === undefined ? "" : ` → ${JSON.stringify(seen)}`}`);
};
const kinds = (events: NewsEvent[], i = 0) => events.filter((event) => event[0] === i).map((event) => event[1]).join(",");

// ── Sans base ──
check("un suivi inconnu est refusé", parseWatch("users", null) === null && parseWatch("notifications", "recipient_id=eq.x") === null);
check("une table suivie par une autre colonne est refusée", parseWatch("direct_messages", "author_id=eq.abc") === null);
check("les messages ne se suivent pas sans conversation", parseWatch("direct_messages", null) === null && parseWatch("group_messages", null) === null);
check("le constructeur n'est pas une table", parseWatch("constructor", null) === null && parseWatch("posts", "constructor=eq.a") === null);
check("un filtre piégé est refusé", parseWatch("posts", "community_id=eq.a' or 1=1") === null);
const pair = [randomUUID(), randomUUID()] as const;
check("le filtre d'une vraie conversation se lit", parseWatch("direct_messages", `conversation_id=eq.${convKey(...pair)}`)?.scope === convKey(...pair));
check("le filtre des conversations se lit", parseWatch("conversations", "participants=cs.{abc-1}")?.scope === "abc-1");
check("un point d'une autre base ne sert pas", readPoint("standby.12.1766900000000", "primary") === null);
check("un point venu du futur ne sert pas", readPoint(`primary.12.${Date.now() + 3_600_000}`, "primary") === null);
const calm = { visible: true, desktop: false, lined: false, talking: false, idleMs: 0 };
check("onglet caché : on se tait", paceFor({ ...calm, visible: false }) === null);
check("conversation ouverte : plus vif", paceFor({ ...calm, talking: true }) === PACE.talking);
check("personne ne touche à rien : on ralentit", paceFor({ ...calm, talking: true, idleMs: 90_000 }) === PACE.resting && paceFor({ ...calm, idleMs: 600_000 }) === PACE.away);
check("ligne ouverte : une demande par minute", paceFor({ ...calm, lined: true, talking: true }) === PACE.lined);

const db = new Client({ connectionString: url });
const made: string[] = [];
async function member(prenom: string): Promise<string> {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@essai.test`]);
  await db.query(
    "insert into public.users (id, prenom, pseudo, email) values ($1, $2, $3, $4) on conflict (id) do update set prenom = excluded.prenom, pseudo = excluded.pseudo",
    [id, prenom, `${prenom.toLowerCase()}${id.slice(0, 5)}`, `${id}@essai.test`],
  );
  made.push(id);
  return id;
}
const post = async (author: string, text: string, extra = "'public'") =>
  (await db.query(`insert into public.posts (author_id, author_name, text, visibility) values ($1, 'Essai', $2, ${extra}) returning id::text as id`, [author, text])).rows[0].id as string;

async function main() {
  await db.connect();
  const [ana, bob, eve] = [await member("Ana"), await member("Bob"), await member("Eve")];
  const [a, b] = [ana, bob].sort();
  const cid = convKey(a, b);
  await db.query("insert into public.conversations (id, participants) values ($1, $2)", [cid, [a, b]]);
  const dm = (author: string, text: string) =>
    db.query("insert into public.direct_messages (conversation_id, author_id, author_name, text) values ($1, $2, 'Essai', $3) returning id::text as id", [cid, author, text]);

  // ── Le fil ──
  let point = (await readNews(bob, [["posts", null, null]])).c;
  let news = await readNews(bob, [["posts", null, point]]);
  check("rien n'a bougé : rien ne revient", news.e.length === 0, news.e);
  const first = await post(ana, "Bonjour");
  news = await readNews(bob, [["posts", null, point]]);
  check("une publication arrive", kinds(news.e) === "INSERT" && news.e[0][3].id === first, news.e);
  check("les colonnes lourdes restent en base", !("search_vector" in news.e[0][3]) && !("liked_by" in news.e[0][3]));
  point = news.c;
  await db.query("update public.posts set likes = 3 where id = $1", [first]);
  await db.query("update public.posts set likes = 4 where id = $1", [first]);
  news = await readNews(bob, [["posts", null, point]]);
  check("deux gestes sur une ligne : une seule nouveauté", kinds(news.e) === "UPDATE" && news.e[0][3].likes === 4, news.e);
  point = news.c;
  await db.query("update public.posts set likes = 4 where id = $1", [first]);
  check("réécrire sans changer ne dit rien", (await readNews(bob, [["posts", null, point]])).e.length === 0);
  const secret = await post(ana, "Pour moi", "'prive'");
  news = await readNews(bob, [["posts", null, point]]);
  check("une publication privée n'arrive pas chez un autre", !news.e.some((event) => event[3].id === secret), news.e);
  news = await readNews(ana, [["posts", null, point]]);
  check("elle arrive chez son auteur", news.e.some((event) => event[3].id === secret));

  // ── Une écriture lente n'est jamais sautée ──
  point = news.c;
  const slow = new Client({ connectionString: url });
  await slow.connect();
  await slow.query("begin");
  const late = (await slow.query("insert into public.posts (author_id, author_name, text) values ($1, 'Essai', 'Lente') returning id::text as id", [ana])).rows[0].id as string;
  const quick = await post(ana, "Rapide");
  news = await readNews(bob, [["posts", null, point]]);
  check("la rapide arrive, la lente pas encore", news.e.some((event) => event[3].id === quick) && !news.e.some((event) => event[3].id === late));
  point = news.c;
  await slow.query("commit");
  await slow.end();
  news = await readNews(bob, [["posts", null, point]]);
  check("la lente arrive au tour suivant", news.e.some((event) => event[3].id === late), news.e);

  // ── Les messages ──
  const thread = `conversation_id=eq.${cid}`;
  point = (await readNews(bob, [["direct_messages", thread, null]])).c;
  await dm(ana, "Salut Bob");
  news = await readNews(bob, [["direct_messages", thread, point], ["conversations", `participants=cs.{${bob}}`, point]]);
  check("le message arrive à son destinataire", kinds(news.e) === "INSERT" && news.e.find((event) => event[0] === 0)?.[3].text === "Salut Bob", news.e);
  news = await readNews(eve, [["direct_messages", thread, point], ["conversations", `participants=cs.{${bob}}`, point]]);
  check("une curieuse n'apprend rien", news.e.length === 0, news.e);
  const { rows: [gone] } = await dm(ana, "Oups");
  point = (await readNews(bob, [])).c;
  await db.query("delete from public.direct_messages where id = $1", [gone.id]);
  check("elle n'apprend pas non plus un effacement", (await readNews(eve, [["direct_messages", thread, point]])).e.length === 0);
  news = await readNews(bob, [["direct_messages", thread, point]]);
  check("le destinataire apprend l'effacement", kinds(news.e) === "DELETE" && news.e[0][4].id === gone.id, news.e);

  // Une écriture qui traîne ailleurs retient le point : l'arrivée, déjà
  // montrée, et l'effacement tombent alors dans la même lecture.
  const dragging = new Client({ connectionString: url });
  await dragging.connect();
  await dragging.query("begin");
  await dragging.query("select pg_current_xact_id()");
  const { rows: [brief] } = await dm(ana, "Vite effacé");
  point = (await readNews(bob, [["direct_messages", thread, point]])).c;
  await db.query("delete from public.direct_messages where id = $1", [brief.id]);
  news = await readNews(bob, [["direct_messages", thread, point]]);
  check("l'effacement passe même si l'arrivée est relue", news.e.some((event) => event[1] === "DELETE" && event[4].id === brief.id), news.e);
  await dragging.query("rollback");
  await dragging.end();
  news = await readNews(bob, [["direct_messages", thread, null]]);
  check("à l'ouverture, les derniers messages sont redonnés", news.e.some((event) => event[3].text === "Salut Bob"), news.e);

  // ── Une longue absence ──
  const old = Date.now() - 30 * 3_600_000;
  news = await readNews(bob, [["posts", null, `primary.1.${old}`]]);
  check("après une longue absence, les lignes récentes reviennent", [first, quick, late].every((id) => news.e.some((event) => event[1] === "INSERT" && event[3].id === id)), news.e.length);
  check("sans montrer la publication privée", !news.e.some((event) => event[3].id === secret));

  // ── La cloche et l'appel ──
  await db.query("update public.notifications set read_at = now() where recipient_id = $1", [bob]);
  const before = (await readNews(bob, [])).bell;
  await dm(ana, "Encore moi");
  const after = (await readNews(bob, [])).bell;
  check("la cloche change avec un message", before !== after, { before, after });
  check("personne n'appelle", (await readNews(bob, [])).ring === null);
  const { rows: [call] } = await db.query("insert into public.calls (scope, context_id, kind, created_by, status) values ('direct', $1, 'audio', $2, 'ringing') returning id::text as id", [cid, ana]);
  await db.query("insert into public.call_participants (call_id, user_id, state) values ($1, $2, 'joined'), ($1, $3, 'invited')", [call.id, ana, bob]);
  check("l'appel sonne chez l'invité", (await readNews(bob, [])).ring === call.id);
  check("il ne sonne pas chez l'appelant", (await readNews(ana, [])).ring === null);

  // ── Le journal lui-même ──
  await db.query("begin");
  await db.query("set local role authenticated");
  const peek = await db.query("select 1 from public.change_log").then(() => "lu", () => "refusé");
  await db.query("rollback");
  check("un membre ne lit pas le journal", peek === "refusé", peek);
  const { rows: columns } = await db.query("select string_agg(column_name, ',' order by ordinal_position) as all from information_schema.columns where table_name = 'change_log'");
  check("le journal ne garde aucun contenu", columns[0].all === "id,xid,tbl,op,row_key,scopes,told,at", columns);
  await db.query("update public.change_log set at = now() - interval '25 hours' where tbl = 'posts'");
  await getPostgresPool().query("select public.purge_change_log()");
  check("la purge efface les vieilles notes", (await db.query("select 1 from public.change_log where tbl = 'posts'")).rowCount === 0);
}

main()
  .catch((error) => failures.push(`arrêt : ${error instanceof Error ? error.stack : String(error)}`))
  .finally(async () => {
    await db.query("delete from public.calls where created_by = any($1)", [made]).catch(() => undefined);
    await db.query("delete from public.posts where author_id = any($1)", [made]).catch(() => undefined);
    await db.query("delete from auth.users where id = any($1)", [made]).catch(() => undefined);
    await db.end().catch(() => undefined);
    await closePostgresPool().catch(() => undefined);
    console.log(`Quoi de neuf : ${passed} réussis, ${failures.length} en échec`);
    for (const failure of failures) console.error(`  ✗ ${failure}`);
    process.exit(failures.length > 0 ? 1 : 0);
  });
