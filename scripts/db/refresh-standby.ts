/**
 * Tient une copie de secours, données comprises, sur une seconde base.
 *
 * `sync-standby.ts` n'aligne que le schéma : la secours restait vide. Ici, la
 * dernière sauvegarde chiffrée est restaurée dans la secours. Elle a donc au
 * plus un jour de retard, et chaque nuit prouve aussi que la sauvegarde se
 * restaure.
 *
 *   npx tsx scripts/db/refresh-standby.ts            # simulation
 *   npx tsx scripts/db/refresh-standby.ts --init     # prépare une base VIDE
 *   npx tsx scripts/db/refresh-standby.ts --apply    # y restaure la dernière sauvegarde
 *
 * La cible vient de `DATABASE_URL_STANDBY_UNPOOLED` (adresse directe).
 *
 * Restaurer efface ce que la cible contenait. Trois refus protègent donc :
 *  - une cible qui est la production, ou l'ancienne base Neon ;
 *  - `--init` sur une base qui contient déjà des tables ;
 *  - `--apply` sur une base que `--init` n'a pas marquée.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { Client } from "pg";
import { resolvePostgresConnection } from "../../platform/infrastructure/postgres/tls";
import { maskHost, parseEndpoint } from "./guard";
import { isLocalHost, loadEnvFiles, MigrationError, parseFlag } from "./lib";

/** La même base, que l'adresse passe ou non par le répartiteur de l'hébergeur. */
function place(url: string): string {
  const { host, database } = parseEndpoint(url);
  return `${host.replace("-pooler", "").toLowerCase()}:${new URL(url).port || "5432"}/${database}`;
}

async function open(url: string): Promise<Client> {
  const connection = resolvePostgresConnection(url);
  const client = new Client({ connectionString: connection.connectionString, ssl: connection.ssl, application_name: "devnet-secours", connectionTimeoutMillis: 20_000 });
  await client.connect();
  return client;
}

async function marked(client: Client): Promise<{ archive: string | null } | null> {
  const there = await client.query("select to_regclass('devnet_copie.marque') as t");
  if (!there.rows[0].t) return null;
  return (await client.query<{ archive: string | null }>("select archive from devnet_copie.marque")).rows[0] ?? null;
}

const tables = async (client: Client): Promise<number> =>
  (await client.query("select count(*)::int as n from pg_tables where schemaname in ('public', 'auth')")).rows[0].n;

async function main(): Promise<void> {
  loadEnvFiles();
  const target = parseFlag(process.argv, "to") ?? process.env.DATABASE_URL_STANDBY_UNPOOLED?.trim() ?? "";
  if (!target) {
    console.log("⏭  DATABASE_URL_STANDBY_UNPOOLED absent : aucune copie de secours à tenir.");
    return;
  }
  for (const name of ["DATABASE_URL", "DATABASE_URL_UNPOOLED", "NEON_ANCIENNE_URL", "NEON_ANCIENNE_URL_UNPOOLED"]) {
    const other = process.env[name]?.trim();
    if (other && place(other) === place(target)) throw new MigrationError(`La cible est la base de ${name} : refusé.`);
  }
  const { host, database } = parseEndpoint(target);
  console.log(`Copie de secours : hôte ${maskHost(host)}, base ${database}`);

  let client = await open(target);
  try {
    if (process.argv.includes("--init")) {
      if (await marked(client)) return console.log("Déjà prête.");
      const n = await tables(client);
      if (n > 0) throw new MigrationError(`Cette base contient déjà ${n} table(s). Prends une base vide.`);
      await client.query(readFileSync(path.join(import.meta.dirname, "../../db/compat/000_compat.sql"), "utf8"));
      await client.query("create schema devnet_copie; create table devnet_copie.marque (archive text, faite_le timestamptz); insert into devnet_copie.marque default values");
      return console.log("Base préparée. Lance maintenant --apply.");
    }

    const mark = await marked(client);
    if (!mark) throw new MigrationError("Cette base n'est pas marquée comme copie de secours. Lance d'abord --init sur une base vide.");

    const directory = path.resolve(parseFlag(process.argv, "from-dir") ?? process.env.DEVNET_BACKUP_DIR ?? path.join(homedir(), ".local", "share", "devnet", "backups"));
    const newest = existsSync(directory)
      ? readdirSync(directory).filter((name) => /^devnet-.*\.dump\.gpg$/.test(name)).sort((a, b) => statSync(path.join(directory, b)).mtimeMs - statSync(path.join(directory, a)).mtimeMs)[0]
      : undefined;
    if (!newest) throw new MigrationError(`Aucune sauvegarde dans ${directory}.`);
    if (mark.archive === newest) return console.log(`✓ déjà à jour (${newest}).`);
    if (!process.argv.includes("--apply")) return console.log(`Simulation : ${newest} serait restaurée. Relance avec --apply.`);
    await client.end();

    const passphrase = parseFlag(process.argv, "passphrase-file");
    const run = spawnSync("npx", ["tsx", path.join(import.meta.dirname, "restore.ts"), `--file=${path.join(directory, newest)}`, "--apply", ...(passphrase ? [`--passphrase-file=${passphrase}`] : [])], {
      stdio: ["ignore", "inherit", "inherit"],
      // L'adresse passe par l'environnement : elle n'apparaît pas dans la liste des processus.
      env: { ...process.env, DATABASE_URL: target, DB_TARGET: isLocalHost(host) ? "local" : "remote", CONFIRM_REMOTE: database },
    });
    if (run.status !== 0) throw new MigrationError("Restauration échouée : la copie précédente est intacte.");

    client = await open(target);
    const [n, people] = [await tables(client), (await client.query("select count(*)::int as n from public.users")).rows[0].n as number];
    if (n < 50 || people === 0) throw new MigrationError(`Copie suspecte : ${n} tables, ${people} comptes.`);
    await client.query("update devnet_copie.marque set archive = $1, faite_le = now()", [newest]);
    console.log(`✓ copie de secours à jour : ${n} tables, ${people} comptes (${newest}).`);
  } finally {
    await client.end().catch(() => undefined);
  }
}

main().catch((error: unknown) => {
  console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
