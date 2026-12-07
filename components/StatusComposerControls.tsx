"use client";

/**
 * Contrôles de l'éditeur de statut : une entrée d'outil (icône + mot) et un
 * réglage (nom + valeur). Purement présentationnels : l'état reste dans
 * `StatusComposer`.
 */
import { Icon, type IconName } from "@/components/Icon";

/** Une entrée de la ligne d'outils : icône au-dessus, mot en dessous. */
export function ToolItem({
  label,
  icon,
  onClick,
  active = false,
  disabled = false,
  title,
}: {
  label: string;
  icon: IconName;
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
      aria-disabled={disabled || undefined}
      title={title}
      className={`status-tool ${active ? "is-active" : ""}`}
    >
      <span className="status-tool__icon">
        <Icon name={icon} size={18} />
      </span>
      <span className="status-tool__label">{label}</span>
    </button>
  );
}

/**
 * Un réglage : le nom reste lisible à côté de sa valeur, pour qu'un cycle
 * ne demande pas de le presser pour savoir ce qu'il règle.
 */
export function Setting({
  label,
  hint,
  icon,
  onClick,
  active = false,
  disabled = false,
  title,
}: {
  label: string;
  hint: string;
  icon: IconName;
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
      aria-label={`${hint} — ${label}`}
      title={title}
      className={`status-setting min-w-0 flex-1 ${active ? "is-active" : ""}`}
    >
      <Icon name={icon} size={14} />
      <span className="status-setting__label truncate capitalize">{label}</span>
    </button>
  );
}

/** Pastille de couleur d'encre, sélectionnable. */
export function Swatch({
  label,
  cssVar,
  selected,
  onClick,
}: {
  label: string;
  cssVar: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`Couleur ${label}`}
      title={label}
      className={`status-swatch ${selected ? "is-active" : ""}`}
    >
      <span
        aria-hidden="true"
        className="status-swatch__dot"
        style={{ background: `var(${cssVar})` }}
      />
    </button>
  );
}
