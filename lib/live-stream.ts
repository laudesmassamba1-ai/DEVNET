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
 * Un invité monté sur scène ouvre une seconde connexion, dans l'autre sens :
 * « montée » de sa part, « retour » de l'hôte. Tant qu'il n'est pas invité, un
 * spectateur n'envoie ni son ni image : l'hôte ne propose que de recevoir.
 *
 * La même connexion porte un « fil » (`RTCDataChannel`) : le chat, les votes et
 * les réactions y passent sans toucher au serveur (`lib/live-feed.ts`).
 *
 * Limite assumée : la connexion montante de l'hôte porte tous les
 * spectateurs. Au-delà de `MAX_VIEWERS`, on garde le fil seul : le chat reste
 * instantané, et l'image arrive dès qu'une place se libère. Chacun dit aussi la
 * hauteur d'image qu'il affiche : personne ne reçoit plus que ce qu'il voit.
 */
import { api } from "@/lib/api/client";
import { isDemoMode } from "@/lib/backend";
import { iceServers, iceTransportPolicy, loadTurnServers, lowerPlayoutDelay } from "@/lib/calls/media";
import { setCeilings, tuned } from "@/lib/media-kit/quality";
import type { LiveSignal } from "@/lib/types";

export const MAX_VIEWERS = 12;
/** Un fil sans image ne coûte presque rien à l'hôte. */
const MAX_WIRES = 48;
const HOST_POLL_MS = 1200;
const HOST_HOT_MS = 500;
/** Personne n'est arrivé depuis un moment : la boîte se relit moins souvent. */
const HOST_REST_MS = 2400;
const HOST_BUSY_MS = 20_000;
const VIEWER_POLL_MS = 700;
/** L'hôte ne diffuse pas encore : la demande l'attend, on repasse voir. */
const VIEWER_WAIT_MS = 3000;
/** Une fois connecté, le spectateur n'attend plus qu'un éventuel « fin ». */
const VIEWER_IDLE_MS = 12_000;
/** Avec le fil, l'hôte prévient directement : la boîte ne sert plus que de filet. */
const VIEWER_WIRED_MS = 60_000;
/** Au-delà, un message du fil est ignoré. */
const WIRE_MAX = 6000;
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

/** L'hôte, depuis un second appareil, prévient celui qui diffuse. */
export async function pokeStudio(liveId: string, me: string): Promise<void> {
  if (!isDemoMode()) await send({ live_id: liveId, from_id: me, to_id: me, session: "pilote-0", kind: "demande" });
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

/** Ce qui arrive de l'invité, ou `null` quand il descend ou se perd. */
type GuestSink = (userId: string, stream: MediaStream | null) => void;

/** Un message du fil : un genre, et ce qu'il porte. */
export type WireMessage = { t: string } & Record<string, unknown>;

/** Ce que l'hôte apprend par le fil. Qui parle vient de la connexion, jamais du message. */
export type HubNews = {
  /** Quelqu'un frappe : sa liaison n'est pas encore ouverte. */
  asked: () => void;
  joined: (viewer: string) => void;
  left: (viewer: string) => void;
  heard: (viewer: string, message: WireMessage) => void;
};

function readWire(data: unknown, limit = WIRE_MAX): WireMessage | null {
  if (typeof data !== "string" || data.length > limit) return null;
  try {
    const message = JSON.parse(data) as WireMessage;
    return message && typeof message.t === "string" ? message : null;
  } catch {
    return null;
  }
}

type Peer = {
  pc: RTCPeerConnection;
  session: string;
  wire: RTCDataChannel;
  /** Absents d'un fil sans image. */
  audio: RTCRtpSender | null;
  video: RTCRtpSender | null;
  /** La hauteur que cette personne affiche ; 0 quand elle n'a que le son. */
  need: number;
};

/** Côté hôte : ses pistes, et une connexion par spectateur. */
export class LiveBroadcast {
  private peers = new Map<string, Peer>();
  private audio: MediaStreamTrack | null = null;
  private video: MediaStreamTrack | null = null;
  /** Le mélange sans sa propre voix, pour chaque invité : sinon il s'entend en retard. */
  private returns = new Map<string, MediaStreamTrack>();
  private guests = new Map<string, { pc: RTCPeerConnection; session: string }>();
  private stop: () => void;

  constructor(
    private readonly liveId: string,
    private readonly me: string,
    /** Qui a le droit de monter ; une offre d'un inconnu est ignorée. */
    private readonly invited: (userId: string) => boolean = () => false,
    private readonly onGuest: GuestSink = () => undefined,
    private readonly news: HubNews | null = null,
  ) {
    void loadTurnServers();
    let last = Date.now();
    this.stop = loop(async () => {
      const inbox = await takeInbox(liveId, me);
      if (inbox.length > 0) last = Date.now();
      for (const signal of inbox) {
        // Mon second appareil vient d'écrire quelque chose : on relit la salle.
        if (signal.from_id === me) {
          this.news?.heard(me, { t: "lu" });
          continue;
        }
        if (signal.kind === "demande") {
          this.news?.asked();
          void this.offer(signal).catch(() => this.drop(signal.from_id));
        }
        if (signal.kind === "reponse") await this.accept(signal).catch(() => this.drop(signal.from_id));
        if (signal.kind === "montee") void this.receive(signal).catch(() => this.release(signal.from_id));
        if (signal.kind === "fin") {
          this.drop(signal.from_id, signal.session);
          this.release(signal.from_id, signal.session);
        }
      }
      // Quelqu'un tient notre proposition en main : sa réponse arrive d'un instant à l'autre.
      if ([...this.peers.values()].some(({ pc }) => pc.signalingState === "have-local-offer")) return HOST_HOT_MS;
      return Date.now() - last < HOST_BUSY_MS ? HOST_POLL_MS : HOST_REST_MS;
    });
  }

  /** Parle à une personne, ou à toutes (`null`), sauf une. */
  tell(viewer: string | null, message: WireMessage, except?: string): void {
    const text = JSON.stringify(message);
    for (const [id, { wire }] of this.peers) {
      if ((viewer !== null && id !== viewer) || id === except || wire.readyState !== "open") continue;
      try {
        wire.send(text);
      } catch {
        /* le fil se ferme : la personne relira la salle */
      }
    }
  }

  linked(): string[] {
    return [...this.peers].flatMap(([id, { wire }]) => (wire.readyState === "open" ? [id] : []));
  }

  private get watching(): number {
    return [...this.peers.values()].filter((peer) => peer.video).length;
  }

  /** Remplace ce que tout le monde reçoit ; `null` coupe la piste. */
  async setTracks(audio: MediaStreamTrack | null, video: MediaStreamTrack | null): Promise<void> {
    this.audio = audio;
    this.video = video;
    await Promise.all(
      [...this.peers].map(async ([viewer, peer]) => {
        await peer.audio?.replaceTrack(this.returns.get(viewer) ?? audio).catch(() => undefined);
        await peer.video?.replaceTrack(video).catch(() => undefined);
      }),
    );
    this.share();
  }

  /** Ce que chaque invité entend. À appeler avant `setTracks`. */
  setReturns(tracks: Map<string, MediaStreamTrack>): void {
    this.returns = tracks;
  }

  /** L'invité envoie son micro et sa caméra : on répond, et on écoute. */
  private async receive(signal: LiveSignal): Promise<void> {
    const guest = signal.from_id;
    if (!this.invited(guest)) return;
    this.guests.get(guest)?.pc.close();
    const pc = connection();
    const stream = new MediaStream();
    this.guests.set(guest, { pc, session: signal.session });
    const mine = () => this.guests.get(guest)?.pc === pc;
    pc.addEventListener("track", ({ track, receiver }) => {
      lowerPlayoutDelay(receiver);
      stream.addTrack(track);
    });
    pc.addEventListener("connectionstatechange", () => {
      if (!mine()) return;
      if (pc.connectionState === "connected") this.onGuest(guest, stream);
      if (pc.connectionState === "failed") this.release(guest, signal.session);
    });
    await pc.setRemoteDescription(tuned(JSON.parse(signal.payload) as RTCSessionDescriptionInit));
    await pc.setLocalDescription(await pc.createAnswer());
    const payload = await gathered(pc);
    if (mine()) await send({ live_id: this.liveId, from_id: this.me, to_id: guest, session: signal.session, kind: "retour", payload });
  }

  /** Coupe le flux d'un invité. */
  release(guest: string, session?: string): void {
    const link = this.guests.get(guest);
    if (!link || (session && link.session !== session)) return;
    this.guests.delete(guest);
    link.pc.close();
    this.onGuest(guest, null);
  }

  /** La liaison montante se partage entre ceux qui regardent vraiment. */
  private share(): void {
    const peers = [...this.peers.values()].filter((peer) => peer.video && peer.need > 0).length;
    for (const { pc, need } of this.peers.values()) void setCeilings(pc, { peers, wide: true, need });
  }

  private hear(viewer: string, data: unknown): void {
    const message = readWire(data);
    if (!message) return;
    if (message.t !== "vue") return this.news?.heard(viewer, message);
    const peer = this.peers.get(viewer);
    const need = Number(message.h);
    if (!peer || !Number.isFinite(need) || peer.need === need) return;
    peer.need = Math.max(0, Math.min(2160, need));
    this.share();
  }

  private async offer(signal: LiveSignal): Promise<void> {
    const viewer = signal.from_id;
    const reply = { live_id: this.liveId, from_id: this.me, to_id: viewer, session: signal.session };
    this.drop(viewer);
    if (this.peers.size >= MAX_WIRES) {
      await send({ ...reply, kind: "fin", payload: "complet" });
      return;
    }
    const pc = connection();
    const seated = this.watching < MAX_VIEWERS;
    const audio = seated ? pc.addTransceiver("audio", { direction: "sendonly" }).sender : null;
    const video = seated ? pc.addTransceiver("video", { direction: "sendonly" }).sender : null;
    const wire = pc.createDataChannel("fil");
    this.peers.set(viewer, { pc, session: signal.session, wire, audio, video, need: 1080 });
    const mine = () => this.peers.get(viewer)?.wire === wire;
    wire.onopen = () => {
      if (!mine()) return;
      if (!seated) this.tell(viewer, { t: "complet" });
      this.news?.joined(viewer);
    };
    wire.onmessage = (event) => mine() && this.hear(viewer, event.data);
    pc.addEventListener("connectionstatechange", () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") this.drop(viewer, signal.session);
    });
    // Une personne partie avant de répondre ne garde pas sa place.
    setTimeout(() => {
      if (pc.connectionState !== "connected") this.drop(viewer, signal.session);
    }, CONNECT_WAIT_MS + 5_000);
    await audio?.replaceTrack(this.returns.get(viewer) ?? this.audio);
    await video?.replaceTrack(this.video);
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
    this.news?.left(viewer);
    this.share();
    // La place libérée va à la première personne qui n'avait que le fil.
    if (!peer.video) return;
    const [next] = [...this.peers].find(([, other]) => !other.video && other.wire.readyState === "open") ?? [];
    if (next) this.tell(next, { t: "place" });
  }

  close(): void {
    this.stop();
    for (const viewer of [...this.peers.keys()]) this.drop(viewer);
    for (const guest of [...this.guests.keys()]) this.release(guest);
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
  private climb: Climb | null = null;
  private wire: RTCDataChannel | null = null;
  private need = 1080;
  private stop: () => void;

  constructor(
    private readonly liveId: string,
    private readonly me: string,
    private readonly hostId: string,
    private readonly onState: (state: ReceiverState) => void,
    /** `null` quand le fil tombe. */
    private readonly onWire: (message: WireMessage | null) => void = () => undefined,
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

  get wired(): boolean {
    return this.wire?.readyState === "open";
  }

  /** Écrit à l'hôte. Rend `false` si le fil n'est pas là. */
  tell(message: WireMessage): boolean {
    if (!this.wired) return false;
    try {
      this.wire!.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }

  /** La hauteur d'image vraiment affichée : l'hôte n'envoie rien de plus. */
  show(height: number): void {
    if (height === this.need) return;
    this.need = height;
    this.tell({ t: "vue", h: height });
  }

  private unwire(): void {
    if (!this.wire) return;
    this.wire.onmessage = this.wire.onclose = this.wire.onopen = null;
    this.wire = null;
    this.onWire(null);
  }

  private listenTo(wire: RTCDataChannel): void {
    this.wire = wire;
    const open = () => {
      if (this.wire !== wire) return;
      this.tell({ t: "vue", h: this.need });
    };
    wire.onopen = open;
    if (wire.readyState === "open") open();
    wire.onclose = () => this.wire === wire && this.unwire();
    wire.onmessage = (event) => {
      if (this.wire !== wire) return;
      const message = readWire(event.data, 200_000);
      if (message?.t === "complet") this.set("complet");
      else if (message?.t === "place") void this.ask(true);
      else if (message) this.onWire(message);
    };
  }

  /** Demande le flux, ou le redemande. */
  async ask(quietly = false): Promise<void> {
    if (this.lost) clearTimeout(this.lost);
    this.unwire();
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
    void this.ask();
    this.run();
  }

  private run(): void {
    this.stop();
    this.stop = loop(async () => {
      for (const signal of await takeInbox(this.liveId, this.me)) {
        if (signal.from_id !== this.hostId) continue;
        if (signal.kind === "retour") await this.climb?.accept(signal).catch(() => undefined);
        if (signal.session !== this.session) continue;
        if (signal.kind === "offre") await this.answer(signal).catch(() => this.retry());
        if (signal.kind === "fin") this.set("complet");
      }
      const waited = Date.now() - this.askedAt;
      // La demande reste dans la boîte de l'hôte : il y répondra en ouvrant
      // son micro, sans que personne n'ait à réessayer.
      if (this.state === "attente" && !this.pc && waited > OFFER_WAIT_MS) this.set("muet");
      if (this.state === "attente" && this.pc && waited > CONNECT_WAIT_MS) this.retry();
      if ((this.state === "complet" || this.state === "perdu") && !this.wired && waited > QUIET_RETRY_MS) void this.ask(true);
      this.climb?.check();
      if (this.state === "attente" || this.climb?.waiting) return VIEWER_POLL_MS;
      if (this.wired) return VIEWER_WIRED_MS;
      return this.state === "direct" ? VIEWER_IDLE_MS : VIEWER_WAIT_MS;
    });
  }

  /** Monte sur scène avec ces pistes. `onState` dit quand l'hôte les reçoit. */
  join(stream: MediaStream, onState: (on: boolean) => void): Climb {
    this.climb?.close();
    this.climb = new Climb(this.liveId, this.me, this.hostId, stream, onState);
    // La boucle dormait peut-être encore dix secondes : la réponse n'attend pas.
    this.run();
    return this.climb;
  }

  leave(): void {
    this.climb?.close();
    this.climb = null;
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
    // Une offre sans image : la salle est pleine, il ne vient que le fil.
    const seated = /^m=audio/m.test((JSON.parse(signal.payload) as RTCSessionDescriptionInit).sdp ?? "");
    pc.addEventListener("datachannel", ({ channel }) => this.pc === pc && this.listenTo(channel));
    pc.addEventListener("track", ({ track }) => {
      for (const old of this.stream.getTracks()) if (old.kind === track.kind) this.stream.removeTrack(old);
      this.stream.addTrack(track);
    });
    pc.addEventListener("connectionstatechange", () => {
      if (this.pc !== pc) return;
      if (pc.connectionState === "connected") {
        this.tries = 0;
        this.set(seated ? "direct" : "complet");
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
    this.leave();
    this.stop();
    if (this.lost) clearTimeout(this.lost);
    const joined = this.state === "direct" || this.wired;
    this.unwire();
    this.pc?.close();
    this.pc = null;
    if (!notify) return;
    if (joined) {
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

/** L'antenne d'un invité : son micro et sa caméra, envoyés à l'hôte seul. */
export class Climb {
  private pc: RTCPeerConnection | null = null;
  private session = "";
  private askedAt = 0;
  private tries = 0;
  private done = false;

  constructor(
    private readonly liveId: string,
    private readonly me: string,
    private readonly hostId: string,
    private readonly stream: MediaStream,
    private readonly onState: (on: boolean) => void,
  ) {
    void this.offer();
  }

  get waiting(): boolean {
    return !this.done && this.pc?.connectionState !== "connected";
  }

  private async offer(): Promise<void> {
    this.pc?.close();
    const pc = connection();
    this.pc = pc;
    this.session = crypto.randomUUID();
    this.askedAt = Date.now();
    this.tries += 1;
    for (const kind of ["audio", "video"] as const) {
      const [track] = this.stream.getTracks().filter((one) => one.kind === kind);
      // Une place pour l'image même sans caméra : l'allumer ensuite ne renégocie rien.
      pc.addTransceiver(track ?? kind, { direction: "sendonly" });
    }
    pc.addEventListener("connectionstatechange", () => {
      if (this.pc !== pc || this.done) return;
      if (pc.connectionState === "connected") {
        this.tries = 0;
        void setCeilings(pc);
        this.onState(true);
      }
      if (pc.connectionState === "failed") void this.offer();
    });
    await pc.setLocalDescription(await pc.createOffer());
    const payload = await gathered(pc);
    if (this.pc === pc && !this.done) {
      await send({ live_id: this.liveId, from_id: this.me, to_id: this.hostId, session: this.session, kind: "montee", payload });
    }
  }

  async accept(signal: LiveSignal): Promise<void> {
    if (signal.session !== this.session || this.pc?.signalingState !== "have-local-offer") return;
    await this.pc.setRemoteDescription(tuned(JSON.parse(signal.payload) as RTCSessionDescriptionInit));
    void setCeilings(this.pc);
  }

  /** Sans réponse, on redemande ; après trois essais, on le dit. */
  check(): void {
    if (!this.waiting || Date.now() - this.askedAt < CONNECT_WAIT_MS) return;
    if (this.tries >= RETRIES) this.onState(false);
    this.tries = this.tries >= RETRIES ? 0 : this.tries;
    void this.offer();
  }

  async replace(kind: "audio" | "video", track: MediaStreamTrack | null): Promise<void> {
    if (!this.pc) return;
    const line = this.pc.getTransceivers().find((one) => one.receiver.track.kind === kind);
    await line?.sender.replaceTrack(track).catch(() => undefined);
    void setCeilings(this.pc);
  }

  close(): void {
    if (this.done) return;
    this.done = true;
    this.pc?.close();
    void send({ live_id: this.liveId, from_id: this.me, to_id: this.hostId, session: this.session, kind: "fin" });
  }
}
