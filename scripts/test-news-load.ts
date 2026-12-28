/**
 * Ancienne lecture contre « quoi de neuf ? », avec les mêmes membres et les
 * mêmes écritures, sur une base et un serveur locaux.
 *
 * Avant : chaque écran relisait ses tables entières toutes les 2,5 s, la
 * sonnerie toutes les 3 à 8 s, la cloche toutes les 30 s. Maintenant : un seul
 * appel, toutes les 10 s sur le fil et 4 s dans une conversation.
 *
 *   NEXT_DIST_DIR=… DATABASE_URL=postgres://…@127.0.0.1:55432/charge \
 *     npx tsx scripts/test-news-load.ts --members=30 --seconds=25
 *
 * Le site doit avoir été compilé. Le script refuse toute base distante.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { Client } from "pg";
import { convKey } from "../lib/conversations";

const url = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("Base locale requise (DATABASE_URL).");
  process.exit(1);
}
const flag = (name: string, fallback: number) => Number(process.argv.find((one) => one.startsWith(`--${name}=`))?.split("=")[1] ?? fallback);
const MEMBERS = flag("members", 30);
const SECONDS = flag("seconds", 25);
const PORT = flag("port", 3199);
const BASE = `http://127.0.0.1:${PORT}`;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Member = { id: string; token: string; thread: string; talks: boolean };
const db = new Client({ connectionString: url });

async function seed(): Promise<Member[]> {
  const members: Member[] = [];
  for (let i = 0; i < MEMBERS; i += 1) {
    const [id, token] = [randomUUID(), randomBytes(32).toString("hex")];
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `charge-${id}@essai.test`]);
    await db.query("update public.users set pseudo = $2, prenom = 'Charge' where id = $1", [id, `c${id.slice(0, 8)}`]);
    await db.query("insert into public.sessions (user_id, token_hash, expires_at, user_agent) values ($1, $2, now() + interval '1 hour', 'charge')", [id, createHash("sha256").update(token).digest("hex")]);
    members.push({ id, token, thread: "", talks: i % 3 === 0 });
  }
  for (let i = 0; i < members.length; i += 1) {
    const [a, b] = [members[i], members[(i + 1) % members.length]];
    a.thread = convKey(a.id, b.id);
    await db.query("insert into public.conversations (id, participants) values ($1, $2::uuid[]) on conflict do nothing", [a.thread, [a.id, b.id].sort()]);
    await db.query("insert into public.direct_messages (conversation_id, author_id, author_name, text) select $1, $2, 'Charge', repeat('mot ', 12) || n from generate_series(1, 60) n", [a.thread, a.id]);
  }
  // Un petit réseau qui vit déjà : 800 publications, 40 stories.
  await db.query("insert into public.posts (author_id, author_name, text, created_at) select ($1::uuid[])[1 + n % $2], 'Charge', repeat('une publication ordinaire ', 6) || n, now() - n * interval '9 minutes' from generate_series(1, 800) n", [members.map((one) => one.id), MEMBERS]);
  await db.query("insert into public.stories (author_id, media_url) select ($1::uuid[])[1 + n % $2], 'https://media.tenor.com/x.gif' from generate_series(1, 40) n", [members.map((one) => one.id), MEMBERS]);
  return members;
}

/** Temps processeur du serveur et de ses enfants, en secondes. */
function cpuOf(root: number): number {
  const parents = new Map<number, { parent: number; ticks: number }>();
  for (const name of readdirSync("/proc")) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const text = readFileSync(`/proc/${name}/stat`, "utf8");
      const fields = text.slice(text.lastIndexOf(")") + 2).split(" ");
      parents.set(Number(name), { parent: Number(fields[1]), ticks: Number(fields[11]) + Number(fields[12]) });
    } catch {
      /* un processus parti entre-temps */
    }
  }
  const mine = (pid: number): boolean => pid === root || (parents.has(pid) && parents.get(pid)!.parent > 1 && mine(parents.get(pid)!.parent));
  return [...parents].filter(([pid]) => mine(pid)).reduce((sum, [, one]) => sum + one.ticks, 0) / 100;
}

const dbTime = async () => Number((await db.query("select active_time from pg_stat_database where datname = current_database()")).rows[0].active_time) / 1000;

type Result = { name: string; calls: number; failed: number; bytes: number; cpu: number; base: number; p50: number; p95: number; delay: number[] };

async function round(name: string, members: Member[], server: number, live: (one: Member, call: (path: string, body?: unknown) => Promise<unknown>, stopped: () => boolean) => Promise<void>[]): Promise<Result> {
  let [calls, failed, bytes, open] = [0, 0, 0, true];
  const took: number[] = [];
  const written = new Map<string, number>();
  const delay: number[] = [];
  const work: Promise<void>[] = [];
  const [cpu, base] = [cpuOf(server), await dbTime()];
  for (const one of members) {
    const call = async (path: string, body?: unknown) => {
      const at = performance.now();
      calls += 1;
      try {
        const response = await fetch(`${BASE}${path}`, {
          method: body === undefined ? "GET" : "POST",
          headers: { cookie: `devnet_session=${one.token}`, accept: "application/json", "content-type": "application/json", origin: BASE },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(15_000),
        });
        const text = await response.text();
        bytes += text.length;
        if (!response.ok) failed += 1;
        for (const [mark, since] of written) if (one.talks && text.includes(mark)) {
          delay.push(Date.now() - since);
          written.delete(mark);
        }
        took.push(performance.now() - at);
        return JSON.parse(text) as unknown;
      } catch {
        failed += 1;
        took.push(performance.now() - at);
        return null;
      }
    };
    work.push(...live(one, call, () => !open));
  }
  // Deux messages par seconde et une publication toutes les trois secondes.
  const until = Date.now() + SECONDS * 1000;
  for (let n = 0; Date.now() < until; n += 1) {
    const to = members[(n * 3) % members.length];
    const mark = `marque-${randomUUID()}`;
    if (n < (SECONDS - 6) * 2) written.set(mark, Date.now());
    await db.query("insert into public.direct_messages (conversation_id, author_id, author_name, text) values ($1, $2, 'Charge', $3)", [to.thread, members[(members.indexOf(to) + 1) % members.length].id, mark]);
    if (n % 6 === 0) await db.query("insert into public.posts (author_id, author_name, text) values ($1, 'Charge', 'du neuf')", [to.id]);
    await pause(500);
  }
  open = false;
  await Promise.all(work);
  took.sort((a, b) => a - b);
  await pause(1_200);
  return { name, calls, failed, bytes, cpu: cpuOf(server) - cpu, base: (await dbTime()) - base, p50: took[Math.floor(took.length * 0.5)], p95: took[Math.floor(took.length * 0.95)], delay };
}

const every = async (ms: number, stopped: () => boolean, run: () => Promise<unknown>) => {
  await pause(Math.random() * ms);
  while (!stopped()) {
    const at = Date.now();
    await run();
    while (!stopped() && Date.now() - at < ms) await pause(100);
  }
};

const before = (members: Member[], server: number) => round("avant", members, server, (one, call, stopped) => {
  const tables = one.talks
    ? [`direct_messages?select=*&conversation_id=eq.${one.thread}`, `conversations?select=*&participants=cs.{${one.id}}`]
    : ["posts?select=*", "stories?select=*"];
  return [
    ...tables.map((path) => every(2_500, stopped, () => call(`/api/rest/${path}`))),
    every(5_000, stopped, () => call("/api/calls")),
    every(30_000, stopped, () => call(`/api/rest/notifications?select=id,kind,conversation_id&recipient_id=eq.${one.id}&read_at=is.null`)),
  ];
});

const after = (members: Member[], server: number) => round("maintenant", members, server, (one, call, stopped) => {
  const watched: [string, string | null][] = one.talks
    ? [["direct_messages", `conversation_id=eq.${one.thread}`], ["conversations", `participants=cs.{${one.id}}`]]
    : [["posts", null], ["stories", null]];
  let point: string | null = null;
  return [every(one.talks ? 4_000 : 10_000, stopped, async () => {
    const reply = (await call("/api/nouveau", { w: watched.map(([table, filter]) => [table, filter, point]) })) as { c?: string } | null;
    point = reply?.c ?? point;
  })];
});

async function main(): Promise<void> {
  await db.connect();
  const members = await seed();
  const server: ChildProcess = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, NODE_ENV: "production" } });
  try {
    for (let i = 0; i < 60 && !(await fetch(`${BASE}/login`).then((r) => r.ok, () => false)); i += 1) await pause(500);
    // Un tour à blanc : le premier appel de chaque route la charge.
    const headers = { cookie: `devnet_session=${members[0].token}`, "content-type": "application/json", origin: BASE };
    for (const path of ["/api/rest/posts?select=id&limit=1", "/api/calls"]) console.log(path, (await fetch(BASE + path, { headers })).status);
    console.log("/api/nouveau", (await fetch(`${BASE}/api/nouveau`, { method: "POST", headers, body: '{"w":[]}' })).status);
    const results = [await before(members, server.pid!), await after(members, server.pid!)];
    const minutes = (SECONDS / 60) * MEMBERS;
    console.log(`\n${MEMBERS} membres, ${SECONDS} s par façon de lire.\n`);
    console.table(Object.fromEntries(results.map((one) => {
      const sorted = [...one.delay].sort((a, b) => a - b);
      return [one.name, {
        "appels/membre/min": Number((one.calls / minutes).toFixed(1)),
        échecs: one.failed,
        "Ko/membre/min": Number((one.bytes / 1024 / minutes).toFixed(1)),
        "CPU serveur (s)": Number(one.cpu.toFixed(1)),
        "temps base (s)": Number(one.base.toFixed(1)),
        "p50 (ms)": Math.round(one.p50),
        "p95 (ms)": Math.round(one.p95),
        "message reçu en (s)": sorted.length ? Number((sorted[Math.floor(sorted.length / 2)] / 1000).toFixed(1)) : null,
      }];
    })));
  } finally {
    server.kill("SIGTERM");
    await db.query("delete from public.posts where author_id = any($1)", [members.map((one) => one.id)]);
    await db.query("delete from public.conversations where participants && $1::uuid[]", [members.map((one) => one.id)]);
    await db.query("delete from auth.users where id = any($1)", [members.map((one) => one.id)]);
    await db.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
