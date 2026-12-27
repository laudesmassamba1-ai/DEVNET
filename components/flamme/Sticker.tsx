import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";

/** Les six teintes vives de `app/tokens.css`, nommées par leur couleur. */
export type StickerTone = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Un mot-sticker : un aplat de couleur net, qui porte un mot. C'est la pièce
 * de base de la DA — nature d'une publication, réaction, étiquette.
 */
export function Sticker({
  children,
  tone = 3,
  icon,
  size = "sm",
  slap = false,
  className = "",
}: {
  children?: React.ReactNode;
  tone?: StickerTone;
  icon?: FxIconName;
  size?: "sm" | "md" | "lg";
  /** Paraît en fondu, à son tour. */
  slap?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`etq etq--${size}${slap ? " etq--slap" : ""} ${className}`}
      style={{ "--bgc": `var(--av-${tone})`, "--fgc": `var(--av-${tone}-fg)` } as React.CSSProperties}
    >
      {icon ? <FxIcon name={icon} size={size === "lg" ? 22 : size === "md" ? 17 : 13} /> : null}
      {children}
    </span>
  );
}
