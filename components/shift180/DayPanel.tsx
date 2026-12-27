"use client";

import Link from "next/link";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { canFinish, type DayState, type Shift180Day } from "@/lib/shift180/course";

/** Le jour ouvert : ce qu'on apprend, ce qu'on coche, puis on valide. */
export function DayPanel({
  day,
  state,
  checks,
  passed,
  busy,
  undo,
  lesson,
  onCheck,
  onFinish,
  onShare,
}: {
  day: Shift180Day;
  state: DayState;
  checks: number[];
  /** L'exercice du jour est réussi. */
  passed: boolean;
  busy: boolean;
  /** Retire la validation, si la règle le permet. */
  undo?: () => void;
  /** L'adresse de la leçon ; absente quand on est déjà dedans. */
  lesson?: string;
  onCheck: (position: number, on: boolean) => void;
  onFinish: () => void;
  onShare: () => void;
}) {
  const done = state === "fait";
  const ready = canFinish(day, checks, passed);
  const left = day.checklist.filter((point) => point.required && !checks.includes(point.position)).length;

  return (
    <section className="s18-day" aria-labelledby="s18-day-title">
      {lesson ? (
        <p className="s18-day__n">
          Jour <Swap>{day.dayNumber}</Swap>
        </p>
      ) : null}
      <h2 id="s18-day-title" className="disp">{lesson ? day.title : done ? "Jour validé" : "Avant de valider"}</h2>
      {lesson ? (
        <Link className="s18-go s18-open" href={lesson}>
          <FxIcon name="course" size={20} />
          {done ? "Relire la leçon" : "Lire la leçon"}
        </Link>
      ) : null}

      {day.checklist.length > 0 && state !== "demain" ? (
        <ul>
          {day.checklist.map((point) => {
            const on = done || checks.includes(point.position);
            return (
              <li key={point.position}>
                <label>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={done}
                    onChange={(event) => onCheck(point.position, event.target.checked)}
                  />
                  <svg viewBox="0 0 26 26" width="26" height="26" fill="none" aria-hidden="true">
                    <rect x="1.5" y="1.5" width="23" height="23" rx="8" />
                    <path d="m7.5 13.5 4 4 7-8.500" pathLength={1} />
                  </svg>
                  <span>
                    {point.label}
                    {point.required ? null : <small> (facultatif)</small>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : null}

      {state === "demain" ? (
        <p className="s18-day__wait">Tu pourras valider ce jour demain.</p>
      ) : (
        <div className="s18-day__go">
          <button type="button" className="s18-go" disabled={!done && (!ready || busy)} onClick={done ? onShare : onFinish}>
            <FxIcon name={done ? "share" : "check"} size={20} />
            <Swap>{done ? "Partager sur le fil" : "Valider le jour"}</Swap>
          </button>
          {done && undo ? (
            <button type="button" className="s18-undo" disabled={busy} onClick={undo}>Retirer la validation</button>
          ) : null}
          {!done && !ready ? (
            <span>
              {[passed ? "" : lesson ? "Réussis l’exercice de la leçon" : "Réussis l’exercice", left === 0 ? "" : left === 1 ? "coche le dernier point" : `coche les ${left} points`].filter(Boolean).join(", puis ").replace(/^c/, "C")}
            </span>
          ) : null}
        </div>
      )}
    </section>
  );
}
