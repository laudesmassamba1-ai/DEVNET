"use client";

import { useEffect } from "react";

/**
 * Marque l'icône d'un bouton qu'on vient de toucher (`data-live`).
 *
 * Si son dessin change ensuite (copier → copié), le nouveau se fond à la
 * place de l'ancien. Sans cette marque, toutes les icônes d'une page se
 * fondraient à chaque ouverture. Rien ne bouge au survol.
 */
export function IconMotion() {
  useEffect(() => {
    const touch = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      event.target
        .closest("a[href],button,summary,label,[role='tab'],[role='menuitem']")
        ?.querySelectorAll<SVGElement>(".fx-ic")
        .forEach((icon) => {
          icon.dataset.live = "";
        });
    };
    document.addEventListener("click", touch, { passive: true, capture: true });
    return () => document.removeEventListener("click", touch, { capture: true });
  }, []);
  return null;
}
