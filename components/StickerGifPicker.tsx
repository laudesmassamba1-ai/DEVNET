"use client";

import { useEffect, useState } from "react";
import { GifPickerContent } from "./GifPicker";
import { Icon } from "./Icon";
import { FxIcon } from "./flamme/FxIcon";
import { Sheet } from "./Sheet";
import { StickerCreator } from "./StickerCreator";
import { StickerGrid } from "./StickerGrid";
import type { StickerRowView } from "@/lib/stickers";
import type { Gif } from "@/lib/gifs";
import { SlideMark } from "@/components/flamme/SlideMark";

type Tab = "stickers" | "gifs";

/**
 * Un seul bouton, deux matières.
 *
 * Un sticker et un GIF sont deux façons de poser une image animée ou
 * détourée dans une conversation ou un statut. Les séparer en deux
 * boutons obligeait à deviner lequel ouvre quoi ; ici la feuille s'ouvre
 * sur les stickers et un onglet bascule vers les GIF.
 *
 * Un toucher envoie ; un appui long garde le sticker.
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
      <div
        role="tablist"
        aria-label="Type de média"
        className="stk-tabs mb-3"
      >
          <SlideMark on={tab} tone="var(--s1)" />
        {(["stickers", "gifs"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`stk-tab${tab === value ? " on" : ""}`}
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
            onCreate={() => setCreatorOpen(true)}
            onPick={(sticker) => {
              onSticker(sticker);
              onClose();
            }}
          />

          <button
            type="button"
            onClick={() => setCreatorOpen(true)}
            className="stkp-new"
          >
            <FxIcon name="plus" size={18} />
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
