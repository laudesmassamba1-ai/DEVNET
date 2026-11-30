/**
 * Rendu d'une icône de l'application.
 *
 * Les glyphes viennent de Tabler Icons et vivent dans
 * `components/icons/tabler.tsx`. Ce composant ne s'occupe que du contrat
 * commun : grille 24 × 24, trait fin, `currentColor`, jamais de couleur en
 * dur. Les noms de section gardent leur ancienne liste
 * (`SectionIconName`) : les barres de navigation et les surfaces qui
 * importaient déjà ce composant continuent de fonctionner sans changement
 * d'API.
 */
import type { SVGProps } from "react";
import { GLYPHS, type GlyphName } from "./icons/tabler";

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
  const Drawing = GLYPHS[name];
  if (!Drawing) return null;

  return (
    <Drawing
      size={size}
      stroke={strokeWidth}
      fill={fill}
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    />
  );
}
