"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Avatar } from "@/components/Avatar";
import { DaIcon } from "@/components/da/DaIcon";
import { heatmap, todayKey } from "@/lib/gamification";
import type { StoryWithAuthor } from "@/lib/types";
import type { FeedDensity } from "@/lib/ui-preferences";

/** Les quatre niveaux de gris de la grille, en aplats pleins. */
const GRID_LEVEL = ["da-heat0", "da-heat1", "da-heat2", "da-heat3"];

export function FeedRail({
  density,
  onDensity,
  tags,
  activeDays,
  builders = [],
}: {
  density: FeedDensity;
  onDensity: (value: FeedDensity) => void;
  tags: { tag: string; count: number }[];
  /** Jours où le lecteur a publié (dates réelles de ses posts). */
  activeDays: string[];
  /** Personnes qui ont publié dans les 24 heures, avec leur comptage réel. */
  builders?: {
    authorId: string;
    author: StoryWithAuthor["author"];
    count: number;
  }[];
}) {
  const views = [
    { value: "comfortable", label: "Vue cartes", icon: "grid" },
    { value: "compact", label: "Vue compacte", icon: "feed" },
  ] as const;

  return (
    <div className="da-rail__inner">
      <section className="da-rail__block" aria-labelledby="da-display">
        <div className="flex items-center justify-between">
          <h2 id="da-display" className="da-rail__title">Affichage</h2>
          <div className="flex gap-0.5 rounded-(--radius-chip) border border-line bg-surface p-0.5">
            {views.map((view) => (
              <button
                key={view.value}
                type="button"
                onClick={() => onDensity(view.value)}
                aria-label={view.label}
                aria-pressed={density === view.value}
                title={view.label}
                /* La vue retenue s'inverse (blanc, encre) au lieu de
                   prendre un fond gris : un état choisi n'est pas un
                   état survolé. */
                className={`flex size-8 items-center justify-center rounded-(--radius-chip) transition-colors ${
                  density === view.value
                    ? "bg-chalk text-void"
                    : "text-chalk-4 hover:text-chalk"
                }`}
              >
                <DaIcon name={view.icon} size={16} />
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="da-rail__block" aria-labelledby="da-tags">
        <h2 id="da-tags" className="da-rail__title">Sujets qui montent</h2>
        {tags.length === 0 ? (
          <p className="mt-3 font-mono text-12 text-chalk-4">
            Aucun tag pour l’instant.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col">
            {tags.map((item) => (
              <li key={item.tag}>
                <Link
                  href={`/search?tag=${encodeURIComponent(item.tag)}`}
                  className="da-tr"
                >
                  <DaIcon name="chart" size={14} />
                  <span className="da-tr__name">#{item.tag}</span>
                  <span className="da-pill">{item.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Les bâtisseurs sont les personnes qui ont publié dans les
          24 heures, avec leur comptage réel. La rangée du haut du fil
          montre la dernière ligne de chacune ; ici on lit qui travaille,
          pas ce qu'ils ont écrit. */}
      {builders.length > 0 && (
        <section className="da-rail__block" aria-labelledby="da-builders">
          <h2 id="da-builders" className="da-rail__title">Bâtisseurs actifs</h2>
          <ul className="mt-1 flex flex-col">
            {builders.map((b) => (
              <li key={b.authorId}>
                <Link
                  href={`/u/${b.author?.pseudo ?? ""}`}
                  className="da-build"
                  aria-label={`${b.author?.pseudo ?? "inconnu"}, ${b.count} publication${b.count > 1 ? "s" : ""} dans les 24 heures`}
                >
                  <Avatar
                    handle={b.author?.pseudo}
                    name={b.author?.prenom}
                    src={b.author?.avatar_url}
                    className="size-8 shrink-0 rounded-full border-0"
                  />
                  <span className="da-build__name">{b.author?.pseudo ?? "inconnu"}</span>
                  <span className="da-build__dot" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="da-rail__block" aria-labelledby="da-heat">
        <div className="flex items-baseline justify-between">
          <h2 id="da-heat" className="da-rail__title">Activité de contribution</h2>
          <span aria-hidden="true" className="font-mono text-12 text-chalk-4">12 sem.</span>
        </div>
        <DaHeatmap activeDays={activeDays} />
      </section>
    </div>
  );
}

/**
 * Grille d'activité du lecteur — les mêmes dates que la base.
 * Douze semaines, cases de 9 px. Les jours vides restent visibles : une
 * grille qui n'en montre que les cases actives ment sur la régularité.
 */
function DaHeatmap({ activeDays }: { activeDays: string[] }) {
  const { cells } = useMemo(() => heatmap(activeDays, todayKey(), 12), [activeDays]);
  const flat = useMemo(() => cells.flat().filter((c) => !c.future), [cells]);
  return (
    <div className="da-heat-grid mt-3 justify-between gap-[3px]">
      {flat.map((c) => (
        <span
          key={c.day}
          className={`da-heat-cell border ${GRID_LEVEL[c.level]}`}
        />
      ))}
    </div>
  );
}
