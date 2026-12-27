/**
 * Réglages média et messages d'autorisation.
 *
 * Ce module est pur : il ne touche ni au DOM ni au réseau. Il est séparé du
 * fournisseur pour que les phrases d'erreur soient relues et corrigées sans
 * traverser le cycle de vie d'un appel.
 */
import { cameraRequest, micRequest } from "@/lib/media-kit/quality";
import type { CallKind, CallSession } from "./types";

/** Force le média par le relais : diagnostic TURN, jamais le défaut. */
export function iceTransportPolicy(): RTCIceTransportPolicy {
  return process.env.NEXT_PUBLIC_CALL_FORCE_RELAY === "true" ? "relay" : "all";
}

let turnCache: { servers: RTCIceServer[]; expiresAt: number } | null = null;
let turnLoad: Promise<void> | null = null;

/** Récupère des identifiants TURN courts ; silencieux si la route est absente. */
export async function loadTurnServers(): Promise<void> {
  /* En démo, il n'y a pas de session serveur : la route TURN répondrait
     401 à chaque ouverture de l'application. Les appels de démo passent
     par le transport local, TURN n'y sert à rien. */
  if (process.env.NEXT_PUBLIC_FORCE_DEMO === "true") return;
  if (turnCache && turnCache.expiresAt > Date.now() + 60_000) return;
  if (turnLoad) return turnLoad;
  turnLoad = (async () => {
    try {
      const response = await fetch("/api/calls/turn", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as {
        iceServers?: RTCIceServer[];
        expiresAt?: number;
      };
      if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
        turnCache = {
          servers: data.iceServers,
          expiresAt:
            typeof data.expiresAt === "number" ? data.expiresAt : Date.now() + 3_300_000,
        };
      }
    } catch {
      /* le pair-à-pair reste disponible sans TURN */
    } finally {
      turnLoad = null;
    }
  })();
  return turnLoad;
}

/** STUN public, TURN d'installation ou identifiants courts chargés. */
/** Vrai si un relais utilisable est déjà connu (statique ou court). */
export function hasTurnServers(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_CALL_TURN_URL?.trim()) || Boolean(turnCache?.servers.length);
}

export function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: process.env.NEXT_PUBLIC_CALL_STUN || "stun:stun.l.google.com:19302" },
  ];
  const turn = process.env.NEXT_PUBLIC_CALL_TURN_URL?.trim();
  if (turn) {
    servers.push({
      urls: turn,
      username: process.env.NEXT_PUBLIC_CALL_TURN_USER || "",
      credential: process.env.NEXT_PUBLIC_CALL_TURN_PASSWORD || "",
    });
  }
  if (turnCache) servers.push(...turnCache.servers);
  return servers;
}

/**
 * Baisse le délai de restitution audio.
 *
 * Le tampon protège des paquets perdus, mais il ajoute une attente à chaque
 * phrase. 40 ms gardent la conversation vive sans hacher la voix sur une
 * liaison mobile ; WebRTC l'allonge seul quand le réseau tremble.
 */
export function lowerPlayoutDelay(receiver: RTCRtpReceiver): void {
  const target = receiver as RTCRtpReceiver & {
    playoutDelayHint?: number;
    jitterBufferTarget?: number;
  };
  try {
    target.playoutDelayHint = 0;
    target.jitterBufferTarget = receiver.track.kind === "audio" ? 40 : 60;
  } catch {
    /* API expérimentale selon le navigateur */
  }
}

/** Une erreur `getUserMedia` traduite en geste concret, jamais en code brut. */
export function mediaMessage(error: unknown, kind: CallKind): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return `L’accès au ${kind === "video" ? "micro et à la caméra" : "micro"} a été refusé. Ouvre l’icône cadenas du navigateur, autorise ce site, puis réessaie.`;
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return kind === "video"
      ? "Aucune caméra utilisable n’a été trouvée. Tu peux rejoindre en audio."
      : "Aucun micro utilisable n’a été trouvé.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Le micro ou la caméra est déjà utilisé par une autre application. Ferme-la puis réessaie.";
  }
  if (name === "OverconstrainedError") {
    return "Ce matériel ne supporte pas le réglage demandé. Essaie un autre appareil dans les réglages d’appel.";
  }
  if (typeof navigator !== "undefined" && !navigator.mediaDevices?.getUserMedia) {
    return "Ce navigateur ne permet pas les appels. Ouvre DevNet dans un navigateur récent, en HTTPS.";
  }
  return "Le matériel audio/vidéo n’a pas pu démarrer. Vérifie les autorisations puis réessaie.";
}

/** Évite de répéter le rendu quand l'état distant n'a pas bougé. */
export function sameCall(a: CallSession | null, b: CallSession): boolean {
  return Boolean(
    a &&
      a.status === b.status &&
      a.participants.length === b.participants.length &&
      a.participants.every((participant, index) => {
        const other = b.participants[index];
        return (
          other &&
          participant.userId === other.userId &&
          participant.state === other.state
        );
      }),
  );
}

/**
 * Ouvre le micro (et la caméra) demandés.
 *
 * Une caméra absente ne doit pas bloquer un appel vidéo : on retombe sur
 * l'audio et l'appelant le signale. Les autres erreurs remontent intactes
 * pour que `mediaMessage` explique le geste à faire.
 */
export async function openMedia(
  kind: CallKind,
): Promise<{ stream: MediaStream; withoutCamera: boolean }> {
  const audio = micRequest();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio,
      video: kind === "video" ? cameraRequest() : false,
    });
    for (const track of stream.getTracks()) {
      track.contentHint = track.kind === "video" ? "motion" : "speech";
    }
    return { stream, withoutCamera: false };
  } catch (error) {
    if (kind === "video" && (error as Error).name === "NotFoundError") {
      const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
      return { stream, withoutCamera: true };
    }
    throw error;
  }
}
