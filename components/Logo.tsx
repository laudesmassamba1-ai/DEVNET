import { useId, type CSSProperties } from "react";
import mark from "@/lib/brand-mark.json";

/* Le tracé tient en deux morceaux : la silhouette du « D », puis le `>` en
   creux. Les séparer permet de faire avancer le `>` seul. */
const cut = mark.body.lastIndexOf("M");
const SHAPE = mark.body.slice(0, cut);
const PROMPT = mark.body.slice(cut);

/**
 * La marque DevNet : un « D » plein, taillé en flèche, avec en creux le `>`
 * d'une invite de commande. Pas de cadre, une seule couleur : celle du texte
 * voisin. Le tracé vit dans `lib/brand-mark.json`, partagé avec le générateur
 * d'icônes.
 *
 * Le `>` est un masque : il laisse voir le vrai fond. Le contour, invisible au
 * repos, sert à dessiner la marque : tracée à l'ouverture, parcourue pendant
 * un chargement (`app/dn-motion.css`).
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
  const id = `dn-gt-${useId()}`;
  return (
    <svg
      className={`da-logo ${className}`}
      style={{ "--s": `${size}px` } as CSSProperties}
      viewBox="0 0 96 96"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96">
        <rect width="96" height="96" fill="white" />
        <path className="da-logo__gt" d={PROMPT} fill="black" />
      </mask>
      <g className="da-logo__d">
        <path fill="currentColor" d={SHAPE} mask={`url(#${id})`} />
      </g>
      <path className="da-logo__line" d={SHAPE} pathLength={1} />
    </svg>
  );
}
