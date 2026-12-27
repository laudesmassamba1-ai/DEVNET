/** Les règles du parcours : aucune lecture, aucune écriture, tout se teste. */

export type Shift180Day = {
  dayNumber: number;
  monthNumber: number;
  title: string;
  summary: string | null;
  checklist: { position: number; label: string; required: boolean }[];
};

export type DayProgress = { day_number: number; checks: number[]; done_at: string | null };

export type Course = { month: number; days: Shift180Day[] };

export type Standing = {
  done: number;
  total: number;
  /** Le jour à faire, `null` quand le cours est terminé. */
  current: Shift180Day | null;
};

/** Les six mois publiés, dans l'ordre. Un mois vide n'est pas un cours. */
export function coursesOf(days: Shift180Day[]): Course[] {
  const byMonth = new Map<number, Shift180Day[]>();
  for (const day of days) byMonth.set(day.monthNumber, [...(byMonth.get(day.monthNumber) ?? []), day]);
  return [...byMonth].map(([month, list]) => ({ month, days: list })).sort((a, b) => a.month - b.month);
}

export function doneDays(progress: DayProgress[]): Set<number> {
  return new Set(progress.filter((row) => row.done_at).map((row) => row.day_number));
}

const DAY_MS = 86_400_000;
/** Le jour civil à Brazzaville (UTC+1, sans heure d'été), comme Shift180. */
const civil = (at: number) => Math.floor((at + 3_600_000) / DAY_MS);

export function standing(course: Course, done: Set<number>): Standing {
  return {
    done: course.days.filter((day) => done.has(day.dayNumber)).length,
    total: course.days.length,
    current: course.days.find((day) => !done.has(day.dayNumber)) ?? null,
  };
}

/**
 * Où en est un jour. La règle est celle de Shift180 : un jour s'ouvre quand le
 * précédent est validé, et le lendemain seulement.
 */
export type DayState = "fait" | "ouvert" | "demain" | "ferme";

export function dayState(course: Course, day: Shift180Day, progress: DayProgress[], now: number): DayState {
  const done = doneDays(progress);
  if (done.has(day.dayNumber)) return "fait";
  if (standing(course, done).current?.dayNumber !== day.dayNumber) return "ferme";
  const before = course.days[course.days.indexOf(day) - 1];
  const at = before ? progress.find((row) => row.day_number === before.dayNumber)?.done_at : null;
  return at && civil(Date.parse(at)) >= civil(now) ? "demain" : "ouvert";
}

/** L'exercice est réussi et tous les points obligatoires sont cochés. */
export function canFinish(day: Shift180Day, checks: number[], passed: boolean): boolean {
  return passed && day.checklist.every((point) => !point.required || checks.includes(point.position));
}

/** Les jours civils où au moins un jour du parcours a été validé. */
export const activeDays = (progress: DayProgress[]) =>
  new Set(progress.flatMap((row) => (row.done_at ? [civil(Date.parse(row.done_at))] : [])));

/** Jours civils d'affilée avec au moins une validation. Hier compte encore. */
export function streakOf(progress: DayProgress[], now: number): number {
  const active = activeDays(progress);
  let day = civil(now);
  if (!active.has(day)) day -= 1;
  let count = 0;
  while (active.has(day)) {
    count += 1;
    day -= 1;
  }
  return count;
}

/** Le cours qu'on ouvre d'abord : le dernier où l'on a avancé, non terminé. */
export function leadCourse(courses: Course[], progress: DayProgress[]): Course | null {
  const done = doneDays(progress);
  const last = (course: Course) =>
    Math.max(0, ...progress.filter((row) => row.done_at && course.days.some((d) => d.dayNumber === row.day_number)).map((row) => Date.parse(row.done_at!)));
  const open = courses.filter((course) => standing(course, done).current);
  return [...(open.length ? open : courses)].sort((a, b) => last(b) - last(a) || a.month - b.month)[0] ?? null;
}

/** La plus longue suite de jours civils actifs, en cours ou passée. */
export function bestStreak(progress: DayProgress[]): number {
  const active = [...activeDays(progress)].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  active.forEach((day, i) => {
    run = i > 0 && active[i - 1] === day - 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export type CurvePoint = { at: number; count: number };

/**
 * Le total de jours validés, jour civil après jour civil jusqu'à aujourd'hui.
 * Au moins deux semaines : une courbe de deux points ne dit rien.
 */
export function curveOf(progress: DayProgress[], now: number): CurvePoint[] {
  const today = civil(now);
  const dates = progress.flatMap((row) => (row.done_at ? [Math.min(today, civil(Date.parse(row.done_at)))] : []));
  const start = Math.min(today - 13, ...dates);
  const points: CurvePoint[] = [];
  let count = 0;
  for (let day = start; day <= today; day += 1) {
    count += dates.filter((one) => one === day).length;
    points.push({ at: day * DAY_MS, count });
  }
  return points;
}

/** Comme Shift180 : on retire une validation tant qu'aucun jour suivant ne s'appuie dessus. */
export function canUndo(course: Course, day: Shift180Day, done: Set<number>): boolean {
  return done.has(day.dayNumber) && !course.days.some((one) => one.dayNumber > day.dayNumber && done.has(one.dayNumber));
}

export function recapText(done: number, total: number, streak: number): string {
  return `${done} jour${done > 1 ? "s" : ""} validé${done > 1 ? "s" : ""} sur ${total} avec Shift180.${streak > 1 ? `\n${streak} jours d’affilée.` : ""}\n\n#shift180`;
}

export function shareText(day: Shift180Day, done: number): string {
  return `Jour ${day.dayNumber} validé sur Shift180 : ${day.title}.\n${done} jour${done > 1 ? "s" : ""} au compteur.\n\n#shift180`;
}
