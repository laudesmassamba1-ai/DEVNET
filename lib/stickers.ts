/**
 * Client du studio de stickers.
 *
 * Le navigateur n'envoie jamais d'identifiant d'auteur : la session le donne.
 * Une image part en data URL, le serveur la re-encode — ce que l'on reçoit en
 * retour n'est jamais le fichier envoyé.
 */
import type { StickerColorToken } from "@/modules/stickers";
import { usingDemoData } from "@/lib/api/client";

/**
 * Stickers créés en démonstration.
 *
 * La démonstration n'a pas de dépôt : le POST au serveur répond « session
 * requise » et la création échouait. Ces stickers vivent donc dans le
 * navigateur, avec leur image en data URL bornée. En production, ce chemin
 * n'est jamais pris : le serveur re-encode et range le média.
 */
const DEMO_KEY = "devnet:stickers:demo:v1";

function readDemoStickers(): StickerRowView[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StickerRowView[]) : [];
  } catch {
    return [];
  }
}

function writeDemoStickers(rows: StickerRowView[]): boolean {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(rows));
    return true;
  } catch {
    return false;
  }
}

export interface StickerRowView {
  id: string;
  /**
   * Nom de fichier d'une image **embarquée** (`public/stickers/<nom>.svg`).
   * Absent pour un sticker venu de la base, dont les octets sont servis par
   * la route d'asset.
   */
  builtin?: string;
  /** Image d'un sticker créé en démonstration (data URL bornée). */
  dataUrl?: string;
  pack: string;
  kind: "texte" | "image" | "animé";
  glyph: string;
  name: string;
  visibility: "prive" | "public";
  status: "actif" | "retire";
  fg: string;
  bg: string;
  mine: boolean;
  byteSize: number;
  createdAt: string;
}

export type StickerResult<T> = { ok: true; value: T } | { ok: false; error: string };

async function call<T>(body: unknown): Promise<StickerResult<T>> {
  try {
    const response = await fetch("/api/stickers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => null)) as
      | (T & { error?: string })
      | null;
    if (!response.ok) {
      return { ok: false, error: data?.error ?? "Le sticker n’a pas été enregistré." };
    }
    return { ok: true, value: (data ?? {}) as T };
  } catch {
    return { ok: false, error: "Connexion interrompue. Réessaie dans un instant." };
  }
}

export async function fetchStickers(): Promise<StickerRowView[]> {
  try {
    const response = await fetch("/api/stickers", { cache: "no-store" });
    const data = response.ok
      ? ((await response.json()) as { stickers?: StickerRowView[] })
      : {};
    const server = data.stickers ?? [];
    if (!usingDemoData()) return server;
    const known = new Set(server.map((row) => row.id));
    return [...readDemoStickers().filter((row) => !known.has(row.id)), ...server];
  } catch {
    return usingDemoData() ? readDemoStickers() : [];
  }
}

export function createTextSticker(input: {
  name: string;
  glyph: string;
  fg: StickerColorToken;
  bg: StickerColorToken;
  visibility: "prive" | "public";
}): Promise<StickerResult<{ sticker: StickerRowView }>> {
  return call({ action: "texte", ...input });
}

export async function createImageSticker(input: {
  name: string;
  dataUrl: string;
  visibility: "prive" | "public";
}): Promise<StickerResult<{ sticker: StickerRowView }>> {
  if (!usingDemoData()) return call({ action: "image", ...input });

  const bounded = await boundDataUrl(input.dataUrl, 320);
  if (!bounded) return { ok: false, error: "Image illisible." };
  const sticker: StickerRowView = {
    id: crypto.randomUUID(),
    pack: "local",
    kind: "image",
    glyph: "",
    name: input.name,
    visibility: input.visibility,
    status: "actif",
    fg: "",
    bg: "",
    mine: true,
    byteSize: Math.round(bounded.length * 0.75),
    createdAt: new Date().toISOString(),
    dataUrl: bounded,
  };
  const rows = readDemoStickers();
  const saved = writeDemoStickers([sticker, ...rows].slice(0, 40));
  if (!saved) {
    return { ok: false, error: "Stockage local plein. Retire un sticker avant d'en créer un autre." };
  }
  return { ok: true, value: { sticker } };
}

export function retireSticker(stickerId: string): Promise<StickerResult<{ ok: true }>> {
  if (usingDemoData()) {
    const rows = readDemoStickers();
    writeDemoStickers(rows.map((row) => (row.id === stickerId ? { ...row, status: "retire" } : row)));
    return Promise.resolve({ ok: true, value: { ok: true } });
  }
  return call({ action: "retire", stickerId });
}

/** Réduit une image à un carré borné, en WebP, pour le stockage local. */
async function boundDataUrl(dataUrl: string, size: number): Promise<string | null> {
  try {
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const ratio = Math.max(size / image.width, size / image.height);
    const width = image.width * ratio;
    const height = image.height * ratio;
    context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    return canvas.toDataURL("image/webp", 0.86);
  } catch {
    return null;
  }
}

/** URL des octets d'un sticker d'image — servie par une route dédiée. */
export function stickerAssetUrl(stickerId: string): string {
  return `/api/stickers/${encodeURIComponent(stickerId)}/asset`;
}
