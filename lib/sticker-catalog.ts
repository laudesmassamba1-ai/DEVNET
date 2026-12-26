/**
 * Les stickers de la maison.
 *
 * Cent dessins vectoriels, générés par `scripts/stickers/build.py` et servis
 * en fichiers statiques (`public/stickers/<nom>.svg`). Ils n'ont pas
 * d'octets en base : la migration 113 y pose seulement une ligne par
 * identifiant, pour que les messages, commentaires et statuts puissent les
 * référencer. L'image, elle, se résout ici, à partir de l'identifiant.
 */
import CATALOGUE from "./sticker-house.json";
import type { StickerRowView } from "./stickers";

export type StickerPack = "okapi" | "canard" | "bug" | "objets" | "mots";

/** Les planches, dans l'ordre du sélecteur. */
export const STICKER_PACKS: { id: StickerPack; label: string; cover: string }[] = [
  { id: "okapi", label: "Oka", cover: "oka-salut" },
  { id: "mots", label: "Mots", cover: "mot-merci" },
  { id: "canard", label: "Canard", cover: "canard-coin" },
  { id: "bug", label: "Bug", cover: "bug-prod" },
  { id: "objets", label: "Objets", cover: "cafe-vivant" },
];

const BY_ID = new Map(CATALOGUE.map((sticker) => [sticker.id, sticker]));

/** Le nom de fichier d'un sticker de la maison, `null` pour tout autre. */
export function houseStickerFile(id: string): string | null {
  return BY_ID.get(id)?.name ?? null;
}

/** L'adresse de l'image ; `#v` déclenche l'animation contenue dans le SVG. */
export function houseStickerUrl(file: string, animated = false): string {
  return `/stickers/${encodeURIComponent(file)}.svg${animated ? "#v" : ""}`;
}

export const HOUSE_STICKERS: StickerRowView[] = CATALOGUE.map((sticker) => ({
  id: sticker.id,
  builtin: sticker.name,
  pack: sticker.pack,
  kind: "image",
  glyph: "",
  name: sticker.label,
  visibility: "public",
  status: "actif",
  fg: "",
  bg: "",
  mine: false,
  saved: false,
  byteSize: 0,
  createdAt: "2026-12-26T00:00:00.000Z",
}));

/**
 * Le catalogue visible : la maison, puis ce que la base rend.
 *
 * Une ligne de la maison lue en base n'apporte que l'état du lecteur (gardé
 * ou non). `seeded` vaut faux quand la base ne connaît pas encore ces
 * identifiants : on ne propose alors pas un sticker dont l'envoi échouerait.
 */
export function mergeCatalogue(rows: StickerRowView[], seeded: boolean): StickerRowView[] {
  const known = new Map(rows.map((row) => [row.id, row]));
  const house = HOUSE_STICKERS.filter((sticker) => seeded || known.has(sticker.id)).map((sticker) => ({
    ...sticker,
    saved: known.get(sticker.id)?.saved ?? false,
  }));
  return [...rows.filter((row) => !BY_ID.has(row.id)), ...house];
}
