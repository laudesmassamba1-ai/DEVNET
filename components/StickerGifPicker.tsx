"use client";

import { useEffect, useState } from "react";
import { GifPickerContent } from "./GifPicker";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { StickerCreator } from "./StickerCreator";
import { StickerGrid } from "./StickerGrid";
import type { StickerRowView } from "@/lib/stickers";
import type { Gif } from "@/lib/gifs";

type Tab = "stickers" | "gifs";

/**
 * Un seul bouton, deux matières.
 *
 * Un sticker et un GIF sont deux façons de poser une image animée ou
 * détourée dans une conversation ou un statut. Les séparer en deux
 * boutons obligeait à deviner lequel ouvre quoi ; ici la feuille s'ouvre
 * sur les stickers et un onglet bascule vers les GIF.
 *
 * Les stickers ont eux-mêmes deux origines — le catalogue et la
 * collection — et un clic sur une vignette ouvre les deux gestes
 * possibles : la poser, ou la garder.
 */
export function StickerGifPicker({
  open,
  onClose,
  onGif,
  onSticker,
}: {
  open: boolean;
  onClose: () => void;
  onGif: (gif: Gif) => void;
  onSticker: (sticker: StickerRowView) => void;
}) {
  const [tab, setTab] = useState<Tab>("stickers");
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!open) return;
    setTab("stickers");
  }, [open]);

  return (
    <Sheet open={open} onClose={onClose} title="Stickers et GIFs" stacked>
      <div role="tablist" aria-label="Type de média" className="mb-3 grid grid-cols-2 gap-1 rounded-(--radius-input) border border-line-2 bg-surface-2 p-1">
        {(["stickers", "gifs"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-(--radius-chip) text-13 font-semibold transition-colors ${
              tab === value ? "bg-surface text-chalk shadow-sh-1" : "text-chalk-3 hover:text-chalk"
            }`}
          >
            <Icon name={value === "stickers" ? "sticker" : "gif"} size={14} />
            {value === "stickers" ? "Stickers" : "GIFs"}
          </button>
        ))}
      </div>

      {tab === "gifs" ? (
        <GifPickerContent
          onPick={(gif) => {
            onGif(gif);
            onClose();
          }}
        />
      ) : (
        <>
          <StickerGrid
            reloadKey={version}
            /* Un sticker de texte est un emoji déguisé : dans un statut il
               se confondrait avec le texte posé à côté. On n'en propose
               que des images. */
            kinds={["image", "animé"]}
            onPick={(sticker) => {
              onSticker(sticker);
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
        </>
      )}

      <StickerCreator
        stacked
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onCreated={() => {
          setCreatorOpen(false);
          setTab("stickers");
          setVersion((value) => value + 1);
        }}
      />
    </Sheet>
  );
}
