/** Ouvrir, fermer et relire une manche ; les questions de la salle ; tenir le chat. */
import { api } from "@/lib/api/client";
import { hasOptions, type Ballot } from "@/lib/live-count";
import type { LiveQuestion, LiveReactionKind, LiveRound, LiveRoundKind } from "@/lib/types";

export * from "@/lib/live-count";

export type RoundDraft = {
  kind: LiveRoundKind;
  title: string;
  options?: string[];
  /** Quiz : la bonne réponse. Elle reste sur cet appareil jusqu'à la fin. */
  answer?: number;
  seconds?: number;
  target?: number;
  goal_kind?: LiveReactionKind;
};

const SECRET = "devnet:quiz:";
const RECENT = "devnet:manches";

/** La bonne réponse d'un quiz en cours, gardée par l'appareil de l'hôte. */
export function secretOf(roundId: string): number | null {
  try {
    const kept = localStorage.getItem(SECRET + roundId);
    return kept === null ? null : Number(kept);
  } catch {
    return null;
  }
}

function keepSecret(roundId: string, answer: number | undefined): void {
  if (answer === undefined) return;
  try {
    // Une seule manche est ouverte à la fois : les anciennes n'ont plus de secret.
    for (const key of Object.keys(localStorage)) if (key.startsWith(SECRET)) localStorage.removeItem(key);
    localStorage.setItem(SECRET + roundId, String(answer));
  } catch {
    /* stockage plein : l'hôte désignera la réponse à la fin */
  }
}

/** Les dernières manches lancées, prêtes à resservir. */
export function recentRounds(): RoundDraft[] {
  try {
    const rows = JSON.parse(localStorage.getItem(RECENT) ?? "[]") as RoundDraft[];
    return Array.isArray(rows) ? rows.filter((one) => one && typeof one.title === "string").slice(0, 4) : [];
  } catch {
    return [];
  }
}

function remember(draft: RoundDraft): void {
  try {
    const others = recentRounds().filter((one) => one.kind !== draft.kind || one.title !== draft.title);
    localStorage.setItem(RECENT, JSON.stringify([draft, ...others].slice(0, 4)));
  } catch {
    /* sans mémoire, rien ne se perd du direct */
  }
}

export async function openRound(liveId: string, draft: RoundDraft, base: number, now: number): Promise<LiveRound | null> {
  const { data, error } = await api
    .from("live_rounds")
    .insert({
      live_id: liveId,
      kind: draft.kind,
      title: draft.title.trim().slice(0, 160),
      options: hasOptions(draft.kind) ? (draft.options ?? []).map((one) => one.trim().slice(0, 60)).filter(Boolean) : [],
      target: draft.kind === "objectif" ? (draft.target ?? 0) : 0,
      base: draft.kind === "objectif" ? base : 0,
      goal_kind: draft.goal_kind ?? "flamme",
      ends_at: draft.seconds ? new Date(now + draft.seconds * 1000).toISOString() : null,
    })
    .select("*")
    .single();
  if (error || !data) return null;
  const round = data as LiveRound;
  if (draft.kind === "quiz") keepSecret(round.id, draft.answer);
  remember(draft);
  return round;
}

export async function changeRound(
  roundId: string,
  change: Partial<Pick<LiveRound, "state" | "answer" | "winners" | "tally" | "voters">>,
): Promise<LiveRound | null> {
  const { data, error } = await api.from("live_rounds").update(change).eq("id", roundId).select("*").single();
  return error ? null : ((data as LiveRound) ?? null);
}

/** Toutes les réponses d'une manche, pour l'hôte. */
export async function fetchBallots(roundId: string): Promise<Map<string, Ballot>> {
  const { data } = await api.from("live_answers").select("user_id, choice, word, created_at").eq("round_id", roundId).limit(1000);
  const rows = (data as { user_id: string; choice: number | null; word: string | null; created_at: string }[] | null) ?? [];
  return new Map(rows.map((row) => [row.user_id, { choice: row.choice, word: row.word, at: Date.parse(row.created_at) }]));
}

export async function sendAnswer(roundId: string, me: string, answer: { choice: number | null; word: string | null }, again: boolean): Promise<string | null> {
  const { error } = again
    ? await api.from("live_answers").update(answer).eq("round_id", roundId).eq("user_id", me)
    : await api.from("live_answers").insert({ round_id: roundId, user_id: me, ...answer });
  return error?.message ?? null;
}

/* ── Les questions de la salle ── */

export async function askQuestion(liveId: string, me: string, body: string): Promise<string | null> {
  const { error } = await api.from("live_questions").insert({ live_id: liveId, author_id: me, body: body.trim().slice(0, 200) });
  return error?.message ?? null;
}

export async function backQuestion(questionId: string, me: string, on: boolean): Promise<string | null> {
  const { error } = on
    ? await api.from("live_question_votes").insert({ question_id: questionId, user_id: me })
    : await api.from("live_question_votes").delete().eq("question_id", questionId).eq("user_id", me);
  return error?.message ?? null;
}

export async function moveQuestion(questionId: string, state: LiveQuestion["state"]): Promise<string | null> {
  const { error } = await api.from("live_questions").update({ state }).eq("id", questionId);
  return error?.message ?? null;
}

export async function dropQuestion(questionId: string): Promise<string | null> {
  const { error } = await api.from("live_questions").delete().eq("id", questionId);
  return error?.message ?? null;
}

/* ── Tenir le chat ── */

export async function hideMessage(messageId: string): Promise<string | null> {
  const { error } = await api.from("live_messages").update({ hidden_at: new Date().toISOString() }).eq("id", messageId);
  return error?.message ?? null;
}

export async function hushViewer(liveId: string, userId: string, on: boolean): Promise<string | null> {
  const { error } = on
    ? await api.from("live_mutes").insert({ live_id: liveId, user_id: userId })
    : await api.from("live_mutes").delete().eq("live_id", liveId).eq("user_id", userId);
  return error?.message ?? null;
}
