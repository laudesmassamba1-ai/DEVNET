/**
 * Le son et l'image d'un direct, d'appareil à appareil.
 *
 * L'hôte envoie le même flux à chaque spectateur par une connexion WebRTC
 * distincte. La base ne sert qu'à se trouver : le spectateur écrit une
 * « demande », l'hôte répond par une « offre », le spectateur par une
 * « réponse » (`live_signals`, migration 113). Chacun relit sa boîte à
 * intervalle court et efface ce qu'il a lu ; aucun serveur ne reste allumé.
 *
 * Les candidats réseau partent dans la description elle-même (pas d'échange
 * au fil de l'eau) : trois écritures suffisent par spectateur. Passer de la
 * voix à la caméra ou à l'écran remplace la piste vidéo, sans rien
 * renégocier.
 *
 * Limite assumée : la connexion montante de l'hôte porte tous les
 * spectateurs. Au-delà de `MAX_VIEWERS`, on suit le salon par son chat.
 */
import { api } from "@/lib/api/client";
import { capSenders, iceServers, iceTransportPolicy, loadTurnServers } from "@/lib/calls/media";
import type { LiveSignal, LiveStage } from "@/lib/types";

export const MAX_VIEWERS = 12;
const HOST_POLL_MS = 1800;
const VIEWER_POLL_MS = 1200;
/** Une fois connecté, le spectateur n'attend plus qu'un éventuel « fin ». */
const VIEWER_IDLE_MS = 12_000;
const GATHER_MS = 2500;
/** Sans offre dans ce délai, l'hôte ne diffuse pas (encore). */
const OFFER_WAIT_MS = 14_000;
const RETRIES = 3;

async function send(
  signal: Pick<LiveSignal, "live_id" | "from_id" | "to_id" | "session" | "kind"> & { payload?: string },
): Promise<string | null> {
  const { error } = await api.from("live_signals").insert({ payload: "", ...signal });
  return error?.message ?? null;
}

/** Lit la boîte de `me` et la vide : un signal ne sert qu'une fois. */
async function takeInbox(liveId: string, me: string): Promise<LiveSignal[]> {
  const { data, error } = await api
    .from("live_signals")
    .select("*")
    .eq("live_id", liveId)
    .eq("to_id", me)
    .order("created_at", { ascending: true })
    .limit(40);
  const rows = error ? [] : ((data as LiveSignal[] | null) ?? []);
  if (rows.length > 0) await api.from("live_signals").delete().in("id", rows.map((row) => row.id));
  return rows;
}

/** La description complète, candidats compris. */
async function gathered(pc: RTCPeerConnection): Promise<string> {
  if (pc.iceGatheringState !== "complete") {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, GATHER_MS);
      function done() {
        clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", check);
        resolve();
      }
      function check() {
        if (pc.iceGatheringState === "complete") done();
      }
      pc.addEventListener("icegatheringstatechange", check);
    });
  }
  return JSON.stringify(pc.localDescription);
}

function connection(): RTCPeerConnection {
  return new RTCPeerConnection({ iceServers: iceServers(), iceTransportPolicy: iceTransportPolicy() });
}

/** Relance `run` tant que `stop` n'est pas appelé ; jamais deux à la fois. */
function loop(run: () => Promise<number>): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const tick = async () => {
    let next = 4000;
    try {
      next = await run();
    } catch {
      /* réseau coupé : on retente au tour suivant */
    }
    if (!stopped) timer = setTimeout(() => void tick(), next);
  };
  void tick();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

type Peer = { pc: RTCPeerConnection; session: string; audio: RTCRtpSender; video: RTCRtpSender };

/** Côté hôte : ses pistes, et une connexion par spectateur. */
export class LiveBroadcast {
  private peers = new Map<string, Peer>();
  private audio: MediaStreamTrack | null = null;
  private video: MediaStreamTrack | null = null;
  private stop: () => void;

  constructor(
    private readonly liveId: string,
    private readonly me: string,
  ) {
    void loadTurnServers();
    this.stop = loop(async () => {
      for (const signal of await takeInbox(liveId, me)) {
        if (signal.kind === "demande") void this.offer(signal).catch(() => this.drop(signal.from_id));
        if (signal.kind === "reponse") await this.accept(signal).catch(() => this.drop(signal.from_id));
        if (signal.kind === "fin") this.drop(signal.from_id, signal.session);
      }
      return HOST_POLL_MS;
    });
  }

  /** Remplace ce que tout le monde reçoit ; `null` coupe la piste. */
  async setTracks(audio: MediaStreamTrack | null, video: MediaStreamTrack | null): Promise<void> {
    this.audio = audio;
    this.video = video;
    await Promise.all(
      [...this.peers.values()].map(async (peer) => {
        await peer.audio.replaceTrack(audio).catch(() => undefined);
        await peer.video.replaceTrack(video).catch(() => undefined);
        await capSenders(peer.pc);
      }),
    );
  }

  private async offer(signal: LiveSignal): Promise<void> {
    const viewer = signal.from_id;
    const reply = { live_id: this.liveId, from_id: this.me, to_id: viewer, session: signal.session };
    this.drop(viewer);
    if (this.peers.size >= MAX_VIEWERS) {
      await send({ ...reply, kind: "fin", payload: "complet" });
      return;
    }
    const pc = connection();
    const audio = pc.addTransceiver("audio", { direction: "sendonly" }).sender;
    const video = pc.addTransceiver("video", { direction: "sendonly" }).sender;
    this.peers.set(viewer, { pc, session: signal.session, audio, video });
    pc.addEventListener("connectionstatechange", () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") this.drop(viewer, signal.session);
    });
    await audio.replaceTrack(this.audio);
    await video.replaceTrack(this.video);
    await pc.setLocalDescription(await pc.createOffer());
    await send({ ...reply, kind: "offre", payload: await gathered(pc) });
  }

  private async accept(signal: LiveSignal): Promise<void> {
    const peer = this.peers.get(signal.from_id);
    if (!peer || peer.session !== signal.session || peer.pc.signalingState !== "have-local-offer") return;
    await peer.pc.setRemoteDescription(JSON.parse(signal.payload) as RTCSessionDescriptionInit);
    await capSenders(peer.pc);
  }

  private drop(viewer: string, session?: string): void {
    const peer = this.peers.get(viewer);
    if (!peer || (session && peer.session !== session)) return;
    this.peers.delete(viewer);
    peer.pc.close();
  }

  close(): void {
    this.stop();
    for (const viewer of [...this.peers.keys()]) this.drop(viewer);
  }
}

/**
 * - `attente` : la demande est partie ;
 * - `direct`  : le flux arrive ;
 * - `muet`    : l'hôte n'a rien envoyé (il ne diffuse pas, ou est injoignable) ;
 * - `complet` : toutes les places d'écoute sont prises ;
 * - `perdu`   : la connexion ne passe pas entre les deux réseaux.
 */
export type ReceiverState = "attente" | "direct" | "muet" | "complet" | "perdu";

/** Côté spectateur : une connexion, relancée quand elle tombe. */
export class LiveReceiver {
  readonly stream = new MediaStream();
  private pc: RTCPeerConnection | null = null;
  private session = "";
  private askedAt = 0;
  private tries = 0;
  private state: ReceiverState = "attente";
  private stop: () => void;

  constructor(
    private readonly liveId: string,
    private readonly me: string,
    private readonly hostId: string,
    private readonly onState: (state: ReceiverState) => void,
  ) {
    void loadTurnServers();
    this.stop = () => undefined;
    this.restart();
  }

  private set(state: ReceiverState): void {
    if (this.state === state) return;
    this.state = state;
    this.onState(state);
  }

  /** Demande le flux, ou le redemande. */
  async ask(): Promise<void> {
    this.pc?.close();
    this.pc = null;
    this.session = crypto.randomUUID();
    this.askedAt = Date.now();
    this.set("attente");
    await send({ live_id: this.liveId, from_id: this.me, to_id: this.hostId, session: this.session, kind: "demande" });
  }

  /** Le bouton « Réessayer » repart de zéro. */
  again(): void {
    this.tries = 0;
    this.restart();
  }

  private restart(): void {
    this.stop();
    void this.ask();
    this.stop = loop(async () => {
      for (const signal of await takeInbox(this.liveId, this.me)) {
        if (signal.from_id !== this.hostId || signal.session !== this.session) continue;
        if (signal.kind === "offre") await this.answer(signal).catch(() => this.retry());
        if (signal.kind === "fin") this.set("complet");
      }
      if (this.state === "attente" && Date.now() - this.askedAt > OFFER_WAIT_MS) this.retry("muet");
      return this.state === "attente" ? VIEWER_POLL_MS : VIEWER_IDLE_MS;
    });
  }

  private retry(outcome: ReceiverState = "perdu"): void {
    this.tries += 1;
    if (this.tries >= RETRIES) {
      this.set(outcome);
      return;
    }
    void this.ask();
  }

  private async answer(signal: LiveSignal): Promise<void> {
    const pc = connection();
    this.pc = pc;
    pc.addEventListener("track", ({ track }) => {
      for (const old of this.stream.getTracks()) if (old.kind === track.kind) this.stream.removeTrack(old);
      this.stream.addTrack(track);
    });
    pc.addEventListener("connectionstatechange", () => {
      if (this.pc !== pc) return;
      if (pc.connectionState === "connected") {
        this.tries = 0;
        this.set("direct");
      }
      if (pc.connectionState === "failed") this.retry();
    });
    await pc.setRemoteDescription(JSON.parse(signal.payload) as RTCSessionDescriptionInit);
    await pc.setLocalDescription(await pc.createAnswer());
    await send({
      live_id: this.liveId,
      from_id: this.me,
      to_id: this.hostId,
      session: signal.session,
      kind: "reponse",
      payload: await gathered(pc),
    });
  }

  close(notify = true): void {
    this.stop();
    this.pc?.close();
    this.pc = null;
    if (notify && this.state === "direct") {
      void send({ live_id: this.liveId, from_id: this.me, to_id: this.hostId, session: this.session, kind: "fin" });
    }
  }
}

/** Ouvre la source vidéo d'une scène ; `null` pour la voix seule. */
export async function openStage(stage: LiveStage): Promise<MediaStreamTrack | null> {
  if (stage === "voix") return null;
  const stream =
    stage === "camera"
      ? await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 }, facingMode: "user" },
        })
      : await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false });
  const track = stream.getVideoTracks()[0] ?? null;
  // Un écran montre du texte : la netteté passe avant la fluidité.
  if (track) track.contentHint = stage === "ecran" ? "detail" : "motion";
  return track;
}

export async function openMic(): Promise<MediaStreamTrack | null> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  return stream.getAudioTracks()[0] ?? null;
}
