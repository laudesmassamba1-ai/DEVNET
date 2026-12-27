/**
 * Relire une salle : une requête, et rien de ce qu'on sait déjà.
 *
 * `live_pulse` (migration 123) rend les nouveaux messages et l'état de la
 * salle, ou seulement les messages quand l'état n'a pas bougé. La démo, et une
 * base qui n'a pas encore la migration, passent par les lectures simples.
 */
import { api } from "@/lib/api/client";
import { isDemoMode } from "@/lib/backend";
import { fetchGuests } from "@/lib/live-guests";
import { countViewers, fetchLive, fetchLiveMessages, fetchLiveReactions, totalsByKind, touchViewer, updateLive, type LiveChatLine } from "@/lib/lives";
import type { LiveGuestWithUser, LivePerson, LiveQuestion, LiveReactionKind, LiveRound, LiveWithHost } from "@/lib/types";

export type Totals = Record<LiveReactionKind, number>;
export type Answer = { choice: number | null; word: string | null };

/** L'état d'une salle, hors messages. */
export type RoomNews = {
  live: LiveWithHost;
  viewers: number;
  totals: Totals;
  /** Mes propres réactions déjà enregistrées. */
  mine: Partial<Totals>;
  guests: LiveGuestWithUser[];
  round: LiveRound | null;
  answer: Answer | null;
  questions: LiveQuestion[];
  spot: LiveChatLine | null;
  /** Les personnes que l'hôte fait taire ; un spectateur n'y lit que lui-même. */
  hushed: string[];
};

export type Pulse = {
  /** L'heure du serveur : celle d'un téléphone peut être fausse de plusieurs minutes. */
  now: number;
  seen: number;
  sig: string;
  /** `null` : rien n'a changé. `undefined` : ce direct n'existe pas. */
  room: RoomNews | null | undefined;
  lines: LiveChatLine[];
  gone: string[];
  /** Pour l'hôte, pendant une manche : qui a répondu quoi, et quand. */
  answers: [string, number | null, string | null, string][] | null;
};

export type PulseAsk = { liveId: string; me: string | null; since: string | null; sig: string; beat: boolean };

const PERSON = "id, prenom, pseudo, avatar_color, avatar_url";
const zero = (): Totals => ({ flamme: 0, coeur: 0, eclair: 0 });

/** La base n'a pas la migration 123 : on ne la redemande pas à chaque tour. */
let plain = false;
export const roundsWork = (): boolean => !plain;

export async function takePulse(ask: PulseAsk): Promise<Pulse | null> {
  if (isDemoMode() || plain) return byHand(ask);
  const { data, error } = await api.rpc("live_pulse", { live: ask.liveId, since: ask.since, sig: ask.sig, beat: ask.beat });
  if (error) {
    const missing = /does not exist|introuvable/i.test(error.message) || error.code === "42883" || error.code === "PGRST202";
    if (!missing) return null;
    plain = true;
    return byHand(ask);
  }
  const row = (Array.isArray(data) ? data[0] : data) as { pulse?: Record<string, unknown> } | null;
  const pulse = row?.pulse;
  if (!pulse) return null;
  const now = Date.parse(String(pulse.now));
  if (pulse.live === null) return { now, seen: now, sig: "", room: undefined, lines: [], gone: [], answers: null };
  const room = pulse.room as (Omit<RoomNews, "live" | "totals"> & { live: LiveWithHost; totals: Partial<Totals> }) | null;
  return {
    now,
    seen: Date.parse(String(pulse.seen)),
    sig: String(pulse.sig),
    room: room && { ...room, totals: { ...zero(), ...room.totals }, live: { ...room.live, host_seen_at: String(pulse.seen) } },
    lines: (pulse.lines as LiveChatLine[]) ?? [],
    gone: (pulse.gone as string[]) ?? [],
    answers: (pulse.answers as Pulse["answers"]) ?? null,
  };
}

async function byHand({ liveId, me, since, beat }: PulseAsk): Promise<Pulse | null> {
  const live = await fetchLive(liveId);
  if (!live) return since === null ? { now: Date.now(), seen: Date.now(), sig: "", room: undefined, lines: [], gone: [], answers: null } : null;
  if (beat && me && live.state === "en_direct") void (me === live.host_id ? updateLive(liveId, {}) : touchViewer(liveId, me));
  const [rows, reactions, viewers, guests, extra] = await Promise.all([
    fetchLiveMessages(liveId),
    fetchLiveReactions(liveId),
    countViewers(liveId, live.host_id),
    fetchGuests(liveId),
    plain ? null : extras(live, me),
  ]);
  const lines = (rows ?? []).filter((line) => !line.hidden_at);
  return {
    now: Date.now(),
    seen: me === live.host_id ? Date.now() : Date.parse(live.host_seen_at),
    sig: "",
    room: {
      live,
      viewers: viewers ?? 0,
      totals: totalsByKind(reactions ?? []),
      mine: Object.fromEntries((reactions ?? []).filter((one) => one.user_id === me).map((one) => [one.kind, one.count])),
      guests: guests ?? [],
      round: extra?.round ?? null,
      answer: extra?.answer ?? null,
      questions: extra?.questions ?? [],
      spot: lines.find((line) => line.id === live.spot_id) ?? null,
      hushed: extra?.hushed ?? [],
    },
    lines,
    gone: (rows ?? []).filter((line) => line.hidden_at).map((line) => line.id),
    answers: extra?.answers ?? null,
  };
}

/** Manches et questions, lues une table à la fois. */
async function extras(live: LiveWithHost, me: string | null) {
  const [rounds, questions, votes, hushed] = await Promise.all([
    api.from("live_rounds").select("*").eq("live_id", live.id).order("created_at", { ascending: false }).limit(1),
    api.from("live_questions").select(`*, author:users(${PERSON})`).eq("live_id", live.id).limit(80),
    me ? api.from("live_question_votes").select("question_id").eq("user_id", me) : null,
    api.from("live_mutes").select("user_id").eq("live_id", live.id),
  ]);
  const [last] = (rounds.data as LiveRound[] | null) ?? [];
  const fresh = last && (last.state === "ouvert" || Date.now() - Date.parse(last.closed_at ?? "") < 180_000);
  const answers = fresh ? await api.from("live_answers").select("*").eq("round_id", last.id) : null;
  const given = (answers?.data as { user_id: string; choice: number | null; word: string | null; created_at: string }[] | null) ?? [];
  const mine = given.find((one) => one.user_id === me);
  const won = fresh && last.winners?.length ? await fetchPeople(last.winners) : [];
  const voted = new Set(((votes?.data as { question_id: string }[] | null) ?? []).map((one) => one.question_id));
  return {
    round: fresh ? { ...last, won } : null,
    answer: mine ? { choice: mine.choice, word: mine.word } : null,
    answers: fresh && last.state === "ouvert" && me === live.host_id ? given.map((one) => [one.user_id, one.choice, one.word, one.created_at] as [string, number | null, string | null, string]) : null,
    questions: ((questions.data as LiveQuestion[] | null) ?? [])
      .filter((one) => one.state !== "repondue")
      .map((one) => ({ ...one, voted: voted.has(one.id) })),
    hushed: ((hushed.data as { user_id: string }[] | null) ?? []).map((one) => one.user_id),
  };
}

export async function fetchPeople(ids: string[]): Promise<LivePerson[]> {
  if (ids.length === 0) return [];
  const { data } = await api.from("users").select(PERSON).in("id", ids);
  const rows = (data as LivePerson[] | null) ?? [];
  return ids.flatMap((id) => rows.find((row) => row.id === id) ?? []);
}
