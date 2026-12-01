"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { Kbd } from "@/components/ui/Kbd";
import { heatmap, todayKey } from "@/lib/gamification";
import type { StoryWithAuthor } from "@/lib/types";
import type { FeedDensity } from "@/lib/ui-preferences";

/** Les quatre niveaux d'orange de la grille, en aplats pleins (§3). */
const GRID_LEVEL = ["da-heat0", "da-heat1", "da-heat2", "da-heat3"];

export function FeedRail({
  density,
  onDensity,
  tags,
  contributors,
  activeDays,
}: {
  density: FeedDensity;
  onDensity: (value: FeedDensity) => void;
  tags: { tag: string; count: number }[];
  /** Auteurs réels des dernières 24 h (issus des stories, jamais inventés). */
  contributors: { authorId: string; author: StoryWithAuthor["author"] }[];
  /** Jours où le lecteur a publié (dates réelles de ses posts). */
  activeDays: string[];
}) {
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const views = [
    { value: "comfortable", label: "Vue cartes", icon: "grid" },
    { value: "compact", label: "Vue compacte", icon: "menu" },
  ] as const;

  return (
    <div className="da-rail__inner">
      <form action="/search" role="search" className="da-search">
        <label htmlFor="da-search" className="sr-only">
          Rechercher sur DevNet
        </label>
        <Icon name="search" size={16} strokeWidth={1.6} className="text-chalk-4" />
        <input
          ref={search}
          id="da-search"
          name="q"
          type="search"
          placeholder="Rechercher"
          className="min-w-0 flex-1 bg-transparent text-14 text-chalk placeholder:text-chalk-4"
        />
        <Kbd>⌘K</Kbd>
      </form>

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
                <Icon name={view.icon} size={16} strokeWidth={1.75} />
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
                  className="flex items-center justify-between py-1.5 text-14 text-chalk transition-colors hover:text-or"
                >
                  <span>#{item.tag}</span>
                  <span className="font-mono text-12 text-chalk-4">
                    {item.count} {item.count === 1 ? "post" : "posts"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {contributors.length > 0 && (
        <section className="da-rail__block" aria-labelledby="da-actifs">
          <h2 id="da-actifs" className="text-14 text-chalk-2">Actifs · 24 h</h2>
          <ul className="mt-3 flex flex-col gap-1">
            {contributors.slice(0, 5).map((c) => (
              <li key={c.authorId} className="flex items-center gap-2.5 py-1">
                <Avatar
                  handle={c.author?.pseudo}
                  name={c.author?.prenom}
                  src={c.author?.avatar_url}
                  className="size-6 shrink-0 border-0"
                />
                <span className="min-w-0 truncate font-mono text-12 text-chalk">
                  {c.author?.pseudo ?? "?"}
                </span>
                {/* Carré de statut + texte caché : jamais la couleur seule. */}
                <span className="da-live ml-auto shrink-0" />
                <span className="sr-only">a publié ces 24 dernières heures</span>
              </li>
            ))}
          </ul>
        </section>
      )}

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
