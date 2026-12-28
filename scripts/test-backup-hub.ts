/** Envoi des sauvegardes à KICHUB HQ, face à un faux hub. Aucun réseau, aucune base. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { hub } from "../lib/kichub-hq";
import { readBackupState } from "../lib/backup-status";
import { sendToHub } from "./db/send-to-hub";

const TOKEN = "jeton-d-essai-assez-long-pour-le-hub";
let stored: Buffer | null = null;
let announced: { sha256: string } | null = null;
let outages = 0;
let late = 0;
let kept: { nombre: number; derniere: string | null; taille: number | null } = { nombre: 0, derniere: null, taille: null };
const seen: string[] = [];

const server = http.createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const body = Buffer.concat(chunks);
  const say = (code: number, value: unknown) => response.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(value));
  seen.push(`${request.method} ${request.url}`);
  if (request.method === "PUT") {
    assert.equal(request.headers.authorization, undefined, "le jeton ne part pas au stockage");
    if (outages-- > 0) return void response.writeHead(503).end();
    stored = body;
    return void response.writeHead(200).end();
  }
  if (request.headers.authorization !== `Bearer ${TOKEN}`) return void say(401, { erreur: "Jeton de dépôt refusé" });
  if (request.url === "/api/sauvegardes/devnet/etat") return void say(200, kept);
  if (request.url === "/api/sauvegardes/devnet/depot") {
    announced = JSON.parse(body.toString());
    return void say(201, { id: "a1", rangee: false, envoi: { method: "PUT", url: `http://127.0.0.1:${port}/fichier`, headers: { "content-type": "application/octet-stream" } } });
  }
  if (late-- > 0) return void say(409, { erreur: "pas encore arrivée" });
  const same = stored && createHash("sha256").update(stored).digest("hex") === announced?.sha256;
  return void (same ? say(200, { rangee: true }) : say(422, { erreur: "ne correspond pas" }));
});
await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
const port = (server.address() as { port: number }).port;

const folder = mkdtempSync(path.join(tmpdir(), "devnet-hub-"));
const file = path.join(folder, "devnet-remote-20261228T000000Z.dump.gpg");
writeFileSync(file, Buffer.alloc(200_000, 7));
const bytes = readFileSync(file);
const archive = { path: file, name: path.basename(file), size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
const env = { KICHUB_HQ_API_URL: `http://127.0.0.1:${port}/`, KICHUB_HQ_BACKUP_TOKEN: TOKEN };

try {
  const to = hub(env)!;
  assert.equal(to.base, `http://127.0.0.1:${port}/api/sauvegardes/devnet`);
  assert.equal(hub({ ...env, KICHUB_HQ_API_URL: "http://hub.exemple" }), null, "jamais en clair sur le réseau");
  assert.equal(hub({ ...env, KICHUB_HQ_BACKUP_TOKEN: "" }), null);

  await sendToHub(to, archive, 1);
  assert.deepEqual(stored, bytes);

  outages = 2;
  late = 1;
  await sendToHub(to, archive, 1);
  console.log("  ✓ envoi, reprise après une panne du stockage, puis vérification");

  await assert.rejects(sendToHub(to, { ...archive, sha256: "0".repeat(64) }, 1), /ne correspond pas/);
  seen.length = 0;
  await assert.rejects(sendToHub({ ...to, token: "faux" }, archive, 1), /Jeton de dépôt refusé/);
  assert.equal(seen.length, 1, "un refus net ne se réessaie pas");
  outages = 99;
  await assert.rejects(sendToHub(to, archive, 1), /HTTP 503/);
  console.log("  ✓ archive différente, mauvais jeton ou stockage muet : la commande échoue");

  Object.assign(process.env, env);
  assert.equal((await readBackupState()).verdict, "missing");
  const later = Date.now;
  const verdictFor = async (hours: number, minutes: number) => {
    kept = { nombre: 3, derniere: new Date(later() - hours * 3_600_000).toISOString(), taille: 8_000_000 };
    Date.now = () => later() + minutes * 60_000;
    return readBackupState();
  };
  assert.deepEqual(await verdictFor(5, 1).then((s) => [s.verdict, s.count, s.newestBytes]), ["ok", 3, 8_000_000]);
  assert.equal((await verdictFor(40, 2)).verdict, "stale");
  Date.now = later;
  console.log("  ✓ l'administration dit vrai : à jour, trop ancienne, absente");
} finally {
  server.close();
  rmSync(folder, { recursive: true, force: true });
}
console.log("Sauvegardes vers KICHUB HQ : tout passe.");
