/**
 * Les sondages du fil (migrations 108 et 124).
 *
 * Une page de fil pose une seule question à la base : les cartes affichées au
 * même instant se regroupent, et une publication sans sondage est retenue
 * comme telle. Voter renvoie le sondage à jour, sans relecture.
 */
import { api } from "@/lib/api/client";
import { call } from "@/lib/api/call";

export type PollOption = { id: string; label: string; votes: number };
export type Poll = {
  id: string;
  post_id: string;
  author_id: string;
  question: string;
  multiple: boolean;
  closes_at: string;
  open: boolean;
  /** Le nombre de personnes, pas de voix : un choix multiple en donne plusieurs. */
  voters: number;
  mine: string[];
  options: PollOption[];
};

/** Ce que le composeur prépare. */
export type PollDraft = { question: string; options: string[]; multiple: boolean; days: number };
export const EMPTY_POLL: PollDraft = { question: "", options: ["", ""], multiple: false, days: 3 };
export const POLL_DAYS = [
  { days: 1, label: "1 jour" },
  { days: 3, label: "3 jours" },
  { days: 7, label: "1 semaine" },
  { days: 30, label: "1 mois" },
] as const;

/** Ce qui empêche de publier ce sondage, ou `null`. */
export function pollProblem(draft: PollDraft): string | null {
  const options = draft.options.map((one) => one.trim()).filter(Boolean);
  if (!draft.question.trim()) return "Écris la question du sondage";
  if (options.length < 2) return "Un sondage a besoin de deux réponses";
  if (new Set(options.map((one) => one.toLowerCase())).size !== options.length) return "Deux réponses sont identiques";
  return null;
}

/** La part de chaque réponse, sur le nombre de votants. */
export function pollShares(poll: Pick<Poll, "options" | "voters">): number[] {
  return poll.options.map((one) => (poll.voters > 0 ? Math.round((one.votes * 100) / poll.voters) : 0));
}

const known = new Map<string, Poll | null>();
let waiting = new Map<string, ((poll: Poll | null) => void)[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  timer = null;
  const batch = waiting;
  waiting = new Map();
  const ids = [...batch.keys()];
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    const { data, error } = await call<Poll[]>("poll_results", { p_posts: part });
    const found = new Map((data ?? []).map((poll) => [poll.post_id, poll]));
    for (const id of part) {
      const poll = found.get(id) ?? null;
      // Une lecture ratée n'est pas « pas de sondage » : on redemandera.
      if (!error) known.set(id, poll);
      for (const done of batch.get(id) ?? []) done(poll);
    }
  }
}

/** Le sondage d'une publication, ou `null`. Les demandes voisines partent ensemble. */
export function loadPoll(postId: string): Promise<Poll | null> {
  if (known.has(postId)) return Promise.resolve(known.get(postId) ?? null);
  return new Promise((resolve) => {
    waiting.set(postId, [...(waiting.get(postId) ?? []), resolve]);
    timer ??= setTimeout(() => void flush(), 40);
  });
}

export function knownPoll(postId: string): Poll | null | undefined {
  return known.get(postId);
}

/** Voter, changer d'avis ou retirer sa voix : la base rend le sondage à jour. */
export async function votePoll(poll: Poll, optionId: string): Promise<{ poll: Poll | null; error: string | null }> {
  const { data, error } = await call<Poll>("vote_poll", { p_poll: poll.id, p_option: optionId });
  if (error || !data) return { poll: null, error: /clos/.test(error ?? "") ? "Ce sondage est terminé" : "Ton vote n'est pas passé, réessaie" };
  known.set(poll.post_id, data);
  return { poll: data, error: null };
}

/** Un sondage vient d'être publié : la carte doit le relire. */
export function forgetPoll(postId: string): void {
  known.delete(postId);
}

export async function createPoll(postId: string, draft: PollDraft): Promise<string | null> {
  const { data: poll, error } = await api
    .from("polls")
    .insert({
      post_id: postId,
      author_id: (await api.auth.getUser()).data.user?.id,
      question: draft.question.trim().slice(0, 300),
      multiple_choice: draft.multiple,
      closes_at: new Date(Date.now() + draft.days * 86_400_000).toISOString(),
    })
    .select("id")
    .single();
  if (error) return error.message;
  const rows = draft.options.map((one) => one.trim().slice(0, 120)).filter(Boolean);
  const { error: failed } = await api
    .from("poll_options")
    .insert(rows.map((label, position) => ({ poll_id: (poll as { id: string }).id, label, position })));
  forgetPoll(postId);
  return failed?.message ?? null;
}
