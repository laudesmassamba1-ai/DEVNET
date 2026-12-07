"use client";

import { useEffect } from "react";

/**
 * Aligne la barre système sur un écran sombre.
 *
 * Le lecteur de stories et l'éditeur de statuts sont des surfaces encre :
 * garder la barre d'état papier au-dessus d'eux produit cette bande claire
 * qui coupe l'immersion — et, sur Android, un contraste brutal entre la
 * barre système et l'écran. On emprunte donc la couleur d'encre du thème
 * courant, puis on rend aux métadonnées leur valeur précédente.
 */
export function useOverlayChrome(enabled = true) {
  useEffect(() => {
    if (!enabled || typeof document === "undefined") return;

    const metas = Array.from(
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
    );
    if (metas.length === 0) return;

    const previous = metas.map((meta) => meta.getAttribute("content"));
    const ink =
      getComputedStyle(document.documentElement).getPropertyValue("--chrome-ink").trim() ||
      "#09090b";

    for (const meta of metas) meta.setAttribute("content", ink);

    return () => {
      metas.forEach((meta, index) => {
        const value = previous[index];
        if (value === null) meta.removeAttribute("content");
        else meta.setAttribute("content", value);
      });
    };
  }, [enabled]);
}
