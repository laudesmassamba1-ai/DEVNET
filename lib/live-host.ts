"use client";

/**
 * Le direct qu'on diffuse, au-dessus des pages.
 *
 * Le micro, la caméra et la salle ne dépendent d'aucun écran : l'hôte peut
 * quitter la salle, ouvrir un message ou changer de fenêtre sans se couper. La
 * salle et la régie flottante lisent la même session.
 *
 * L'appareil qui diffuse signe le direct (`air_id`). Un second appareil de
 * l'hôte le pilote ; s'il prend l'antenne, le premier la lui laisse.
 */
import { haptic } from "@/lib/haptics";
import { watchEcho } from "@/lib/live-echo";
import { holdFeed, type LiveFeed } from "@/lib/live-feed";
import { hangUp } from "@/lib/live-listen";
import { keepAir, keptAir, onAir } from "@/lib/live-on";
import { changeRound } from "@/lib/live-rounds";
import { openMeter } from "@/lib/live-meter";
import { firstScene, LiveStudio, needsScreen, type LiveScene } from "@/lib/live-studio";
import { pokeStudio } from "@/lib/live-stream";
import { endLive, fetchLiveMessages, fetchLiveReactions, updateLive } from "@/lib/lives";
import { api } from "@/lib/api/client";
import { hold, keepAwake } from "@/lib/native";
import { play } from "@/lib/sounds";
import type { LivePerson, LiveWithHost, UserLite } from "@/lib/types";

export type LiveTotals = {
  minutes: number;
  peak: number;
  messages: number;
  reactions: number;
  guests: UserLite[];
  /** Manches jouées, réponses reçues, questions prises à l'antenne. */
  rounds: number;
  answers: number;
  questions: number;
  /** L'audience au fil du direct : minute, personnes. */
  curve: [number, number][];
};

export type Hosting = {
  live: LiveWithHost;
  me: LivePerson;
  studio: LiveStudio;
  feed: LiveFeed;
  voice: AnalyserNode | null;
  echo: boolean;
  /** La scène choisie avant d'ouvrir le micro. */
  first: LiveScene;
};

type Session = { stop: (() => void)[]; met: Map<string, UserLite>; peak: number };

/** Sans signe de l'appareil qui diffuse depuis ce délai, l'antenne est à prendre. */
const AWAY_MS = 55_000;
/** L'autre appareil relit sa boîte au plus tard dans ce délai. */
const HANDOVER_MS = 2800;

let now: Hosting | null = null;
let session: Session | null = null;
/** Je suis en train de fermer : la nouvelle part d'abord aux autres. */
let finishing = false;
let ended: { id: string; title: string; pin: string; totals: LiveTotals } | null = null;

function set(change: Partial<Hosting> | null): void {
  now = change === null ? null : now ? { ...now, ...change } : null;
  onAir.write(now);
}

/** Diffuser d'ici, ou seulement piloter : un autre appareil est à l'antenne. */
export function mayBroadcast(feed: LiveFeed): boolean {
  const { live } = feed.read();
  if (!live) return false;
  if (now?.live.id === live.id || !live.air_id || keptAir()?.id === live.air_id) return true;
  return feed.now() - feed.seen > AWAY_MS;
}

/** Prend l'antenne. Sans effet si on la tient déjà. */
export function host(live: LiveWithHost, me: LivePerson): void {
  if (now?.live.id === live.id) return;
  if (now) close();
  hangUp();
  const { feed, release } = holdFeed(live.id, me);
  const was = keptAir();
  const air = was?.live === live.id ? was.id : crypto.randomUUID();
  keepAir({ live: live.id, id: air });
  const studio = new LiveStudio(live.id, me.id, { title: live.title, name: live.host?.prenom ?? "", host: live.host ?? null }, {
    news: { asked: () => feed.knock(), joined: (id) => feed.joined(id), left: (id) => feed.left(id), heard: (id, message) => feed.heard(id, message) },
    ready: (hub) => feed.serve(hub),
  });
  feed.lead("regie");
  void updateLive(live.id, { air_id: air });

  const mine: Session = { stop: [release], met: new Map(), peak: live.peak ?? 0 };
  session = mine;
  const first = firstScene(live.stage ?? "voix");
  now = { live, me, studio, feed, voice: null, echo: false, first };

  /* ── Ce que la salle apprend ── */
  let asking = 0;
  const follow = () => {
    const room = feed.read();
    studio.setGuests(room.guests);
    for (const guest of room.guests) if (guest.state === "scene" && guest.user) mine.met.set(guest.user_id, guest.user);
    const waiting = room.guests.filter((guest) => guest.state === "demande").length;
    if (waiting > asking) {
      haptic("medium");
      play("message");
    }
    asking = waiting;
    if (room.viewers !== null && room.viewers > mine.peak) {
      mine.peak = room.viewers;
      void updateLive(live.id, { peak: room.viewers });
    }
    if (!room.live || room.live === now?.live) return;
    // Un autre de mes appareils a pris l'antenne, ou fermé la salle.
    if (room.live.state === "termine") return finishing ? undefined : close();
    if (room.live.air_id && room.live.air_id !== air && now?.live.air_id === air) return close("pilote");
    set({ live: room.live });
  };
  mine.stop.push(feed.subscribe(follow));
  const sweep = setInterval(() => studio.sweep(), 5000);
  mine.stop.push(() => clearInterval(sweep));

  /* ── Tant que le micro est ouvert ── */
  let mic: MediaStreamTrack | null = null;
  let quiet: (() => void)[] = [];
  const hush = () => {
    quiet.forEach((stop) => stop());
    quiet = [];
  };
  const watch = () => {
    const state = studio.read();
    if (state.mic === mic) return;
    mic = state.mic;
    hush();
    if (!mic) return;
    play("antenne");
    haptic("connect");
    const meter = openMeter(new MediaStream([mic]));
    quiet = [() => meter.close(), watchEcho(mic, (echo) => set({ echo })), keepAwake(), hold("direct")];
    set({ voice: meter.analyser });
  };
  mine.stop.push(studio.subscribe(watch), hush, controls(studio));

  // Fermer l'onglet coupe tout le monde : le navigateur demande d'abord.
  const guard = (event: BeforeUnloadEvent) => {
    if (studio.read().onAir) event.preventDefault();
  };
  window.addEventListener("beforeunload", guard);
  mine.stop.push(() => window.removeEventListener("beforeunload", guard));

  set({});
  // Voix et caméra démarrent seules ; l'écran attend un geste.
  if (!needsScreen(first)) setTimeout(() => now?.studio === studio && void studio.start(first), 0);
}

/** Les touches du casque et la miniature du navigateur coupent le micro et la caméra. */
function controls(studio: LiveStudio): () => void {
  const media = navigator.mediaSession as (MediaSession & { setMicrophoneActive?: (on: boolean) => void; setCameraActive?: (on: boolean) => void }) | undefined;
  if (!media) return () => undefined;
  const actions = { togglemicrophone: () => studio.toggleMic(), togglecamera: () => studio.toggleCamera() };
  const put = (on: boolean) => {
    for (const [name, run] of Object.entries(actions)) {
      try {
        media.setActionHandler(name as MediaSessionAction, on ? run : null);
      } catch {
        /* ce navigateur ne connaît pas cette touche */
      }
    }
  };
  put(true);
  const stop = studio.subscribe(() => {
    const { muted, camera } = studio.read();
    media.setMicrophoneActive?.(!muted);
    media.setCameraActive?.(camera);
  });
  return () => {
    stop();
    put(false);
  };
}

/** Prend l'antenne à la place de mon autre appareil : on lui laisse le temps de la rendre. */
export async function takeOver(live: LiveWithHost, me: LivePerson): Promise<void> {
  const id = crypto.randomUUID();
  keepAir({ live: live.id, id });
  await updateLive(live.id, { air_id: id });
  await pokeStudio(live.id, me.id);
  await new Promise((done) => setTimeout(done, HANDOVER_MS));
  host(live, me);
}

/** Lâche le micro et la caméra, sans fermer la salle. */
function close(next: "pilote" | null = null): void {
  const old = session;
  const { feed, studio } = now ?? {};
  session = null;
  studio?.close();
  old?.stop.reverse().forEach((stop) => stop());
  keepAir(null);
  if (next) feed?.lead(next);
  set(null);
}

/** Quitte une salle où rien n'est encore parti. */
export const dropAir = (): void => close();

/** Termine le direct pour tout le monde et garde son bilan. Rend la raison d'un échec. */
export async function finishLive(live: LiveWithHost, feed: LiveFeed): Promise<string | null> {
  // Une manche encore ouverte se ferme d'abord : la base en compte alors les réponses.
  const last = feed.read().round;
  if (last?.state === "ouvert") await changeRound(last.id, { state: "ferme" }).catch(() => null);
  // Le chat ne se relit plus une fois le direct fermé : on compte avant.
  const [rows, reactions, rounds, questions] = await Promise.all([
    fetchLiveMessages(live.id, 1000),
    fetchLiveReactions(live.id),
    api.from("live_rounds").select("voters").eq("live_id", live.id),
    api.from("live_questions").select("id").eq("live_id", live.id).eq("state", "repondue"),
  ]);
  const { error } = await endLive(live.id);
  if (error) return "Le direct n'a pas pu être terminé, réessaie";
  const from = Date.parse(live.started_at);
  const played = (rounds.data as { voters: number }[] | null) ?? [];
  const room = feed.read();
  ended = {
    id: live.id,
    title: live.title,
    pin: room.live?.pin_href ?? "",
    totals: {
      minutes: Math.max(1, Math.round((Date.now() - from) / 60_000)),
      peak: Math.max(session?.peak ?? 0, room.live?.peak ?? 0),
      messages: rows?.length ?? room.lines.length,
      reactions: (reactions ?? []).reduce((all, one) => all + one.count, 0),
      guests: [...(session?.met.values() ?? [])],
      rounds: played.length,
      answers: played.reduce((all, one) => all + one.voters, 0),
      questions: ((questions.data as unknown[] | null) ?? []).length,
      curve: feed.history.map(({ at, n }) => [Math.max(0, (at - from) / 60_000), n]),
    },
  };
  haptic("end");
  finishing = true;
  // Le fil porte la nouvelle avant de se fermer : personne n'attend la relecture.
  feed.end();
  await new Promise((done) => setTimeout(done, 250));
  if (now?.live.id === live.id) close();
  else set(null);
  finishing = false;
  return null;
}

/** Le bilan du direct qu'on vient de terminer, d'où qu'on l'ait fait. */
export const lastEnd = (liveId: string): typeof ended => (ended?.id === liveId ? ended : null);
