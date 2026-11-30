"use client";

import { Logo } from "@/components/Logo";

/* ================================================================
   LOGO DE CHARGEMENT — la marque, un anneau, rien de plus.

   Le logo plat reste immobile ; seul l'anneau tourne pour dire que le
   travail avance. Pas de construction en boucle, pas d'éclat, pas de
   clignotement : un chargement n'est pas un spectacle.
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
      <span className="relative inline-flex" style={{ width: px, height: px }}>
        <Logo size={px} className="h-full w-full opacity-80" />
        <span
          aria-hidden="true"
          className="mo-spin absolute -inset-1 rounded-full border-2
            border-line-2 border-t-signal"
        />
      </span>
    </span>
  );
}
