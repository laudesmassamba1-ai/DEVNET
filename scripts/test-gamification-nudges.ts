/**
 * Les leviers de progression tiennent-ils leur promesse ?
 *
 * Exécuter avec :  npx tsx scripts/test-gamification-nudges.ts
 *
 * Ce test ne vérifie pas des formules : il vérifie des **limites**. Un
 * levier honnête a un plafond, et c'est ce plafond qu'on garde ici. Le jour
 * où quelqu'un ajoutera une relance à 3 h du matin ou un compte à rebours
 * qui survit à minuit, c'est ce fichier qui tombe — avant que l'utilisateur
 * ne s'en aperçoive.
 */

import { computeStreak, shiftDay, todayKey, streakGrace } from "../lib/gamification";
import { challengeDeadline, challengeUngained, type Challenge } from "../lib/challenges";
import {
  REFUSED,
  formatRemaining,
  isQuiet,
  nudgesFor,
  peerRank,
  reminderFor,
} from "../lib/gamification-nudges";

let passed = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail?: unknown): void {
  if (cond) passed++;
  else failures.push(`${name}${detail !== undefined ? ` → ${JSON.stringify(detail)}` : ""}`);
}

/** Des défis minimalistes : seuls `done`, `xp` et `difficulty` comptent ici. */
function challenge(done: boolean, xp = 30, difficulty: 1 | 1.5 | 2 = 1): Challenge {
  return {
    id: `c-${done}-${xp}`,
    kind: "post",
    label: "Publier",
    hint: "",
    icon: "pen",
    difficulty,
    xp,
    target: 1,
    progress: done ? 1 : 0,
    done,
  };
}

/** Un instant local précis, construit sur la date d'aujourd'hui. */
function at(day: string, hour: number, minute = 0): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

/* ── 1. La fenêtre de silence ─────────────────────────────────────────── */

check("nuit : 3 h est dans le silence", isQuiet(at(todayKey(), 3)));
check("nuit : 7 h n'y est plus", !isQuiet(at(todayKey(), 7)));
check("jour : 14 h est dehors", !isQuiet(at(todayKey(), 14)));
check("jour : 22 h y entre", isQuiet(at(todayKey(), 22)));
check("une fenêtre sans minuit reste un intervalle",
  isQuiet(at(todayKey(), 12), [9, 18]) && !isQuiet(at(todayKey(), 8), [9, 18]) &&
  !isQuiet(at(todayKey(), 18), [9, 18]));

/* ── 2. La relance se tait quand elle doit se taire ───────────────────── */

const yesterday = shiftDay(todayKey(), -1);
const twoDaysAgo = shiftDay(todayKey(), -2);

const atRisk = computeStreak([yesterday], todayKey());
check("une série menacée est détectée", atRisk.current === 1 && atRisk.atRisk);

const night = at(todayKey(), 3);
check("pas de relance la nuit",
  reminderFor({ streak: atRisk, challenges: [challenge(false)], now: night }) === null);

check("pas de relance si la personne a coupé les rappels",
  reminderFor({
    streak: atRisk,
    challenges: [challenge(false)],
    remindersOff: true,
    now: at(todayKey(), 10),
  }) === null);

check("pas de relance quand il n'y a rien de vrai à dire",
  reminderFor({ streak: computeStreak([], todayKey()), challenges: [], now: at(todayKey(), 10) }) === null);

check("relance en journée, avec une série menacée",
  reminderFor({ streak: atRisk, challenges: [], now: at(todayKey(), 10) })?.kind === "streak-deadline");

/* ── 3. Aucun compte à rebours qui survit à sa série ──────────────────── */

check("série validée aujourd'hui : aucun décompte",
  streakGrace(computeStreak([todayKey()], todayKey()), at(todayKey(), 10)) === null);

check("série morte : aucun décompte non plus",
  streakGrace(computeStreak([twoDaysAgo], todayKey()), at(todayKey(), 10)) === null);

const grace = streakGrace(computeStreak([yesterday], todayKey()), at(todayKey(), 10));
check("série protégée par un gel : une échéance existe", grace !== null);
check("l'échéance est dans le futur", (grace?.remainingMs ?? 0) > 0);
check("l'échéance tombe à un minuit pile",
  grace !== null && grace.deadline.getHours() === 0 &&
  grace.deadline.getMinutes() === 0 && grace.deadline.getSeconds() === 0);

/* ── 4. Le défi dit la vraie fin de journée ───────────────────────────── */

const deadline = challengeDeadline(at(todayKey(), 23, 30));
check("il reste 30 min avant minuit", deadline.remainingMs === 30 * 60_000);
check("l'échéance des défis est le minuit suivant",
  deadline.deadline.getDate() !== at(todayKey(), 23, 30).getDate() ||
  deadline.deadline.getHours() === 0);

check("les XP non gagnés s'additionnent",
  challengeUngained([challenge(false, 40, 2), challenge(true, 30, 1), challenge(false, 10, 1.5)]) === 95);

check("aucun gain à annoncer quand tout est fait", challengeUngained([challenge(true)]) === 0);

/* ── 5. L'ordre des leviers est stable, et la série passe d'abord ─────── */

const ordered = nudgesFor({
  streak: atRisk,
  challenges: [challenge(false)],
  now: at(todayKey(), 20),
});
check("deux leviers quand les deux sont vrais", ordered.length === 2);
check("la série passe avant les défis", ordered[0]?.kind === "streak-deadline");
check("la liste est déterministe", JSON.stringify(ordered) === JSON.stringify(nudgesFor({
  streak: atRisk,
  challenges: [challenge(false)],
  now: at(todayKey(), 20),
})));

check("chaque levier porte sa preuve",
  ordered.every((n) => n.source.length > 0 && n.message.length > 0));

check("un écran calme est possible",
  nudgesFor({ streak: computeStreak([todayKey()], todayKey()), challenges: [challenge(true)], now: at(todayKey(), 12) })
    .length === 0);

/* ── 6. Le rang social ne nomme personne, et se tait sur un petit groupe ── */

check("trop peu de pairs : rien à dire", peerRank(100, [90, 80, 70]) === null);
const rank = peerRank(100, [90, 80, 70, 60, 50]);
check("rang calculé sur l'ensemble", rank !== null && rank.rank === 1 && rank.total === 6);
check("percentile cohérent", rank !== null && rank.percentile === 100);
const middle = peerRank(75, [90, 80, 70, 60, 50]);
check("milieu de tableau", middle !== null && middle.rank === 3);

/* ── 7. Mise en forme des durées ──────────────────────────────────────── */

check("heures et minutes", formatRemaining(3 * 3_600_000 + 12 * 60_000) === "3 h 12");
check("heures rondes", formatRemaining(2 * 3_600_000) === "2 h");
check("minutes seules", formatRemaining(45 * 60_000) === "45 min");
check("jamais de négatif", formatRemaining(-5) === "0 min");

/* ── 8. Ce qui est refusé est écrit, et chaque refus a sa raison ──────── */

const refused = Object.entries(REFUSED);
check("tous les leviers refusés sont documentés", refused.every(([, why]) => why.length > 40));
check("le registre couvre les cinq familles connues", refused.length === 5);

const allSources = JSON.stringify(REFUSED).toLowerCase();
check("aucun refus ne contient un compte à rebours fabriqué",
  !allSources.includes("plus que 3"));

/* ── Rapport ──────────────────────────────────────────────────────────── */

if (failures.length > 0) {
  console.error(`\n✗ ${failures.length} échec(s) sur ${passed + failures.length} :`);
  for (const f of failures) console.error(`  · ${f}`);
  process.exit(1);
}

console.log(`\n✓ ${passed} vérification(s) passée(s), 0 échec(s).`);
console.log("  Les leviers tiennent : ils se taisent quand ils doivent, et leur échéance est vraie.\n");
