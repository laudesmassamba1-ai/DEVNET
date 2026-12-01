/**
 * Rendu d'une icône de l'application.
 *
 * Les glyphes viennent du sprite « Équerre » rendu une fois dans le layout
 * (`EquerreSprite`). Ce composant ne s'occupe que du contrat commun :
 * grille 24 × 24, trait fin, `currentColor`, jamais de couleur en dur.
 */
import type { SVGProps } from "react";
import { SPRITE, type GlyphName } from "./icons/equerre";

export type SectionIconName = GlyphName;

export function SectionIcon({
  name,
  size = 18,
  strokeWidth = 1.7,
  className,
  fill = "none",
  ...rest
}: {
  name: SectionIconName;
  size?: number;
  fill?: string;
} & Omit<SVGProps<SVGSVGElement>, "name">) {
  const symbol = SPRITE[name] ?? "i-add";

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={fill}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    >
      <use href={`#${symbol}`} />
    </svg>
  );
}
