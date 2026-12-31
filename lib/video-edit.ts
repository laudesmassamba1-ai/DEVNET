/**
 * Montage d'une vidéo dans le navigateur.
 *
 * ## Pourquoi rendre la vidéo plutôt que la publier telle quelle
 *
 * Une vidéo qu'on recadre, qu'on raccourcit ou dont on coupe le son n'est
 * plus le fichier d'origine : c'est une **autre** vidéo. La publier sans
 * la rendre promettrait un cadrage que le lecteur ne verrait pas — le
 * genre d'écart qui fait perdre confiance à l'app en deux statuts.
 *
 * ## Comment
 *
 * Le navigateur sait déjà faire le travail : une vidéo est lue dans un
 * `<video>`, ses images sont dessinées sur un canevas, et le canevas est
 * capturé par `MediaRecorder`. Le résultat est un fichier que l'on
 * téléverse comme n'importe quelle vidéo. C'est du temps réel — une vidéo
 * de dix secondes demande dix secondes — mais c'est exact : l'aperçu et le
 * fichier published disent la même chose.
 *
 * ## Quand ça échoue
 *
 * Un navigateur qui ne sait pas enregistrer ne doit pas bloquer la
 * publication : on renvoie le fichier d'origine, et l'appelant le dit.
 */

import { FULL_CROP, type CropRect } from "@/lib/status-editor-model";
import { placeMedia, rotatedSize } from "@/lib/status-crop";

/** Dimensions de la scène : un statut est toujours vertical. */
const STAGE_W = 1080;
const STAGE_H = 1920;
/** Images par seconde du rendu. */
const FPS = 30;

export type VideoEdit = {
  /** Part de la vidéo visible. */
  crop: CropRect;
  /** Début retenu, en secondes. */
  trimStart: number;
  /** Fin retenue, en secondes. */
  trimEnd: number;
  /** La vidéo est-elle publiée sans son ? */
  muted: boolean;
  /** Rotation, en degrés. */
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  fit: "cover" | "contain";
  /** Zoom, en multiple du cadrage. */
  zoom: number;
};

export type VideoRenderResult = {
  file: File;
  /** Ce qu'il faut dire à la personne, ou `null`. */
  note: string | null;
};

function recorderMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates = [
    // Le MP4 d'abord : il est lu partout, et il n'a pas besoin d'être
    // converti une seconde fois avant l'envoi.
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) return candidate;
    } catch {
      /* certains navigateurs lèvent sur un codec inconnu */
    }
  }
  return null;
}

function waitFor(target: HTMLVideoElement, event: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("médias illisible"));
    }, timeoutMs);
    const done = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error("médias illisible"));
    };
    const cleanup = () => {
      clearTimeout(timer);
      target.removeEventListener(event, done);
      target.removeEventListener("error", fail);
    };
    target.addEventListener(event, done, { once: true });
    target.addEventListener("error", fail, { once: true });
  });
}

/**
 * Capture le son de la vidéo.
 *
 * `captureStream()` conserve la piste d'origine et existe dans Chrome et
 * Firefox ; Safari ne l'a pas, et passe par un `AudioContext`. Sans
 * piste, la vidéo est muette — mieux qu'un échec.
 */
async function captureAudioTrack(
  video: HTMLVideoElement,
): Promise<{ track: MediaStreamTrack | null; close: () => void }> {
  const media = video as HTMLVideoElement & {
    captureStream?: () => MediaStream;
    mozCaptureStream?: () => MediaStream;
    webkitCaptureStream?: () => MediaStream;
  };
  const capture =
    media.captureStream ?? media.mozCaptureStream ?? media.webkitCaptureStream;
  if (typeof capture === "function") {
    try {
      const stream = capture.call(video);
      const track = stream.getAudioTracks()[0] ?? null;
      return { track, close: () => stream.getTracks().forEach((item) => item.stop()) };
    } catch {
      /* on tente l'autre chemin */
    }
  }

  const AudioCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return { track: null, close: () => undefined };
  try {
    const context = new AudioCtor();
    if (context.state === "suspended") await context.resume().catch(() => undefined);
    const source = context.createMediaElementSource(video);
    const destination = context.createMediaStreamDestination();
    source.connect(destination);
    const track = destination.stream.getAudioTracks()[0] ?? null;
    return { track, close: () => void context.close().catch(() => undefined) };
  } catch {
    return { track: null, close: () => undefined };
  }
}

/**
 * Rend la vidéo montée.
 *
 * Renvoie `null` si le navigateur ne sait pas enregistrer : l'appelant
 * publie alors le fichier d'origine.
 */
export async function renderEditedVideo(
  file: File,
  edit: VideoEdit,
  onProgress?: (ratio: number, label: string) => void,
): Promise<VideoRenderResult | null> {
  const mime = recorderMime();
  if (!mime) return null;

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  // La fermeture audio est assignée apres coup : le type explicite evite
  // qu'une initialisation `() => undefined` fige la variable.
  let closeAudio: () => void = () => undefined;

  try {
    video.src = url;
    video.load();
    await waitFor(video, "loadedmetadata", 10_000);

    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return null;

    const total = Number.isFinite(video.duration) ? video.duration : 0;
    const crop = edit.crop ?? FULL_CROP;
    const fullCrop = crop.x === 0 && crop.y === 0 && crop.w === 1 && crop.h === 1;
    const fullDuration = edit.trimEnd <= 0 || (total > 0 && edit.trimEnd >= total - 0.05);
    /* Heure 0 du montage : aucun réglage ne change le fichier d'origine.
       Sans ce raccourci, `trimEnd = 0` (valeur initiale tant que le
       découpeur n'a pas été ouvert) était lu comme « fin à 0 s » et toute
       vidéo publiée était réduite à 0,2 seconde. */
    if (
      edit.trimStart <= 0.001 &&
      fullDuration &&
      !edit.muted &&
      edit.rotation === 0 &&
      !edit.flipH &&
      !edit.flipV &&
      edit.fit === "contain" &&
      (edit.zoom ?? 1) === 1 &&
      fullCrop
    ) {
      return null;
    }
    const start = Math.max(0, Math.min(edit.trimStart, total || edit.trimStart));
    const wantedEnd = total > 0 ? Math.min(edit.trimEnd > 0 ? edit.trimEnd : total, total) : edit.trimEnd;
    const end = Math.max(start + 0.2, wantedEnd);

    const canvas = document.createElement("canvas");
    canvas.width = STAGE_W;
    canvas.height = STAGE_H;
    const context = canvas.getContext("2d");
    if (!context) return null;

    const placement = placeMedia({
      media: rotatedSize(width, height, edit.rotation),
      stage: { width: STAGE_W, height: STAGE_H },
      crop: edit.crop ?? FULL_CROP,
      fit: edit.fit,
      zoom: edit.zoom,
    });

    const draw = () => {
      context.fillStyle = "#000000";
      context.fillRect(0, 0, STAGE_W, STAGE_H);
      context.save();
      context.translate(
        placement.left + placement.width / 2,
        placement.top + placement.height / 2,
      );
      context.rotate((edit.rotation * Math.PI) / 180);
      context.scale(edit.flipH ? -1 : 1, edit.flipV ? -1 : 1);
      const drawW = width * placement.scale;
      const drawH = height * placement.scale;
      context.drawImage(video, -drawW / 2, -drawH / 2, drawW, drawH);
      context.restore();
    };

    const stream = canvas.captureStream(FPS);
    if (!edit.muted) {
      const audio = await captureAudioTrack(video);
      closeAudio = audio.close;
      if (audio.track) stream.addTrack(audio.track);
    }

    const recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 3_500_000,
      audioBitsPerSecond: 128_000,
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    video.currentTime = start;
    await new Promise<void>((resolve) => {
      const ready = () => resolve();
      video.addEventListener("seeked", ready, { once: true });
      setTimeout(ready, 800);
    });

    recorder.start(400);
    draw();
    await video.play().catch(() => undefined);

    await new Promise<void>((resolve) => {
      const span = Math.max(0.2, end - start);
      const started = performance.now();
      let cancelled = false;
      const stop = () => {
        if (cancelled) return;
        cancelled = true;
        resolve();
      };
      const loop = () => {
        if (cancelled) return;
        draw();
        const elapsed = (performance.now() - started) / 1000;
        const position = video.currentTime;
        onProgress?.(
          Math.min(0.98, Math.max(0, (position - start) / span)),
          "Montage de la vidéo",
        );
        if (position >= end - 0.03 || elapsed >= span + 1.5) {
          stop();
          return;
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });

    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
    onProgress?.(1, "Vidéo prête");

    const blob = new Blob(chunks, { type: recorder.mimeType || mime });
    if (blob.size === 0) return null;
    const extension = /mp4/i.test(blob.type) ? "mp4" : "webm";
    const base = file.name.replace(/\.[^.]+$/, "") || "video";
    return {
      file: new File([blob], `${base}.${extension}`, { type: blob.type }),
      note: null,
    };
  } catch {
    return null;
  } finally {
    closeAudio();
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
