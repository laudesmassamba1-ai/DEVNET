"use client";

import { Icon } from "@/components/Icon";
import { Section } from "@/components/Section";
import { challengeXp } from "@/lib/challenges";
import type { Challenge } from "@/lib/challenges";

/**
 * Les défis du jour, affichés.
 *
 * Trois cartes, une par défi — c'est le format du panneau de quêtes
 * (`ProgressPanel`), et il le garde : un écran qui aurait son propre
 * style de compteur serait le seul à ne pas ressembler à DevNet. La
 * marque d'accompli est un check plein, la progression une barre — les
 * mêmes lignes que les badges, pour la même promesse visuelle.
 *
 * Ce panneau vit sur l'onglet **Progrès** du profil, à côté des succès et
 * de la collection. Dans le fil, il n'apparaît pas : l'alerte du jour
 * reste accessible dans le centre de notifications, sans interrompre la
 * lecture.
 *
 * `` anime la barre à l'entrée : c'est une jauge, et la classe
 * documentée dans `globals.css` dit « réservée aux jauges et aux traits
 * de progression ».
 */
export function ChallengePanel({ challenges }: { challenges: Challenge[] }) {
  if (!challenges.length) return null;

  const gain = challengeXp(challenges);

  return (
    <Section icon="target" title="Défis du jour" tone={3} aside={gain > 0 ? `+${gain} XP` : undefined}>
      <ul className="mt-2">
        {challenges.map((c) => {
          const pct = c.target > 0 ? Math.round((c.progress / c.target) * 100) : 0;
          return (
            <li
              key={c.id}
              className="border-b border-line-2 py-3.5 last:border-0 last:pb-0"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-[13px] ${c.done ? "bg-signal text-void" : "bg-surface-2 text-chalk-2"}`}
                >
                  <Icon name={c.done ? "check" : c.icon} size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className={`text-15 font-semibold text-chalk`}>
                      {c.label}
                    </span>
                    {c.difficulty > 1 && (
                      <span className="text-13 font-semibold text-signal">
                        ×{c.difficulty}
                      </span>
                    )}
                    <span className="tnum ml-auto shrink-0 text-13 text-chalk-3">
                      {c.progress}/{c.target} · {c.xp} XP
                    </span>
                  </span>
                  <span className="mt-0.5 block text-14 leading-snug text-chalk-3">
                    {c.hint}
                  </span>
                </span>
              </div>
              {!c.done && pct > 0 && (
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-[var(--radius-pill)] bg-line">
                  <div
                    className="h-full rounded-[var(--radius-pill)] bg-signal"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
