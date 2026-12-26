"use client";

import { Icon } from "./Icon";
import { LoadingLogo } from "./LoadingLogo";

import { toneFor } from "@/lib/ui/tone";
import { initials } from "@/lib/utils";
import { HouseArt } from "@/components/flamme/HouseArt";

const SIZE = {
  /** Pastille de présence (liste d'édition, fil d'équipe). */
  xs: "size-5",
  sm: "size-7",
  md: "size-9",
  lg: "size-14 border-(--bw-thin)",
  xl: "size-16",
} as const;

/**
 * Le visage de la maquette : un disque de couleur vive et deux initiales,
 * ou la photo. La couleur vient de `lib/ui/tone.ts` : la même personne
 * garde la même teinte sur tous les écrans.
 */
const PX: Record<string, number> = { xs: 20, sm: 28, md: 36, lg: 56, xl: 64 };

export function Avatar({
  name,
  color,
  handle,
  src,
  size = "sm",
  px,
  ring = false,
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
  /** Thème flamme : diamètre exact en pixels, comme dans la maquette. */
  px?: number;
  /** Thème flamme : sans pastille de présence (avatars dans un anneau). */
  ring?: boolean;
  className?: string;
}) {
  const tone = toneFor(handle ?? name ?? "devnet", color);
  const d = px ?? PX[size] ?? 28;
  return (
    <span
      aria-hidden="true"
      data-size={size}
      className={`av nod fx-av ${ring ? "fx-av--ring" : ""} ${px ? "" : SIZE[size]} ${className}`}
      style={{ "--s": `${d}px`, "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar déjà dimensionné, URL média arbitraire
        <img src={src} alt="" className="fx-av__img" loading="lazy" />
      ) : (
        initials(name ?? handle)
      )}
    </span>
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
  art = "canard-ecoute",
  action,
  surface,
}: {
  title: string;
  hint?: string;
  /** Pour mémoire : le personnage a remplacé l'icône encadrée. */
  icon?: React.ReactNode;
  /** L'habitant de la maison qui tient l'écran (`public/stickers`). */
  art?: string;
  action?: React.ReactNode;
  /** De quoi cette surface est vide, quand le titre ne le dit pas. */
  surface?: string;
}) {
  return (
    <div className="dn-empty" role="status">
      <HouseArt file={art} />
      <b>{title}</b>
      {(hint ?? surface) && <p>{hint ?? surface}</p>}
      {action && <div className="dn-empty__act">{action}</div>}
    </div>
  );
}

/** L'action d'un état vide : la pilule orange de la maquette. */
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
      className="btn-flamme"
    >
      {icon && <Icon name={icon} size={14} strokeWidth={2.2} />}
      {children}
    </button>
  );
}