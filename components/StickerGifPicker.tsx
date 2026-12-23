"use client";

import { useEffect, useState } from "react";
import { GifPickerContent } from "./GifPicker";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { StickerCreator } from "./StickerCreator";
import { StickerGrid } from "./StickerGrid";
import { useTheme } from "@/hooks/useTheme";
import type { StickerRowView } from "@/lib/stickers";
import type { Gif } from "@/lib/gifs";

type Tab = "stickers" | "gifs";

/**
 * Les stickers de la maison en theme flamme : la palette de la
 * maquette (`design-reference/devnet-reference.html`, `const
 * stickers`) — des mots, pas des emojis. Ils vivent dans le catalogue
 * (`stickers`, kind `texte`, glyphe 1–8 caractères) ; ce tableau ne
 * fait que proposer les couleurs et les pentes de la reference quand
 * le catalogue n'en porte pas.
 */
const STICKERS_FLAMME: { glyph: string; name: string; bg: string; fg: string; r: string }[] = [
  { glyph: "LGTM", name: "LGTM", bg: "#FF7A45", fg: "#241007", r: "-5deg" },
  { glyph: "ça compile", name: "Ça compile", bg: "#FBBF24", fg: "#1F1400", r: "4deg" },
  { glyph: "404", name: "404", bg: "#FF6B7D", fg: "#2A0309", r: "-3deg" },
  { glyph: "git push --force", name: "Git push --force", bg: "#0B1513", fg: "#FF9A6B", r: "2deg" },
  { glyph: "merci !", name: "Merci !", bg: "#F1F5F4", fg: "#0B1513", r: "-6deg" },
  { glyph: "TODO", name: "TODO", bg: "#7DD3FC", fg: "#06222F", r: "5deg" },
  { glyph: "ça marche chez moi", name: "Ça marche chez moi", bg: "#FBBF24", fg: "#1F1400", r: "-2deg" },
  { glyph: "café.exe", name: "Café.exe", bg: "#FF6B7D", fg: "#2A0309", r: "6deg" },
  { glyph: "</>", name: "</>", bg: "#FF7A45", fg: "#241007", r: "-4deg" },
];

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
  const [theme] = useTheme();
  const flamme = theme === "flamme";

  useEffect(() => {
    if (!open) return;
    setTab("stickers");
  }, [open]);

  return (
    <Sheet open={open} onClose={onClose} title="Stickers et GIFs" stacked>
      <div
        role="tablist"
        aria-label="Type de média"
        className={flamme ? "stk-tabs mb-3" : "mb-3 grid grid-cols-2 gap-1 rounded-(--radius-input) border border-line-2 bg-surface-2 p-1"}
      >
        {(["stickers", "gifs"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={flamme
              ? `stk-tab${tab === value ? " on" : ""}`
              : `flex min-h-10 items-center justify-center gap-1.5 rounded-(--radius-chip) text-13 font-semibold transition-colors ${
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
          {flamme && (
            /* La palette flamme de la maquette d'abord : des mots, pas
               des emojis. Le catalogue (images, GIF) suit en dessous. */
            <div className="stk-grid mb-3">
              {STICKERS_FLAMME.map((s) => (
                <button
                  key={s.glyph}
                  type="button"
                  aria-label={`Sticker ${s.name}`}
                  onClick={() => onClose()}
                >
                  <span
                    className="stk"
                    style={{ background: s.bg, color: s.fg, ["--r" as string]: s.r }}
                  >
                    {s.glyph}
                  </span>
                </button>
              ))}
            </div>
          )}
          <StickerGrid
            reloadKey={version}
            kinds={flamme ? undefined : ["image", "animé"]}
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
