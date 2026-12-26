import type { CSSProperties } from "react";
import mark from "@/lib/brand-mark.json";

/**
 * La marque DevNet : un « D » plein, taillé en flèche, avec en creux le `>`
 * d'une invite de commande. Pas de cadre, une seule couleur : celle du texte
 * voisin. Le tracé vit dans `lib/brand-mark.json`, partagé avec le générateur
 * d'icônes.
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
      <path fill="currentColor" fillRule="evenodd" d={mark.body} />
    </svg>
  );
}
