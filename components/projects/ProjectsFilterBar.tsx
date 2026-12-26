"use client";

import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { Motion } from "@/components/Motion";
import {
  PROJECT_STAGES,
  SEEKING_ROLES,
  type ProjectFilters,
  type ProjectStage,
  type SeekingRole,
} from "@/lib/match";

/** Les filtres des projets : une rangée de puces, une icône de couleur par critère. */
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
  const field = (
    label: string,
    icon: FxIconName,
    tone: number,
    value: string,
    onChange: (value: string) => void,
    options: { id: string; label: string }[],
    all: string,
  ) => (
    <label
      className={`chip dn-select${value ? " on" : ""}`}
      style={{ "--dot": `var(--av-${tone})` } as React.CSSProperties}
    >
      <FxIcon name={icon} size={16} />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.label}</option>
        ))}
      </select>
    </label>
  );

  return (
    <Motion role="none" delay={80}>
      <div className="tags" data-overflow-ok role="group" aria-label="Filtrer les projets">
        <button
          type="button"
          onClick={() => onToggle("seekingOnly", true)}
          aria-pressed={filters.seekingOnly}
          className={`chip${filters.seekingOnly ? " on" : ""}`}
          style={{ "--dot": "var(--av-1)" } as React.CSSProperties}
        >
          <FxIcon name={filters.seekingOnly ? "check" : "users"} size={16} />
          Recrute
        </button>
        {field("Langage", "code", 2, filters.language, (v) => onSet("language", v),
          languages.map((l) => ({ id: l, label: l })), "Langage")}
        {field("Rôle", "user", 5, filters.role, (v) => onSet("role", v as SeekingRole | ""), SEEKING_ROLES, "Rôle")}
        {field("Stade", "trend", 4, filters.stage, (v) => onSet("stage", v as ProjectStage | ""),
          PROJECT_STAGES.map((s) => ({ id: s.id, label: `Dès ${s.label}` })), "Stade")}
        {active > 0 && (
          <button type="button" onClick={onReset} className="chip">
            <FxIcon name="x" size={15} />
            Tout voir
          </button>
        )}
      </div>
    </Motion>
  );
}
