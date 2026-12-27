/**
 * Fusionne les lignes d'une base source dans la base cible, sans rien vider.
 *
 *   SOURCE_DATABASE_URL=… DATABASE_URL=… DB_TARGET=remote \
 *     npx tsx scripts/db/merge-from-source.ts                 # répétition
 *   CONFIRM_REMOTE=<base> … merge-from-source.ts --apply      # écriture
 *
 * `import-from-source.ts` vide la cible avant de la remplir. Celui-ci sert
 * quand la cible vit déjà : des membres s'y sont connectés entre-temps.
 *
 * Garanties :
 *  - la répétition exécute tout, contrôles compris, puis annule la transaction ;
 *  - une ligne déjà en cible n'est jamais écrasée. Seule exception : le profil
 *    vierge qu'une connexion a recréé pour un membre déjà connu de la source.
 *    Ses lignes passent alors sur l'identifiant d'origine, et le profil
 *    d'origine reprend sa place ;
 *  - les déclencheurs sont coupés le temps du chargement (aucun événement ni
 *    notification rejoués), puis chaque clé étrangère est vérifiée ;
 *  - la source doit porter les mêmes migrations que la cible.
 */
import { Client } from "pg";
import { resolvePostgresConnection } from "../../platform/infrastructure/postgres/tls";
import { assertSafeTarget, describeTarget, parseEndpoint, readTarget } from "./guard";
import { loadEnvFiles, MigrationError, resolveDatabaseUrl } from "./lib";

const BATCH = 200;
const NEVER_COPY = new Set(["public.schema_migrations"]);
/** Une ligne par membre, créée d'office à l'inscription : la source fait foi. */
const OWNED_BY_MEMBER: Record<string, string> = {
  "public.users": "id",
  "public.user_safety_settings": "user_id",
};

interface Column {
  name: string;
  type: string;
  generated: boolean;
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;
const qualified = (table: string) => table.split(".").map(quote).join(".");

async function rowsOf<T extends Record<string, unknown>>(client: Client, sql: string, values?: unknown[]): Promise<T[]> {
  return (await client.query<T>(sql, values)).rows;
}

async function connect(url: string): Promise<Client> {
  const { connectionString, ssl } = resolvePostgresConnection(url);
  const client = new Client({ connectionString, ssl });
  await client.connect();
  return client;
}

type Columns = Map<string, Column[]>;

/** Toutes les colonnes d'un coup : la base est distante, chaque requête compte. */
async function columnsByTable(client: Client): Promise<Columns> {
  const rows = await rowsOf<Record<string, unknown> & Column & { tab: string }>(
    client,
    `select n.nspname || '.' || c.relname as tab, a.attname as name,
            format_type(a.atttypid, a.atttypmod) as type, a.attgenerated <> '' as generated
       from pg_attribute a
       join pg_class c on c.oid = a.attrelid
       join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
        and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname = 'users'))
      order by 1, a.attnum`,
  );
  const columns: Columns = new Map();
  for (const { tab, ...column } of rows) columns.set(tab, [...(columns.get(tab) ?? []), column]);
  return columns;
}

/** Rattache au compte d'origine les lignes d'un compte recréé en cible. */
async function mergeAccounts(source: Client, target: Client, columns: Columns): Promise<string[]> {
  const known = new Map(
    (await rowsOf<{ id: string; email: string }>(source, "select id::text as id, lower(email) as email from auth.users where email <> ''"))
      .map((row) => [row.email, row.id]),
  );
  const present = await rowsOf<{ id: string; email: string }>(
    target,
    "select id::text as id, lower(email) as email from auth.users where email <> ''",
  );
  const merged: string[] = [];
  for (const account of present) {
    const original = known.get(account.email);
    if (!original || original === account.id) continue;
    // Deux identifiants relus de la base, donc des uuid : ils peuvent entrer
    // dans le texte, et toutes les tables partent en un seul envoi.
    const updates = [...columns].flatMap(([table, list]) =>
      list
        .filter((column) => column.type === "uuid" && !column.generated)
        .map(({ name }) => `update ${qualified(table)} set ${quote(name)} = '${original}' where ${quote(name)} = '${account.id}'`),
    );
    await target.query(updates.join(";\n"));
    merged.push(original);
  }
  return merged;
}

/** Les stickers d'office existent des deux côtés sous des identifiants tirés au sort. */
async function alignHouseStickers(source: Client, target: Client): Promise<void> {
  const rows = await rowsOf<{ id: string; pack: string; name: string }>(
    source,
    "select id::text as id, pack, name from public.stickers where owner_id is null and builtin is null",
  );
  await target.query(
    `update public.stickers s set id = v.id
       from unnest($1::text[], $2::text[], $3::text[]) as v(id, pack, name)
      where s.owner_id is null and s.builtin is null and s.pack = v.pack and s.name = v.name and s.id <> v.id`,
    [rows.map((row) => row.id), rows.map((row) => row.pack), rows.map((row) => row.name)],
  );
}

async function copyTable(
  source: Client,
  target: Client,
  table: string,
  sourceColumns: Column[],
  allTargetColumns: Column[],
  merged: string[],
): Promise<{ read: number; added: number }> {
  const targetColumns = new Map(allTargetColumns.map((column) => [column.name, column]));
  const columns = sourceColumns.filter((column) => {
    const twin = targetColumns.get(column.name);
    return twin && !twin.generated && !column.generated;
  });
  const names = columns.map((column) => quote(column.name)).join(", ");
  // Tout voyage en texte : aucun type n'est réinterprété par le pilote.
  const { rows } = await source.query<(string | null)[]>({
    text: `select ${columns.map((column) => `${quote(column.name)}::text`).join(", ")} from ${qualified(table)}`,
    rowMode: "array",
  });

  const owner = OWNED_BY_MEMBER[table];
  if (owner && merged.length > 0) {
    await target.query(`delete from ${qualified(table)} where ${quote(owner)} = any($1::uuid[])`, [merged]);
  }

  let added = 0;
  for (let start = 0; start < rows.length; start += BATCH) {
    const batch = rows.slice(start, start + BATCH);
    const result = await target.query(
      `insert into ${qualified(table)} (${names}) overriding system value
       select ${columns.map((column, i) => `v.c${i}::${targetColumns.get(column.name)!.type}`).join(", ")}
         from unnest(${columns.map((_, i) => `$${i + 1}::text[]`).join(", ")}) as v(${columns.map((_, i) => `c${i}`).join(", ")})
       on conflict do nothing`,
      columns.map((_, i) => batch.map((row) => row[i])),
    );
    added += result.rowCount ?? 0;
  }
  return { read: rows.length, added };
}

async function realignSequences(target: Client): Promise<void> {
  const rows = await rowsOf<{ seq: string; tab: string; col: string }>(
    target,
    `select s.oid::regclass::text as seq, d.refobjid::regclass::text as tab, quote_ident(a.attname) as col
       from pg_class s
       join pg_depend d on d.objid = s.oid and d.deptype in ('a', 'i') and d.refobjsubid > 0
       join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid
      where s.relkind = 'S' and s.relnamespace = 'public'::regnamespace`,
  );
  for (const { seq, tab, col } of rows) {
    await target.query(
      `select setval($1::regclass, greatest((select coalesce(max(${col}), 1) from ${tab}), (select last_value from ${seq})))`,
      [seq],
    );
  }
}

/** Les déclencheurs coupés ne contrôlaient plus rien : on revérifie chaque lien. */
async function brokenLinks(target: Client): Promise<string[]> {
  const keys = await rowsOf<{ name: string; child: string; parent: string; ccols: string[]; pcols: string[] }>(
    target,
    `select c.conname as name, c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent,
            array(select quote_ident(a.attname) from unnest(c.conkey) with ordinality k(n, o)
                    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n order by o)::text[] as ccols,
            array(select quote_ident(a.attname) from unnest(c.confkey) with ordinality k(n, o)
                    join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.n order by o)::text[] as pcols
       from pg_constraint c
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace`,
  );
  const checks = keys.map((key) => {
    const present = key.ccols.map((column) => `x.${column} is not null`).join(" and ");
    const match = key.ccols.map((column, i) => `p.${key.pcols[i]} = x.${column}`).join(" and ");
    const label = `${key.child}.${key.name}`.replace(/'/g, "''");
    return `select '${label}' as link, count(*)::int as n from ${key.child} x where ${present} and not exists (select 1 from ${key.parent} p where ${match})`;
  });
  const rows = await rowsOf<{ link: string; n: number }>(
    target,
    `select link, n from (${checks.join(" union all ")}) as checks where n > 0`,
  );
  return rows.map((row) => `${row.link} : ${row.n}`);
}

async function main(): Promise<void> {
  loadEnvFiles();
  const sourceUrl = process.env.SOURCE_DATABASE_URL?.trim();
  if (!sourceUrl) throw new MigrationError("SOURCE_DATABASE_URL est absent : la base à lire.");
  const targetUrl = resolveDatabaseUrl();
  const apply = process.argv.includes("--apply");
  const description = assertSafeTarget({
    databaseUrl: targetUrl,
    target: readTarget(),
    operation: apply ? "write" : "read",
    confirmRemote: process.env.CONFIRM_REMOTE,
  });
  console.log(`Source — ${describeTarget(parseEndpoint(sourceUrl), "remote").replace("cible=remote ", "")}`);
  console.log(`Fusion — ${description}`);
  console.log(`Mode : ${apply ? "application" : "répétition (tout est annulé à la fin)"}`);

  const source = await connect(sourceUrl);
  const target = await connect(targetUrl);
  try {
    await source.query("begin isolation level repeatable read read only");
    await target.query("begin");
    await target.query("set local lock_timeout = '10s'");
    await target.query("set local session_replication_role = replica");

    const sourceColumns = await columnsByTable(source);
    const targetColumns = await columnsByTable(target);
    const shared = [...sourceColumns.keys()].filter((table) => targetColumns.has(table) && !NEVER_COPY.has(table));
    const merged = await mergeAccounts(source, target, targetColumns);
    console.log(`Comptes recréés puis rattachés à l'original : ${merged.length}`);
    await alignHouseStickers(source, target);

    let read = 0;
    let added = 0;
    for (const table of shared) {
      const result = await copyTable(
        source,
        target,
        table,
        sourceColumns.get(table)!,
        targetColumns.get(table)!,
        merged,
      );
      read += result.read;
      added += result.added;
      if (result.read > 0) {
        const kept = result.read - result.added;
        console.log(`  ${table.padEnd(38)} ${String(result.added).padStart(5)} ajoutées${kept ? `, ${kept} déjà en cible` : ""}`);
      }
    }
    await realignSequences(target);
    console.log(`Total : ${added} lignes ajoutées sur ${read} lues.`);

    const broken = await brokenLinks(target);
    if (broken.length > 0) {
      throw new MigrationError(`Liens rompus, rien n'est écrit : ${broken.join(" ; ")}`);
    }
    console.log("Clés étrangères : toutes vérifiées.");

    await target.query(apply ? "commit" : "rollback");
    console.log(apply ? "✅ Fusion enregistrée." : "Répétition terminée, rien n'a été écrit. Relancer avec --apply.");
  } catch (error) {
    await target.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    await source.end();
    await target.end();
  }
}

main().catch((error: unknown) => {
  console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = error instanceof MigrationError ? 1 : 2;
});
