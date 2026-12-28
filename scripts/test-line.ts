/**
 * La ligne ouverte, essayée pour de vrai : le service Cloudflare tourne ici,
 * dans le moteur de Cloudflare, sans compte ni réseau.
 */
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lineTicket } from "../lib/news/line";

const PORT = Number(process.env.LINE_PORT ?? 8799);
const BASE = `http://127.0.0.1:${PORT}`;
const SECRET = `essai-${Math.random().toString(36).slice(2)}`;
process.env.LIVE_LINE_URL = BASE;
process.env.LIVE_LINE_SECRET = SECRET;

let passed = 0;
const failures: string[] = [];
const check = (name: string, ok: boolean, seen?: unknown) => {
  if (ok) passed += 1;
  else failures.push(`${name}${seen === undefined ? "" : ` → ${JSON.stringify(seen)}`}`);
};
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function push(calls: unknown, secret = SECRET, at = Date.now()): Promise<{ status: number; told?: number }> {
  const body = JSON.stringify(calls);
  const stamp = String(Math.floor(at / 1000));
  const response = await fetch(`${BASE}/pousse`, {
    method: "POST",
    headers: { "x-devnet-timestamp": stamp, "x-devnet-signature": createHmac("sha256", secret).update(`${stamp}.${body}`).digest("hex") },
    body,
  });
  return { status: response.status, ...(response.ok ? ((await response.json()) as { told: number }) : {}) };
}

type Device = { heard: string[]; socket: WebSocket; closed: () => number | null };
function open(ticket: string): Promise<Device | null> {
  return new Promise((done) => {
    const heard: string[] = [];
    let code: number | null = null;
    const socket = new WebSocket(`ws://127.0.0.1:${PORT}/ligne?t=${encodeURIComponent(ticket)}`);
    socket.onopen = () => done({ heard, socket, closed: () => code });
    socket.onmessage = (event) => heard.push(String(event.data));
    socket.onclose = (event) => { code = event.code; done(null); };
    socket.onerror = () => done(null);
  });
}
const ticket = (user: string, now?: number) => lineTicket(user, now)?.ticket ?? "";

async function main() {
  let ready = false;
  for (let i = 0; i < 120 && !ready; i++) {
    ready = await fetch(`${BASE}/sante`).then((r) => r.json()).then((r) => (r as { pret: boolean }).pret).catch(() => false);
    if (!ready) await pause(250);
  }
  check("le service démarre", ready);
  if (!ready) return;

  const [ana, bob] = [await open(ticket("ana")), await open(ticket("bob"))];
  check("deux appareils ouvrent leur ligne", Boolean(ana && bob));
  if (!ana || !bob) return;
  check("un billet périmé est refusé", (await open(ticket("eve", Date.now() - 600_000))) === null);
  check("un billet retouché est refusé", (await open(`${Buffer.from(JSON.stringify({ u: "bob", x: 9_999_999_999 })).toString("base64url")}.${ticket("eve").split(".")[1]}`)) === null);
  check("sans billet, rien", (await open("")) === null);

  const one = await push([{ t: "message", to: ["bob"] }]);
  await pause(150);
  check("l'annonce va au bon membre", one.told === 1 && bob.heard.join() === '{"t":"message"}' && ana.heard.length === 0, { one, bob: bob.heard, ana: ana.heard });
  const all = await push([{ t: "fil", all: true }]);
  await pause(150);
  check("le fil prévient tout le monde", all.told === 2 && ana.heard.at(-1) === '{"t":"fil"}', all);
  check("une annonce mal signée est refusée", (await push([{ t: "fil", all: true }], "autre")).status === 401);
  check("une vieille annonce est refusée", (await push([{ t: "fil", all: true }], SECRET, Date.now() - 3_600_000)).status === 401);
  check("un mot inconnu est refusé", (await push([{ t: "texte", all: true }])).status === 400);

  bob.heard.length = 0;
  ana.heard.length = 0;
  ana.socket.send(JSON.stringify({ t: "frappe", r: "dm-typing-1|2", to: ["bob", "ana"], on: true, de: "eve" }));
  await pause(150);
  check("« écrit… » arrive, signé du vrai nom", bob.heard.join() === '{"t":"frappe","r":"dm-typing-1|2","de":"ana","on":true}' && ana.heard.length === 0, bob.heard);
  for (let i = 0; i < 20; i++) ana.socket.send(JSON.stringify({ t: "frappe", r: "dm-typing-1|2", to: ["bob"], on: true }));
  await pause(200);
  check("une rafale est freinée", bob.heard.length <= 2, bob.heard.length);
  ana.socket.send("ping");
  await pause(100);
  check("le service répond au battement", ana.heard.at(-1) === "pong", ana.heard);

  const many = [];
  for (let i = 0; i < 6; i++) many.push(await open(ticket("bob")));
  await pause(200);
  const ended = (one: Device | null) => one?.heard.includes('{"t":"fin"}');
  check("le plus ancien appareil cède sa place", ended(bob) === true && many.every((one) => one && !ended(one)), many.map(ended));
  for (const one of [ana, ...many]) one?.socket.close();
}

// Le secret passe par un fichier jetable : `--var` le montrerait dans la liste des processus.
const dir = mkdtempSync(join(tmpdir(), "ligne-"));
const secrets = join(dir, "essai.env");
writeFileSync(secrets, `LIVE_LINE_SECRET=${SECRET}\n`, { mode: 0o600 });
const server = spawn(
  process.execPath,
  ["node_modules/wrangler/bin/wrangler.js", "dev", "-c", "infra/cloudflare/devnet-ligne/wrangler.jsonc", "--port", String(PORT), "--ip", "127.0.0.1", "--local", "--persist-to", join(dir, "etat"), "--env-file", secrets, "--show-interactive-dev-session=false"],
  { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } },
);
let log = "";
server.stdout.on("data", (part) => (log += part));
server.stderr.on("data", (part) => (log += part));

main()
  .catch((error) => failures.push(`arrêt : ${error instanceof Error ? error.stack : String(error)}`))
  .finally(async () => {
    server.kill("SIGTERM");
    await Promise.race([new Promise((done) => server.once("exit", done)), pause(3_000)]);
    rmSync(dir, { recursive: true, force: true });
    console.log(`Ligne ouverte : ${passed} réussis, ${failures.length} en échec`);
    for (const failure of failures) console.error(`  ✗ ${failure}`);
    if (failures.length > 0) console.error(log.split("\n").slice(-15).join("\n"));
    process.exit(failures.length > 0 ? 1 : 0);
  });
