"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { ShareSheet } from "./ShareSheet";

/**
 * Le bouton de partage d'une publication.
 *
 * Chaque application sociale a son URI codé en dur — WhatsApp ouvre
 * `wa.me`, X ouvre une publication. C'est le même tableau que celui de
 * la feuille `ShareSheet` : un post ne se partage pas en interne, il se
 * remet aux applications vers lesquelles il mène.
 *
 * L'API Web Share, quand elle existe, reçoit le titre et l'adresse —
 * rien de plus : la cible se choisit dans la feuille, pas dans l'appel.
 */
export function PostShareButton({
  title,
  url,
  flamme = false,
}: {
  title: string;
  url: string;
  /** Dans la coque flamme, le bouton prend la grammaire `.fx-act` de la maquette. */
  flamme?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {flamme ? (
        /* Dans la coque flamme : la grammaire `.fx-act` de la maquette, pas
           les classes du thème classique. */
        <button type="button" className="fx-act" onClick={() => setOpen(true)} title="Partager" aria-label={title ? `Partager — ${title}` : "Partager cette publication"}>
          <Icon name="share" size={16} strokeWidth={1.6} />
        </button>
      ) : (
        <button type="button"
          aria-label={title ? `Partager — ${title}` : "Partager cette publication"}
          /* Le partage suit la même grammaire que les autres gestes de la
             ligne : `.da-rempli` décide de l'aplat et de l'encre ensemble.
             Un fond propre n'en inversait que la moitié — le bouton restait
             gris sur du papier gris, le seul qui ne s'inversait pas. */
          onClick={() => setOpen(true)}
          title="Partager"
          className="feed-post__act da-rempli inline-flex min-h-(--h-tap) items-center
            justify-center gap-1.5 rounded-(--radius-chip) px-1.5
            text-chalk-3 active:translate-y-px"
        >
          <Icon name="share" size={16} strokeWidth={1.6} />
        </button>
      )}

      <ShareSheet
        open={open}
        onClose={() => setOpen(false)}
        url={url}
        title={title}
        text={title}
      />
    </>
  );
}