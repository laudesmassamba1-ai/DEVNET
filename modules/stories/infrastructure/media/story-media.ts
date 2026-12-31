/**
 * Re-encodage serveur des médias de statut.
 *
 * Une image (ou un GIF) est bornée à 1080 px et convertie en WebP — animée
 * pour un GIF. Une vidéo est transcodée en MP4/H.264, 3 minutes au plus,
 * 720 px de haut, sans jamais publier le fichier reçu. Un audio (note vocale
 * ou extrait de musique) est conservé tel quel après contrôle de taille et de
 * durée.
 *
 * ffmpeg est un binaire du serveur : ce module vit côté serveur, jamais dans
 * le paquet du navigateur.
 */
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { imageMetadata, toWebp } from "@/lib/media/image";

export const STORY_IMAGE_INPUT_MAX = 6 * 1024 * 1024;
export const STORY_VIDEO_INPUT_MAX = 100 * 1024 * 1024;
export const STORY_VIDEO_MAX_SECONDS = 180;
export const STORY_AUDIO_INPUT_MAX = 8 * 1024 * 1024;
export const STORY_AUDIO_MAX_SECONDS = 180;
export const STORY_MEDIA_OUTPUT_MAX = 24 * 1024 * 1024;

/**
 * Durée maximale d'un transcodage avant arrêt forcé.
 *
 * Sans borne, une vidéo qui fait patiner ffmpeg immobilise une fonction
 * serverless jusqu'au timeout de la plateforme, sans nettoyage ni message
 * utile. 90 s couvre largement 15 s de vidéo en `veryfast` sur un vCPU
 * partagé ; au-delà, le fichier est refusé plutôt que de faire échouer la
 * requête entière.
 */
export const STORY_TRANSCODE_TIMEOUT_MS = 180_000;

/**
 * Taille maximale des journaux conservés en mémoire.
 *
 * ffmpeg peut écrire des lignes très longues sur un fichier corrompu. On
 * garde de quoi diagnostiquer (`stderr`) sans laisser la mémoire de la
 * fonction dépendre de l'entrée.
 */
const LOG_LIMIT = 8_000;

export type StoryMediaKind = "image" | "video" | "audio";

export interface StoryMediaInput {
  mime: string;
  bytes: Buffer;
}

export interface EncodedStoryMedia {
  mime: string;
  bytes: Buffer;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  kind: StoryMediaKind;
}

export function mediaKind(mime: string): StoryMediaKind | null {
  if (/^image\/(png|jpeg|webp|gif)$/.test(mime)) return "image";
  if (/^video\/(mp4|webm|quicktime)$/.test(mime)) return "video";
  if (/^audio\/(webm|ogg|mp4|mpeg|wav)$/.test(mime)) return "audio";
  return null;
}

export function checkStoryMediaInput(input: StoryMediaInput): string | null {
  const kind = mediaKind(input.mime);
  if (!kind) return "format de média non accepté (image, GIF, vidéo ou audio)";
  if (kind === "image" && input.bytes.length > STORY_IMAGE_INPUT_MAX) {
    return "image trop lourde (6 Mo maximum)";
  }
  if (kind === "video" && input.bytes.length > STORY_VIDEO_INPUT_MAX) {
    return "vidéo trop lourde (100 Mo maximum)";
  }
  if (kind === "audio" && input.bytes.length > STORY_AUDIO_INPUT_MAX) {
    return "audio trop lourd (8 Mo maximum)";
  }
  if (input.bytes.length === 0) return "média vide";
  return null;
}

export type StoryMediaResult =
  | { ok: true; media: EncodedStoryMedia }
  | { ok: false; error: string };

export async function encodeAudio(source: Buffer, mime: string): Promise<StoryMediaResult> {
  const dir = await mkdtemp(path.join(tmpdir(), "devnet-story-"));
  const input = path.join(dir, "entree");
  try {
    await writeFile(input, source);
    const duration = await probeDuration(input);
    if (duration !== null && duration > STORY_AUDIO_MAX_SECONDS + 0.5) {
      return { ok: false, error: `audio trop long (${STORY_AUDIO_MAX_SECONDS} s maximum)` };
    }
    return {
      ok: true,
      media: {
        mime,
        bytes: source,
        width: null,
        height: null,
        durationMs: duration === null ? null : Math.round(duration * 1000),
        kind: "audio",
      },
    };
  } catch {
    return { ok: false, error: "audio illisible" };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Nombre de transcodages vidéo simultanés par instance serveur.
 *
 * Chaque ffmpeg prend plusieurs cœurs et de la mémoire : sans plafond, une
 * rafale de publications fait patiner toutes les requêtes ensemble. Au-delà
 * du plafond on refuse tout de suite, plutôt que de laisser la requête
 * attendre jusqu'au timeout de la fonction.
 */
export const STORY_TRANSCODE_SLOTS = 2;

let activeTranscodes = 0;

/** Réserve une place de transcodage, ou rend `null` si elles sont toutes prises. */
export function acquireTranscodeSlot(): (() => void) | null {
  if (activeTranscodes >= STORY_TRANSCODE_SLOTS) return null;
  activeTranscodes += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeTranscodes -= 1;
  };
}

export async function encodeStoryMedia(input: StoryMediaInput): Promise<StoryMediaResult> {
  const refusal = checkStoryMediaInput(input);
  if (refusal) return { ok: false, error: refusal };

  const kind = mediaKind(input.mime);
  if (kind === "audio") return encodeAudio(input.bytes, input.mime);
  if (kind !== "video") return encodeImage(input.bytes);

  const release = acquireTranscodeSlot();
  if (!release) {
    return { ok: false, error: "transcodage vidéo déjà en cours, réessayez dans un instant" };
  }
  try {
    return await encodeVideo(input.bytes);
  } finally {
    release();
  }
}

async function encodeImage(source: Buffer): Promise<StoryMediaResult> {
  try {
    const metadata = await imageMetadata(source, { limitInputPixels: 40_000_000 });
    const animated = metadata.animated;
    if (animated && metadata.pages > 120) {
      return { ok: false, error: "GIF trop long (120 images maximum)" };
    }

    for (const quality of [78, 65, 52]) {
      // `toWebp` applique l'orientation EXIF, borne à 1080 × 1920 sans
      // agrandir, et assemble le WebP animé quand l'entrée l'est (GIF ou
      // WebP animé). Une image fixe suit le même chemin, sans animation.
      const encoded = await toWebp(source, {
        maxWidth: 1080,
        maxHeight: 1920,
        quality,
        limitInputPixels: 40_000_000,
      });

      if (encoded.data.length <= (animated ? 3 * 1024 * 1024 : 900 * 1024)) {
        return {
          ok: true,
          media: {
            mime: "image/webp",
            bytes: encoded.data,
            width: encoded.width,
            height: encoded.height,
            durationMs: null,
            kind: "image",
          },
        };
      }
    }
    return { ok: false, error: "image trop lourde après re-encodage" };
  } catch {
    return { ok: false, error: "image illisible" };
  }
}

async function encodeVideo(source: Buffer): Promise<StoryMediaResult> {
  const dir = await mkdtemp(path.join(tmpdir(), "devnet-story-"));
  const input = path.join(dir, "entree");
  const output = path.join(dir, "sortie.mp4");

  try {
    await writeFile(input, source);
    const duration = await probeDuration(input);
    if (duration !== null && duration > STORY_VIDEO_MAX_SECONDS + 0.5) {
      return { ok: false, error: `vidéo trop longue (${STORY_VIDEO_MAX_SECONDS} s maximum)` };
    }

    const result = await run("ffmpeg", [
      "-hide_banner",
      "-nostdin",
      "-loglevel", "error",
      "-i", input,
      "-t", String(STORY_VIDEO_MAX_SECONDS),
      "-vf", "scale='min(720,iw)':-2",
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "26",
      "-pix_fmt", "yuv420p",
      "-map", "0:v:0",
      "-map", "0:a?",
      "-c:a", "aac",
      "-b:a", "96k",
      "-movflags", "+faststart",
      "-y",
      output,
    ]);

    if (result.timedOut) return { ok: false, error: "transcodage vidéo trop long" };
    if (result.code !== 0) return { ok: false, error: "vidéo illisible ou non transcodable" };

    const encoded = await readFile(output);
    if (encoded.length > STORY_MEDIA_OUTPUT_MAX) {
      return { ok: false, error: "vidéo trop lourde après transcodage (24 Mo maximum)" };
    }

    const dimensions = await probeDimensions(output);
    return {
      ok: true,
      media: {
        mime: "video/mp4",
        bytes: encoded,
        width: dimensions?.width ?? null,
        height: dimensions?.height ?? null,
        durationMs: duration === null ? null : Math.round(duration * 1000),
        kind: "video",
      },
    };
  } catch {
    return { ok: false, error: "transcodage vidéo impossible sur ce serveur" };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

/**
 * Lance un binaire avec des arguments séparés (jamais de shell construit à
 * partir de l'entrée), un délai strict et des journaux bornés.
 *
 * Le fichier temporaire reste nettoyé par le `finally` de l'appelant ; ici,
 * on garantit surtout que le processus ne survit pas à une entrée qui le
 * fait patiner. `SIGKILL` est volontaire : ffmpeg ignore parfois `SIGTERM`
 * au milieu d'un accès disque.
 */
function run(
  command: string,
  args: string[],
  timeoutMs: number = STORY_TRANSCODE_TIMEOUT_MS,
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    const finish = (result: RunResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < LOG_LIMIT) stdout += chunk.toString().slice(0, LOG_LIMIT - stdout.length);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < LOG_LIMIT) stderr += chunk.toString().slice(0, LOG_LIMIT - stderr.length);
    });
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => finish({ code: code ?? 1, stdout, stderr, timedOut }));
  });
}

async function probeDuration(file: string): Promise<number | null> {
  const result = await run("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=nw=1:nk=1",
    file,
  ]);
  const value = Number.parseFloat(result.stdout.trim());
  return Number.isFinite(value) ? value : null;
}

async function probeDimensions(file: string): Promise<{ width: number; height: number } | null> {
  const result = await run("ffprobe", [
    "-v", "error",
    "-select_streams", "v:0",
    "-show_entries", "stream=width,height",
    "-of", "csv=s=x:p=0",
    file,
  ]);
  const [width, height] = result.stdout.trim().split("x").map(Number);
  return Number.isFinite(width) && Number.isFinite(height) ? { width, height } : null;
}
