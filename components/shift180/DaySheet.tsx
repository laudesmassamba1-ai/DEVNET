"use client";

import Link from "next/link";
import { Sheet } from "@/components/Sheet";
import { FxIcon } from "@/components/flamme/FxIcon";
import { toneOf } from "@/components/shift180/CourseList";
import type { DayState, Shift180Day } from "@/lib/shift180/course";

/**
 * Un jour du programme, à lire avant d'y être : ce qu'on y apprend et ce qu'il
 * faudra savoir faire. L'action dépend d'où l'on en est.
 */
export function DaySheet({
  day,
  state,
  followed,
  open,
  onClose,
  onGo,
  onFollow,
}: {
  day: Shift180Day;
  state: DayState;
  followed: boolean;
  open: boolean;
  onClose: () => void;
  onGo: () => void;
  onFollow: () => void;
}) {
  const here = followed && state !== "ferme";
  return (
    <Sheet open={open} onClose={onClose} title={`Jour ${day.dayNumber}`}>
      <div className="s18-read" style={toneOf(day.monthNumber)}>
        <h3 className="disp">{day.title}</h3>
        {day.checklist.length > 0 ? (
          <>
            <h4>Ce que tu vas faire</h4>
            <ul>
              {day.checklist.map((point) => (
                <li key={point.position}>
                  {point.label}
                  {point.required ? null : <small> (facultatif)</small>}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <Link className="s18-read__open" href={`/shift180/jour/${day.dayNumber}`}>
          <FxIcon name="course" size={19} />
          Lire la leçon
        </Link>
        {here ? (
          <button type="button" className="btn pri lg" onClick={onGo}>
            <FxIcon name={state === "fait" ? "check" : "play"} size={19} />
            {state === "fait" ? "Revoir ce jour" : state === "demain" ? "Voir ce jour" : "Commencer ce jour"}
          </button>
        ) : followed ? (
          <p className="s18-read__wait">Valide d’abord le jour précédent, puis reviens le lendemain.</p>
        ) : (
          <button type="button" className="btn pri lg" onClick={onFollow}>
            <FxIcon name="plus" size={19} />
            Suivre le mois {day.monthNumber}
          </button>
        )}
      </div>
    </Sheet>
  );
}
