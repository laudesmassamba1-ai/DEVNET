"use client";

/**
 * L'écoute d'un direct, au-dessus des pages.
 *
 * Le son ne dépend pas de la salle : on peut la quitter et continuer à
 * écouter ailleurs dans l'application. Une seule écoute à la fois ; elle porte
 * la connexion, le lecteur audio, la salle (`lib/live-feed.ts`) et la mesure de
 * la voix que dessine `VoiceLine`.
 *
 * L'image demandée à l'hôte suit ce qu'on en voit : la hauteur affichée, rien
 * en mode réduit, rien si l'on n'écoute que le son.
 */
import { haptic } from "@/lib/haptics";
import { holdFeed, type LiveFeed } from "@/lib/live-feed";
import { onEar } from "@/lib/live-on";
import { changeGuest, dropGuest } from "@/lib/live-guests";
import { captureProblem, openCamera, openMic } from "@/lib/media-kit/capture";
import { openMeter, type Meter } from "@/lib/live-meter";
import { PWA_ICONS } from "@/lib/pwa";
import { LiveReceiver, type Climb, type ReceiverState } from "@/lib/live-stream";
import { play } from "@/lib/sounds";
import type { LivePerson, LiveWithHost } from "@/lib/types";

/** `son` : l'image ne voyage pas du tout. */
export type Quality = "auto" | "legere" | "son";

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
  feed: LiveFeed;
  quality: Quality;
  /** Ce que l'hôte vient de décider pour moi. */
  notice: string;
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

type Session = { climb?: Climb; tracks: { audio?: MediaStreamTrack; video?: MediaStreamTrack }; me: string; link: LiveReceiver; feed: LiveFeed; stop: () => void; audio: HTMLAudioElement; meter: Meter | null };

/** La hauteur que « Image légère » ne dépasse jamais. */
const LIGHT = 360;
const QUALITY = "devnet:direct-image";
const FAREWELL_MS = 4500;

let now: Listening | null = null;
let session: Session | null = null;
let farewell: ReturnType<typeof setTimeout> | undefined;

function set(change: Partial<Listening> | null) {
  now = change === null ? null : now ? { ...now, ...change } : null;
  onEar.write(now);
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

/* ── L'image ── */

let shown = 1080;

function firstQuality(): Quality {
  try {
    const kept = localStorage.getItem(QUALITY);
    if (kept === "auto" || kept === "legere" || kept === "son") return kept;
  } catch {
    /* sans mémoire, on suit le réseau */
  }
  const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return net?.saveData || /2g$/.test(net?.effectiveType ?? "") ? "legere" : "auto";
}

const wanted = (quality: Quality) => (quality === "son" ? 0 : quality === "legere" ? Math.min(shown, LIGHT) : shown);

/** La salle dit la hauteur d'image qu'elle affiche, en vrais pixels ; 0 quand on ne la voit pas. */
export function showHeight(height: number): void {
  // Par paliers : une fenêtre qu'on étire ne renégocie pas à chaque pixel.
  shown = height <= 0 ? 0 : height <= 240 ? 240 : height <= 360 ? 360 : height <= 540 ? 540 : height <= 720 ? 720 : 1080;
  if (now) session?.link.show(wanted(now.quality));
}

export function setQuality(quality: Quality): void {
  try {
    localStorage.setItem(QUALITY, quality);
  } catch {
    /* le choix vaut pour ce direct */
  }
  session?.link.show(wanted(quality));
  set({ quality });
}

/* ── Écouter ── */

export function listen(live: LiveWithHost, me: LivePerson): void {
  if (now && session && now.live.id === live.id && !now.ended) return;
  hangUp();
  const audio = new Audio();
  const { feed, release } = holdFeed(live.id, me);
  const link = new LiveReceiver(
    live.id,
    me.id,
    live.host_id,
    (state) => {
      if (session?.link !== link) return;
      set({ state });
      if (state !== "direct") return;
      // Une reconnexion apporte de nouvelles pistes : la mesure repart d'elles.
      session.meter?.close();
      session.meter = null;
      void playSound();
    },
    (message) => {
      if (session?.link !== link) return;
      if (!message) return feed.wire(null);
      // L'hôte ouvre le fil en envoyant toute la salle.
      if (message.t === "tout") feed.wire((out) => link.tell(out));
      feed.told(message);
    },
  );
  audio.srcObject = link.stream;
  const quality = firstQuality();
  const unread = feed.subscribe(() => void follow());
  session = { tracks: {}, me: me.id, link, feed, audio, meter: null, stop: () => { unread(); feed.wire(null); release(); } };
  now = { live, state: "attente", blocked: false, muted: false, ended: false, stream: link.stream, analyser: null, stage: null, feed, quality, notice: "" };
  link.show(wanted(quality));
  set({});
  void follow();
}

let climbing = false;
/** Une page rechargée a perdu son micro : une place « à l'antenne » laissée derrière se libère. */
let checked: LiveFeed | null = null;
let onList = false;

/** Ce que la salle vient d'apprendre : le direct se ferme, on m'appelle, on me fait descendre. */
async function follow(): Promise<void> {
  const mine = session;
  if (!mine || !now || now.ended) return;
  const { live, lost, guests } = mine.feed.read();
  if (live === undefined) return;
  if (!live || live.state === "termine" || lost) {
    const last = live ?? now.live;
    close(last.state !== "termine");
    set({ live: last, ended: true, analyser: null, stage: null });
    farewell = setTimeout(() => set(null), FAREWELL_MS);
    return;
  }
  if (live !== now.live) set({ live });
  const seat = guests.find((guest) => guest.user_id === mine.me);
  if (checked !== mine.feed) {
    checked = mine.feed;
    onList = false;
    if (seat?.state === "scene" && !now.stage) return void dropGuest(live.id, mine.me);
  }
  if (now.stage && !climbing && onList && !seat) {
    leaveStage();
    set({ notice: "L'hôte t'a fait descendre. Tu continues à regarder." });
  }
  onList = Boolean(seat);
  if (seat?.state !== "accord" || now.stage || climbing) return;
  const refused = await goOnStage(seat.cam_on);
  if (!refused) return;
  set({ notice: refused });
  await dropGuest(live.id, mine.me);
}

export const readNotice = (): void => set({ notice: "" });

/** Relâche la connexion. Un direct terminé refuse toute écriture. */
function close(say: boolean): void {
  const old = session;
  session = null;
  if (!old || !now) return;
  letGo(old, say ? now.live.id : null);
  if (say) old.feed.leave();
  old.stop();
  old.link.close(say);
  old.audio.pause();
  old.audio.srcObject = null;
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  old.meter?.close();
}

export function hangUp(): void {
  clearTimeout(farewell);
  checked = null;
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
  if (!mine || !liveId || now?.stage || climbing) return null;
  climbing = true;
  const refused = await climb(mine, liveId, camera);
  climbing = false;
  void mine.feed.nudge();
  if (refused || !now?.stage) return refused;
  haptic("connect");
  play("antenne");
  return null;
}

async function climb(mine: Session, liveId: string, camera: boolean): Promise<string | null> {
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
  const { feed } = session;
  letGo(session, now.live.id);
  set({ stage: null });
  setTimeout(() => void feed.nudge(), 200);
}

export function toggleStageMic(): void {
  const track = session?.tracks.audio;
  if (!track || !now?.stage || !session) return;
  track.enabled = !track.enabled;
  stageNow({ mic: track.enabled });
  const { feed } = session;
  void changeGuest(now.live.id, session.me, { mic_on: track.enabled }).then(() => feed.nudge());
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
  void changeGuest(liveId, mine.me, { cam_on: Boolean(track) }).then(() => mine.feed.nudge());
}

export const toggleStageCamera = (): Promise<void> => showStage(now?.stage?.camera ? null : (now?.stage?.facing ?? "user"));
export const flipStage = (): Promise<void> => showStage(now?.stage?.facing === "user" ? "environment" : "user");
