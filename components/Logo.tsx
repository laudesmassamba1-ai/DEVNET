import type { CSSProperties } from "react";
import mark from "@/lib/brand-mark.json";

/**
 * La marque DevNet : un « d » et un « n » liés qui dessinent un okapi. La
 * hampe du « d » fait l'oreille, sa panse la tête, le « n » le corps et
 * ses pattes rayées. Le tracé vit dans `lib/brand-mark.json`, partagé avec
 * le générateur d'icônes.
 */
export function Logo({
  size = 32,
  className = "",
  title,
}: {
  size?: number;
  className?: string;
  /** Nom accessible quand la marque est le seul intitulé d'un lien. */
  title?: string;
}) {
  return (
    <svg
      className={`da-logo ${className}`}
      style={{ "--s": `${size}px` } as CSSProperties}
      viewBox="0 0 96 96"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <rect width="96" height="96" rx="25" fill={mark.colors.tile} />
      <g transform="translate(48 48) scale(.94) translate(-46.250 -47.250)">
        <path fill={mark.colors.ink} d={mark.body} />
        <g fill={mark.colors.cream}>
          <circle {...mark.eye} />
          <path d={mark.stripes} />
        </g>
      </g>
    </svg>
  );
}
