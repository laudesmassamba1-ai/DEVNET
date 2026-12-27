"use client";

import type { CSSProperties } from "react";
import type { DayState, Shift180Day } from "@/lib/shift180/course";

const COLS = 6;
const STEP = 60;
const EDGE = 34;

/** La place du jour `i` : une ligne vers la droite, la suivante vers la gauche. */
function spot(i: number) {
  const row = Math.floor(i / COLS);
  const col = i % COLS;
  return { x: EDGE + (row % 2 ? COLS - 1 - col : col) * STEP, y: EDGE + row * STEP };
}

/** Le tracé d'un jour au suivant ; le demi-tour se prend par l'extérieur. */
function leg(i: number) {
  const a = spot(i);
  const b = spot(i + 1);
  if (a.y === b.y) return `L${b.x} ${b.y}`;
  const out = a.x > EDGE ? 1 : -1;
  return `C${a.x + out * 32} ${a.y} ${b.x + out * 32} ${b.y} ${b.x} ${b.y}`;
}

const WORDS: Record<DayState, string> = {
  fait: "validé",
  ouvert: "à faire",
  demain: "s'ouvre demain",
  ferme: "pas encore ouvert",
};

/**
 * Le chemin d'un cours : un trait qui serpente de jour en jour.
 *
 * Valider un jour allonge le trait jusqu'au suivant. Rien d'autre ne bouge :
 * la distance parcourue est l'image de la progression. Un jour fermé se lit
 * quand même : l'écran décide quoi montrer.
 */
export function Chemin({
  days,
  states,
  open,
  onOpen,
}: {
  days: Shift180Day[];
  states: DayState[];
  open: number;
  onOpen: (day: number) => void;
}) {
  const last = days.length - 1;
  const width = EDGE * 2 + STEP * (COLS - 1);
  const height = EDGE * 2 + STEP * Math.floor(last / COLS);
  const d = `M${spot(0).x} ${spot(0).y}${Array.from({ length: last }, (_, i) => leg(i)).join("")}`;
  const done = states.filter((state) => state === "fait").length;
  const share = last > 0 ? Math.min(done, last) / last : done;

  return (
    <ol className="s18-way" style={{ aspectRatio: `${width} / ${height}` }}>
      <li role="presentation" aria-hidden="true">
        <svg viewBox={`0 0 ${width} ${height}`} fill="none">
          <path d={d} className="s18-way__bed" />
          <path d={d} className="s18-way__run" pathLength={1} style={{ strokeDashoffset: 1 - share }} data-none={done === 0 || undefined} />
        </svg>
      </li>
      {days.map((day, i) => {
        const { x, y } = spot(i);
        const state = states[i];
        return (
          <li key={day.dayNumber} style={{ left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%` } as CSSProperties}>
            <button
              type="button"
              data-state={state}
              aria-current={day.dayNumber === open ? "step" : undefined}
              aria-label={`Jour ${day.dayNumber}, ${day.title} : ${WORDS[state]}`}
              onClick={() => onOpen(day.dayNumber)}
            >
              {day.dayNumber}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
