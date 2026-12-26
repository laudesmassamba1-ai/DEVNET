/** L'agenda : la saisie, l'export iCalendar et les jours. */
import assert from "node:assert/strict";
import { canStart, cleanRepo, dayKey, eventProblem, toIcs, type NewEvent } from "../lib/events";

const now = new Date("2026-12-26T12:00:00Z");
const ok: NewEvent = {
  title: "Atelier Git",
  kind: "atelier",
  startsAt: new Date("2026-12-28T18:00:00Z"),
  minutes: 60,
  place: "En ligne",
  url: "",
  description: "",
};

assert.equal(eventProblem(ok, now), null);
assert.match(eventProblem({ ...ok, title: " a " }, now)!, /titre/);
assert.match(eventProblem({ ...ok, startsAt: new Date("x") }, now)!, /date et une heure/);
assert.match(eventProblem({ ...ok, startsAt: new Date("2026-12-25T18:00:00Z") }, now)!, /à venir/);
assert.match(eventProblem({ ...ok, url: "javascript:alert(1)" }, now)!, /https/);
assert.match(eventProblem({ ...ok, place: " " }, now)!, /lieu ou un lien/);
assert.equal(eventProblem({ ...ok, place: "", url: "https://exemple.org/salle" }, now), null);

// Un direct a lieu sur DevNet, une tâche n'a pas de lieu.
assert.equal(eventProblem({ ...ok, kind: "direct", place: "" }, now), null);
assert.equal(eventProblem({ ...ok, kind: "tache", place: "", repo: "koffi/api" }, now), null);
assert.match(eventProblem({ ...ok, kind: "tache", repo: "pas un dépôt" }, now)!, /proprietaire/);
assert.equal(cleanRepo(" https://github.com/koffi/api.git "), "koffi/api");
const direct = { kind: "direct" as const, starts_at: "2026-12-28T18:00:00Z", ends_at: "2026-12-28T19:00:00Z" };
assert.equal(canStart(direct, Date.parse("2026-12-28T17:40:00Z")), false);
assert.equal(canStart(direct, Date.parse("2026-12-28T17:46:00Z")), true);
assert.equal(canStart(direct, Date.parse("2026-12-28T19:00:00Z")), false);
assert.equal(canStart({ ...direct, kind: "atelier" }, Date.parse("2026-12-28T18:10:00Z")), false);

const ics = toIcs(
  {
    id: "ev-1",
    host_id: "u-1",
    title: "Git, sans peur; promis",
    kind: "atelier",
    starts_at: "2026-12-28T18:00:00.000Z",
    ends_at: "2026-12-28T19:00:00.000Z",
    place: "Abidjan, Cocody",
    url: null,
    description: "Ligne 1\nLigne 2",
    created_at: now.toISOString(),
    visibility: "public",
    project_id: null,
    repo: "",
    done_at: null,
    live_id: null,
  },
  now,
);
assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
assert.ok(ics.includes("DTSTART:20261228T180000Z\r\nDTEND:20261228T190000Z"));
assert.ok(ics.includes("SUMMARY:Git\\, sans peur\\; promis"));
assert.ok(ics.includes("LOCATION:Abidjan\\, Cocody"));
// Un retour à la ligne brut injecterait une propriété dans le fichier.
assert.ok(ics.includes("DESCRIPTION:Ligne 1\\nLigne 2"));
assert.equal(dayKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05");

console.log("✓ agenda : saisie, iCalendar, jours");
