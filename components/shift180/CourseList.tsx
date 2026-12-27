"use client";

import { useState, type CSSProperties } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { dayState, doneDays, standing, type Course, type DayProgress, type DayState, type Shift180Day } from "@/lib/shift180/course";

export const toneOf = (month: number) =>
  ({ "--bgc": `var(--av-${month})`, "--fgc": `var(--av-${month}-fg)` }) as CSSProperties;

const STATE: Record<DayState, string> = { fait: "Validé", ouvert: "À faire", demain: "Demain", ferme: "" };

/** Tout le parcours : chaque mois s'ouvre sur ses jours, suivi ou non. */
export function CourseList({
  courses,
  followed,
  progress,
  now,
  first,
  onRead,
  onFollow,
  onLeave,
}: {
  courses: Course[];
  followed: number[];
  progress: DayProgress[];
  now: number;
  /** Le mois déplié à l'arrivée. */
  first: number | null;
  onRead: (day: Shift180Day) => void;
  onFollow: (month: number) => void;
  onLeave: (month: number) => void;
}) {
  const [open, setOpen] = useState<number | null>(first);
  const done = doneDays(progress);
  return (
    <ul className="s18-courses">
      {courses.map((course) => {
        const mine = followed.includes(course.month);
        const at = standing(course, done);
        const shown = open === course.month;
        return (
          <li key={course.month} style={toneOf(course.month)}>
            <div className="s18-courses__row">
              <button
                type="button"
                className="s18-courses__main"
                aria-expanded={shown}
                aria-controls={`s18-mois-${course.month}`}
                onClick={() => setOpen(shown ? null : course.month)}
              >
                <b className="s18-num" aria-hidden="true">{course.month}</b>
                <span className="s18-courses__txt">
                  <b>
                    Mois {course.month}
                    <FxIcon name="chev" size={17} />
                  </b>
                  <span>{course.days[0].title}</span>
                  <small>{at.done > 0 ? `${at.done} sur ${at.total} jours` : `${at.total} jours`}</small>
                </span>
              </button>
              <button
                type="button"
                className={`btn ${mine ? "soft" : "pri"}`}
                aria-pressed={mine}
                aria-label={mine ? `Ne plus suivre le mois ${course.month}` : `Suivre le mois ${course.month}`}
                onClick={() => (mine ? onLeave(course.month) : onFollow(course.month))}
              >
                <FxIcon name={mine ? "check" : "plus"} size={17} />
                <Swap>{mine ? "Suivi" : "Suivre"}</Swap>
              </button>
            </div>
            {shown ? (
              <ol id={`s18-mois-${course.month}`} className="s18-days">
                {course.days.map((day) => {
                  const state = dayState(course, day, progress, now);
                  return (
                    <li key={day.dayNumber}>
                      <button type="button" data-state={state} onClick={() => onRead(day)}>
                        <b>{state === "fait" ? <FxIcon name="check" size={16} /> : day.dayNumber}</b>
                        <span>{day.title}</span>
                        {state === "fait" || (mine && STATE[state]) ? <small>{STATE[state]}</small> : null}
                      </button>
                    </li>
                  );
                })}
              </ol>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
