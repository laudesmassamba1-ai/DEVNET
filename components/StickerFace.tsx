"use client";

import { useState } from "react";
import { houseStickerFile, houseStickerUrl } from "@/lib/sticker-catalog";

/**
 * Un sticker, quelle que soit sa matière.
 *
 * Un sticker de la maison est un SVG statique qui contient sa propre
 * animation, jouée seulement si on la demande : `play` l'anime en
 * arrivant (dans une bulle), `hover` au survol (dans une grille de cent
 * vignettes qui s'agiteraient toutes à la fois). Une image personnelle est
 * servie par la route d'actif.
 *
 * L'image n'est jamais recadrée : un sticker est découpé, son contour fait
 * partie du dessin.
 */
export function StickerFace({
  kind,
  glyph,
  fg,
  bg,
  assetId,
  builtin,
  dataUrl,
  size,
  alt = "",
  motion = "none",
}: {
  kind: "texte" | "image" | "animé";
  glyph: string;
  fg: string;
  bg: string;
  assetId: string;
  /** Fichier de la maison (`public/stickers/<builtin>.svg`). */
  builtin?: string;
  /** Image locale d'un sticker créé en démonstration. */
  dataUrl?: string;
  size: number;
  alt?: string;
  motion?: "none" | "play" | "hover";
}) {
  const [hovered, setHovered] = useState(false);
  const file = builtin ?? houseStickerFile(assetId);

  if (file || kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={
          dataUrl ??
          (file
            ? houseStickerUrl(file, motion === "play" || (motion === "hover" && hovered))
            : `/api/stickers/${encodeURIComponent(assetId)}/asset`)
        }
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="stk-face"
        onPointerEnter={motion === "hover" ? () => setHovered(true) : undefined}
        onPointerLeave={motion === "hover" ? () => setHovered(false) : undefined}
      />
    );
  }
  return (
    <span
      aria-hidden={alt ? undefined : true}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      className="inline-flex items-center justify-center rounded-[var(--radius-blob)]"
      style={{
        width: fg && bg ? size : undefined,
        height: fg && bg ? size : undefined,
        backgroundColor: fg && bg ? `var(--color-${bg})` : "transparent",
        color: fg ? `var(--color-${fg})` : "inherit",
        fontSize: size * 0.66,
      }}
    >
      {glyph}
    </span>
  );
}
