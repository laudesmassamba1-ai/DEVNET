/** Fond et encre : les six teintes de `tokens.css`, plus noir et blanc. */
export type StickerTone = { id: string; label: string; bg: string; fg: string };

export const STICKER_TONES: StickerTone[] = [
  { id: "orange", label: "Orange", bg: "#FF7A45", fg: "#241007" },
  { id: "jaune", label: "Jaune", bg: "#FBBF24", fg: "#1F1400" },
  { id: "vert", label: "Vert", bg: "#3DDC84", fg: "#04240F" },
  { id: "ciel", label: "Bleu ciel", bg: "#7DD3FC", fg: "#06222F" },
  { id: "corail", label: "Corail", bg: "#FF6B7D", fg: "#2A0309" },
  { id: "rose", label: "Rose", bg: "#F9A8D4", fg: "#33091F" },
  { id: "noir", label: "Noir", bg: "#141210", fg: "#FFFFFF" },
  { id: "blanc", label: "Blanc", bg: "#FFFFFF", fg: "#141210" },
];

/** Le blanc du papier autour d'un sticker découpé. */
export const STICKER_EDGE = "#FFFFFF";

/** Le liseré découpé : blanc, sauf autour d'un sticker blanc. */
export const outlineFor = (tone: StickerTone) => (tone.id === "blanc" ? tone.fg : STICKER_EDGE);
