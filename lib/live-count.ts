/**
 * Les manches d'un direct : sondage, quiz, pronostic, nuage, objectif, tirage.
 *
 * Ici, on ne fait que compter : l'appareil de l'hôte l'exécute à chaque réponse
 * reçue, sans rien demander au serveur. La base refait le compte à la fermeture
 * (migration 123). Écrire et relire : `lib/live-rounds.ts`.
 */
import type { LiveReactionKind, LiveRound, LiveRoundKind, LiveTally } from "@/lib/types";

export const ROUNDS: { kind: LiveRoundKind; label: string; note: string }[] = [
  { kind: "sondage", label: "Sondage", note: "Deux à cinq réponses" },
  { kind: "quiz", label: "Quiz", note: "Une seule est bonne" },
  { kind: "pronostic", label: "Pronostic", note: "Tu donnes l'issue après" },
  { kind: "nuage", label: "Nuage de mots", note: "Un mot par personne" },
  { kind: "objectif", label: "Objectif", note: "Un nombre de réactions" },
  { kind: "tirage", label: "Tirage au sort", note: "Parmi ceux qui jouent" },
];

export const labelOf = (kind: LiveRoundKind): string => ROUNDS.find((one) => one.kind === kind)?.label ?? "";
/** Ces manches se jouent en choisissant une réponse. */
export const hasOptions = (kind: LiveRoundKind): boolean => kind === "sondage" || kind === "quiz" || kind === "pronostic";
/** Un quiz et un tirage se jouent une fois ; ailleurs on peut changer d'avis. */
export const isFinal = (kind: LiveRoundKind): boolean => kind === "quiz" || kind === "tirage";

/** Une réponse. `at` : son arrivée, en heure du serveur. */
export type Ballot = { choice: number | null; word: string | null; at: number };

export function countBallots(kind: LiveRoundKind, options: number, ballots: Iterable<Ballot>): LiveTally {
  if (kind === "nuage") {
    const words = new Map<string, number>();
    for (const { word } of ballots) if (word) words.set(word, (words.get(word) ?? 0) + 1);
    return [...words].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 40);
  }
  const counts = new Array<number>(Math.max(1, options)).fill(0);
  for (const { choice } of ballots) if (choice !== null && choice in counts) counts[choice] += 1;
  return counts;
}

export const votesOf = (tally: LiveTally): number[] => tally.map((one) => (typeof one === "number" ? one : one[1]));
export const wordsOf = (tally: LiveTally): [string, number][] => tally.filter((one): one is [string, number] => Array.isArray(one));

/** Des parts entières qui font 100 : le plus grand reste prend le point qui manque. */
export function percents(counts: number[]): number[] {
  const all = counts.reduce((sum, one) => sum + one, 0);
  if (all === 0) return counts.map(() => 0);
  const exact = counts.map((one) => (one * 100) / all);
  const parts = exact.map(Math.floor);
  const missing = 100 - parts.reduce((sum, one) => sum + one, 0);
  const order = exact.map((value, i) => ({ i, rest: value - parts[i] })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order.slice(0, missing)) parts[i] += 1;
  return parts;
}

/** Les réponses en tête ; plusieurs en cas d'égalité, aucune sans voix. */
export function leaders(counts: number[]): number[] {
  const best = Math.max(0, ...counts);
  return best === 0 ? [] : counts.flatMap((one, i) => (one === best ? [i] : []));
}

/** Les trois premières bonnes réponses, dans l'ordre d'arrivée. */
export function fastest(ballots: Map<string, Ballot>, answer: number): string[] {
  return [...ballots]
    .filter(([, ballot]) => ballot.choice === answer)
    .sort((a, b) => a[1].at - b[1].at)
    .slice(0, 3)
    .map(([id]) => id);
}

/** Un nom au hasard, sans favoriser personne : on rejette le reste de la division. */
export function draw(ids: string[], random: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0]): string | null {
  if (ids.length === 0) return null;
  const limit = Math.floor(2 ** 32 / ids.length) * ids.length;
  let value = random();
  while (value >= limit) value = random();
  return ids[value % ids.length];
}

/** Le mot tel qu'il se compte : « Rust » et « rust » n'en font qu'un. */
export const plainWord = (raw: string): string => raw.replace(/\s+/g, " ").trim().toLocaleLowerCase("fr").slice(0, 24);

/** Où en est un objectif : les réactions reçues depuis son ouverture. */
export function reached(round: LiveRound, totals: Record<LiveReactionKind, number>): number {
  return Math.max(0, Math.min(round.target, totals[round.goal_kind] - round.base));
}
