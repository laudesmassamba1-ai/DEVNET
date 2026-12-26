import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";

/** Les six teintes vives de `app/tokens.css`, nommées par leur couleur. */
export type StickerTone = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Un sticker : une étiquette de couleur, découpée d'un liseré blanc, posée
 * un peu de travers. C'est la pièce de base de la DA — nature d'une
 * publication, réaction, étiquette d'un titre.
 */
export function Sticker({
  children,
  tone = 3,
  icon,
  tilt = -3,
  size = "sm",
  slap = false,
  className = "",
}: {
  children?: React.ReactNode;
  tone?: StickerTone;
  icon?: FxIconName;
  /** Inclinaison en degrés : varier d'un sticker à l'autre. */
  tilt?: number;
  size?: "sm" | "md" | "lg";
  /** Se colle à l'écran en arrivant. */
  slap?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`etq etq--${size}${slap ? " etq--slap" : ""} ${className}`}
      style={{ "--bgc": `var(--av-${tone})`, "--fgc": `var(--av-${tone}-fg)`, "--r": `${tilt}deg` } as React.CSSProperties}
    >
      {icon ? <FxIcon name={icon} size={size === "lg" ? 22 : size === "md" ? 17 : 13} /> : null}
      {children}
    </span>
  );
}
