"use client";

import Link from "next/link";
import { FxIcon } from "@/components/flamme/FxIcon";
import type { Chapter } from "@/lib/shift180/lesson";

/** Le cours facultatif : douze chapitres, dans l'ordre qu'on veut. */
export function Chapters({ chapters, done }: { chapters: Chapter[]; done: number[] }) {
  return (
    <section className="s18-more">
      <h2 className="disp">Architecture des ordinateurs</h2>
      <p>Un cours en plus, à lire quand tu veux.</p>
      <ol className="s18-days">
        {chapters.map((one) => {
          const read = done.includes(one.number);
          return (
            <li key={one.number}>
              <Link href={`/shift180/cours/${one.number}`} data-state={read ? "fait" : undefined}>
                <b>{read ? <FxIcon name="check" size={16} /> : one.number}</b>
                <span>{one.title}</span>
                <small>{one.minutes} min</small>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** La licence demande de nommer l'auteur et de garder son texte à portée. */
export function Credits() {
  return (
    <p className="s18-credits">
      Jours 1 à 60 : cours d’<a href="https://github.com/ENFLESHHQ/Shift180" target="_blank" rel="noreferrer">Enflesh / Shift180</a>, repris avec son accord.{" "}
      <a href="/cours/shift180/LICENSE.txt" target="_blank" rel="noreferrer">Licence</a>. Jours 61 à 180, exercices corrigés et examens : écrits par DevNet. Vidéos de Grafikart.fr, Graven et leurs auteurs, sur YouTube.
    </p>
  );
}
