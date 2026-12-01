"use client";

import { Icon } from "./Icon";
import { LoadingLogo } from "./LoadingLogo";

import { avatarSpec } from "@/lib/ui/avatar";

const SIZE = {
  /** Pastille de présence (liste d'édition, fil d'équipe). */
  xs: "size-5",
  sm: "size-8",
  md: "size-10",
  lg: "size-18 border-(--bw-thin)",
  xl: "size-14",
} as const;

/**
 * Avatar géométrique déterministe.
 *
 * Pas d'initiale sur un pastel : la même personne garde la même
 * composition, et deux personnes ne se ressemblent pas par hasard.
 * Une photo, quand elle existe, occupe le même cadre carré.
 */
export function Avatar({
  name,
  color,
  handle,
  src,
  size = "sm",
  className = "",
}: {
  name?: string | null;
  /**
   * Choix du profil (`avatar_color`) : fixe le fond de la composition.
   * Conservé pour les ~40 appelants qui le renseignent déjà ; sans lui,
   * le sélecteur de couleur du profil ne changeait plus rien à l'écran.
   */
  color?: string | null;
  /** Identité stable ; le prénom seul peut collisionner. */
  handle?: string | null;
  /** Photo de profil ; la composition reste le repli. */
  src?: string | null;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const spec = avatarSpec(handle ?? name ?? "devnet", color);

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center overflow-hidden
        rounded-(--radius-card) border border-line bg-surface
        ${SIZE[size]} ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar déjà dimensionné, URL média arbitraire
        <img src={src} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        <svg viewBox="0 0 68 68" className="size-full" aria-hidden="true">
          <rect width="68" height="68" fill={spec.bg} />
          {spec.composition === 0 && (
            <>
              <path d="M0 0h68a34 34 0 0 1-68 0Z" fill={spec.accent} />
              <rect x="38" y="34" width="22" height="22" fill={spec.ink} />
            </>
          )}
          {spec.composition === 1 && (
            <>
              <path d="M0 68V34a34 34 0 0 1 34 34Z" fill={spec.accent} />
              <circle cx="46" cy="22" r="10" fill={spec.ink} />
            </>
          )}
          {spec.composition === 2 && (
            <>
              <circle cx="34" cy="28" r="18" fill={spec.accent} />
              <rect x="12" y="50" width="44" height="8" fill={spec.ink} />
            </>
          )}
          {spec.composition === 3 && (
            <>
              <rect x="0" y="10" width="68" height="16" fill={spec.accent} />
              <rect x="0" y="38" width="68" height="16" fill={spec.ink} />
            </>
          )}
        </svg>
      )}
    </div>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  /* Le logo en boucle remplace le spinner à bordure tournante : un
     chargement dit le nom de l'application, pas « un truc tourne ».
     Même sémantique (`aria-label="Chargement"` portée par le
     composant), même point d'usage ; la marque est ajoutée. */
  return <LoadingLogo size="sm" className={className} />;
}

export function Loading({ label = "Chargement" }: { label?: string }) {
  /* Le chargement n'a plus de texte : le logo qui se construit en
     boucle EST le message. Le libellé reste au `aria-label` du loader,
     donc les lecteurs d'écran gardent l'information sans qu'un
     « Chargement… » clignote sous l'œil d'utilisateur. */
  return (
    <div className="flex items-center justify-center gap-2.5 py-12">
      <LoadingLogo size="md" ariaLabel={label} />
    </div>
  );
}

/**
 * État vide.
 *
 * Une page vide est un **échec de conception**, pas un cas à part : si
 * l'utilisateur tombe dessus, il n'a rien à faire et personne ne lui a
 * dit pourquoi. On traite donc cet écran comme un écran à part entière.
 *
 * Trois règles, appliquées ici :
 *
 * 1. **on explique la situation** — pas seulement « aucun résultat »,
 *    mais ce qui la cause et ce qu'on peut y faire ;
 * 2. **on propose l'action** — un bouton, pas un conseil ;
 * 3. **on ne fait pas culpabiliser** — « aucun » pas « tu n'as rien fait ».
 */
export function EmptyState({
  title,
  hint,
  icon,
  action,
  surface,
}: {
  title: string;
  hint?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  /**
   * De quoi cette surface est vide. Le bandeau du haut le porte, le corps
   * porte le titre : sans `surface`, le bandeau se retire plutôt que de
   * répéter la même ligne deux fois.
   */
  surface?: string;
}) {
  return (
    <div className="mo-scale mx-3 my-4 rounded-(--radius-card) border border-line-2 bg-surface/50"
      role="status">
      {surface && (
      <div className="flex items-center gap-2 border-b border-line-2 px-4 py-2">
        <Icon name="terminal" size={11} className="text-signal" />
        {/* Le bandeau disait « buffer vide » sur chacun des 47 états vides
            du produit. C'est le nom d'une structure de données, pas une
            information pour l'utilisateur — et répété partout, il ne
            qualifiait plus rien. Il dit désormais de quoi cette surface
            est vide, ce que le titre, lui, ne porte pas. */}
        <span className="label-micro text-chalk-4">{surface}</span>
      </div>
      )}

      <div className="flex flex-col items-center gap-3 px-7 py-8 text-center">
        <div className="flex size-11.5 items-center justify-center rounded-(--radius-input) border
          border-line-2 bg-surface-2 text-chalk-3">
          {icon ?? (
            <span className="font-mono text-17 font-bold leading-none text-signal"
              aria-hidden="true">❯_</span>
          )}
        </div>

        {/* Un état vide n'est pas une section du document : c'est un
            message d'état. Rendu en `h3`, il créait un saut de niveau
            (h1 → h3) dès qu'il apparaissait seul sur une page, et un
            lecteur d'écran annonçait « Réservé à l'administration » comme
            titre de section alors qu'il n'y a rien à survoler ensuite.
            Le style visuel reste identique : seule la sémantique change. */}
        <p className="font-mono text-15 font-bold uppercase
          tracking-[0.14em] text-chalk">
          {title}
        </p>

        {hint && (
          <p className="max-w-[300px] break-words font-mono text-12
            leading-[1.75] text-chalk-3">
            <span className="text-chalk-4"># </span>
            {hint}
          </p>
        )}

        {action && <div className="mt-1">{action}</div>}
      </div>
    </div>
  );
}

/**
 * Bouton d'action pour un état vide.
 *
 * Variante compacte du bouton principal, avec la même grammaire : filet
 * d'accent, ombre dure, texte sombre sur l'ambre.
 */
export function PrimaryButton({
  onClick,
  icon,
  children,
  type = "button",
}: {
  onClick?: () => void;
  icon?: Parameters<typeof Icon>[0]["name"];
  children: React.ReactNode;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      className="mo-press inline-flex h-(--h-tap) items-center justify-center gap-2
        rounded-(--radius-input) border border-line-3 bg-signal px-4
        text-sm font-bold text-void shadow-sh-1
        hover:border-signal hover:shadow-sh-2"
    >
      {icon && <Icon name={icon} size={14} strokeWidth={2.2} />}
      {children}
    </button>
  );
}