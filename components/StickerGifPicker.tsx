"use client";

import { useState } from "react";
import { GifPickerContent } from "./GifPicker";
import { Sheet } from "./Sheet";
import { StickerCreator } from "./StickerCreator";
import { StickerGrid } from "./StickerGrid";
import { SlideMark } from "@/components/flamme/SlideMark";
import type { StickerRowView } from "@/lib/stickers";
import type { Gif } from "@/lib/gifs";

type Tab = "stickers" | "gifs";

type Picks = { onGif: (gif: Gif) => void; onSticker: (sticker: StickerRowView) => void };

/**
 * Le panneau des stickers et des GIF : recherche en haut, planches qui
 * défilent, bascule en bas. Il se pose sous la barre d'une conversation ou
 * dans une feuille.
 */
export function StickerGifPanel({ onGif, onSticker, sheet = false }: Picks & { sheet?: boolean }) {
  const [tab, setTab] = useState<Tab>("stickers");
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [version, setVersion] = useState(0);

  return (
    <div className="stkp-panel" data-sheet={sheet || undefined}>
      {tab === "gifs" ? (
        <div className="stkp-gifs" onTouchStart={(event) => event.stopPropagation()}>
          <GifPickerContent onPick={onGif} focus={false} />
        </div>
      ) : (
        <StickerGrid reloadKey={version} onCreate={() => setCreatorOpen(true)} onPick={onSticker} />
      )}

      <div role="tablist" aria-label="Type de média" className="stkp-switch">
        <SlideMark on={tab} tone="var(--s1)" />
        {(["stickers", "gifs"] as const).map((value) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>
            {value === "stickers" ? "Stickers" : "GIF"}
          </button>
        ))}
      </div>

      <StickerCreator
        stacked
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onCreated={() => {
          setCreatorOpen(false);
          setVersion((value) => value + 1);
        }}
      />
    </div>
  );
}

/** Le même panneau dans une feuille, pour les commentaires et les statuts. */
export function StickerGifPicker({
  open,
  onClose,
  onGif,
  onSticker,
}: Picks & { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Stickers et GIF" stacked>
      <StickerGifPanel
        sheet
        onGif={(gif) => {
          onGif(gif);
          onClose();
        }}
        onSticker={(sticker) => {
          onSticker(sticker);
          onClose();
        }}
      />
    </Sheet>
  );
}
