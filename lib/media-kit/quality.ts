/**
 * La qualité d'image et de son que cet appareil peut tenir.
 *
 * On vise haut et on laisse WebRTC redescendre : il mesure la liaison en
 * continu et réduit de lui-même. Le plafond, lui, ne remonte jamais seul ;
 * l'ancien (1,5 Mb/s et 40 kb/s de voix) bridait même une fibre.
 */
type Tier = { width: number; height: number; fps: number };

const FULL: Tier = { width: 1920, height: 1080, fps: 30 };
const HD: Tier = { width: 1280, height: 720, fps: 30 };
const LIGHT: Tier = { width: 960, height: 540, fps: 24 };

export function deviceTier(): Tier {
  if (typeof navigator === "undefined") return HD;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const link = nav.connection;
  if (link?.saveData || (link?.effectiveType && link.effectiveType !== "4g")) return LIGHT;
  const cores = nav.hardwareConcurrency || 4;
  // Safari et Firefox ne disent pas la mémoire : le nombre de cœurs tranche.
  const memory = nav.deviceMemory ?? 8;
  if (cores <= 2 || memory <= 2) return LIGHT;
  const phone = matchMedia("(pointer: coarse)").matches;
  return !phone && cores >= 8 && memory >= 8 ? FULL : HD;
}

export function cameraRequest(facing: "user" | "environment" = "user", deviceId?: string): MediaTrackConstraints {
  const { width, height, fps } = deviceTier();
  return {
    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: facing }),
    width: { ideal: width },
    height: { ideal: height },
    frameRate: { ideal: fps, max: 30 },
  };
}

/** Une voix pleine bande, 48 kHz. Le téléphone garde l'annulation d'écho. */
export function micRequest(deviceId?: string): MediaTrackConstraints {
  return {
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    sampleRate: { ideal: 48_000 },
    sampleSize: { ideal: 16 },
    channelCount: { ideal: 1 },
  };
}

/** Débit d'image visé pour une définition, partagé entre `peers` destinataires. */
export function videoBitrate(height: number, detail: boolean, peers: number): number {
  const wish = height >= 1000 ? 5_000_000 : height >= 700 ? 2_800_000 : 1_200_000;
  // Un envoi direct part autant de fois qu'il y a de personnes.
  const share = 16_000_000 / Math.max(1, peers);
  return Math.round(Math.max(450_000, Math.min(detail ? wish * 1.15 : wish, share)));
}

export const VOICE_BITRATE = 96_000;
export const SHOW_BITRATE = 192_000;

/**
 * Demande à l'autre côté un Opus pleine qualité.
 *
 * Ces réglages se lisent dans la description qu'on reçoit : ils disent à notre
 * encodeur ce que l'autre accepte. `useinbandfec` répare une perte sans
 * coupure, et sans `usedtx` la pièce ne « respire » plus entre deux phrases.
 */
export function tuneOpus(sdp: string, wide: boolean): string {
  const type = /a=rtpmap:(\d+) opus\/48000/i.exec(sdp)?.[1];
  if (!type) return sdp;
  const wanted: Record<string, string> = {
    minptime: "10",
    useinbandfec: "1",
    usedtx: "0",
    maxplaybackrate: "48000",
    maxaveragebitrate: String(wide ? SHOW_BITRATE : VOICE_BITRATE),
    ...(wide ? { stereo: "1", "sprop-stereo": "1" } : {}),
  };
  const line = new RegExp(`a=fmtp:${type} ([^\\r\\n]*)`);
  const found = line.exec(sdp);
  const values = new Map((found?.[1] ?? "").split(";").filter(Boolean).map((pair) => pair.trim().split("=") as [string, string]));
  for (const [key, value] of Object.entries(wanted)) values.set(key, value);
  const next = `a=fmtp:${type} ${[...values].map(([key, value]) => `${key}=${value}`).join(";")}`;
  return found ? sdp.replace(line, next) : sdp.replace(new RegExp(`(a=rtpmap:${type} [^\\r\\n]*)`), `$1\r\n${next}`);
}

export function tuned(description: RTCSessionDescriptionInit, wide = false): RTCSessionDescriptionInit {
  return { type: description.type, sdp: description.sdp ? tuneOpus(description.sdp, wide) : description.sdp };
}

/** L'émetteur d'une paire, même quand il ne porte encore aucune piste. */
export function senderOf(pc: RTCPeerConnection, kind: "audio" | "video"): RTCRtpSender | undefined {
  return pc.getTransceivers().find((line) => line.currentDirection !== "stopped" && line.receiver.track.kind === kind)?.sender;
}

/**
 * Fixe les plafonds de chaque piste envoyée. À rappeler quand la piste ou le public change.
 * `need` : la hauteur que l'autre affiche. À 0, l'image ne part plus du tout.
 */
export async function setCeilings(
  pc: RTCPeerConnection,
  { peers = 1, wide = false, need = 2160 }: { peers?: number; wide?: boolean; need?: number } = {},
): Promise<void> {
  for (const sender of pc.getSenders()) {
    const track = sender.track;
    if (!track) continue;
    try {
      const parameters = sender.getParameters();
      if (!parameters.encodings?.length) parameters.encodings = [{}];
      const [encoding] = parameters.encodings;
      if (track.kind === "video") {
        const { width = 1280, height = 720 } = track.getSettings();
        const detail = track.contentHint === "detail" || track.contentHint === "text";
        const side = Math.min(width, height);
        const scale = need > 0 ? Math.max(1, side / need) : 1;
        encoding.active = need > 0;
        encoding.scaleResolutionDownBy = scale;
        const light = side / scale;
        // Sous 400 lignes, une petite image se contente de peu.
        encoding.maxBitrate = light < 400 ? Math.min(detail ? 480_000 : 380_000, videoBitrate(light, detail, peers)) : videoBitrate(light, detail, peers);
        encoding.maxFramerate = light < 400 ? 20 : 30;
        // Un écran illisible ne sert à rien : là, c'est la fluidité qui cède.
        parameters.degradationPreference = detail ? "maintain-resolution" : "balanced";
      } else {
        encoding.maxBitrate = wide ? SHOW_BITRATE : VOICE_BITRATE;
        encoding.priority = "high";
        encoding.networkPriority = "high";
      }
      await sender.setParameters(parameters);
    } catch {
      /* le navigateur peut refuser avant la négociation : sans gravité */
    }
  }
}
