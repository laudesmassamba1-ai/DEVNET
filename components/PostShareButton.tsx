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
}: {
  title: string;
  url: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Partager cette publication"
        title="Partager"
        className="inline-flex min-h-(--h-tap) items-center gap-1.5
          rounded-(--radius-chip) px-3 text-chalk-3
          transition-[color,background-color] duration-(--d-fast)
          hover:bg-surface-2 hover:text-chalk active:translate-y-px"
      >
        <Icon name="share" size={18} strokeWidth={1.6} />
        <span aria-hidden="true" className="hidden text-12 sm:inline">
          Partager
        </span>
      </button>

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