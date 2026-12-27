"use client";

/**
 * L'écoute d'un direct, au-dessus des pages.
 *
 * Le son ne dépend pas de la salle : on peut la quitter et continuer à
 * écouter ailleurs dans l'application. Une seule écoute à la fois ; elle porte
 * la connexion, le lecteur audio, la présence dans la salle et la mesure de la
 * voix que dessine `VoiceLine`.
 */
import { useSyncExternalStore } from "react";
import { fetchLive, HOST_LOST_MS, leaveViewer, touchViewer } from "@/lib/lives";
import { changeGuest, dropGuest } from "@/lib/live-guests";
import { captureProblem, openCamera, openMic } from "@/lib/media-kit/capture";
import { openMeter, type Meter } from "@/lib/live-meter";
import { PWA_ICONS } from "@/lib/pwa";
import { LiveReceiver, type Climb, type ReceiverState } from "@/lib/live-stream";
import type { LiveWithHost } from "@/lib/types";

export type Listening = {
  live: LiveWithHost;
  state: ReceiverState;
  /** Le navigateur attend un geste avant de laisser sortir le son. */
  blocked: boolean;
  muted: boolean;
  ended: boolean;
  stream: MediaStream;
  analyser: AnalyserNode | null;
  /** Mon passage à l'antenne, quand je suis invité. */
  stage: OnStage | null;
};

export type OnStage = {
  /** L'hôte reçoit vraiment mon flux. */
  live: boolean;
  mic: boolean;
  camera: boolean;
  facing: "user" | "environment";
  preview: MediaStream | null;
  problem: string;
};

type Session = { climb?: Climb; tracks: { audio?: MediaStreamTrack; video?: MediaStreamTrack }; me: string; link: LiveReceiver; audio: HTMLAudioElement; meter: Meter | null; timers: ReturnType<typeof setInterval>[] };

const BEAT_MS = 20_000;
const LOOK_MS = 10_000;
const FAREWELL_MS = 4500;

let now: Listening | null = null;
let session: Session | null = null;
let farewell: ReturnType<typeof setTimeout> | undefined;
const readers = new Set<() => void>();

function set(change: Partial<Listening> | null) {
  now = change === null ? null : now ? { ...now, ...change } : null;
  document.documentElement.toggleAttribute("data-listening", now !== null);
  readers.forEach((read) => read());
}

export function useListening(): Listening | null {
  return useSyncExternalStore(
    (read) => {
      readers.add(read);
      return () => readers.delete(read);
    },
    () => now,
    () => null,
  );
}

/** Fait sortir le son ; à rappeler depuis un geste si le navigateur a refusé. */
export async function playSound(): Promise<void> {
  const mine = session;
  if (!mine) return;
  try {
    await mine.audio.play();
    if (session !== mine) return;
    if (!mine.meter && mine.link.stream.getAudioTracks().length > 0) mine.meter = openMeter(mine.link.stream);
    set({ blocked: false, analyser: mine.meter?.analyser ?? null });
    // L'écran verrouillé nomme le direct qu'on entend.
    if ("mediaSession" in navigator && now) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: now.live.title,
        artist: now.live.host?.prenom ?? "DevNet",
        album: "En direct sur DevNet",
        artwork: [{ src: PWA_ICONS.icon512, sizes: "512x512", type: "image/png" }],
      });
    }
  } catch {
    if (session === mine) set({ blocked: true });
  }
}

export function listen(live: LiveWithHost, me: string): void {
  if (now && session && now.live.id === live.id && !now.ended) return set({ live });
  hangUp();
  const audio = new Audio();
  const link = new LiveReceiver(live.id, me, live.host_id, (state) => {
    if (session?.link !== link) return;
    set({ state });
    if (state !== "direct") return;
    // Une reconnexion apporte de nouvelles pistes : la mesure repart d'elles.
    session.meter?.close();
    session.meter = null;
    void playSound();
  });
  audio.srcObject = link.stream;
  const beat = () => void touchViewer(live.id, me);
  const look = async () => {
    const fresh = await fetchLive(live.id);
    if (fresh && session?.link === link) noteLive(fresh);
  };
  session = {
    tracks: {},
    me,
    link,
    audio,
    meter: null,
    timers: [setInterval(beat, BEAT_MS), setInterval(() => void look(), LOOK_MS)],
  };
  now = { live, state: "attente", blocked: false, muted: false, ended: false, stream: link.stream, analyser: null, stage: null };
  beat();
  set({});
}

/** Ce que la salle vient de relire : une écoute terminée le dit, puis s'efface. */
export function noteLive(live: LiveWithHost): void {
  if (!now || now.live.id !== live.id || now.ended) return;
  const over = live.state === "termine" || Date.now() - Date.parse(live.host_seen_at) > HOST_LOST_MS;
  if (!over) return set({ live: { ...now.live, ...live } });
  close(live.state !== "termine");
  set({ live, ended: true, analyser: null, stage: null });
  farewell = setTimeout(() => set(null), FAREWELL_MS);
}

/** Relâche la connexion. Un direct terminé refuse toute écriture. */
function close(say: boolean): void {
  const old = session;
  session = null;
  if (!old || !now) return;
  letGo(old, say ? now.live.id : null);
  old.timers.forEach(clearInterval);
  old.link.close(say);
  old.audio.pause();
  old.audio.srcObject = null;
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  old.meter?.close();
  if (say) void leaveViewer(now.live.id, old.me);
}

export function hangUp(): void {
  clearTimeout(farewell);
  if (!now) return;
  close(true);
  set(null);
}

export function mute(muted: boolean): void {
  if (!session) return;
  session.audio.muted = muted;
  set({ muted });
}

/** Volume de l'écoute, de 0 à 1. iOS garde le sien, réglé par ses boutons. */
export function setVolume(volume: number): void {
  if (!session) return;
  session.audio.volume = volume;
  if (now?.muted !== (volume === 0)) mute(volume === 0);
}

export function askAgain(): void {
  session?.link.again();
}

/* ── Monter sur scène ── */

function letGo(from: Session, liveId: string | null): void {
  from.link.leave();
  from.climb = undefined;
  from.tracks.audio?.stop();
  from.tracks.video?.stop();
  if (liveId && (from.tracks.audio || from.tracks.video)) void dropGuest(liveId, from.me);
  from.tracks = {};
}

const stageNow = (change: Partial<OnStage>) => now?.stage && set({ stage: { ...now.stage, ...change } });

/** Ouvre le micro (et la caméra), puis passe à l'antenne. Rend la raison d'un refus. */
export async function goOnStage(camera: boolean): Promise<string | null> {
  const mine = session;
  const liveId = now?.live.id;
  if (!mine || !liveId || now?.stage) return null;
  // Le toucher qui fait monter vaut aussi accord pour le son.
  if (now?.blocked) void playSound();
  try {
    mine.tracks.audio = await openMic();
  } catch (error) {
    return captureProblem(error, "micro");
  }
  let problem = "";
  if (camera) {
    try {
      mine.tracks.video = await openCamera();
    } catch (error) {
      // Sans caméra, on monte quand même : la voix suffit.
      problem = captureProblem(error, "camera");
    }
  }
  if (session !== mine) {
    mine.tracks.audio?.stop();
    mine.tracks.video?.stop();
    return null;
  }
  const video = mine.tracks.video;
  const refused = await changeGuest(liveId, mine.me, { state: "scene", mic_on: true, cam_on: Boolean(video) });
  if (refused) {
    letGo(mine, null);
    return /complète/.test(refused) ? "La scène est complète pour l'instant." : "L'invitation n'est plus valable.";
  }
  set({
    stage: { live: false, mic: true, camera: Boolean(video), facing: "user", preview: video ? new MediaStream([video]) : null, problem },
  });
  const tracks = Object.values(mine.tracks);
  mine.climb = mine.link.join(new MediaStream(tracks), (live) => {
    stageNow({ live, problem: live ? "" : "Ta connexion ne passe pas encore jusqu'à l'hôte. On réessaie." });
  });
  return null;
}

/** Descend de scène et redevient spectateur. */
export function leaveStage(): void {
  if (!session || !now?.stage) return;
  letGo(session, now.live.id);
  set({ stage: null });
}

export function toggleStageMic(): void {
  const track = session?.tracks.audio;
  if (!track || !now?.stage || !session) return;
  track.enabled = !track.enabled;
  stageNow({ mic: track.enabled });
  void changeGuest(now.live.id, session.me, { mic_on: track.enabled });
}

async function showStage(facing: OnStage["facing"] | null): Promise<void> {
  const mine = session;
  if (!mine || !now?.stage) return;
  const liveId = now.live.id;
  // Un téléphone n'ouvre qu'une caméra : l'ancienne s'arrête avant.
  mine.tracks.video?.stop();
  mine.tracks.video = undefined;
  let problem = "";
  if (facing) {
    try {
      const track = await openCamera(facing);
      if (session !== mine || !now?.stage) return track.stop();
      mine.tracks.video = track;
    } catch (error) {
      problem = captureProblem(error, "camera");
    }
  }
  const track = mine.tracks.video;
  await mine.climb?.replace("video", track ?? null);
  stageNow({ camera: Boolean(track), problem, preview: track ? new MediaStream([track]) : null, ...(facing ? { facing } : {}) });
  void changeGuest(liveId, mine.me, { cam_on: Boolean(track) });
}

export const toggleStageCamera = (): Promise<void> => showStage(now?.stage?.camera ? null : (now?.stage?.facing ?? "user"));
export const flipStage = (): Promise<void> => showStage(now?.stage?.facing === "user" ? "environment" : "user");
