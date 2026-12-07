"use client";

import { useState } from "react";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { StickerCreator } from "./StickerCreator";
import { StickerGrid } from "./StickerGrid";
import type { StickerRowView } from "@/lib/stickers";

/**
 * Sélecteur de sticker pour la messagerie.
 *
 * Le catalogue est chargé à l'ouverture, pas au montage de la page : un
 * canal qu'on lit sans envoyer de sticker ne paie pas la requête. Les
 * stickers retirés ne sont pas proposés — le serveur peut encore les
 * référencer dans d'anciens messages, mais on n'en envoie plus.
 *
 * On y garde aussi ce qu'on veut garder : la collection est le second
 * onglet, et un clic sur une vignette ouvre les deux gestes possibles.
 */
export function StickerPicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (sticker: StickerRowView) => void;
}) {
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [version, setVersion] = useState(0);

  return (
    <Sheet open={open} onClose={onClose} title="Envoyer un sticker">
      <StickerGrid
        reloadKey={version}
        onPick={(sticker) => {
          onPick(sticker);
          onClose();
        }}
      />

      <button
        type="button"
        onClick={() => setCreatorOpen(true)}
        className="mo-press mt-3 flex min-h-11 w-full items-center justify-center gap-2
          rounded-(--radius-input) border border-line-3 bg-surface text-xs
          font-medium text-chalk-2 transition-colors hover:border-signal hover:text-signal"
      >
        <Icon name="plus" size={14} strokeWidth={2.2} />
        Créer un sticker
      </button>

      <StickerCreator
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onCreated={() => {
          setCreatorOpen(false);
          // Le nouveau sticker entre dans la grille sans rechargement de
          // page : on vient de le créer, il est forcément actif.
          setVersion((value) => value + 1);
        }}
      />
    </Sheet>
  );
}
