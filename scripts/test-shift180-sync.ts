/**
 * Relier et relire un compte Shift180, sur une base locale migrée.
 *
 *   DATABASE_URL=postgres://…@127.0.0.1:55432/devnet npm run test:shift180-sync
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { readRemote } from "../lib/shift180/account";
import { forgetLink, keepLink, keepRemote, readLink } from "../lib/shift180/sync";
import { closePostgresPool } from "../platform/infrastructure/postgres/pool";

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
const [me, other] = [randomUUID(), randomUUID()];
const days = async (id: string) =>
  (await db.query("select day_number as d, checks as c, done_at is not null as ok from public.shift180_days where user_id = $1 order by 1", [id])).rows.map((row) => [row.d, row.c, row.ok]);

async function main() {
  await db.connect();
  for (const id of [me, other]) await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@essai.test`]);
  try {
    check("pas de compte relié", await readLink(me), null);

    /* Shift180 répond « zéro jour » : la liaison existe et le dit. */
    check("compte vide : rien repris", await keepRemote(me, readRemote({ completedCount: 0, currentDay: 1, completedAtByDay: {} }), "code"), 0);
    const empty = await readLink(me);
    check("compte vide : relu, zéro jour", [empty?.count, empty?.current, Boolean(empty?.syncedAt), empty?.via], [0, 1, true, "code"]);

    /* Un jour validé ici garde sa date ; les points des deux côtés s'additionnent. */
    await db.query("insert into public.shift180_days (user_id, day_number, checks, done_at) values ($1, 2, '{1}', '2026-01-05T10:00:00Z')", [me]);
    const full = readRemote({
      currentDay: 33,
      calendarStreak: 4,
      completedAtByDay: { "1": "2026-11-01T10:00:00Z", "2": "2026-11-02T10:00:00Z", "31": "2026-12-01T10:00:00Z" },
      completedDays: [1, 2, 31, 32],
      checklistByDay: { "2": { "3": true, "4": false }, "33": { "1": true } },
      updatedAt: "2026-12-02T09:00:00Z",
    });
    check("trois jours nouveaux", await keepRemote(me, full, "enflesh"), 3);
    check("les jours et les points", await days(me), [[1, [], true], [2, [1, 3], true], [31, [], true], [32, [], true], [33, [1], false]]);
    check("la date d'ici est gardée", (await db.query("select done_at from public.shift180_days where user_id = $1 and day_number = 2", [me])).rows[0].done_at.toISOString(), "2026-01-05T10:00:00.000Z");
    check("les mois entamés sont suivis", (await db.query("select month_number as m from public.shift180_courses where user_id = $1 order by 1", [me])).rows.map((row) => row.m), [1, 2]);
    check("relire deux fois ne compte rien de plus", await keepRemote(me, full, "enflesh"), 0);
    const linked = await readLink(me);
    check("ce que Shift180 a dit", [linked?.count, linked?.current, linked?.streak, linked?.updatedAt, linked?.via], [4, 33, 4, "2026-12-02T09:00:00.000Z", "enflesh"]);

    check("un autre membre ne voit rien", await readLink(other), null);
    check("ni ses jours", await days(other), []);
    await keepLink(other);
    check("liaison sans lecture : rien d'inventé", [(await readLink(other))?.syncedAt, (await readLink(other))?.count], [null, null]);

    await forgetLink(me);
    check("délié", await readLink(me), null);
    check("délier garde l'avancement", (await days(me)).length, 5);
  } finally {
    await db.query("delete from auth.users where id = any($1::uuid[])", [[me, other]]);
    await db.end();
    await closePostgresPool();
  }
  if (failures.length) {
    console.error(`✗ Liaison Shift180 :\n  · ${failures.join("\n  · ")}`);
    process.exitCode = 1;
  } else console.log(`✓ Liaison Shift180 — ${passed} vérifications réussies.`);
}
void main();
