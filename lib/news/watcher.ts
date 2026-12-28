/**
 * Le veilleur : une seule question au serveur pour toute l'application.
 *
 * Chaque écran dit ce qu'il suit ; le veilleur réunit tout dans un appel. Il
 * ralentit quand la personne ne touche à rien, s'arrête quand l'onglet est
 * caché, et ne parle presque plus quand la ligne ouverte est là pour prévenir.
 */
import { isDesktop } from "@/lib/desktop";
import type { NewsEvent, NewsReply } from "./watched";
import { parseWatch } from "./watched";

export interface NewsChange {
  type: "INSERT" | "UPDATE" | "DELETE";
  row: Record<string, unknown>;
  old: Record<string, unknown>;
  /** L'état rapporté date au plus tôt du départ de la lecture. */
  readAt: string;
}
type Listener = (change: NewsChange) => void;
type Word = "message" | "fil" | "projet" | "cloche" | "appel";
export type Signal = "bell" | "ring" | "call";

interface Watching {
  table: string;
  filter: string | null;
  since: string | null;
  listeners: Set<Listener>;
  /** Lignes déjà données, avec leur dernier numéro. */
  given: Map<string, number>;
}

/** Rythmes sans ligne ouverte, puis avec. */
export const PACE = { talking: 4_000, normal: 10_000, resting: 25_000, away: 60_000, desktopHidden: 20_000, lined: 60_000, linedAway: 180_000 } as const;
const RESTING_AFTER = 60_000;
const AWAY_AFTER = 5 * 60_000;
/** Un « j'aime » ne doit pas faire demander tout le monde au même instant. */
const FEED_GAP_MS = 15_000;
const LINE_RETRY_MAX = 5 * 60_000;

/** Le prochain délai, d'après ce que fait la personne. `null` : on attend son retour. */
export function paceFor(state: { visible: boolean; desktop: boolean; lined: boolean; talking: boolean; idleMs: number }): number | null {
  if (!state.visible) return state.desktop ? (state.lined ? PACE.lined : PACE.desktopHidden) : null;
  if (state.lined) return state.idleMs > AWAY_AFTER ? PACE.linedAway : PACE.lined;
  if (state.idleMs > AWAY_AFTER) return PACE.away;
  if (state.idleMs > RESTING_AFTER) return PACE.resting;
  return state.talking ? PACE.talking : PACE.normal;
}

const TALK = new Set(["direct_messages", "group_messages"]);

class Watcher {
  private readonly watched = new Map<string, Watching>();
  private readonly signals = new Map<Signal, Set<(value: string | null) => void>>();
  private readonly typing = new Set<(room: string, from: string, on: boolean) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private due = 0;
  private busy = false;
  private again = false;
  private failures = 0;
  private refused = false;
  private lastTouch = Date.now();
  private lastAsk = 0;
  private bell: string | null = null;
  private ring: string | null = null;
  private started = false;
  private socket: WebSocket | null = null;
  private lined = false;
  private lineFailures = 0;
  private lineNextAt = 0;
  private lineOff = false;
  private pingAt = 0;
  private heardAt = 0;

  constructor(private readonly url: (path: string) => string) {}

  watch(table: string, filter: string | null, listener: Listener): () => void {
    if (!parseWatch(table, filter)) {
      console.warn(`[nouveau] suivi inconnu : ${table} ${filter ?? ""}`);
      return () => undefined;
    }
    const key = `${table}|${filter ?? ""}`;
    let entry = this.watched.get(key);
    if (!entry) {
      entry = { table, filter, since: null, listeners: new Set(), given: new Map() };
      this.watched.set(key, entry);
      // Un écran ouvre plusieurs suivis d'un coup : ils partent ensemble.
      this.soon(60);
    }
    const kept = entry;
    kept.listeners.add(listener);
    return () => {
      kept.listeners.delete(listener);
      if (kept.listeners.size === 0 && this.watched.get(key) === kept) this.watched.delete(key);
      this.rest();
    };
  }

  /** `bell` : les non-lus ont changé. `ring` : un appel sonne. `call` : l'appel en cours a bougé. */
  on(signal: Signal, listener: (value: string | null) => void): () => void {
    const set = this.signals.get(signal) ?? new Set();
    this.signals.set(signal, set.add(listener));
    this.soon(60);
    return () => {
      set.delete(listener);
      this.rest();
    };
  }

  onTyping(listener: (room: string, from: string, on: boolean) => void): () => void {
    this.typing.add(listener);
    return () => this.typing.delete(listener);
  }

  sendTyping(room: string, to: readonly string[], on: boolean): void {
    if (this.lined && to.length > 0) this.socket?.send(JSON.stringify({ t: "frappe", r: room, to: to.slice(0, 50), on }));
  }

  /** La ligne ouverte est-elle là ? L'appel en cours s'en sert pour ralentir. */
  get wired(): boolean {
    return this.lined;
  }

  /** Une connexion vient d'aboutir ou de se fermer : on repart de zéro. */
  reset(): void {
    this.refused = false;
    this.failures = 0;
    this.bell = null;
    this.ring = null;
    this.lineOff = false;
    this.lineFailures = 0;
    this.lineNextAt = 0;
    this.socket?.close(1000);
    for (const entry of this.watched.values()) {
      entry.since = null;
      entry.given.clear();
    }
    this.soon(60);
  }

  private get wanted(): boolean {
    return this.watched.size > 0 || [...this.signals.values()].some((set) => set.size > 0);
  }

  private start(): void {
    if (this.started || typeof document === "undefined") return;
    this.started = true;
    const touch = () => {
      const idle = Date.now() - this.lastTouch;
      this.lastTouch = Date.now();
      if (idle > RESTING_AFTER) this.plan();
    };
    window.addEventListener("pointerdown", touch, { passive: true });
    window.addEventListener("keydown", touch, { passive: true });
    window.addEventListener("scroll", touch, { passive: true, capture: true });
    window.addEventListener("online", () => this.soon(0));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      this.lastTouch = Date.now();
      this.soon(0);
    });
  }

  private soon(delay: number): void {
    this.start();
    if (typeof window === "undefined" || !this.wanted) return;
    const at = Date.now() + delay;
    if (this.timer && this.due <= at) return;
    if (this.timer) clearTimeout(this.timer);
    this.due = at;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.ask();
    }, delay);
  }

  private plan(): void {
    if (!this.wanted || this.refused) return;
    const pace = paceFor({
      visible: document.visibilityState === "visible",
      desktop: isDesktop(),
      lined: this.lined,
      talking: [...this.watched.values()].some((one) => TALK.has(one.table) && one.filter !== null),
      idleMs: Date.now() - this.lastTouch,
    });
    if (pace === null) return;
    const delay = this.failures > 0 ? Math.min(60_000, pace * 2 ** Math.min(4, this.failures)) : pace;
    // Le décalage évite que mille onglets frappent à la même seconde.
    this.soon(delay * (0.9 + Math.random() * 0.2));
  }

  private rest(): void {
    if (this.wanted) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.socket?.close(1000);
  }

  private async ask(): Promise<void> {
    if (!this.wanted || this.refused) return;
    if (this.busy) {
      this.again = true;
      return;
    }
    if (document.visibilityState !== "visible" && !isDesktop()) return;
    this.busy = true;
    if (Date.now() - this.lastAsk > 20_000) this.testLine();
    this.lastAsk = Date.now();
    const readAt = new Date().toISOString();
    const asked = [...this.watched.values()].slice(0, 24);
    const wantLine = !this.lineOff && !this.socket && typeof WebSocket !== "undefined" && Date.now() >= this.lineNextAt;
    const controller = new AbortController();
    const limit = setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await fetch(this.url("/api/nouveau"), {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ w: asked.map((one) => [one.table, one.filter, one.since]), line: wantLine }),
        signal: controller.signal,
      });
      if (response.status === 401) {
        // Plus de session : on se tait jusqu'à la prochaine connexion.
        this.refused = true;
        this.socket?.close(1000);
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const reply = (await response.json()) as NewsReply;
      this.failures = 0;
      for (const one of asked) one.since = reply.c;
      for (const event of reply.e) this.give(asked[event[0]], event, readAt);
      if (reply.bell !== this.bell) {
        const first = this.bell === null;
        this.bell = reply.bell;
        if (!first) this.emit("bell", reply.bell);
      }
      if (reply.ring !== this.ring) {
        this.ring = reply.ring;
        this.emit("ring", reply.ring);
      }
      if (wantLine) {
        if (reply.line) this.openLine(reply.line);
        else this.lineOff = true;
      }
    } catch {
      this.failures += 1;
    } finally {
      clearTimeout(limit);
      this.busy = false;
      if (this.again) {
        this.again = false;
        this.soon(0);
      } else this.plan();
    }
  }

  private give(entry: Watching | undefined, [, type, n, row, old]: NewsEvent, readAt: string): void {
    if (!entry || this.watched.get(`${entry.table}|${entry.filter ?? ""}`) !== entry) return;
    let kind = type;
    if (n > 0) {
      // Une écriture lente ailleurs fait revenir les mêmes lignes : on les reconnaît.
      const key = JSON.stringify(type === "DELETE" ? old : row.id ?? row);
      const before = entry.given.get(key);
      if (before !== undefined && before >= n) return;
      if (before !== undefined && kind === "INSERT") kind = "UPDATE";
      entry.given.set(key, n);
      if (entry.given.size > 600) entry.given.delete(entry.given.keys().next().value as string);
    }
    for (const listener of [...entry.listeners]) listener({ type: kind, row, old, readAt });
  }

  private emit(signal: Signal, value: string | null): void {
    for (const listener of [...(this.signals.get(signal) ?? [])]) listener(value);
  }

  private openLine({ url, ticket }: { url: string; ticket: string }): void {
    let socket: WebSocket;
    try {
      socket = new WebSocket(`${url}?t=${encodeURIComponent(ticket)}`);
    } catch {
      this.lineOff = true;
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      this.lined = true;
      this.lineFailures = 0;
      // Ce qui a bougé pendant l'ouverture n'a été annoncé à personne.
      this.soon(0);
    };
    socket.onmessage = (message) => {
      this.heardAt = Date.now();
      if (message.data === '{"t":"fin"}') this.loseLine(socket);
      else if (message.data !== "pong") this.hear(String(message.data));
    };
    socket.onclose = () => this.loseLine(socket);
  }

  private loseLine(socket: WebSocket): void {
    if (this.socket !== socket) return;
    this.socket = null;
    this.lined = false;
    this.pingAt = 0;
    this.lineFailures += 1;
    this.lineNextAt = Date.now() + Math.min(LINE_RETRY_MAX, 2_000 * 2 ** this.lineFailures);
    socket.close();
    this.plan();
  }

  /** Un téléphone qui change de réseau garde une ligne morte sans le savoir. */
  private testLine(): void {
    const socket = this.socket;
    if (!socket || !this.lined) return;
    if (this.pingAt > this.heardAt) return this.loseLine(socket);
    this.pingAt = Date.now();
    socket.send("ping");
  }

  private hear(text: string): void {
    let said: { t?: Word | "frappe"; r?: string; de?: string; on?: boolean };
    try {
      said = JSON.parse(text);
    } catch {
      return;
    }
    if (said.t === "frappe") {
      if (said.r && said.de) for (const listener of [...this.typing]) listener(said.r, said.de, said.on === true);
      return;
    }
    if (said.t === "appel") this.emit("call", null);
    // Le fil attend un peu : personne ne lit à la seconde près.
    const wait = said.t === "fil" ? Math.max(Math.random() * 3_000, this.lastAsk + FEED_GAP_MS - Date.now()) : 0;
    this.soon(wait);
  }
}

let shared: Watcher | null = null;

/** Le veilleur de l'onglet. `url` place l'appel sur la bonne origine. */
export function newsWatcher(url: (path: string) => string): Watcher {
  shared ??= new Watcher(url);
  return shared;
}
export type { Watcher };
