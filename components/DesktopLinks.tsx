"use client";

/**
 * Les sorties vers un autre site, depuis la coquille de bureau.
 *
 * Dans un navigateur, un lien externe ouvre un onglet et rien d'autre.
 * Dans l'application, la fenêtre est le seul cadre : le clic doit donc
 * être décidé par la page, et confié au navigateur du système par
 * `open_external`. La coquille, elle, ne trie plus rien (voir
 * `desktop/src-tauri/src/lib.rs`) — elle le faisait par origine, y
 * compris pour les cadres embarqués, et chaque lecteur vidéo partait
 * dans un onglet.
 *
 * Ce qui n'est **pas** repris ici :
 *  - les liens internes, qui restent au routeur ;
 *  - les adresses vidéo, qui ouvrent déjà la visionneuse de la page
 *    (`VideoLightbox`) — deux gestionnaires, une seule intention.
 */

import { useEffect } from "react";

import { isDesktop, openExternal } from "@/lib/desktop";
import { parseVideoUrl } from "@/lib/video-embed";

export function DesktopLinks() {
  useEffect(() => {
    if (!isDesktop()) return;

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const anchor = (event.target as HTMLElement | null)?.closest?.("a[href]");
      if (!anchor) return;

      const raw = anchor.getAttribute("href") ?? "";
      if (!raw || raw.startsWith("#")) return;

      let url: URL;
      try {
        url = new URL(raw, window.location.href);
      } catch {
        return;
      }
      if (url.origin === window.location.origin) return;
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
      if (parseVideoUrl(raw)) return;

      event.preventDefault();
      void openExternal(url.toString());
    };

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
