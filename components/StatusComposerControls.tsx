"use client";

/**
 * Contrôles de l'éditeur de statut : une entrée d'outil (icône + mot), un
 * réglage (nom + valeur), une encre. Purement présentationnels : l'état reste
 * dans `StatusComposer`.
 */
import type { CSSProperties } from "react";
import { Icon, type IconName } from "@/components/Icon";

/** Une entrée d'outil : son icône sur sa couleur, son mot. */
export function ToolItem({
  label,
  icon,
  tone,
  onClick,
  active = false,
  disabled = false,
  title,
}: {
  label: string;
  icon: IconName;
  /** Une des six teintes de la maison. */
  tone: number;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={title}
      className="st-tool"
      style={{ "--bgc": `var(--av-${tone})`, "--fgc": `var(--av-${tone}-fg)` } as CSSProperties}
    >
      <span>{icon === "gif" ? <b aria-hidden="true">GIF</b> : <Icon name={icon} size={22} />}</span>
      {label}
    </button>
  );
}

/** Un réglage : sa valeur se lit sans avoir à le presser. */
export function Setting({
  label,
  hint,
  icon,
  onClick,
  active = false,
  disabled = false,
}: {
  label: string;
  hint: string;
  icon: IconName;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={active} aria-label={`${hint} : ${label}`} title={hint} className="st-set">
      <Icon name={icon} size={17} />
      <span>{label}</span>
    </button>
  );
}

/** Pastille d'encre. */
export function Swatch({ label, cssVar, selected, onClick }: { label: string; cssVar: string; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} aria-label={`Couleur ${label}`} title={label} className="st-ink">
      <span aria-hidden="true" style={{ background: `var(${cssVar})` }} />
    </button>
  );
}
