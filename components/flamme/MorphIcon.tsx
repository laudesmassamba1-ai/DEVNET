import type { CSSProperties } from "react";

/**
 * Une icône qui se transforme en une autre, sans se remplacer.
 *
 * Les dessins d'une même famille ont le même nombre de tracés et les mêmes
 * commandes : `d` s'interpole donc point par point (`.mx` dans
 * `app/dn-motion.css`). Un navigateur qui n'anime pas `d` affiche simplement
 * le bon dessin.
 */
const MEDIA = {
  play: ["M6 3.5L13 7.8L13 16.2L6 20.5Z", "M12.9 7.7L20 12L20 12L12.9 16.3Z"],
  stop: ["M6 6L12.2 6L12.2 18L6 18Z", "M12 6L18 6L18 18L12 18Z"],
  pause: ["M6 4L10 4L10 20L6 20Z", "M14 4L18 4L18 20L14 20Z"],
} as const;

const TALK = {
  mic: ["M9 5C9 1 15 1 15 5L15 12C15 16 9 16 9 12Z", "M5 11C5 21.4 19 21.4 19 11", "M12 19L12 22"],
  send: ["M12 6.6C12 6.6 12 6.6 12 6.6L12 19C12 19 12 19 12 19Z", "M5.5 12C12 4.8 12 4.8 18.5 12", "M12 12L12 19"],
} as const;

/** Le bouton des stickers rend le clavier quand le panneau est ouvert. */
const BOARD = {
  sticker: ["M15.5 3L5 3C3.9 3 3 3.9 3 5L3 19C3 20.1 3.9 21 5 21L19 21C20.1 21 21 20.1 21 19L21 8.5Z", "M14 3L14 7C14 8.1 14.9 9 16 9L20 9", "M8 13L8.01 13", "M16 13L16.01 13", "M10 16C10 16 10.8 17 12 17C13.3 17 14 16 14 16"],
  keyboard: ["M20 5L4 5C2.9 5 2 5.9 2 7L2 17C2 18.1 2.9 19 4 19L20 19C21.1 19 22 18.1 22 17L22 7Z", "M12 9.5L12 9.5C12 9.5 12 9.5 12 9.5L12.01 9.5", "M7 9.5L7.01 9.5", "M17 9.5L17.01 9.5", "M8 14.5C8 14.5 10 14.5 12 14.5C14 14.5 16 14.5 16 14.5"],
} as const;

const SHAPES = { ...MEDIA, ...TALK, ...BOARD } as const;
export type MorphName = keyof typeof SHAPES;

export function MorphIcon({ name, size = 20 }: { name: MorphName; size?: number }) {
  const solid = name in MEDIA;
  return (
    <svg
      className="mx"
      data-ic={name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={solid ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={solid ? 1 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPES[name].map((d, index) => (
        <path key={index} d={d} style={{ d: `path("${d}")` } as CSSProperties} />
      ))}
    </svg>
  );
}
