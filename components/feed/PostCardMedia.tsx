export const ACTION =
  "feed-post__act inline-flex min-h-(--h-tap) min-w-(--h-tap) items-center justify-center gap-1.5 " +
  "rounded-(--radius-chip) border border-transparent px-1.5 text-13 font-medium " +
  "transition-[color,border-color,background-color,transform] duration-(--d-fast) " +
  "active:translate-y-px";

/** Icône seule : même cible, sans largeur de texte. */

/** Ligne de la feuille d'actions : même hauteur de cible que la barre. */
export const MENU_ROW =
  "flex min-h-(--h-tap) items-center gap-3 rounded-(--radius-input) " +
  "px-3 text-left text-15 text-chalk-2 hover:bg-surface-2";

import { OfflineVideoButton } from "../OfflineVideoButton";
import { VideoPlayer } from "../VideoPlayer";

/** Une vidéo jointe : notre lecteur, plus la garde hors ligne. */
export function InlineVideo({ src }: { src: string }) {
  return (
    <>
      <VideoPlayer src={src} label="Vidéo jointe à la publication" />
      <OfflineVideoButton url={src} className="mb-3" />
    </>
  );
}
