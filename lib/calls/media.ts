/**
 * Réglages média et messages d'autorisation.
 *
 * Ce module est pur : il ne touche ni au DOM ni au réseau. Il est séparé du
 * fournisseur pour que les phrases d'erreur soient relues et corrigées sans
 * traverser le cycle de vie d'un appel.
 */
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
 * Le jitter buffer protège des paquets perdus, mais il ajoute une attente
 * fixe à chaque phrase. Pour une conversation, 20 ms suffisent ; les
 * navigateurs qui ne connaissent pas l’API ignorent simplement la ligne.
 */
export function lowerPlayoutDelay(receiver: RTCRtpReceiver): void {
  const target = receiver as RTCRtpReceiver & {
    playoutDelayHint?: number;
    jitterBufferTarget?: number;
  };
  try {
    target.playoutDelayHint = 0;
    target.jitterBufferTarget = receiver.track.kind === "audio" ? 20 : 40;
  } catch {
    /* API expérimentale selon le navigateur */
  }
}

/**
 * Plafonne ce que le téléphone envoie.
 *
 * Sans plafond explicite, un encodeur matériel peut monter à plusieurs
 * mégabits et saturer une liaison mobile ; la visio devient alors un
 * diaporama. On garde l’audio prioritaire et une image tenable.
 */
export async function capSenders(pc: RTCPeerConnection): Promise<void> {
  for (const sender of pc.getSenders()) {
    const track = sender.track;
    if (!track) continue;
    try {
      const parameters = sender.getParameters();
      if (!parameters.encodings?.length) parameters.encodings = [{}];
      const encoding =
        parameters.encodings[0] ?? (parameters.encodings[0] = {});
      if (track.kind === "video") {
        // La définition réelle décide du débit : 480p n’a pas besoin de
        // 1,5 Mb/s, et un partage d’écran en 1080p mérite mieux.
        const height = track.getSettings().height ?? 720;
        encoding.maxBitrate = height >= 700 ? 1_500_000 : 900_000;
        encoding.maxFramerate = 30;
        parameters.degradationPreference = "balanced";
      } else {
        encoding.maxBitrate = 40_000;
      }
      await sender.setParameters(parameters);
    } catch {
      /* le navigateur peut refuser avant la négociation : sans gravité */
    }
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
  // Le téléphone encode lui-même : on lui donne une cible qu’il peut
  // tenir. Un 720p à 30 i/s sur un processeur à quatre cœurs chauffe,
  // saccade et retarde l’audio ; 480p à 24 i/s reste net en visio.
  const cores =
    typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 8;
  const memory =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8
      : 8;
  const modest = cores <= 4 || memory <= 4;
  const audio = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
    latency: 0.01,
  };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio,
      video:
        kind === "video"
          ? {
              width: { ideal: modest ? 854 : 1280 },
              height: { ideal: modest ? 480 : 720 },
              frameRate: { ideal: modest ? 24 : 30, max: 30 },
              facingMode: "user",
            }
          : false,
    });
    // `motion` dit à l’encodeur de privilégier la fluidité du mouvement
    // plutôt que la netteté d’une image fixe : le geste d’un appel.
    for (const track of stream.getTracks()) {
      try {
        track.contentHint = track.kind === "video" ? "motion" : "speech";
      } catch {
        /* ancien navigateur : le hint est facultatif */
      }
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
