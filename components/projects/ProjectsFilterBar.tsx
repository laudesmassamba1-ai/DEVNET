"use client";

import { Icon } from "@/components/Icon";
import { Motion } from "@/components/Motion";
import {
  PROJECT_STAGES,
  SEEKING_ROLES,
  type ProjectFilters,
  type ProjectStage,
  type SeekingRole,
} from "@/lib/match";

/**
 * La barre de filtres des projets — extraite de la page.
 *
 * Un seul bloc, un seul but : dire à quoi sert chaque champ, à la même
 * hauteur, avec la même monospace. Rien ici ne connaît la page.
 */
export function ProjectsFilterBar({
  filters,
  active,
  languages,
  onToggle,
  onSet,
  onReset,
}: {
  filters: ProjectFilters;
  active: number;
  languages: string[];
  onToggle: <K extends keyof ProjectFilters>(key: K, value: ProjectFilters[K]) => void;
  onSet: <K extends keyof ProjectFilters>(key: K, value: ProjectFilters[K]) => void;
  onReset: () => void;
}) {
  const selectClass =
    "h-11 w-full min-w-0 rounded-(--radius-chip) border border-line-2 bg-surface pl-2.5 pr-7 sm:w-auto sm:px-2.5 " +
    "font-mono text-12 text-chalk-2 shadow-sh-1 focus:border-signal";

  return (
    <Motion role="slide" delay={80}>
      {/* À 390 px, ces trois `<select>` se repliaient sur trois lignes et
          consommaient tout l'écran avant le premier résultat : on scrollait
          pour trouver la liste qu'on était venu chercher. La rangée devient
          une ligne qui défile — `shrink-0` sur chaque champ empêche
          l'écrasement, et le défilement latéral est le geste naturel d'un
          rail de filtres. */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <span className="col-span-2 inline-flex items-center gap-1.5 font-mono text-12 uppercase tracking-[0.12em] text-chalk-4 sm:col-span-1">
          <Icon name="search" size={12} />
          filtrer
        </span>

        <select
          aria-label="Langage"
          value={filters.language}
          onChange={(e) => onSet("language", e.target.value)}
          className={selectClass}
        >
          <option value="">Langages</option>
          {languages.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>

        <select
          aria-label="Stade"
          value={filters.stage}
          onChange={(e) => onSet("stage", e.target.value as ProjectStage | "")}
          className={selectClass}
        >
          <option value="">Stades</option>
          {PROJECT_STAGES.map((s) => (
            <option key={s.id} value={s.id}>au moins : {s.label}</option>
          ))}
        </select>

        <select
          aria-label="Rôle"
          value={filters.role}
          onChange={(e) => onSet("role", e.target.value as SeekingRole | "")}
          className={selectClass}
        >
          <option value="">Rôles</option>
          {SEEKING_ROLES.map((r) => (
            <option key={r.id} value={r.id}>{r.label}</option>
          ))}
        </select>

        {/* Ce bouton est un **filtre activable**, posé à côté de trois
            `<select>`. Même hauteur, même bordure, même monospace : il se
            confondait avec eux, et son `aria-pressed` était le seul indice.
            Une coche explicite l'état — un filtre actif doit se voir sans
            qu'on compare deux bordures. */}
        <button
          type="button"
          onClick={() => onToggle("seekingOnly", true)}
          aria-pressed={filters.seekingOnly}
className={`mo-press inline-flex h-11 w-full items-center justify-start gap-2 rounded-(--radius-chip) border px-3 sm:justify-center sm:w-auto
font-mono text-12 transition-colors ${filters.seekingOnly
? "border-signal bg-signal/15 text-signal-d"
: "border-line-3 text-chalk-2 hover:border-signal"}`}
        >
<span
  aria-hidden="true"
  className="flex size-3.5 shrink-0 items-center justify-center border border-current"
>
  {filters.seekingOnly && (
    <Icon name="check" size={10} strokeWidth={2.8} />
  )}
</span>
<span>recrute</span>
        </button>

        {active > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="mo-press inline-flex h-11 items-center gap-1 rounded-(--radius-chip)
              px-2 font-mono text-12 text-chalk-4 transition-colors hover:text-danger"
          >
            <Icon name="close" size={11} strokeWidth={2} />
            tout voir ({active})
          </button>
        )}
      </div>
    </Motion>
  );
}