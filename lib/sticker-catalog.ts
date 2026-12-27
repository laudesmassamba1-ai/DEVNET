/**
 * Les stickers de DevNet.
 *
 * Deux matières, servies en fichiers statiques : des images animées
 * (`public/stickers/animes`, Noto Animated Emoji de Google, CC BY 4.0) et des
 * mots et objets vectoriels (`public/stickers/*.svg`). La base ne tient qu'une
 * ligne par identifiant, pour que messages, commentaires et statuts puissent
 * les référencer ; l'image se résout ici.
 *
 * Un sticker retiré garde son identifiant et montre son remplaçant (`heir`).
 * Le catalogue s'écrit avec `scripts/stickers/catalogue.py`.
 */
import CATALOGUE from "./sticker-house.json";
import type { StickerRowView } from "./stickers";

type House = { id: string; name: string; label: string; pack: string; words?: string; ms?: number; heir?: string };

const HOUSE = CATALOGUE as House[];
const BY_ID = new Map(HOUSE.map((sticker) => [sticker.id, sticker]));
const BY_NAME = new Map(HOUSE.map((sticker) => [sticker.name, sticker]));

/** Les planches, dans l'ordre du panneau. */
export const STICKER_PACKS: { id: string; label: string; cover: string }[] = [
  { id: "rires", label: "Rires", cover: "rire-larmes" },
  { id: "coeurs", label: "Cœurs", cover: "coeur" },
  { id: "humeurs", label: "Humeurs", cover: "pleure-fort" },
  { id: "mains", label: "Mains", cover: "pouce" },
  { id: "fete", label: "Fête", cover: "cotillons" },
  { id: "code", label: "Code", cover: "ordinateur" },
  { id: "animaux", label: "Animaux", cover: "lion" },
  { id: "mots", label: "Mots", cover: "mot-merci" },
];

function resolve(name: string): string {
  return BY_NAME.get(name)?.heir ?? name;
}

/** Le nom de fichier d'un sticker de DevNet, `null` pour tout autre. */
export function houseStickerFile(id: string): string | null {
  const found = BY_ID.get(id);
  return found ? (found.heir ?? found.name) : null;
}

/** Durée d'un tour d'animation, en millisecondes ; 0 pour un dessin vectoriel. */
export function houseStickerLoop(file: string): number {
  return BY_NAME.get(resolve(file))?.ms ?? 0;
}

/** L'adresse de l'image. `#v` déclenche l'animation contenue dans un SVG. */
export function houseStickerUrl(name: string, animated = false): string {
  const file = resolve(name);
  return houseStickerLoop(file) > 0
    ? `/stickers/animes/${encodeURIComponent(file)}${animated ? "" : "-fixe"}.webp`
    : `/stickers/${encodeURIComponent(file)}.svg${animated ? "#v" : ""}`;
}

export const HOUSE_STICKERS: StickerRowView[] = HOUSE.filter((sticker) => !sticker.heir).map((sticker) => ({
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
  createdAt: "2026-12-27T00:00:00.000Z",
}));

const HOUSE_ROWS = new Map(HOUSE_STICKERS.map((row) => [row.builtin, row]));

/**
 * Le sticker d'un message déjà envoyé. Le catalogue ne propose plus les
 * stickers retirés : leur remplaçant s'affiche, jamais une bulle vide.
 */
export function stickerById(catalog: Map<string, StickerRowView>, id: string | null | undefined): StickerRowView | null {
  if (!id) return null;
  return catalog.get(id) ?? HOUSE_ROWS.get(houseStickerFile(id) ?? "") ?? null;
}

const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’']/g, " ").toLowerCase().replace(/œ/g, "oe");

/** Vrai si chaque mot cherché commence un mot du sticker (nom, planche, synonymes). */
export function matchesSticker(sticker: StickerRowView, query: string): boolean {
  const own = BY_ID.get(sticker.id);
  const pack = STICKER_PACKS.find((one) => one.id === own?.pack)?.label ?? "";
  const words = fold(`${sticker.name} ${own?.words ?? ""} ${pack}`).split(/[^\p{L}\p{N}]+/u);
  return fold(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .every((asked) => words.some((word) => word.startsWith(asked)));
}

/**
 * Le catalogue visible : DevNet, puis ce que la base rend.
 *
 * Une ligne de DevNet lue en base n'apporte que l'état du lecteur (favori ou
 * non). `seeded` vaut faux quand la base ne connaît pas encore ces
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
