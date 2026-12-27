/**
 * Les règles de la migration 123 pour la démo : manches, réponses, questions,
 * personnes que l'hôte fait taire. Même refus, mêmes calculs que la base.
 */
import { countBallots, isFinal, plainWord, type Ballot } from "@/lib/live-count";
import type { LiveRoundKind } from "@/lib/types";
import type { DemoStore, Row } from "./store";

type Rule = (row: Row, me: string, store: DemoStore) => boolean;

const liveOf = (store: DemoStore, liveId: unknown) => store.lives.find((live) => live.id === liveId);
const hosts = (store: DemoStore, liveId: unknown, me: string): boolean => liveOf(store, liveId)?.host_id === me;
const roundOf = (store: DemoStore, id: unknown) => store.live_rounds.find((round) => round.id === id);
const muted = (store: DemoStore, liveId: unknown, me: unknown) => store.live_mutes.some((row) => row.live_id === liveId && row.user_id === me);

/** Une réponse passe si la manche court encore, avec deux secondes de grâce. */
const canAnswer: Rule = (row, me, store) => {
  const round = roundOf(store, row.round_id);
  const live = liveOf(store, round?.live_id);
  if (row.user_id !== me || !round || round.state !== "ouvert" || live?.state !== "en_direct" || live.host_id === me) return false;
  if (muted(store, live.id, me) || (round.ends_at && Date.now() > Date.parse(String(round.ends_at)) + 2000)) return false;
  if (round.kind === "nuage") return plainWord(String(row.word ?? "")).length > 0;
  const choices = Math.max(1, (round.options as string[]).length);
  return round.kind !== "objectif" && Number.isInteger(row.choice) && Number(row.choice) >= 0 && Number(row.choice) < choices;
};

export const LIVE_READ: Record<string, Rule> = {
  live_answers: (row, me, store) => row.user_id === me || hosts(store, roundOf(store, row.round_id)?.live_id, me),
  live_mutes: (row, me, store) => row.user_id === me || hosts(store, row.live_id, me),
  live_question_votes: (row, me) => row.user_id === me,
};

export const LIVE_INSERT: Record<string, Rule> = {
  live_rounds: (row, me, store) => {
    const options = (row.options as string[] | undefined) ?? [];
    const choices = ["sondage", "quiz", "pronostic"].includes(String(row.kind));
    return (
      hosts(store, row.live_id, me) &&
      liveOf(store, row.live_id)?.state === "en_direct" &&
      (!choices || (options.length >= 2 && options.length <= 5)) &&
      (row.kind !== "objectif" || Number(row.target) > 0)
    );
  },
  live_answers: canAnswer,
  live_mutes: (row, me, store) => row.user_id !== me && hosts(store, row.live_id, me),
  live_questions: (row, me, store) =>
    row.author_id === me &&
    liveOf(store, row.live_id)?.state === "en_direct" &&
    !muted(store, row.live_id, me) &&
    store.live_questions.filter((one) => one.live_id === row.live_id && one.author_id === me && one.state === "attente").length < 3,
  live_question_votes: (row, me, store) => row.user_id === me && store.live_questions.some((one) => one.id === row.question_id && one.state === "attente"),
};

export const LIVE_UPDATE: Record<string, Rule> = {
  live_rounds: (row, me, store) => hosts(store, row.live_id, me),
  live_answers: (row, me, store) => !isFinal(roundOf(store, row.round_id)?.kind as LiveRoundKind) && canAnswer(row, me, store),
  live_questions: (row, me, store) => hosts(store, row.live_id, me),
  live_messages: (row, me, store) => row.author_id === me || hosts(store, row.live_id, me),
};

export const LIVE_DELETE: Record<string, Rule> = {
  live_mutes: (row, me, store) => hosts(store, row.live_id, me),
  live_questions: (row, me, store) => row.author_id === me || hosts(store, row.live_id, me),
  live_question_votes: (row, me) => row.user_id === me,
};

export const LIVE_COLUMNS: Record<string, string[]> = {
  live_messages: ["hidden_at"],
  live_rounds: ["state", "tally", "voters", "answer", "winners"],
  live_answers: ["choice", "word"],
  live_questions: ["state"],
};

const stamp = () => new Date().toISOString();

export const LIVE_DEFAULTS: Record<string, (row: Row) => void> = {
  live_rounds: (row) => Object.assign(row, { state: "ouvert", answer: null, tally: [], voters: 0, winners: [], closed_at: null, target: row.target ?? 0, base: row.base ?? 0, goal_kind: row.goal_kind ?? "flamme", ends_at: row.ends_at ?? null }),
  live_answers: (row) => Object.assign(row, { choice: row.choice ?? null, word: typeof row.word === "string" ? plainWord(row.word) : null }),
  live_questions: (row) => Object.assign(row, { state: "attente", votes: 0 }),
};

const closeRound = (round: Row, store: DemoStore): Row => {
  if (round.kind === "objectif") return { ...round, state: "ferme", closed_at: round.closed_at ?? stamp() };
  const answers = store.live_answers.filter((one) => one.round_id === round.id) as unknown as Ballot[];
  return {
    ...round,
    state: "ferme",
    closed_at: round.closed_at ?? stamp(),
    tally: countBallots(round.kind as LiveRoundKind, (round.options as string[]).length, answers),
    voters: answers.length,
  };
};

const countVote = (store: DemoStore, questionId: unknown, step: number) => {
  store.live_questions = store.live_questions.map((one) => (one.id === questionId ? { ...one, votes: Number(one.votes) + step } : one));
};

/** Les déclencheurs d'insertion : une manche en ferme une autre, un appui compte. */
export function liveInserted(table: string, row: Row, store: DemoStore): void {
  if (table === "live_question_votes") countVote(store, row.question_id, 1);
  if (table !== "live_rounds") return;
  store.live_rounds = store.live_rounds.map((one) => (one.live_id === row.live_id && one.id !== row.id && one.state === "ouvert" ? closeRound(one, store) : one));
}

export function liveDeleted(table: string, row: Row, store: DemoStore): void {
  if (table === "live_question_votes") countVote(store, row.question_id, -1);
}

/** La ligne telle que la base la rangerait. */
export function liveUpdated(table: string, next: Row, store: DemoStore): Row {
  if (table === "live_messages") return { ...next, body: "·" };
  if (table === "live_rounds" && next.state === "ferme") return closeRound(next, store);
  if (table === "live_answers" && typeof next.word === "string") return { ...next, word: plainWord(next.word) };
  return next;
}

/** Une seule question à l'antenne. */
export function oneOnAir(rows: Row[], next: Row): void {
  if (next.state !== "antenne") return;
  rows.forEach((row, i) => {
    if (row.live_id === next.live_id && row.id !== next.id && row.state === "antenne") rows[i] = { ...row, state: "repondue" };
  });
}
