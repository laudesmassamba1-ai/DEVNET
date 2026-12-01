"use client";

import Link from "next/link";
import { useMemo } from "react";
import { DaIcon } from "@/components/da/DaIcon";
import { heatmap, todayKey } from "@/lib/gamification";
import type { FeedDensity } from "@/lib/ui-preferences";

/** Les quatre niveaux d'orange de la grille, en aplats pleins (§3). */
const GRID_LEVEL = ["da-heat0", "da-heat1", "da-heat2", "da-heat3"];

export function FeedRail({
  density,
  onDensity,
  tags,
  activeDays,
}: {
  density: FeedDensity;
  onDensity: (value: FeedDensity) => void;
  tags: { tag: string; count: number }[];
  /** Jours où le lecteur a publié (dates réelles de ses posts). */
  activeDays: string[];
}) {
  const views = [
    { value: "comfortable", label: "Vue cartes", icon: "grid" },
    { value: "compact", label: "Vue compacte", icon: "feed" },
  ] as const;

  return (
    <div className="da-rail__inner">
      <section className="da-rail__block" aria-labelledby="da-display">
        <div className="flex items-center justify-between">
          <h2 id="da-display" className="text-14 text-chalk-2">Affichage</h2>
          <div className="flex gap-0.5 rounded-(--radius-chip) border border-line bg-surface p-0.5">
            {views.map((view) => (
              <button
                key={view.value}
                type="button"
                onClick={() => onDensity(view.value)}
                aria-label={view.label}
                aria-pressed={density === view.value}
                title={view.label}
                className={`flex size-8 items-center justify-center rounded-(--radius-chip) transition-colors ${
                  density === view.value
                    ? "bg-surface-2 text-chalk"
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
        <h2 id="da-tags" className="text-14 text-chalk-2">Tendances</h2>
        {tags.length === 0 ? (
          <p className="mt-3 font-mono text-12 text-chalk-4">
            Aucun tag pour l’instant.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col">
            {tags.map((item) => (
              <li key={item.tag}>
                <Link
                  href={`/search?tag=${encodeURIComponent(item.tag)}`}
                  className="group/tag my-1 inline-flex items-center gap-2 rounded-(--radius-pill)
                    border border-line bg-surface-2/60 px-2.5 py-1 text-13 text-chalk
                    transition-[border-color,background-color] duration-(--d-fast)
                    hover:border-signal hover:bg-surface-2"
                >
                  <span className="font-mono">#{item.tag}</span>
                  <span className="tnum text-12 text-chalk-4">
                    {item.count} {item.count === 1 ? "post" : "posts"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Les contributeurs des dernières 24 h sont déjà la rangée de
          pilules sous la bannière : les remonter ici était la même donnée
          deux fois, à deux endroits de l'écran. */}

      <section className="da-rail__block" aria-labelledby="da-heat">
        <div className="flex items-baseline justify-between">
          <h2 id="da-heat" className="text-14 text-chalk-2">Contributions</h2>
          <span aria-hidden="true" className="font-mono text-12 text-chalk-4">7×12</span>
        </div>
        <DaHeatmap activeDays={activeDays} />
      </section>
    </div>
  );
}

/**
 * Grille de contributions du lecteur — les mêmes dates que la base.
 * Douze semaines (7×12, comme la maquette), cases de 9 px. Les jours
 * vides restent visibles : une grille qui n'en montre que les cases
 * actives ment sur la régularité.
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
