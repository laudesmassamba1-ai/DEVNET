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
import { openMeter, type Meter } from "@/lib/live-meter";
import { PWA_ICONS } from "@/lib/pwa";
import { LiveReceiver, type ReceiverState } from "@/lib/live-stream";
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
};

type Session = { me: string; link: LiveReceiver; audio: HTMLAudioElement; meter: Meter | null; timers: ReturnType<typeof setInterval>[] };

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
    me,
    link,
    audio,
    meter: null,
    timers: [setInterval(beat, BEAT_MS), setInterval(() => void look(), LOOK_MS)],
  };
  now = { live, state: "attente", blocked: false, muted: false, ended: false, stream: link.stream, analyser: null };
  beat();
  set({});
}

/** Ce que la salle vient de relire : une écoute terminée le dit, puis s'efface. */
export function noteLive(live: LiveWithHost): void {
  if (!now || now.live.id !== live.id || now.ended) return;
  const over = live.state === "termine" || Date.now() - Date.parse(live.host_seen_at) > HOST_LOST_MS;
  if (!over) return set({ live: { ...now.live, ...live } });
  close(live.state !== "termine");
  set({ live, ended: true, analyser: null });
  farewell = setTimeout(() => set(null), FAREWELL_MS);
}

/** Relâche la connexion. Un direct terminé refuse toute écriture. */
function close(say: boolean): void {
  const old = session;
  session = null;
  if (!old || !now) return;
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
