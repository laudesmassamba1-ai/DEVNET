"use client";

/**
 * Les raccourcis de la coquille, dans la page.
 *
 * La fenêtre n'a plus de barre de menus : « Fichier », « Affichage »,
 * « Aide » posaient des mots de fenêtre de navigateur au-dessus d'une
 * interface qui a déjà la sienne. Ce qu'ils faisaient n'est pas perdu —
 * cela vit ici, au clavier, comme dans une application native.
 *
 * Rien de tout ceci n'agit sur le web : hors coquille, le navigateur
 * a déjà ses propres raccourcis, et les doubler ferait deux fois la
 * même chose.
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { isDesktop, setWindowFullscreen } from "@/lib/desktop";

/** La taille de police racine, bornée comme avant : 12 px à 24 px. */
function zoomBy(delta: number) {
  const root = document.documentElement;
  const now = Number.parseFloat(getComputedStyle(root).fontSize) || 16;
  const next = Math.min(24, Math.max(12, now + delta));
  root.style.fontSize = `${next}px`;
}

export function DesktopShortcuts() {
  const router = useRouter();

  useEffect(() => {
    if (!isDesktop()) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();

      if (key === "h") {
        event.preventDefault();
        router.push("/feed");
      } else if (key === "r") {
        event.preventDefault();
        window.location.reload();
      } else if (key === "+" || key === "=") {
        event.preventDefault();
        zoomBy(1);
      } else if (key === "-") {
        event.preventDefault();
        zoomBy(-1);
      } else if (key === "0") {
        event.preventDefault();
        document.documentElement.style.fontSize = "";
      }
    };

    /* Échap sort du plein écran de la fenêtre : sans barre de menus,
       plus aucun raccourci natif ne le faisait. */
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") void setWindowFullscreen(false);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keydown", onEscape);
    };
  }, [router]);

  return null;
}
