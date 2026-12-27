"use client";

import { FxIcon } from "@/components/flamme/FxIcon";
import { Courbe } from "@/components/shift180/Courbe";
import { toneOf } from "@/components/shift180/CourseList";
import { activeDays, bestStreak, curveOf, doneDays, standing, streakOf, type Course, type DayProgress, type Shift180Day } from "@/lib/shift180/course";

const WHEN = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "long", timeZone: "Africa/Brazzaville" });

/** Tout ce qu'on a fait : le total, le rythme, chaque mois, puis l'historique. */
export function Bilan({
  courses,
  progress,
  now,
  onRead,
  onShare,
  onBrowse,
}: {
  courses: Course[];
  progress: DayProgress[];
  now: number;
  onRead: (day: Shift180Day) => void;
  onShare: () => void;
  onBrowse: () => void;
}) {
  const done = doneDays(progress);
  const days = courses.flatMap((course) => course.days);
  const total = days.length;
  const count = days.filter((day) => done.has(day.dayNumber)).length;
  const past = progress
    .filter((row) => row.done_at)
    .sort((a, b) => Date.parse(b.done_at!) - Date.parse(a.done_at!))
    .flatMap((row) => {
      const day = days.find((one) => one.dayNumber === row.day_number);
      return day ? [{ day, at: row.done_at! }] : [];
    });

  if (count === 0) {
    return (
      <section className="s18-step">
        <h2 className="disp">Pas encore de résultats</h2>
        <p>Valide ton premier jour pour voir ta progression.</p>
        <button type="button" className="btn pri lg" onClick={onBrowse}>Voir le programme</button>
      </section>
    );
  }

  return (
    <div className="s18-sum">
      <section className="s18-sum__top" aria-label="Total">
        <p className="s18-sum__n">
          <b className="disp">{count}</b>
          <span>jour{count > 1 ? "s" : ""} validé{count > 1 ? "s" : ""} sur {total}</span>
        </p>
        <button type="button" className="btn pri" onClick={onShare}>
          <FxIcon name="share" size={18} />
          Partager
        </button>
        <Courbe points={curveOf(progress, now)} />
        <dl>
          <div><dt>Série en cours</dt><dd>{streakOf(progress, now)} j</dd></div>
          <div><dt>Meilleure série</dt><dd>{bestStreak(progress)} j</dd></div>
          <div><dt>Jours actifs</dt><dd>{activeDays(progress).size}</dd></div>
        </dl>
      </section>

      <section>
        <h2 className="disp">Mois par mois</h2>
        <ul className="s18-months">
          {courses.map((course) => {
            const at = standing(course, done);
            return (
              <li key={course.month} style={toneOf(course.month)}>
                <span>Mois {course.month}</span>
                <i aria-hidden="true"><i style={{ transform: `scaleX(${at.done / at.total})` }} /></i>
                <b>{at.done} sur {at.total}</b>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="disp">Historique</h2>
        <ol className="s18-days">
          {past.map(({ day, at }) => (
            <li key={day.dayNumber} style={toneOf(day.monthNumber)}>
              <button type="button" data-state="fait" onClick={() => onRead(day)}>
                <b>{day.dayNumber}</b>
                <span>{day.title}</span>
                <small>{WHEN.format(Date.parse(at))}</small>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
