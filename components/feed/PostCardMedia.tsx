export const ACTION =
  "inline-flex min-h-(--h-tap) min-w-(--h-tap) items-center justify-center gap-1.5 " +
  "rounded-(--radius-chip) border-(--bw-thin) px-3 font-mono text-12 font-medium " +
  "transition-[color,border-color,background-color,transform] duration-(--d-fast) " +
  "active:translate-y-px";

/** Icône seule : même cible, sans largeur de texte. */
export const ACTION_ICON = `${ACTION} px-0`;

/** Ligne de la feuille d'actions : même hauteur de cible que la barre. */
export const MENU_ROW =
  "flex min-h-(--h-tap) items-center gap-3 rounded-(--radius-input) " +
  "px-3 text-left text-15 text-chalk-2 hover:bg-surface-2";

import { useState } from "react";
import { OfflineVideoButton } from "../OfflineVideoButton";

export function InlineVideo({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className="mb-3 flex min-h-(--h-tap) items-center justify-center
          rounded-(--radius-input) border border-line-2 bg-surface-2 px-4
          text-center font-mono text-12 text-chalk-3"
      >
        Vidéo non lisible ici (format ou codec non pris en charge) — l’ouvrir
      </a>
    );
  }

  return (
    <>
      <video
        src={`${src}#t=0.1`}
        controls
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        className="mb-3 max-h-105 w-full rounded-(--radius-input)
          border border-line-2 bg-surface-2 object-contain"
      />
      <OfflineVideoButton url={src} className="mb-3" />
    </>
  );
}
