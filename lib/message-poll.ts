/**
 * Un sondage dans une conversation.
 *
 * La question et les choix vivent dans le texte du message, une ligne chacun :
 * ils sont donc chiffrés comme lui. Seuls les votes ont leur table.
 */
import { api } from "@/lib/api/client";
import { call, plainError } from "@/lib/api/call";
import type { MessageTarget } from "@/lib/types";

export const MAX_CHOICES = 12;
export type MessagePollDraft = { question: string; options: string[]; many: boolean };
export type MessageVote = { choice: number; user_id: string };
export type VotesByMessage = Record<string, MessageVote[]>;

const flat = (value: string) => value.replace(/\s+/g, " ").trim();

export function pollText(draft: MessagePollDraft): string {
  return [flat(draft.question).slice(0, 200), ...draft.options.map((one) => flat(one).slice(0, 100)).filter(Boolean).slice(0, MAX_CHOICES)].join("\n");
}

export function readPoll(text: string): { question: string; options: string[] } {
  const [question = "", ...options] = text.split("\n").map((line) => line.trim());
  return { question, options: options.filter(Boolean).slice(0, MAX_CHOICES) };
}

/** Ce qui empêche d'envoyer ce sondage, ou `null`. */
export function messagePollProblem(draft: MessagePollDraft): string | null {
  const options = draft.options.map((one) => flat(one).toLowerCase()).filter(Boolean);
  if (!flat(draft.question)) return "Écris la question du sondage";
  if (options.length < 2) return "Un sondage a besoin de deux réponses";
  if (new Set(options).size !== options.length) return "Deux réponses sont identiques";
  return null;
}

/** Par choix : qui a voté, et la part sur le nombre de votants. */
export function tally(options: string[], votes: MessageVote[], me: string): { label: string; voters: string[]; mine: boolean; share: number }[] {
  const people = new Set(votes.map((one) => one.user_id)).size;
  return options.map((label, choice) => {
    const voters = votes.filter((one) => one.choice === choice).map((one) => one.user_id);
    return { label, voters, mine: voters.includes(me), share: people > 0 ? Math.round((voters.length * 100) / people) : 0 };
  });
}

export async function fetchVotes(target: MessageTarget, ids: string[]): Promise<VotesByMessage> {
  if (ids.length === 0) return {};
  const { data } = await api.from("message_votes").select("target_id, user_id, choice").eq("target_type", target).in("target_id", ids).limit(2000);
  const found: VotesByMessage = Object.fromEntries(ids.map((id) => [id, []]));
  for (const row of (data as { target_id: string; user_id: string; choice: number }[] | null) ?? []) {
    (found[row.target_id] ??= []).push({ choice: row.choice, user_id: row.user_id });
  }
  return found;
}

/** L'état après un appui, sans attendre le serveur. */
export function withVote(votes: MessageVote[], me: string, choice: number, on: boolean, many: boolean): MessageVote[] {
  const kept = votes.filter((one) => one.user_id !== me || (many && one.choice !== choice));
  return on ? [...kept, { choice, user_id: me }] : kept;
}

export async function vote(target: MessageTarget, id: string, choice: number, on: boolean): Promise<string | null> {
  const { error } = await call("vote_message", { p_type: target, p_message: id, p_choice: choice, p_on: on });
  return error && plainError(error, "Ton vote n'est pas passé, réessaie");
}

export async function closePoll(target: MessageTarget, id: string): Promise<string | null> {
  const { error } = await call("close_message_poll", { p_type: target, p_message: id });
  return error && plainError(error, "Le sondage n'a pas pu être terminé");
}
