/**
 * Les leçons. Jours 1 à 60 : Shift180 (`scripts/import-shift180.ts`). Jours 61 à
 * 180, et tous les exercices corrigés : DevNet (`content/cours`, `npm run cours`).
 */
import type { Exercise } from "@/lib/cours/page";
import type { Shift180Day } from "@/lib/shift180/course";

/** Du texte, ou une balise connue : `[balise, enfants, attributs?]`. */
export type LessonNode = string | [string, LessonNode[], Record<string, string>?];
export type Word = { term: string; definition: string };
export type Video = { id: string; title: string; by: string };
export type Lesson = {
  body: LessonNode[];
  words: Word[];
  videos: Video[];
  code: { lang: "html" | "javascript" | "jsx"; text: string } | null;
  exercise?: (Exercise & { brief: LessonNode[] }) | null;
  /** Écrite par DevNet, là où Shift180 n'avait qu'un canevas vide. */
  ours?: boolean;
};
type Own = { body: LessonNode[]; exercise: NonNullable<Lesson["exercise"]> };
export type Chapter = { number: number; title: string; summary: string; minutes: number; keep: string[] };
export type Programme = { days: Shift180Day[]; chapters: Chapter[] };

const kept = new Map<string, Promise<unknown>>();

/** Un fichier de cours. Il ne change pas pendant la visite ; un échec se retente. */
function read<T>(name: string): Promise<T | null> {
  const known = kept.get(name) as Promise<T | null> | undefined;
  if (known) return known;
  const asked = fetch(`/cours/${name}.json`)
    .then((response) => (response.ok ? (response.json() as Promise<T>) : null))
    .catch(() => null);
  kept.set(name, asked);
  void asked.then((value) => {
    if (value === null) kept.delete(name);
  });
  return asked;
}

/** Le programme de Shift180, avec les titres et les points des leçons de DevNet. */
export async function fetchProgramme(): Promise<Programme | null> {
  const [programme, own] = await Promise.all([read<Programme>("shift180/programme"), read<{ day: number; title: string; points: string[] }[]>("devnet/programme")]);
  if (!programme || !own) return null;
  const mine = new Map(own.map((one) => [one.day, one]));
  return {
    ...programme,
    days: programme.days.map((day) => {
      const one = mine.get(day.dayNumber);
      return one ? { ...day, title: one.title, summary: null, checklist: one.points.map((label, i) => ({ position: i + 1, label, required: true })) } : day;
    }),
  };
}
export const fetchLexicon = () => read<Word[]>("shift180/lexique");
export const fetchChapter = (number: number) => read<Lesson>(`shift180/chapitre-${number}`);

export async function fetchLesson(day: number): Promise<Lesson | null> {
  const [theirs, own, words] = await Promise.all([read<Lesson>(`shift180/jour-${day}`), read<Own>(`devnet/jour-${day}`), fetchLexicon()]);
  if (!theirs || !own) return null;
  if (!own.body.length) return { ...theirs, exercise: own.exercise };
  return { body: own.body, words: words ?? [], videos: theirs.videos, code: null, exercise: own.exercise, ours: true };
}
