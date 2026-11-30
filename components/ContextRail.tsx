"use client";

/*
  Rail de contexte — la colonne de droite des écrans secondaires.

  Pourquoi ça existe : neuf écrans posaient une colonne de 720 px au centre
  d'un viewport de 1440 à 1920 px et laissaient le reste nu. La mesure donnait
  31 % de surface occupée à 1920 px. Élargir la colonne de lecture n'était pas
  la réponse — la longueur de ligne est une décision typographique assumée dans
  AppShell. La bonne réponse est de donner au reste de l'écran un rôle :
  les propriétés de ce qu'on regarde, ses compteurs, ses actions secondaires.

  Ce fichier est délibérément sobre : le rail ne doit pas devenir un second
  contenu concurrent. D'où un seul niveau de titre (label-micro), aucune
  ombre, un filet par section, et la règle du produit — l'action est pleine,
  l'information est en filet.
*/

import type { ReactNode } from "react";

import { Icon, type IconName } from "@/components/Icon";

/** Une ligne propriété → valeur, dans la voix monospace de la donnée. */
export function RailRow({
  label,
  value,
  tone = "plain",
  hideWhenZero = false,
}: {
  label: string;
  value: ReactNode;
  tone?: "plain" | "signal" | "muted";
  /**
   * Pour un compteur de contexte : à 0, il n'a rien à dire. Un rail
   * alignant cinq zéros a l'air cassé, et une donnée absente se montre
   * mieux par son silence que par un chiffre faux.
   */
  hideWhenZero?: boolean;
}) {
  if (hideWhenZero && (value === 0 || value === "0")) return null;
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="min-w-0 truncate font-mono text-12 text-chalk-4">
        {label}
      </span>
      <span
        className={`tnum shrink-0 font-mono text-12
          ${tone === "signal" ? "text-signal" : tone === "muted" ? "text-chalk-4" : "text-chalk-2"}`}
      >
        {value}
      </span>
    </div>
  );
}

/** Une section du rail : un label, un filet, du contenu. */
export function RailSection({
  title,
  children,
  action,
  onlyIf,
}: {
  title: string;
  children: ReactNode;
  /** Action discrète alignée sur le titre (un lien, jamais un bouton plein). */
  action?: ReactNode;
  /**
   * N'affiche pas le titre et son filet si la condition est fausse —
   * sinon une section vide ajoute une ligne de séparation sans rien dire.
   */
  onlyIf?: boolean;
}) {
  if (onlyIf === false) return null;
  return (
    <section className="border-t border-line-2 pt-3">
      <header className="mb-2 flex items-center justify-between gap-2">
        <h2 className="label-micro text-chalk-3">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

/**
 * Le conteneur. `sticky` et non `fixed` : le rail suit la page jusqu'en bas
 * de son propre parent, il ne flotte pas au-dessus du fil quand on défile.
 * Sous `shell`, il n'est jamais rendu — AppShell ne l'affiche qu'au-delà du
 * seuil coque.
 */
export function ContextRail({
  ariaLabel,
  children,
}: {
  ariaLabel: string;
  children: ReactNode;
}) {
  return (
    <aside
      aria-label={ariaLabel}
      className="sticky top-[calc(var(--h-topbar)+var(--h-banner,0px)+12px)] flex flex-col gap-4 pb-10"
    >
      {children}
    </aside>
  );
}

/** En-tête du rail : l'objet consulté, répété sous sa forme la plus utile. */
export function RailIdentity({
  name,
  handle,
  avatar,
  meta,
}: {
  name: string;
  handle?: string;
  avatar?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      {avatar}
      <div className="min-w-0">
        <p className="truncate text-13 font-semibold text-chalk">{name}</p>
        {handle && (
          <p className="truncate font-mono text-12 text-chalk-4">{handle}</p>
        )}
        {meta && <p className="mt-1 font-mono text-12 text-chalk-4">{meta}</p>}
      </div>
    </div>
  );
}

/** Une action secondaire du rail — en filet, pour ne pas concurrencer l'action principale. */
export function RailAction({
  icon,
  label,
  onClick,
  href,
  tone = "neutral",
}: {
  icon: IconName;
  label: string;
  onClick?: () => void;
  href?: string;
  tone?: "neutral" | "danger";
}) {
  const cls = `mo-press flex min-h-(--h-tap) w-full items-center gap-2 rounded-(--radius-chip) border px-2.5 text-left font-mono text-12 font-bold uppercase tracking-[0.12em] transition-colors duration-(--d-fast)
    ${tone === "danger"
      ? "border-line-3 text-chalk-3 hover:border-danger hover:text-danger"
      : "border-line-3 text-chalk-3 hover:border-signal hover:text-signal"}`;
  const inner = (
    <>
      <Icon name={icon} size={11} className="shrink-0" />
      <span className="min-w-0 truncate">{label}</span>
    </>
  );
  if (href) {
    return (
      <a href={href} className={cls}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}
