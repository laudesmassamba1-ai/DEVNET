/**
 * Ouvrir un écran, une caméra ou un fichier.
 *
 * Ni Chrome sur Android ni Safari sur iPhone ne laissent un site filmer
 * l'écran : `getDisplayMedia` n'y existe pas. L'application Android de DevNet
 * l'ajoute elle-même (`android/`). Ailleurs sur téléphone, on propose ce qui
 * marche : la caméra arrière, ou une photo et une vidéo de l'appareil.
 */
import { isAndroid, isIos, isNativeApp } from "@/lib/native";
import { cameraRequest, deviceTier, micRequest } from "./quality";

/** `app` : possible avec l'application Android. `non` : le système l'interdit. */
export type ScreenSupport = "oui" | "app" | "non";

export function screenSupport(): ScreenSupport {
  if (typeof navigator === "undefined") return "oui";
  const known = typeof navigator.mediaDevices?.getDisplayMedia === "function";
  if (isNativeApp()) return known ? "oui" : "non";
  // Certains Chrome mobiles exposent la fonction et la refusent toujours.
  if (isAndroid()) return "app";
  if (isIos()) return "non";
  return known ? "oui" : "non";
}

export async function openScreen(): Promise<MediaStream> {
  const { width, height } = deviceTier();
  const wish = {
    video: { width: { ideal: Math.max(1920, width) }, height: { ideal: Math.max(1080, height) }, frameRate: { ideal: 30, max: 30 } },
    // Le son d'une vidéo ou d'un jeu passe tel quel, sans filtre de voix.
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    systemAudio: "include",
    surfaceSwitching: "include",
    selfBrowserSurface: "exclude",
  } as DisplayMediaStreamOptions;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia(wish);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
  }
  for (const track of stream.getVideoTracks()) track.contentHint = "detail";
  for (const track of stream.getAudioTracks()) track.contentHint = "music";
  return stream;
}

export async function openCamera(facing: "user" | "environment" = "user", deviceId?: string): Promise<MediaStreamTrack> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: cameraRequest(facing, deviceId) });
  const [track] = stream.getVideoTracks();
  track.contentHint = "motion";
  return track;
}

export async function openMic(deviceId?: string): Promise<MediaStreamTrack> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: micRequest(deviceId) });
  const [track] = stream.getAudioTracks();
  track.contentHint = "speech";
  return track;
}

/** Une photo ou une vidéo de l'appareil, prête à être montrée. */
export async function openFile(file: File): Promise<HTMLImageElement | HTMLVideoElement> {
  const url = URL.createObjectURL(file);
  if (file.type.startsWith("image/")) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }
  const video = document.createElement("video");
  video.src = url;
  video.loop = true;
  video.playsInline = true;
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error("video"));
  });
  await video.play();
  return video;
}

export function closeFile(element: HTMLImageElement | HTMLVideoElement): void {
  if (element instanceof HTMLVideoElement) element.pause();
  URL.revokeObjectURL(element.src);
}

/** Un refus de micro, de caméra ou d'écran, en geste concret. */
export function captureProblem(error: unknown, what: "micro" | "camera" | "ecran" | "fichier"): string {
  const name = error instanceof Error ? error.name : "";
  if (what === "fichier") return "Ce fichier ne peut pas être montré. Essaie une photo ou une vidéo MP4.";
  if (what === "ecran") {
    return name === "NotAllowedError" ? "Partage d'écran annulé." : "Cet appareil n'a pas pu partager son écran.";
  }
  const thing = what === "micro" ? "le micro" : "la caméra";
  if (name === "NotAllowedError") return `Autorise ${thing} pour DevNet dans les réglages, puis réessaie.`;
  if (name === "NotFoundError") return what === "micro" ? "Aucun micro trouvé." : "Aucune caméra trouvée.";
  return `Impossible d'ouvrir ${thing} : une autre application l'utilise peut-être.`;
}
