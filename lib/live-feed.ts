"use client";

/**
 * Tout ce qui se passe dans une salle, au même endroit.
 *
 * La base garde la trace ; le chemin court est le fil entre les appareils.
 * L'appareil de l'hôte est le nœud : il reçoit messages, votes et réactions,
 * compte, et renvoie à chacun le résultat. Un spectateur relié ne relit donc la
 * base que deux fois par minute, au lieu de quatre-vingts. Sans fil (réseau
 * fermé, salle comble), la même salle se relit toute seule, plus ou moins vite
 * selon qu'il s'y passe quelque chose.
 *
 * Rien de ce qu'un spectateur envoie n'est cru sur parole : son identité vient
 * de la connexion, et la base vérifie chaque écriture de son côté.
 */
import { useSyncExternalStore } from "react";
import { api } from "@/lib/api/client";
import { fetchPeople, takePulse, type Answer, type RoomNews, type Totals } from "@/lib/live-pulse";
import {
  askQuestion,
  backQuestion,
  changeRound,
  countBallots,
  draw,
  dropQuestion,
  fastest,
  fetchBallots,
  hideMessage,
  hushViewer,
  isFinal,
  moveQuestion,
  openRound,
  plainWord,
  reached,
  secretOf,
  sendAnswer,
  type Ballot,
  type RoundDraft,
} from "@/lib/live-rounds";
import { pokeStudio, type WireMessage } from "@/lib/live-stream";
import { HOST_LOST_MS, leaveViewer, sendLiveMessage, updateLive, type LiveChatLine } from "@/lib/lives";
import type { LiveGuestWithUser, LivePerson, LiveQuestion, LiveReactionKind, LiveRound, LiveWithHost } from "@/lib/types";

/** Qui tient cette salle : on regarde, on diffuse d'ici, ou on pilote un direct diffusé d'ailleurs. */
export type Role = "salle" | "regie" | "pilote";

export type Room = {
  /** `undefined` : pas encore lu. `null` : n'existe pas. */
  live: LiveWithHost | null | undefined;
  lines: LiveChatLine[];
  viewers: number | null;
  totals: Totals;
  guests: LiveGuestWithUser[];
  round: LiveRound | null;
  answer: Answer | null;
  questions: LiveQuestion[];
  spot: LiveChatLine | null;
  hushed: string[];
  /** Spectateur : relié à l'hôte. Hôte : le nombre de personnes reliées. */
  linked: number;
  /** L'hôte ne donne plus signe de vie. */
  lost: boolean;
  /** L'hôte compte les dernières réponses. */
  counting: boolean;
};

/** Le côté hôte du fil. */
export type Hub = { tell: (viewer: string | null, message: WireMessage, except?: string) => void; linked: () => string[] };
type Tell = (message: WireMessage) => boolean;
type Shared = "live" | "viewers" | "totals" | "guests" | "round" | "questions" | "spot" | "hushed";

const KEPT_LINES = 200;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const KINDS: LiveReactionKind[] = ["flamme", "coeur", "eclair"];
/** Présence rafraîchie à ce rythme ; elle compte 75 secondes. */
const BEAT_MS = 25_000;
const WIRED_MS = 30_000;
const FAST_MS = 2_500;
const SLOW_MS = 7_000;
const HIDDEN_MS = 25_000;
const HOST_REST_MS = 12_000;
const PILOT_MS = 3_000;
/** Après une arrivée, l'hôte relit de près : le premier « salut » ne doit pas attendre. */
const KNOCK_MS = 12_000;
const TICK_MS = 300;
/** Une rafale de réactions s'écrit une fois. */
const OWED_MS = 12_000;
const OWED_ALONE_MS = 1_800;
/** Après la dernière seconde, le temps que les réponses en route arrivent. */
const GRACE_MS = 1_300;

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export class LiveFeed {
  private room: Room = {
    live: undefined,
    lines: [],
    viewers: null,
    totals: { flamme: 0, coeur: 0, eclair: 0 },
    guests: [],
    round: null,
    answer: null,
    questions: [],
    spot: null,
    hushed: [],
    linked: 0,
    lost: false,
    counting: false,
  };
  private readers = new Set<() => void>();
  private sparks = new Set<(kind: LiveReactionKind, n: number) => void>();
  role: Role = "salle";
  /** Le dernier signe de vie de l'hôte, en heure du serveur. */
  seen = 0;

  /** Heure du serveur moins heure d'ici. */
  private late = 0;
  private sig = "";
  private cursor: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private reading: Promise<void> | null = null;
  private again = false;
  private beatAt = 0;
  private stirred = Date.now();
  private pace = FAST_MS;
  /** La dernière arrivée : tant que sa liaison s'ouvre, elle n'écrit que dans la base. */
  private knocked = 0;

  private hub: Hub | null = null;
  private tell: Tell | null = null;
  private tick: ReturnType<typeof setInterval> | undefined;
  private dirty = new Set<Shared>();
  private ballots = new Map<string, Ballot & { wired: number }>();
  private people = new Map<string, LivePerson>();
  private budget = new Map<string, { left: number; at: number }>();
  private said = new Map<string, number>();
  /** Les réactions à relayer, par personne : on ne renvoie pas les siennes à quelqu'un. */
  private burst = new Map<string, Partial<Totals>>();
  private savedTally = 0;
  private closing: string | null = null;
  private revealing = false;
  /** Le dernier geste de l'hôte ici : une lecture partie avant lui est déjà fausse. */
  private wrote = 0;

  /** Mes réactions, pas encore envoyées puis pas encore écrites. */
  private fresh: Partial<Totals> = {};
  private owed: Partial<Totals> = {};
  private kept: Partial<Totals> | null = null;
  private owedAt = 0;

  /** L'audience au fil du direct, pour le bilan de l'hôte. */
  readonly history: { at: number; n: number }[] = [];

  constructor(
    readonly liveId: string,
    readonly me: LivePerson | null,
  ) {}

  subscribe = (read: () => void): (() => void) => {
    this.readers.add(read);
    return () => this.readers.delete(read);
  };
  read = (): Room => this.room;
  now = (): number => Date.now() + this.late;

  /** Une réaction des autres : la salle la fait monter à l'écran. */
  onSparks(run: (kind: LiveReactionKind, n: number) => void): () => void {
    this.sparks.add(run);
    return () => this.sparks.delete(run);
  }

  private set(change: Partial<Room>): void {
    let moved = false;
    const next = { ...this.room };
    for (const key of Object.keys(change) as (keyof Room)[]) {
      if (same(this.room[key], change[key])) continue;
      Object.assign(next, { [key]: change[key] });
      if (key !== "lines" && key !== "linked" && key !== "lost" && key !== "counting" && key !== "answer") this.dirty.add(key);
      moved = true;
    }
    if (!moved) return;
    this.room = next;
    this.readers.forEach((read) => read());
  }

  /* ── Marche ── */

  start(): void {
    if (this.running) return;
    this.running = true;
    void this.refresh();
    this.tick = setInterval(() => this.flush(), TICK_MS);
    document.addEventListener("visibilitychange", this.wake);
    window.addEventListener("pagehide", this.settle);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    clearTimeout(this.timer);
    clearInterval(this.tick);
    document.removeEventListener("visibilitychange", this.wake);
    window.removeEventListener("pagehide", this.settle);
    this.settle();
    this.hub = null;
    this.tell = null;
  }

  private wake = () => {
    if (document.visibilityState === "visible") void this.refresh();
    else this.settle();
  };
  private settle = () => this.payOwed(true);

  get open(): boolean {
    return this.room.live?.state === "en_direct";
  }

  get mine(): boolean {
    return this.role !== "salle";
  }

  /** Mon signe de vie compte-t-il ? L'hôte ne le donne que de l'appareil qui diffuse. */
  private get present(): boolean {
    const { live } = this.room;
    return Boolean(this.me && live && live.state === "en_direct" && (this.role === "regie" || live.host_id !== this.me.id));
  }

  /** Un geste de l'hôte : écrit, daté, et signalé à son autre appareil. */
  private async write<T>(work: Promise<T>): Promise<T> {
    this.wrote = Date.now();
    const result = await work;
    this.wrote = Date.now();
    if (this.role === "pilote" && this.me) void pokeStudio(this.liveId, this.me.id);
    return result;
  }

  /** Relit la base maintenant. Deux demandes en même temps n'en font qu'une. */
  async refresh(): Promise<void> {
    if (this.reading) {
      this.again = true;
      return this.reading;
    }
    clearTimeout(this.timer);
    this.reading = this.pulse().finally(() => {
      this.reading = null;
      if (!this.running) return;
      if (this.again) {
        this.again = false;
        void this.refresh();
      } else this.plan();
    });
    return this.reading;
  }

  private plan(): void {
    clearTimeout(this.timer);
    if (!this.running || this.room.live === null || this.room.live?.state === "termine") return;
    this.timer = setTimeout(() => void this.refresh(), this.rhythm());
  }

  private rhythm(): number {
    const quiet = Date.now() - this.stirred;
    if (this.role === "pilote") return document.visibilityState === "visible" ? PILOT_MS : HIDDEN_MS;
    if (this.role === "regie") {
      // Quelqu'un suit sans fil : lui n'écrit que dans la base.
      const alone = Math.max(0, (this.room.viewers ?? 0) - (this.hub?.linked().length ?? 0));
      if (Date.now() - this.knocked < KNOCK_MS) return FAST_MS + 500;
      return alone === 0 ? HOST_REST_MS : quiet < 30_000 ? FAST_MS + 500 : 5_000;
    }
    if (this.tell) return WIRED_MS;
    if (document.visibilityState !== "visible") return HIDDEN_MS;
    // Rien de neuf : on ralentit peu à peu, et le premier mouvement relance.
    this.pace = quiet < 15_000 ? FAST_MS : Math.min(SLOW_MS, this.pace * 1.35);
    return this.pace;
  }

  private async pulse(): Promise<void> {
    const beat = this.present && Date.now() - this.beatAt > BEAT_MS;
    const sent = Date.now();
    const pulse = await takePulse({ liveId: this.liveId, me: this.me?.id ?? null, since: this.cursor, sig: this.sig, beat });
    if (!pulse || !this.running) return;
    // La moitié de l'aller-retour : l'heure du serveur, à quelques dizaines de millisecondes.
    this.late = pulse.now - (sent + Date.now()) / 2;
    if (pulse.room === undefined) return this.set({ live: null });
    if (beat) this.beatAt = Date.now();
    this.seen = pulse.seen;
    this.sig = pulse.sig;
    if (pulse.gone.length > 0) this.drop(pulse.gone);
    this.add(pulse.lines);
    const last = pulse.lines.at(-1);
    if (last && (!this.cursor || Date.parse(last.created_at) > Date.parse(this.cursor))) this.cursor = last.created_at;
    if (pulse.answers) this.collect(pulse.answers);
    if (pulse.room && sent < this.wrote) {
      this.sig = "";
      this.again = true;
    } else if (pulse.room) this.learn(pulse.room);
    // La première lecture dit qui on est : la présence s'écrit juste après.
    if (this.beatAt === 0 && this.present) this.again = true;
    const live = this.room.live;
    this.set({ lost: Boolean(live && live.state === "en_direct" && this.role !== "regie" && pulse.now - pulse.seen > HOST_LOST_MS) });
    if (this.role === "regie") {
      this.recount();
      const at = Date.now();
      const before = this.history.at(-1);
      if (this.room.viewers !== null && (!before || at - before.at > 10_000)) this.history.push({ at, n: this.room.viewers });
    }
  }

  /** L'état lu en base, sans écraser ce que le fil a déjà apporté de plus récent. */
  private learn(news: RoomNews): void {
    const { round } = this.room;
    const mergedTotals = { ...this.room.totals };
    const first = this.room.live === undefined;
    for (const kind of KINDS) {
      const more = news.totals[kind] - mergedTotals[kind];
      if (more <= 0) continue;
      mergedTotals[kind] = news.totals[kind];
      if (!first) this.spark(kind, more);
    }
    this.kept ??= { flamme: 0, coeur: 0, eclair: 0, ...news.mine };
    const ahead = round && news.round?.id === round.id && round.state === "ouvert" && news.round.state === "ouvert" && (this.tell || this.role === "regie");
    // Un vote parti d'ici peut ne pas être encore écrit : on garde le nôtre.
    const answer = news.round?.id === round?.id ? (this.room.answer ?? news.answer) : news.answer;
    const closed = this.room.live?.state === "termine";
    this.set({
      live: closed ? this.room.live : { ...news.live, host_seen_at: this.room.live?.host_seen_at ?? news.live.host_seen_at },
      viewers: this.role === "regie" ? Math.max(news.viewers, this.hub?.linked().length ?? 0) : this.tell ? (this.room.viewers ?? news.viewers) : news.viewers,
      totals: mergedTotals,
      guests: news.guests,
      round: this.closing && news.round?.id === this.closing ? round : ahead ? { ...news.round!, tally: round.tally, voters: round.voters } : news.round,
      answer,
      questions: news.questions,
      spot: news.spot,
      hushed: news.hushed,
    });
    if (!first) this.stir();
  }

  private stir(): void {
    this.stirred = Date.now();
    this.pace = FAST_MS;
  }

  /* ── Messages ── */

  private add(rows: LiveChatLine[]): LiveChatLine[] {
    const known = new Set(this.room.lines.map((line) => line.id));
    const fresh = rows.filter((row) => !known.has(row.id));
    if (fresh.length === 0) return [];
    for (const { author } of fresh) if (author) this.people.set(author.id, author);
    const lines = [...this.room.lines, ...fresh].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    if (this.room.lines.length > 0) this.stir();
    this.set({ lines: lines.slice(-KEPT_LINES) });
    // Écrits par quelqu'un que le fil ne relie pas : l'hôte les relaie aux autres.
    for (const line of fresh) this.hub?.tell(null, { t: "dit", line }, line.author_id);
    return fresh;
  }

  private drop(ids: string[]): void {
    const gone = new Set(ids);
    if (this.room.lines.some((line) => gone.has(line.id))) this.set({ lines: this.room.lines.filter((line) => !gone.has(line.id)) });
    if (this.room.spot && gone.has(this.room.spot.id)) this.set({ spot: null });
  }

  /** Écrit dans le chat. Le message s'affiche tout de suite ; un refus le retire et rend sa raison. */
  async say(body: string): Promise<string | null> {
    const me = this.me;
    const text = body.trim().slice(0, 280);
    if (!me || !text) return null;
    const wait = this.waitToSay();
    if (wait > 0) return `Le chat est ralenti. Réessaie dans ${wait} s.`;
    const line: LiveChatLine = {
      id: crypto.randomUUID(),
      live_id: this.liveId,
      author_id: me.id,
      body: text,
      created_at: new Date(this.now()).toISOString(),
      author: me,
    };
    this.add([line]);
    this.said.set(me.id, Date.now());
    const wired = this.tell?.({ t: "dit", id: line.id, body: text });
    const { error } = await sendLiveMessage(this.liveId, me.id, text, line.id);
    if (!error) return null;
    if (wired && !/parole|ralenti/.test(error)) return null;
    this.drop([line.id]);
    if (/parole/.test(error)) return "L'hôte t'a retiré la parole pour ce direct.";
    return /ralenti/.test(error) ? "Le chat est ralenti. Attends quelques secondes." : "Message non envoyé, réessaie.";
  }

  /** Secondes à attendre avant mon prochain message. */
  waitToSay(): number {
    const slow = this.room.live?.slow_s ?? 0;
    const last = this.me && !this.mine ? this.said.get(this.me.id) : undefined;
    return slow > 0 && last ? Math.max(0, Math.ceil((last + slow * 1000 - Date.now()) / 1000)) : 0;
  }

  async hide(line: LiveChatLine): Promise<string | null> {
    this.drop([line.id]);
    this.hub?.tell(null, { t: "cache", ids: [line.id] });
    return this.write(hideMessage(line.id));
  }

  async hush(userId: string, on: boolean): Promise<string | null> {
    const before = this.room.hushed;
    this.set({ hushed: on ? [...before, userId] : before.filter((id) => id !== userId) });
    const refused = await this.write(hushViewer(this.liveId, userId, on));
    if (refused) this.set({ hushed: before });
    return refused;
  }

  /* ── Réactions ── */

  private spark(kind: LiveReactionKind, n: number): void {
    this.sparks.forEach((run) => run(kind, n));
  }

  react(kind: LiveReactionKind): void {
    if (!this.me || !this.open) return;
    this.set({ totals: { ...this.room.totals, [kind]: this.room.totals[kind] + 1 } });
    this.spark(kind, 1);
    this.fresh[kind] = (this.fresh[kind] ?? 0) + 1;
    this.owed[kind] = (this.owed[kind] ?? 0) + 1;
    this.owedAt ||= Date.now();
    this.stir();
  }

  private payOwed(now = false): void {
    if (!this.owedAt || !this.me || !this.kept) return;
    if (!now && Date.now() - this.owedAt < (this.tell || this.hub ? OWED_MS : OWED_ALONE_MS)) return;
    const { owed, kept, me, liveId } = this;
    this.owed = {};
    this.owedAt = 0;
    for (const kind of KINDS) {
      const n = owed[kind];
      if (!n) continue;
      const before = kept[kind] ?? 0;
      const count = Math.min(9999, before + n);
      kept[kind] = count;
      const row = api.from("live_reactions");
      void (before > 0
        ? row.update({ count }).eq("live_id", liveId).eq("user_id", me.id).eq("kind", kind)
        : row.insert({ live_id: liveId, user_id: me.id, kind, count })
      ).then(() => undefined);
    }
  }

  /* ── Participer ── */

  async answer(choice: number | null, word: string | null = null): Promise<string | null> {
    const { round, answer: before } = this.room;
    if (!this.me || !round || round.state !== "ouvert" || (before && isFinal(round.kind))) return null;
    const next = { choice, word: word === null ? null : plainWord(word) };
    this.set({ answer: next });
    this.tell?.({ t: "vote", round: round.id, ...next });
    const refused = await sendAnswer(round.id, this.me.id, next, before !== null);
    if (refused) this.set({ answer: before });
    else if (!this.tell) void this.refresh();
    return refused ? (/closes/.test(refused) ? "C'est fermé, ta réponse est arrivée trop tard." : "Ta réponse n'est pas partie, réessaie.") : null;
  }

  async question(body: string): Promise<string | null> {
    if (!this.me) return null;
    const refused = await askQuestion(this.liveId, this.me.id, body);
    await this.nudge();
    if (!refused) return null;
    return /trois questions/.test(refused) ? "Tu as déjà trois questions en attente." : "Ta question n'est pas partie, réessaie.";
  }

  async back(question: LiveQuestion): Promise<string | null> {
    if (!this.me) return null;
    const on = !question.voted;
    const before = this.room.questions;
    this.set({ questions: before.map((one) => (one.id === question.id ? { ...one, voted: on, votes: Math.max(0, one.votes + (on ? 1 : -1)) } : one)) });
    const refused = await backQuestion(question.id, this.me.id, on);
    if (refused) this.set({ questions: before });
    await this.nudge();
    return refused ? "Ça n'a pas marché, réessaie." : null;
  }

  async withdraw(question: LiveQuestion): Promise<string | null> {
    this.set({ questions: this.room.questions.filter((one) => one.id !== question.id) });
    const refused = await dropQuestion(question.id);
    await this.nudge();
    return refused;
  }

  /** Un geste qui change la scène ou la salle : écrit, puis relu et annoncé. */
  async did<T>(work: Promise<T>): Promise<T> {
    const result = await this.write(work);
    await this.nudge();
    return result;
  }

  /** « J'ai écrit quelque chose » : l'hôte relit, puis le dit à tout le monde. */
  async nudge(): Promise<void> {
    this.tell?.({ t: "lu" });
    await this.refresh();
  }

  /* ── Mener ── */

  /** L'hôte change la salle : c'est visible ici et chez les autres avant l'écriture. */
  async change(patch: Parameters<typeof updateLive>[1]): Promise<string | null> {
    const { live } = this.room;
    if (!live) return null;
    this.set({ live: { ...live, ...patch } });
    const { error } = await this.write(updateLive(this.liveId, patch));
    if (error) this.set({ live });
    return error;
  }

  async spotlight(line: LiveChatLine | null): Promise<string | null> {
    this.set({ spot: line });
    return this.change({ spot_id: line?.id ?? null });
  }

  async air(question: LiveQuestion, state: LiveQuestion["state"]): Promise<string | null> {
    const next = this.room.questions
      .filter((one) => !(one.id === question.id && state === "repondue") && !(state === "antenne" && one.state === "antenne" && one.id !== question.id))
      .map((one) => (one.id === question.id ? { ...one, state } : one));
    this.set({ questions: next });
    const refused = await this.write(moveQuestion(question.id, state));
    await this.refresh();
    return refused;
  }

  async launch(draft: RoundDraft): Promise<boolean> {
    if (this.closing) return false;
    const round = await this.write(openRound(this.liveId, draft, this.room.totals[draft.goal_kind ?? "flamme"], this.now()));
    if (!round) return false;
    this.ballots.clear();
    this.set({ counting: false, round: { ...round, tally: countBallots(round.kind, round.options.length, []) }, answer: null });
    this.flush();
    return true;
  }

  /** Ferme la manche. Un quiz se révèle dans la foulée. */
  async close(): Promise<void> {
    const round = this.room.round;
    if (!round || round.state !== "ouvert" || this.closing) return;
    this.closing = round.id;
    this.set({ counting: true });
    if (round.kind !== "objectif") await new Promise((done) => setTimeout(done, GRACE_MS));
    const closed = await this.write(changeRound(round.id, { state: "ferme" }));
    this.closing = null;
    this.set({ counting: false });
    if (!closed) return void this.refresh();
    this.set({ round: closed });
    const secret = closed.kind === "quiz" ? secretOf(closed.id) : null;
    if (secret !== null) await this.reveal(secret);
    if (closed.kind === "tirage") await this.pick();
  }

  /** La bonne réponse, et les trois premiers à l'avoir donnée. */
  async reveal(answer: number): Promise<void> {
    const round = this.room.round;
    if (!round || round.state !== "ferme" || round.answer !== null) return;
    this.revealing = true;
    const ballots = await fetchBallots(round.id);
    await this.crown(round, { answer, winners: fastest(ballots, answer) });
    this.revealing = false;
  }

  private async pick(): Promise<void> {
    const round = this.room.round;
    if (!round) return;
    const chosen = draw([...(await fetchBallots(round.id)).keys()]);
    if (chosen) await this.crown(round, { winners: [chosen] });
  }

  private async crown(round: LiveRound, change: { answer?: number; winners: string[] }): Promise<void> {
    const [done, won] = await Promise.all([this.write(changeRound(round.id, change)), this.who(change.winners)]);
    if (done) this.set({ round: { ...done, won } });
    else void this.refresh();
  }

  /** Range la manche terminée : la salle retrouve son chat. */
  putAway(): void {
    if (this.room.round?.state === "ferme") this.set({ round: null, answer: null });
  }

  /* ── Compter, sur l'appareil de l'hôte ── */

  private collect(rows: [string, number | null, string | null, string][]): void {
    for (const [id, choice, word, at] of rows) {
      const known = this.ballots.get(id);
      if (known && Date.now() - known.wired < 8000) continue;
      this.ballots.set(id, { choice, word, at: Date.parse(at), wired: 0 });
    }
  }

  private recount(): void {
    const { round } = this.room;
    if (!round || round.state !== "ouvert" || round.kind === "objectif") return;
    this.set({ round: { ...round, tally: countBallots(round.kind, round.options.length, this.ballots.values()), voters: this.ballots.size } });
  }

  /* ── Le fil, côté hôte ── */

  /** Je diffuse d'ici, ou je pilote un direct diffusé d'un autre appareil. */
  lead(role: "regie" | "pilote"): void {
    if (this.role === role) return;
    this.role = role;
    this.hub = null;
    this.beatAt = 0;
    void this.refresh();
  }

  serve(hub: Hub): void {
    this.lead("regie");
    this.hub = hub;
  }

  /** Quelqu'un arrive : on relit tout de suite, puis de près, le temps que sa liaison s'ouvre. */
  knock(): void {
    this.knocked = Date.now();
    void this.refresh();
  }

  joined(viewer: string): void {
    this.set({ linked: this.hub?.linked().length ?? 0 });
    this.hub?.tell(viewer, { t: "tout", ...this.view(viewer, ["live", "viewers", "totals", "guests", "round", "questions", "spot", "hushed"]), lines: this.room.lines.slice(-40), now: this.now() });
    // La présence de cette personne vient d'être écrite : le compte suit.
    setTimeout(() => void this.refresh(), 900);
  }

  left(viewer: string): void {
    this.budget.delete(viewer);
    this.set({ linked: this.hub?.linked().length ?? 0 });
    setTimeout(() => void this.refresh(), 900);
  }

  /** Ce qu'une personne a le droit de voir. Un vote et une demande restent privés. */
  private view(viewer: string, keys: Iterable<Shared>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      const value = this.room[key];
      if (key === "guests") out.guests = this.room.guests.filter((one) => one.state === "scene" || one.user_id === viewer);
      else if (key === "hushed") out.hushed = this.room.hushed.filter((id) => id === viewer);
      else if (key === "questions") out.questions = this.room.questions.map(({ voted: _voted, ...one }) => one);
      else out[key] = value;
    }
    return out;
  }

  private flush(): void {
    this.payOwed();
    if (this.mine) this.watchRound();
    const mineNow = this.fresh;
    this.fresh = {};
    const any = KINDS.some((kind) => mineNow[kind]);
    if (this.tell) {
      if (any) this.tell({ t: "r", ...mineNow });
      this.dirty.clear();
      return;
    }
    if (!this.hub) return void this.dirty.clear();
    if (any && this.me) this.burst.set(this.me.id, mineNow);
    const viewers = this.hub.linked();
    if (viewers.length === 0) {
      this.dirty.clear();
      this.burst.clear();
      return;
    }
    // Les totaux suivent les réactions elles-mêmes : inutile de les redire.
    this.dirty.delete("totals");
    const keys = [...this.dirty];
    this.dirty.clear();
    const personal = keys.some((key) => key === "guests" || key === "hushed");
    if (keys.length > 0 && !personal) this.hub.tell(null, { t: "etat", ...this.view("", keys) });
    if (personal) for (const viewer of viewers) this.hub.tell(viewer, { t: "etat", ...this.view(viewer, keys) });
    if (this.burst.size === 0) return;
    const all: Partial<Totals> = {};
    for (const part of this.burst.values()) for (const kind of KINDS) if (part[kind]) all[kind] = (all[kind] ?? 0) + part[kind];
    for (const viewer of viewers) {
      const own = this.burst.get(viewer);
      const rest = Object.fromEntries(KINDS.flatMap((kind) => ((all[kind] ?? 0) - (own?.[kind] ?? 0) > 0 ? [[kind, (all[kind] ?? 0) - (own?.[kind] ?? 0)]] : [])));
      if (Object.keys(rest).length > 0) this.hub.tell(viewer, { t: "r", ...rest });
    }
    this.burst.clear();
  }

  /** Le temps écoulé ferme la manche ; un objectif atteint aussi. */
  private watchRound(): void {
    const { round, viewers, totals } = this.room;
    if (!round || this.closing || this.revealing) return;
    if (round.state === "ferme") {
      // Fermé par l'autre appareil : la bonne réponse, elle, est restée ici.
      const secret = round.kind === "quiz" && round.answer === null ? secretOf(round.id) : null;
      if (secret !== null) void this.reveal(secret);
      return;
    }
    if (this.role !== "regie") return;
    if (round.kind === "objectif" ? reached(round, totals) >= round.target : round.ends_at && this.now() >= Date.parse(round.ends_at)) return void this.close();
    // Ceux que le fil ne relie pas lisent le compte en base : l'hôte l'y dépose.
    if (round.kind === "objectif" || (viewers ?? 0) <= (this.hub?.linked().length ?? 0) || Date.now() - this.savedTally < 4000 || round.voters === 0) return;
    this.savedTally = Date.now();
    void changeRound(round.id, { tally: round.tally, voters: round.voters });
  }

  private allow(viewer: string, cost: number): boolean {
    const now = Date.now();
    const known = this.budget.get(viewer) ?? { left: 20, at: now };
    const left = Math.min(20, known.left + ((now - known.at) / 1000) * 4) - cost;
    this.budget.set(viewer, { left: Math.max(0, left), at: now });
    return left >= 0;
  }

  heard(viewer: string, message: WireMessage): void {
    if (!this.allow(viewer, message.t === "dit" ? 3 : 1) || !this.open) return;
    if (message.t === "lu") return void setTimeout(() => void this.refresh(), 60);
    if (this.room.hushed.includes(viewer)) return;
    if (message.t === "r") {
      const part = this.burst.get(viewer) ?? {};
      const totals = { ...this.room.totals };
      for (const kind of KINDS) {
        const n = Math.min(12, Math.max(0, Math.trunc(Number(message[kind]) || 0)));
        if (n === 0) continue;
        totals[kind] += n;
        part[kind] = (part[kind] ?? 0) + n;
        this.spark(kind, n);
      }
      this.burst.set(viewer, part);
      return this.set({ totals });
    }
    if (message.t === "vote") return this.count(viewer, message);
    if (message.t === "dit") void this.relay(viewer, message);
  }

  private count(viewer: string, message: WireMessage): void {
    const { round } = this.room;
    if (!round || round.id !== message.round || round.state !== "ouvert" || round.kind === "objectif") return;
    if (this.ballots.has(viewer) && isFinal(round.kind)) return;
    const word = round.kind === "nuage" && typeof message.word === "string" ? plainWord(message.word) : null;
    const choice = round.kind !== "nuage" && Number.isInteger(message.choice) ? (message.choice as number) : null;
    if (round.kind === "nuage" ? !word : choice === null || choice < 0 || choice >= Math.max(1, round.options.length)) return;
    this.ballots.set(viewer, { choice, word, at: this.now(), wired: Date.now() });
    this.recount();
  }

  private async relay(viewer: string, message: WireMessage): Promise<void> {
    const body = typeof message.body === "string" ? message.body.trim().slice(0, 280) : "";
    const id = typeof message.id === "string" && UUID.test(message.id) ? message.id : "";
    const slow = (this.room.live?.slow_s ?? 0) * 1000;
    // La base refuse les mêmes messages, avec une demi-seconde de tolérance ici.
    if (!body || !id || (slow && Date.now() - (this.said.get(viewer) ?? 0) < slow - 500)) return;
    this.said.set(viewer, Date.now());
    const created_at = new Date(this.now()).toISOString();
    const [author] = await this.who([viewer]);
    this.add([{ id, live_id: this.liveId, author_id: viewer, body, created_at, author: author ?? null }]);
  }

  private async who(ids: string[]): Promise<LivePerson[]> {
    const missing = ids.filter((id) => !this.people.has(id));
    if (missing.length > 0) for (const one of await fetchPeople(missing)) this.people.set(one.id, one);
    return ids.flatMap((id) => this.people.get(id) ?? []);
  }

  /* ── Le fil, côté spectateur ── */

  /** `null` : le fil est tombé, on relit la base sans attendre. */
  wire(tell: Tell | null): void {
    const had = this.tell !== null;
    this.tell = tell;
    this.set({ linked: tell ? 1 : 0 });
    if (tell) return this.plan();
    if (had && this.running) void this.refresh();
  }

  told(message: WireMessage): void {
    if (message.t === "dit") this.add([message.line as LiveChatLine]);
    if (message.t === "cache") this.drop(message.ids as string[]);
    if (message.t === "r") {
      const totals = { ...this.room.totals };
      for (const kind of KINDS) {
        const n = Number(message[kind]) || 0;
        if (n <= 0) continue;
        totals[kind] += n;
        this.spark(kind, n);
      }
      this.set({ totals });
    }
    if (message.t !== "tout" && message.t !== "etat") return;
    if (typeof message.now === "number") this.late = message.now - Date.now();
    if (Array.isArray(message.lines)) this.add(message.lines as LiveChatLine[]);
    const change: Partial<Room> = {};
    for (const key of ["live", "viewers", "guests", "round", "spot", "hushed"] as const) if (key in message) Object.assign(change, { [key]: message[key] });
    if (Array.isArray(message.questions)) {
      const voted = new Set(this.room.questions.filter((one) => one.voted).map((one) => one.id));
      change.questions = (message.questions as LiveQuestion[]).map((one) => ({ ...one, voted: voted.has(one.id) }));
    }
    if ("round" in change && change.round?.id !== this.room.round?.id) change.answer = null;
    if (message.totals) change.totals = KINDS.reduce((all, kind) => ({ ...all, [kind]: Math.max(all[kind], (message.totals as Totals)[kind] ?? 0) }), { ...this.room.totals });
    this.set({ ...change, lost: false });
  }

  /** Quitte la salle : la présence s'efface tout de suite. */
  leave(): void {
    if (this.me && !this.mine && this.open) void leaveViewer(this.liveId, this.me.id);
  }

  /** L'hôte a fermé : la salle garde ce qu'elle a lu. */
  end(): void {
    const { live } = this.room;
    if (!live) return;
    this.payOwed(true);
    this.set({ live: { ...live, state: "termine" }, round: null });
    this.flush();
    clearTimeout(this.timer);
  }
}

/* ── Une salle, un seul lecteur ── */

const open = new Map<string, { feed: LiveFeed; holders: number }>();

/** La salle `liveId`, partagée entre la page, le lecteur réduit et la régie flottante. */
export function holdFeed(liveId: string, me: LivePerson | null): { feed: LiveFeed; release: () => void } {
  const key = `${liveId}:${me?.id ?? ""}`;
  const entry = open.get(key) ?? { feed: new LiveFeed(liveId, me), holders: 0 };
  open.set(key, entry);
  entry.holders += 1;
  entry.feed.start();
  let held = true;
  return {
    feed: entry.feed,
    release: () => {
      if (!held) return;
      held = false;
      entry.holders -= 1;
      // Le temps de passer d'un écran à l'autre : la salle ne se relit pas pour rien.
      setTimeout(() => {
        if (entry.holders > 0 || open.get(key) !== entry) return;
        open.delete(key);
        entry.feed.stop();
      }, 400);
    },
  };
}

const none = () => () => undefined;

/** Une part de la salle. Le composant ne se redessine que si cette part change. */
export function useRoom<T>(feed: LiveFeed | null, pick: (room: Room) => T, otherwise: T): T {
  return useSyncExternalStore(
    feed?.subscribe ?? none,
    () => (feed ? pick(feed.read()) : otherwise),
    () => otherwise,
  );
}
