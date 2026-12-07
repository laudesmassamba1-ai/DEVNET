"use client";

import { useEffect, useState } from "react";
import { GifPickerContent } from "./GifPicker";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { StickerCreator } from "./StickerCreator";
import { StickerFace } from "./StickerFace";
import { usingDemoData } from "@/lib/api/client";
import { HOUSE_STICKERS } from "@/lib/sticker-catalog";
import { fetchStickers, type StickerRowView } from "@/lib/stickers";
import type { Gif } from "@/lib/gifs";

type Tab = "stickers" | "gifs";

/**
 * Un seul bouton, deux matières.
 *
 * Un sticker et un GIF sont deux façons de poser une image animée ou
 * détourée dans une conversation ou un statut. Les séparer en deux
 * boutons obligeait à deviner lequel ouvre quoi ; ici la feuille s'ouvre
 * sur les stickers et un onglet bascule vers les GIF.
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
  const [stickers, setStickers] = useState<StickerRowView[] | null>(null);
  const [creatorOpen, setCreatorOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ouverture : la grille repart en chargement
    setStickers(null);
    setTab("stickers");
    void fetchStickers().then((rows) => {
      if (!alive) return;
      // Un sticker est une image : les anciens stickers « texte » du
      // catalogue ne sont que des emojis déguisés, on ne les propose pas.
      // Les illustrations de la maison restent toujours disponibles.
      const images = rows.filter((row) => row.status === "actif" && row.kind !== "texte");
      const seen = new Set(images.map((row) => row.id));
      // Les illustrations embarquées n'ont pas de ligne en base : on ne
      // les propose qu'en démonstration, sinon un message les référencerait
      // par un identifiant que la clé étrangère refuserait.
      const house = usingDemoData()
        ? HOUSE_STICKERS.filter((row) => !seen.has(row.id))
        : [];
      setStickers([...house, ...images]);
    });
    return () => {
      alive = false;
    };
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
          {stickers === null && (
            <div className="grid grid-cols-4 gap-2" aria-hidden="true">
              {Array.from({ length: 8 }).map((_, index) => (
                <span key={index} className="block aspect-square mo-pulse rounded-(--radius-input) bg-surface-2" />
              ))}
            </div>
          )}

          {stickers !== null && stickers.length === 0 && (
            <div className="rounded-(--radius-input) border border-line-2 bg-surface-2 px-3.5 py-3">
              <p className="text-13 font-semibold text-chalk">Aucun sticker dans ton catalogue.</p>
              <p className="mt-1 text-sm leading-relaxed text-chalk-2">
                Crée ton premier sticker à partir d&apos;une image : un sticker est un média,
                pas un emoji.
              </p>
            </div>
          )}

          {stickers !== null && stickers.length > 0 && (
            <ul className="grid grid-cols-4 gap-2">
              {stickers.map((sticker) => (
                <li key={sticker.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSticker(sticker);
                      onClose();
                    }}
                    aria-label={`Choisir le sticker ${sticker.name}`}
                    className="flex aspect-square w-full items-center justify-center
                      rounded-(--radius-input) border border-line-2 bg-surface-2
                      transition-[border-color,transform] duration-(--d-fast)
                      hover:border-signal active:translate-y-px"
                  >
                    <StickerFace
                      kind={sticker.kind}
                      glyph={sticker.glyph}
                      fg={sticker.fg}
                      bg={sticker.bg}
                      assetId={sticker.id}
                      builtin={sticker.builtin}
                      dataUrl={sticker.dataUrl}
                      size={52}
                      alt={sticker.name}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}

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
        onCreated={(sticker) => {
          setStickers((previous) => [...(previous ?? []), sticker]);
          setTab("stickers");
        }}
      />
    </Sheet>
  );
}
