/**
 * Export d'un statut : la même scène que l'aperçu, dessinée sur un canvas
 * 1080 × 1920, puis encodée en WebP. Pur côté navigateur, sans React.
 */
import {
  BACKGROUND_VARS,
  FILTERS,
  INK_VARS,
  STAGE_H,
  STAGE_W,
  type CropRect,
  type Layer,
} from "@/lib/status-editor-model";
import { paintScene } from "@/lib/status-render";

export type ExportScene = {
  imageUrl: string | null;
  background: number;
  filter: number;
  zoom: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  fit: "cover" | "contain";
  /** Part du média visible — la même que dans l'aperçu. */
  crop?: CropRect;
  layers: Layer[];
};

/** Valeur résolue d'une variable de thème : le canvas n'accepte pas `var(...)`. */
export function themeColor(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/**
 * Rend la scène en WebP. Une photo illisible retombe sur le fond uni : mieux
 * vaut un statut sans photo qu'un échec silencieux.
 */
export async function renderStageBlob(scene: ExportScene): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const image = scene.imageUrl ? await loadImage(scene.imageUrl) : null;
  const [a, b] = BACKGROUND_VARS[scene.background] ?? BACKGROUND_VARS[0];

  // Les stickers d'image sont décodés avant la peinture : `drawImage` est
  // synchrone, et un sticker absent de la carte serait silencieusement
  // perdu de l'export.
  const stickerImages = new Map<string, HTMLImageElement>();
  await Promise.all(
    [...new Set(scene.layers.flatMap((layer) =>
      layer.kind === "sticker" && layer.src ? [layer.src] : [],
    ))].map(async (src) => {
      const loaded = await loadImage(src);
      if (loaded) stickerImages.set(src, loaded);
    }),
  );

  paintScene(context, {
    image,
    palette: [themeColor(a, "#000"), themeColor(b, "#000")],
    filterCss: FILTERS[scene.filter]?.css ?? "none",
    zoom: scene.zoom,
    rotation: scene.rotation,
    flipH: scene.flipH,
    flipV: scene.flipV,
    fit: scene.fit,
    crop: scene.crop,
    layers: scene.layers,
    stickerImages,
    colorOf: (index) => themeColor(INK_VARS[index] ?? INK_VARS[0], "#fff"),
    pillColor: themeColor("--color-void", "#000"),
  });

  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
}
