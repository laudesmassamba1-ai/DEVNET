"use client";

import { useId, useState } from "react";
import { SlideMark } from "@/components/flamme/SlideMark";
import { toneOf } from "@/components/shift180/CourseList";
import { Essai } from "@/components/shift180/Essai";
import { Exercice } from "@/components/shift180/Exercice";
import { Mission, Terminal } from "@/components/shift180/Terminal";
import type { Lesson } from "@/lib/shift180/lesson";

/* Un projet déjà ouvert : `node bonjour.js` répond dès la première commande. */
const EMPTY = JSON.stringify({ "bonjour.js": 'console.log("Bonjour depuis Node");\n', "README.md": "# Mon projet\n" });

/** L'atelier d'une leçon : l'exercice corrigé, le code du cours à essayer, et un terminal libre. */
export function Atelier({
  day,
  me,
  month,
  exercise,
  code,
  passed,
  onPass,
}: {
  day: number;
  me: string | null;
  month: number;
  exercise: Lesson["exercise"] | null;
  code: Lesson["code"];
  passed: boolean;
  onPass?: (code: string) => Promise<boolean>;
}) {
  const id = useId();
  const views = [
    ...(exercise ? ([["exercice", "Exercice"]] as const) : []),
    ...(code ? ([["essai", "Code du cours"]] as const) : []),
    ...(exercise && exercise.kind !== "terminal" ? ([["terminal", "Terminal"]] as const) : []),
  ];
  const [view, setView] = useState<string>(views[0][0]);
  const pass = onPass ?? (async () => true);

  return (
    <section className="s18-lab" style={toneOf(month)} aria-label="Atelier">
      {views.length > 1 ? (
        <div className="da-tabs s18-tabs">
          <div className="da-tabs__list" role="tablist" aria-label="Atelier">
            <SlideMark on={view} />
            {views.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`${id}-${key}`}
                aria-selected={view === key}
                aria-controls={`${id}-vue`}
                className={`da-tabs__item${view === key ? " da-tabs__item--on" : ""}`}
                onClick={() => setView(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div id={`${id}-vue`} className="s18-lab__view" {...(views.length > 1 ? { role: "tabpanel", "aria-labelledby": `${id}-${view}` } : {})}>
        {view === "terminal" ? (
          <Terminal before={EMPTY} />
        ) : view === "essai" && code ? (
          <Essai code={code} day={day} />
        ) : exercise?.kind === "terminal" ? (
          <Mission day={day} exercise={exercise} passed={passed} onPass={pass} />
        ) : exercise ? (
          <Exercice day={day} me={me} exercise={exercise} passed={passed} onPass={pass} />
        ) : null}
      </div>
    </section>
  );
}
