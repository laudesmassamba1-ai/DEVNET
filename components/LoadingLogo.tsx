"use client";

import { BrandMorph } from "@/components/da/DaBrand";

/* ================================================================
   LOGO DE CHARGEMENT — la marque elle-même, qui s'écrit.

   Un anneau qui tourne dit « attendez » dans toutes les applications ;
   il ne dit rien de DevNet. Ici c'est le signe qui travaille : le carré
   s'ouvre en chevrons, se resserre en dièse, se redresse en crochets,
   se creuse en accolades, s'arrondit en parenthèses — puis revient au
   carré. Le geste de la barre du haut, en boucle, à la taille du
   chargement : une application qui charge montre d'abord ce qu'elle est.

   C'est le même dessin, pas une imitation : `BrandMorph` est la
   géométrie de `DaBrand`, exportée. Un chargement ne peut pas montrer
   la marque posée — il exprime une durée — mais il ne montre jamais
   autre chose qu'elle.

   En mouvement réduit, le signe reste au carré : c'est encore le logo,
   simplement immobile.
   ================================================================ */

type LoadingLogoSize = "sm" | "md";

export function LoadingLogo({
  size = "md",
  className = "",
  ariaLabel = "Chargement",
}: {
  size?: LoadingLogoSize;
  className?: string;
  /** Sémantique sans affichage : un loader n'écrit pas « Chargement… »,
      il le dit aux lecteurs d'écran. */
  ariaLabel?: string;
}) {
  const px = size === "sm" ? 22 : 60;

  return (
    <span
      className={`inline-flex items-center justify-center ${className}`}
      role="status"
      aria-label={ariaLabel}
    >
      <BrandMorph size={px} className="da-brandm--charge" />
    </span>
  );
}