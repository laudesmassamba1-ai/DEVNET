/** Les règles de Shift180 dans DevNet et la lecture de son catalogue. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { linkAccount, readAccount, readCode, readDone, readRemote, readTicket, writeDay } from "../lib/shift180/account";
import type { Lesson, LessonNode, Programme } from "../lib/shift180/lesson";
import { parse } from "./import-shift180";
import { catalogConfig, readCatalogOnce, readDays, shift180Catalog } from "../lib/shift180/catalog";
import { bestStreak, canFinish, canUndo, coursesOf, curveOf, dayState, doneDays, leadCourse, recapText, shareText, standing, streakOf, type DayProgress } from "../lib/shift180/course";

const courses = coursesOf(
  Array.from({ length: 180 }, (_, i) => ({
    dayNumber: i + 1,
    monthNumber: Math.floor(i / 30) + 1,
    title: `Jour d'essai ${i + 1}`,
    summary: null,
    checklist: [1, 2].map((position) => ({ position, label: `Point ${position}`, required: true })),
  })),
);
assert.equal(courses.length, 6);
const first = courses[0];
const [one, two, three] = first.days;

/* Midi à Brazzaville le 10 mars 2026. */
const noon = Date.parse("2026-03-10T11:00:00Z");
const at = (iso: string) => new Date(iso).toISOString();
const row = (day: number, done: string | null, checks: number[] = []): DayProgress => ({ day_number: day, checks, done_at: done });

assert.equal(dayState(first, one, [], noon), "ouvert");
assert.equal(dayState(first, two, [], noon), "ferme");
assert.equal(dayState(first, two, [row(1, at("2026-03-10T08:00:00Z"))], noon), "demain");
assert.equal(dayState(first, two, [row(1, at("2026-03-09T08:00:00Z"))], noon), "ouvert");
assert.equal(dayState(first, three, [row(1, at("2026-03-09T08:00:00Z"))], noon), "ferme");
assert.equal(dayState(first, one, [row(1, at("2026-03-10T08:00:00Z"))], noon), "fait");
/* 23 h 30 UTC, c'est déjà le lendemain à Brazzaville. */
assert.equal(dayState(first, two, [row(1, at("2026-03-09T23:30:00Z"))], noon), "demain");

assert.equal(canFinish(one, [1], true), false);
assert.equal(canFinish(one, [1, 2], true), true);
assert.equal(canFinish(one, [1, 2], false), false, "sans exercice réussi, le jour ne se valide pas");
assert.equal(canFinish({ ...one, checklist: [{ position: 1, label: "x", required: false }] }, [], true), true);

const run = [row(1, at("2026-03-07T10:00:00Z")), row(2, at("2026-03-08T10:00:00Z")), row(3, at("2026-03-09T10:00:00Z"))];
assert.equal(streakOf(run, noon), 3, "hier compte encore");
assert.equal(streakOf(run, noon + 86_400_000), 0, "deux jours sans valider coupent la série");
assert.equal(streakOf([], noon), 0);
assert.deepEqual(standing(first, doneDays(run)).done, 3);
assert.equal(leadCourse([courses[0], courses[2]], [row(61, at("2026-03-09T10:00:00Z"))])?.month, 3);
assert.equal(leadCourse([], []), null);
assert.match(shareText(one, 1), /Jour 1 [\s\S]*1 jour au compteur/);

assert.equal(bestStreak([...run, row(4, at("2026-03-20T10:00:00Z"))]), 3, "la meilleure série reste");
assert.equal(bestStreak([]), 0);
const curve = curveOf(run, noon);
assert.equal(curve.length, 14, "au moins deux semaines");
assert.deepEqual([curve[0].count, curve.at(-1)!.count], [0, 3]);
assert.equal(curveOf([row(1, at("2026-01-01T10:00:00Z"))], noon).length, 69, "la courbe part du premier jour");
assert.equal(canUndo(first, three, doneDays(run)), true);
assert.equal(canUndo(first, two, doneDays(run)), false, "un jour suivant s'appuie dessus");
assert.equal(canUndo(first, one, doneDays([])), false);
assert.match(recapText(3, 180, 3), /^3 jours validés sur 180[\s\S]*3 jours d’affilée/);
assert.ok(!recapText(1, 180, 1).includes("affilée"));

/* Le vrai catalogue porte des balises et des résumés d'import. */
const rough = readDays({
  days: [
    { dayNumber: 1, monthNumber: 1, title: "A &amp; B", summary: "Cours du jour 1 — canevas académique (essai).", checklist: [{ position: 0, label: "Pose un <code>&lt;b&gt;</code> <b>ici</b> &amp;&amp; là", required: true }] },
    { dayNumber: 2, monthNumber: 1, title: "B", summary: "Cours du jour : les boucles", checklist: [{ position: 0, label: "&amp;lt; reste échappé une fois", required: true }] },
  ],
})!;
assert.equal(rough[0].title, "A & B");
assert.equal(rough[0].summary, null, "un résumé d'import ne s'affiche pas");
assert.equal(rough[0].checklist[0].label, "Pose un <b> ici && là");
assert.equal(rough[1].summary, "Cours du jour : les boucles");
assert.equal(rough[1].checklist[0].label, "&lt; reste échappé une fois");

/* Un corps inattendu ne passe jamais tel quel. */
assert.equal(readDays(null), null);
assert.equal(readDays({ days: "x" }), null);
assert.deepEqual(readDays({ days: [{ dayNumber: 200, monthNumber: 1, title: "x" }, { dayNumber: 2, monthNumber: 1, title: " B ", secret: 1 }, { dayNumber: 1, monthNumber: 1, title: "A", summary: "s", checklist: [{ position: 2, label: "b", required: true }, { position: 1, label: "a" }, { label: "sans rang" }] }] }), [
  { dayNumber: 1, monthNumber: 1, title: "A", summary: "s", checklist: [{ position: 1, label: "a", required: false }, { position: 2, label: "b", required: true }] },
  { dayNumber: 2, monthNumber: 1, title: "B", summary: null, checklist: [] },
]);

/* Les leçons importées : toutes là, faites de balises connues seulement. */
{
  const read = <T,>(name: string) => JSON.parse(readFileSync(`public/cours/shift180/${name}.json`, "utf8")) as T;
  const programme = read<Programme>("programme");
  assert.equal(programme.days.length, 180);
  assert.deepEqual(coursesOf(programme.days).map((one) => one.days.length), [30, 30, 30, 30, 30, 30]);
  assert.equal(programme.chapters.length, 12);
  const known = new Set("b i code h3 h4 ul ol li p div small pre table thead tbody tr td th sup section figure figcaption a br svg g rect text tspan circle path line polyline polygon".split(" "));
  const walk = (nodes: LessonNode[]) => {
    for (const node of nodes) {
      if (typeof node === "string") continue;
      assert.ok(known.has(node[0]), node[0]);
      for (const [name, value] of Object.entries(node[2] ?? {})) {
        assert.ok(!/^on/i.test(name) && !/javascript:|url\(/i.test(value), `${name}=${value}`);
        if (name === "href") assert.match(value, /^https:/);
      }
      walk(node[1]);
    }
  };
  for (let day = 1; day <= 180; day += 1) {
    const lesson = read<Lesson>(`jour-${day}`);
    assert.ok(lesson.body.length > 0, `jour ${day} vide`);
    walk(lesson.body);
  }
  for (const { number, keep } of programme.chapters) {
    walk(read<Lesson>(`chapitre-${number}`).body);
    assert.ok(keep.length > 0);
  }
  assert.ok(programme.days.every((day) => day.checklist.length > 0 && new Set(day.checklist.map((one) => one.position)).size === day.checklist.length));

  assert.deepEqual(parse("<ul><li>a<li>b</ul>&lt;b&gt;"), [["ul", [["li", ["a"]], ["li", ["b"]]]], "<b>"], "une puce non fermée se referme");
  assert.throws(() => parse("<script>x</script>"), /inattendue/);
  assert.throws(() => parse('<a href="javascript:x">y</a>'), /inattendu/);
  assert.deepEqual(parse('<p onclick="x" class="autre">y</p>'), [["p", ["y"]]], "un attribut inconnu tombe");
}

/* Relier un compte : le code, la réponse, et rien d'autre que ce membre. */
async function account() {
  assert.equal(readCode(" ab2-cd3 "), "AB2CD3");
  assert.equal(readCode("AB0CD3"), null, "les codes Shift180 n'ont pas de zéro");
  assert.equal(readCode(123456), null);
  const now = Date.parse("2026-12-27T10:00:00Z");
  assert.deepEqual(readDone({ completedAtByDay: { "1": "2026-12-15T10:00:00.000Z", "181": "2026-12-15T10:00:00Z", x: "y", "2": "2999-01-01T00:00:00Z" } }, now), { 1: "2026-12-15T10:00:00.000Z", 2: "2026-12-27T10:00:00.000Z" });
  assert.deepEqual(readDone(null), {});

  const key = catalogConfig({ SHIFT180_API_KEY: "cle-de-test", SHIFT180_API_URL: "https://exemple.test/v1" })!.key!;
  const real = globalThis.fetch;
  const seen: { url: string; method?: string; body: unknown }[] = [];
  let status = 200;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, method: init.method, body: init.body ? JSON.parse(String(init.body)) : null });
    return new Response(JSON.stringify({ completedCount: 1, currentDay: 4, calendarStreak: 1, completedAtByDay: { "3": "2026-12-01T08:00:00.000Z" }, checklistByDay: { "4": { "1": true, "2": false } }, updatedAt: "2026-12-01T08:00:00.000Z" }), { status });
  }) as typeof fetch;
  assert.deepEqual(await linkAccount(key, "membre", "AB2CD3"), { ok: true, value: null });
  assert.deepEqual(seen[0], { url: "https://exemple.test/v1/links", method: "POST", body: { externalUserId: "membre", code: "AB2CD3" } });
  assert.deepEqual(await readAccount(key, "membre"), {
    ok: true,
    value: { done: { 3: "2026-12-01T08:00:00.000Z" }, checks: { 4: [1] }, count: 1, current: 4, streak: 1, updatedAt: "2026-12-01T08:00:00.000Z" },
  });
  /* Un compte neuf : zéro jour, et rien d'inventé. L'écran le dit au membre. */
  const empty = readRemote({ completedCount: 0, currentDay: 1, completedAtByDay: {} });
  assert.deepEqual([empty.count, empty.current, empty.done, empty.checks], [0, 1, {}, {}]);
  assert.equal(readTicket(" lnk_abc-DEF_123 "), "lnk_abc-DEF_123");
  assert.equal(readTicket("AB2CD3"), null, "le code à 6 signes n'est pas un ticket Enflesh");
  assert.equal(readTicket("lnk_<script>"), null);
  await writeDay(key, "membre", 3, true, [1, 2]);
  assert.deepEqual(seen[2], { url: "https://exemple.test/v1/users/membre/progress/3", method: "PUT", body: { completed: true, checklistState: { "1": true, "2": true } } });
  await writeDay(key, "membre", 3, false, []);
  assert.equal(seen[3].method, "DELETE");
  for (const [code, problem] of [[400, "code"], [403, "refused"], [500, "down"]] as const) {
    status = code;
    assert.deepEqual(await linkAccount(key, "membre", "AB2CD3"), { ok: false, problem });
  }
  status = 404;
  assert.deepEqual(await readAccount(key, "membre"), { ok: false, problem: "unlinked" });
  globalThis.fetch = real;
}

async function network() {
  assert.equal(catalogConfig({}), null);
  assert.deepEqual(await shift180Catalog(null), { kind: "unconfigured" });
  const config = catalogConfig({ SHIFT180_API_KEY: "cle-de-test", SHIFT180_API_URL: "https://exemple.test/v1/" })!;
  assert.equal(config.key?.url, "https://exemple.test/v1");
  assert.equal(config.app, null);
  assert.equal(catalogConfig({ SHIFT180_CLIENT_ID: "seul" }), null, "un identifiant sans secret n'ouvre rien");
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls += 1;
    assert.equal(url, "https://exemple.test/v1/catalog/days");
    assert.equal((init.headers as Record<string, string>).authorization, "Bearer cle-de-test");
    return new Response(JSON.stringify({ days: [{ dayNumber: 1, monthNumber: 1, title: "A", checklist: [] }] }), { status: 200 });
  }) as typeof fetch;
  const [a, b] = await Promise.all([shift180Catalog(config), shift180Catalog(config)]);
  assert.equal(calls, 1, "deux demandes simultanées, une seule lecture");
  assert.equal(a.kind, "ok");
  assert.deepEqual(a, b);
  await shift180Catalog(config);
  assert.equal(calls, 1, "la lecture sert une heure");
  assert.ok(!JSON.stringify(a).includes("cle-de-test"));

  /* La clé d'abord ; sinon Enflesh : un jeton, puis le catalogue page par page. */
  const both = catalogConfig({ SHIFT180_CLIENT_ID: "app", SHIFT180_CLIENT_SECRET: "secret-de-test", SHIFT180_GATEWAY_URL: "https://porte.test/", SHIFT180_API_KEY: "cle-de-test", SHIFT180_API_URL: "https://exemple.test/v1" })!;
  const seen: string[] = [];
  let keyStatus = 200;
  let gate = 200;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push(url);
    if (url.endsWith("/v1/oauth/token")) {
      const form = init.body as URLSearchParams;
      assert.deepEqual([form.get("grant_type"), form.get("client_id"), form.get("client_secret")], ["client_credentials", "app", "secret-de-test"]);
      return new Response(JSON.stringify({ access_token: "jeton", token_type: "Bearer" }), { status: gate });
    }
    if (url.startsWith("https://exemple.test")) return new Response(JSON.stringify({ days: [{ dayNumber: 9, monthNumber: 1, title: "Clé" }] }), { status: keyStatus });
    assert.ok(url.startsWith("https://porte.test/v1/products/shift180/catalog/days"));
    assert.equal((init.headers as Record<string, string>).authorization, "Bearer jeton");
    const next = url.includes("cursor=p2");
    return new Response(JSON.stringify({ data: [{ day_number: next ? 2 : 1, month_number: 1, title: next ? "B" : "A" }], nextCursor: next ? null : "p2" }), { status: 200 });
  }) as typeof fetch;
  assert.deepEqual((await readCatalogOnce(both))?.map((day) => day.title), ["Clé"], "la clé d'abord : elle seule donne les points à cocher");
  assert.ok(!seen.some((url) => url.startsWith("https://porte.test")), "Enflesh ne sert qu'en relais");
  const said: string[] = [];
  const speak = console.error;
  console.error = (...parts: unknown[]) => void said.push(parts.join(" "));
  keyStatus = 410;
  assert.deepEqual((await readCatalogOnce(both))?.map((day) => day.title), ["A", "B"], "la clé s'arrête, Enflesh prend le relais");
  assert.ok(seen.every((url) => !url.includes("secret") && !url.includes("jeton")), "rien de secret dans une adresse");
  gate = 401;
  assert.equal(await readCatalogOnce(both), null, "les deux accès refusés : une panne, pas une liste vide");
  console.error = speak;
  assert.ok(said.length > 0 && !said.join().includes("secret-de-test") && !said.join().includes("jeton\""));
  globalThis.fetch = real;
}

void account().then(network).then(() => console.log("Shift180 : règles, série et catalogue corrects."));
