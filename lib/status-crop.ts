/**
 * Cadrage du média dans la scène du statut.
 *
 * ## Un seul repère pour l'aperçu et le fichier
 *
 * Le média est posé dans la scène 1080 × 1920 selon une formule, et cette
 * formule est la **même** dans l'aperçu CSS et dans le canvas d'export.
 * C'est la seule façon d'éviter qu'un statut publié ne soit pas ce qu'on
 * a vu : ici, les deux lisent `placeMedia`, qui ne dépend que de nombres.
 *
 * ## Le recadrage vit dans le média, pas dans la scène
 *
 * `crop` décrit la **part du média** qui est visible, en fraction de sa
 * largeur et de sa hauteur. Ce n'est pas un rectangle posé sur la scène :
 * c'est un choix dans la photo. Le résultat est ensuite ajusté à la scène
 * comme une image ordinaire — il la remplit (`cover`) ou s'y loge
 * (`contain`) — et le zoom vient s'ajouter par-dessus.
 *
 * Conséquence : la sortie fait toujours 1080 × 1920. Un recadrage carré ne
 * change pas le format du statut, il change ce que le statut montre.
 */

import { FULL_CROP, type CropRect, type ImageFit } from "@/lib/status-editor-model";

export { FULL_CROP };
export type { CropRect };

/**
 * Formats proposés au recadrage.
 *
 * « Libre » n'impose rien : la fenêtre suit le doigt. Les autres formats
 * gardent un ratio fixe — c'est le seul moyen de recadrer vraiment, car
 * une fenêtre qu'on étire dans tous les sens finit par déformer.
 */
export const CROP_RATIOS: { id: string; label: string; ratio: number | null }[] = [
  { id: "libre", label: "Libre", ratio: null },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
];

/** Borne un recadrage : il reste dans le média, et il garde une taille. */
export function normalizeCrop(crop: CropRect): CropRect {
  const w = Math.min(1, Math.max(0.05, crop.w));
  const h = Math.min(1, Math.max(0.05, crop.h));
  const x = Math.min(1 - w, Math.max(0, crop.x));
  const y = Math.min(1 - h, Math.max(0, crop.y));
  return { x, y, w, h };
}

/** Un recadrage est-il « le média entier » ? */
export function isFullCrop(crop: CropRect): boolean {
  return crop.w >= 0.999 && crop.h >= 0.999 && crop.x <= 0.001 && crop.y <= 0.001;
}

/**
 * Taille du média **après** rotation.
 *
 * Un quart de tour échange la largeur et la hauteur : c'est le repère dans
 * lequel le recadrage s'exprime, parce que c'est celui que l'on voit.
 */
export function rotatedSize(
  width: number,
  height: number,
  rotation: number,
): { width: number; height: number } {
  const turns = (((rotation % 360) + 360) % 360) / 90;
  return turns % 2 === 1 ? { width: height, height: width } : { width, height };
}

/** Où le média est posé dans la scène, et à quelle échelle. */
export type MediaPlacement = {
  /** Coin haut-gauche de la boîte du média, en pixels de la scène. */
  left: number;
  top: number;
  /** Taille de la boîte du média, rotation comprise. */
  width: number;
  height: number;
  /** Facteur d'échelle appliqué au média (1 = taille naturelle). */
  scale: number;
};

/**
 * Pose le média dans la scène.
 *
 * Les paramètres sont volontairement plats : la même fonction sert à
 * l'aperçu (qui travaille en pixels d'écran) et à l'export (qui travaille
 * en pixels de la scène). Il suffit de passer des dimensions de scène
 * différentes — la géométrie est la même.
 */
export function placeMedia(params: {
  /** Taille du média **après** rotation, en pixels naturels. */
  media: { width: number; height: number };
  /** Taille de la scène. */
  stage: { width: number; height: number };
  /** Part visible du média. */
  crop: CropRect;
  /** « Remplir » ou « entier ». */
  fit: ImageFit;
  /** Zoom supplémentaire, en multiple de la taille de cadrage. */
  zoom: number;
}): MediaPlacement {
  const { media, stage, crop, fit, zoom } = params;
  const regionW = Math.max(1, crop.w * media.width);
  const regionH = Math.max(1, crop.h * media.height);

  // L'échelle de base fait tenir la partie recadrée dans la scène : elle
  // la remplit (`cover`) ou s'y loge (`contain`).
  const base =
    fit === "contain"
      ? Math.min(stage.width / regionW, stage.height / regionH)
      : Math.max(stage.width / regionW, stage.height / regionH);
  const scale = base * Math.max(0.1, zoom);

  // La partie recadrée est centrée dans la scène ; le média entier est
  // décalé pour que cette partie tombe exactement sous elle.
  const regionLeft = (stage.width - regionW * scale) / 2;
  const regionTop = (stage.height - regionH * scale) / 2;

  return {
    left: regionLeft - crop.x * media.width * scale,
    top: regionTop - crop.y * media.height * scale,
    width: media.width * scale,
    height: media.height * scale,
    scale,
  };
}
