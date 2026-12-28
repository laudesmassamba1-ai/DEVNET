/**
 * Qui peut ouvrir l'image d'une publication, sur une base locale migrée.
 *
 *   DATABASE_URL=postgres://…@127.0.0.1:55432/devnet npm run test:media-reach
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { closePostgresPool } from "../platform/infrastructure/postgres/pool";
import { withAnon, withUser, type UserQuery } from "../platform/infrastructure/postgres/with-user";
import { parseEndpoint } from "./db/guard";
import { isLocalHost, loadEnvFiles, resolveDatabaseUrl } from "./db/lib";

const who = { author: randomUUID(), hidden: randomUUID(), follower: randomUUID(), stranger: randomUUID() };
let passed = 0;
const failures: string[] = [];
function check(name: string, got: unknown, wanted: unknown): void {
  if (JSON.stringify(got) === JSON.stringify(wanted)) passed += 1;
  else failures.push(`${name} → ${JSON.stringify(got)}, attendu ${JSON.stringify(wanted)}`);
}

async function main(): Promise<void> {
  loadEnvFiles();
  const url = resolveDatabaseUrl();
  if (!url || !isLocalHost(parseEndpoint(url).host)) throw new Error("base locale exigée");
  process.env.DATABASE_URL = url;
  const db = new Client({ connectionString: url });
  await db.connect();
  const files: string[] = [];

  async function file(owner: string): Promise<string> {
    const path = `portee-${randomUUID()}.webp`;
    files.push(path);
    await db.query("insert into public.media_files (path, owner_id, mime, kind, bytes, byte_size, url) values ($1, $2, 'image/webp', 'image', '\\x01', 1, '')", [path, owner]);
    return path;
  }
  const post = (author: string, path: string, visibility: string) =>
    db.query("insert into public.posts (author_id, text, media_url, media_type, visibility) values ($1, 'portée', $2, 'image', $3)", [author, `/api/media/${path}`, visibility]);
  /** Ce que voient : une personne sans compte, un inconnu, un abonné, l'auteur. */
  async function seen(path: string, author: string): Promise<string> {
    const read = async (query: UserQuery) => (await query("select 1 from public.media_files where path = $1", [path])).length === 1;
    const all = [await withAnon(read), await withUser(who.stranger, read), await withUser(who.follower, read), await withUser(author, read)];
    return all.map((yes) => (yes ? "oui" : "non")).join(" ");
  }
  const hidden = async (path: string) => (await db.query("select public.media_file_is_private($1) as yes", [path])).rows[0].yes;

  try {
    for (const [label, id] of Object.entries(who)) {
      await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${label}-${id.slice(0, 8)}@probe.local`]);
      await db.query("update public.users set pseudo = $2, prenom = $2 where id = $1", [id, `p-${label}-${id.slice(0, 6)}`]);
    }
    await db.query("insert into public.follows (follower_id, followee_id) values ($1, $2), ($1, $3)", [who.follower, who.author, who.hidden]);
    await db.query("update public.users set is_private = true where id = $1", [who.hidden]);

    const open = await file(who.author);
    await post(who.author, open, "public");
    check("publication ouverte", [await seen(open, who.author), await hidden(open)], ["oui oui oui oui", false]);

    const circle = await file(who.author);
    await post(who.author, circle, "abonnes");
    check("publication « abonnés »", [await seen(circle, who.author), await hidden(circle)], ["non non oui oui", true]);

    const own = await file(who.author);
    await post(who.author, own, "prive");
    check("publication « privée »", [await seen(own, who.author), await hidden(own)], ["non non non oui", true]);

    const locked = await file(who.hidden);
    await post(who.hidden, locked, "public");
    check("compte privé", [await seen(locked, who.hidden), await hidden(locked)], ["non non oui oui", true]);

    const both = await file(who.author);
    await post(who.author, both, "prive");
    await post(who.author, both, "public");
    check("le même fichier, aussi montré à tous", [await seen(both, who.author), await hidden(both)], ["oui oui oui oui", false]);

    await db.query("update public.posts set visibility = 'prive' where media_url = $1", [`/api/media/${open}`]);
    check("une publication devenue privée emporte son image", await seen(open, who.author), "non non non oui");

    const loose = await file(who.author);
    check("fichier pas encore utilisé", await hidden(loose), false);

    await db.query("set enable_seqscan = off");
    const indexed = (await db.query(`explain select 1 from public.direct_messages dm where dm.media_url <> '' and public.media_path_of(dm.media_url) = 'x'`)).rows.map((row) => row["QUERY PLAN"]).join("\n");
    check("les index sont utilisables", /media_path_idx/.test(indexed), true);
  } finally {
    await db.query("delete from public.posts where author_id = any($1)", [Object.values(who)]).catch(() => undefined);
    await db.query("delete from public.media_files where path = any($1)", [files]).catch(() => undefined);
    await db.query("delete from auth.users where id = any($1)", [Object.values(who)]);
    await db.end();
    await closePostgresPool();
  }
  for (const line of failures) console.error(`✗ ${line}`);
  console.log(`${passed} réussis, ${failures.length} en échec`);
  if (failures.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
