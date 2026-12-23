"use client";

import { Icon } from "./Icon";
import { LoadingLogo } from "./LoadingLogo";

import { avatarSpec } from "@/lib/ui/avatar";
import { avatarClass, initials } from "@/lib/utils";
import { useTheme } from "@/hooks/useTheme";

const SIZE = {
  /** Pastille de présence (liste d'édition, fil d'équipe). */
  xs: "size-5",
  sm: "size-7",
  md: "size-9",
  lg: "size-14 border-(--bw-thin)",
  xl: "size-16",
} as const;

/**
 * Avatar géométrique déterministe.
 *
 * Pas d'initiale sur un pastel : la même personne garde la même
 * composition, et deux personnes ne se ressemblent pas par hasard.
 * Une photo, quand elle existe, occupe le même cadre. La charte le
 * découpe en disque ; le classique garde son carré doux.
 */
/** Les six teintes de la maquette validée : fond vif, initiales foncées. */
const FLAMME_PALETTE: [string, string][] = [
  ["#FF6B7D", "#2A0309"],
  ["#FBBF24", "#1F1400"],
  ["#7DD3FC", "#06222F"],
  ["#3DDC84", "#052E16"],
  ["#C2410C", "#FFFFFF"],
  ["#F9A8D4", "#3B0A22"],
];
/** `avatar_color` (nom stocké) → une teinte de la maquette. */
const FLAMME_TONE: Record<string, number> = { pink: 0, orange: 4, lime: 3, sage: 2, violet: 5 };
const PX: Record<string, number> = { xs: 20, sm: 28, md: 36, lg: 56, xl: 64 };

function toneOf(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % FLAMME_PALETTE.length;
}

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
  const [theme] = useTheme();
  const spec = avatarSpec(handle ?? name ?? "devnet", color);

  /**
   * Le classique a ses visages : une initiale sur une pastelle, cadrée en
   * carré doux. La composition géométrique appartient à la charte — sous
   * l'ancien thème, on retrouvait les triangles dans des carrés colorés,
   * ce que cette interface n'a jamais montré.
   */
  /* Flamme : le visage du prototype — un disque de couleur vive et les
     initiales, ou la photo. La teinte suit `avatar_color` quand il est
     posé, sinon le pseudo : la même personne garde la même couleur. */
  if (theme === "flamme") {
    const [bg, fg] = FLAMME_PALETTE[FLAMME_TONE[color ?? ""] ?? toneOf(handle ?? name ?? "devnet")];
    const d = px ?? PX[size] ?? 28;
    return (
      <span
        aria-hidden="true"
        data-size={size}
        className={`av nod fx-av ${ring ? "fx-av--ring" : ""} ${px ? "" : SIZE[size]} ${className}`}
        style={{ "--s": `${d}px`, "--bgc": bg, "--fgc": fg } as React.CSSProperties}
      >
        {src ? (
          <img src={src} alt="" className="fx-av__img" loading="lazy" />
        ) : (
          initials(name ?? handle)
        )}
      </span>
    );
  }

  if (theme === "classique") {
    return (
      <div
        aria-hidden="true"
        data-size={size}
        className={`avatar-ini flex shrink-0 items-center justify-center overflow-hidden border
          font-display font-bold ${avatarClass(color)} ${className}`}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- avatar déjà dimensionné, URL média arbitraire
          <img src={src} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          initials(name ?? handle)
        )}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`avatar-soft flex shrink-0 items-center justify-center overflow-hidden
        /* Le disque est la forme d'identité de la charte douce : il laisse
           la composition géométrique respirer sans l'encadrer d'un angle. */
        border border-line bg-surface
        ${SIZE[size]} ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar déjà dimensionné, URL média arbitraire
        <img src={src} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        /* Six figures dessinées dans un cadre de 68 avec une marge de
           10 unités : à 32 px, un motif plus fin disparaît et un motif
           plus plein bégaye. Le miroir double les apparences sans
           déformer l'équilibre. */
        <svg viewBox="0 0 68 68" className="size-full" aria-hidden="true">
          <rect width="68" height="68" fill={spec.bg} />
          <g transform={spec.flip ? "translate(68,0) scale(-1,1)" : undefined}>
            {spec.composition === 0 && (
              <>
                <path d="M10 10h48a24 24 0 0 1-48 0Z" fill={spec.fg} />
                <circle cx="34" cy="46" r="12" fill={spec.ink} />
              </>
            )}
            {spec.composition === 1 && (
              <>
                <path d="M10 58V10a24 24 0 0 1 0 48Z" fill={spec.fg} />
                <rect x="38" y="14" width="16" height="16" fill={spec.ink} />
              </>
            )}
            {spec.composition === 2 && (
              <>
                <path d="M10 10h48v24H10Z" fill={spec.fg} />
                <path d="M10 58h48a24 24 0 0 0-48 0Z" fill={spec.ink} />
              </>
            )}
            {spec.composition === 3 && (
              <>
                <circle cx="34" cy="34" r="24" fill="none" stroke={spec.fg} strokeWidth="8" />
                <circle cx="34" cy="34" r="7" fill={spec.ink} />
              </>
            )}
            {spec.composition === 4 && (
              <>
                <path d="M10 58 34 10l24 48Z" fill={spec.fg} />
                <rect x="10" y="10" width="14" height="14" fill={spec.ink} />
              </>
            )}
            {spec.composition === 5 && (
              <>
                <path d="M10 10h24v48H10Z" fill={spec.fg} />
                <path d="M40 34h18v24H40Z" fill={spec.ink} />
                <circle cx="49" cy="21" r="9" fill={spec.fg} />
              </>
            )}
          </g>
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
    <div className=" mx-3 my-4 rounded-(--radius-card) border border-line-2 bg-surface/50"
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
        <p className="font-mono text-15 font-bold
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
        hover:border-signal"
    >
      {icon && <Icon name={icon} size={14} strokeWidth={2.2} />}
      {children}
    </button>
  );
}