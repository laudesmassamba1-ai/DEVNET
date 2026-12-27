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
 * au fil de l'eau) : trois écritures suffisent par spectateur. Changer de
 * scène remplace la piste vidéo, sans rien renégocier (`lib/live-studio.ts`).
 *
 * Limite assumée : la connexion montante de l'hôte porte tous les
 * spectateurs. Au-delà de `MAX_VIEWERS`, on suit le salon par son chat.
 */
import { api } from "@/lib/api/client";
import { isDemoMode } from "@/lib/backend";
import { iceServers, iceTransportPolicy, loadTurnServers } from "@/lib/calls/media";
import { setCeilings, tuned } from "@/lib/media-kit/quality";
import type { LiveSignal } from "@/lib/types";

export const MAX_VIEWERS = 12;
const HOST_POLL_MS = 1200;
const VIEWER_POLL_MS = 700;
/** L'hôte ne diffuse pas encore : la demande l'attend, on repasse voir. */
const VIEWER_WAIT_MS = 3000;
/** Une fois connecté, le spectateur n'attend plus qu'un éventuel « fin ». */
const VIEWER_IDLE_MS = 12_000;
const GATHER_MS = 2500;
/** Plus rien de neuf depuis ce délai : la liste des chemins est bonne. */
const GATHER_QUIET_MS = 450;
/** Sans offre dans ce délai, l'hôte ne diffuse pas (encore). */
const OFFER_WAIT_MS = isDemoMode() ? 2_500 : 6_000;
/** Une offre reçue qui n'aboutit pas dans ce délai se redemande. */
const CONNECT_WAIT_MS = 15_000;
/** Salle pleine ou réseaux fermés : on retente en silence. */
const QUIET_RETRY_MS = 20_000;
/** Une coupure plus longue que ce délai se répare en redemandant le flux. */
const LOST_MS = 4_000;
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
      let quiet: ReturnType<typeof setTimeout> | undefined;
      function done() {
        clearTimeout(timer);
        clearTimeout(quiet);
        pc.removeEventListener("icegatheringstatechange", check);
        pc.removeEventListener("icecandidate", found);
        resolve();
      }
      // Un chemin public suffit à se joindre : inutile d'attendre les serveurs muets.
      function found({ candidate }: RTCPeerConnectionIceEvent) {
        if (!candidate || candidate.type === "host") return;
        clearTimeout(quiet);
        quiet = setTimeout(done, GATHER_QUIET_MS);
      }
      function check() {
        if (pc.iceGatheringState === "complete") done();
      }
      pc.addEventListener("icegatheringstatechange", check);
      pc.addEventListener("icecandidate", found);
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
      }),
    );
    this.share();
  }

  /** La liaison montante se partage entre ceux qui regardent vraiment. */
  private share(): void {
    for (const { pc } of this.peers.values()) void setCeilings(pc, { peers: this.peers.size, wide: true });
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
    // Une personne partie avant de répondre ne garde pas sa place.
    setTimeout(() => {
      if (pc.connectionState !== "connected") this.drop(viewer, signal.session);
    }, CONNECT_WAIT_MS + 5_000);
    await audio.replaceTrack(this.audio);
    await video.replaceTrack(this.video);
    await pc.setLocalDescription(await pc.createOffer());
    await send({ ...reply, kind: "offre", payload: await gathered(pc) });
  }

  private async accept(signal: LiveSignal): Promise<void> {
    const peer = this.peers.get(signal.from_id);
    if (!peer || peer.session !== signal.session || peer.pc.signalingState !== "have-local-offer") return;
    await peer.pc.setRemoteDescription(tuned(JSON.parse(signal.payload) as RTCSessionDescriptionInit, true));
    this.share();
  }

  private drop(viewer: string, session?: string): void {
    const peer = this.peers.get(viewer);
    if (!peer || (session && peer.session !== session)) return;
    this.peers.delete(viewer);
    peer.pc.close();
    this.share();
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
  private lost: ReturnType<typeof setTimeout> | null = null;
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
  async ask(quietly = false): Promise<void> {
    if (this.lost) clearTimeout(this.lost);
    this.pc?.close();
    this.pc = null;
    this.session = crypto.randomUUID();
    this.askedAt = Date.now();
    if (!quietly) this.set("attente");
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
      const waited = Date.now() - this.askedAt;
      // La demande reste dans la boîte de l'hôte : il y répondra en ouvrant
      // son micro, sans que personne n'ait à réessayer.
      if (this.state === "attente" && !this.pc && waited > OFFER_WAIT_MS) this.set("muet");
      if (this.state === "attente" && this.pc && waited > CONNECT_WAIT_MS) this.retry();
      if ((this.state === "complet" || this.state === "perdu") && waited > QUIET_RETRY_MS) void this.ask(true);
      if (this.state === "attente") return VIEWER_POLL_MS;
      return this.state === "direct" ? VIEWER_IDLE_MS : VIEWER_WAIT_MS;
    });
  }

  private retry(): void {
    this.tries += 1;
    if (this.tries >= RETRIES) {
      this.askedAt = Date.now();
      this.set("perdu");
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
      if (this.lost) clearTimeout(this.lost);
      if (pc.connectionState === "failed") this.retry();
      if (pc.connectionState === "disconnected") {
        this.lost = setTimeout(() => {
          if (this.pc === pc && pc.connectionState !== "connected") void this.ask();
        }, LOST_MS);
      }
    });
    await pc.setRemoteDescription(JSON.parse(signal.payload) as RTCSessionDescriptionInit);
    // La réponse annonce la stéréo : sans elle, une musique arrive en mono.
    const reply = await pc.createAnswer();
    await pc.setLocalDescription(tuned(reply, true)).catch(() => pc.setLocalDescription(reply));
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
    if (this.lost) clearTimeout(this.lost);
    this.pc?.close();
    this.pc = null;
    if (!notify) return;
    if (this.state === "direct") {
      void send({ live_id: this.liveId, from_id: this.me, to_id: this.hostId, session: this.session, kind: "fin" });
      return;
    }
    // La demande restée sans réponse prendrait une place pour personne.
    void api
      .from("live_signals")
      .delete()
      .eq("live_id", this.liveId)
      .eq("from_id", this.me)
      .eq("session", this.session)
      .then(() => undefined);
  }
}
