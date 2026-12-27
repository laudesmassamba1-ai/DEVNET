/** Tirer un sujet, le montrer sans ses réponses, le corriger. Serveur seulement. */
import { randomInt } from "node:crypto";
import { QUESTIONS, type Question } from "@/lib/cours/examens/questions";
import { FINAL, PASS, sizeOf, type Graded, type Shown } from "@/lib/cours/examens/regles";

/** Une question et l'ordre de ses choix. Le choix 0 de la banque est le bon. */
export type Pick = [id: string, order: number[]];

function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const monthOf = (one: Question) => Math.ceil(one.day / 30);
const known = new Map(QUESTIONS.map((one) => [one.id, one]));

export function draw(exam: number): Pick[] {
  const months = exam === FINAL ? [1, 2, 3, 4, 5, 6] : [exam];
  const each = sizeOf(exam) / months.length;
  return shuffle(months.flatMap((month) => shuffle(QUESTIONS.filter((one) => monthOf(one) === month)).slice(0, each))).map((one) => [one.id, shuffle([0, 1, 2, 3])]);
}

export const show = (picks: Pick[]): Shown[] =>
  picks.flatMap(([id, order]) => {
    const one = known.get(id);
    return one ? [{ id, text: one.text, ...(one.code ? { code: one.code } : {}), choices: order.map((at) => one.choices[at]) }] : [];
  });

/** On dit quelles leçons revoir, jamais la bonne réponse : l'examen se repasse. */
export function grade(picks: Pick[], answers: unknown): Graded {
  const given = (answers && typeof answers === "object" ? answers : {}) as Record<string, unknown>;
  const wrong = picks.filter(([id, order]) => order[given[id] as number] !== 0);
  const score = picks.length - wrong.length;
  const review = [...new Map(wrong.flatMap(([id]) => { const one = known.get(id); return one ? [[one.day, { day: one.day, text: one.text }] as const] : []; })).values()].sort((a, b) => a.day - b.day);
  return { score, total: picks.length, passed: picks.length > 0 && score / picks.length >= PASS, review };
}

/** Un code lisible au téléphone : ni 0, O, 1, I, L. */
export function newCode(): string {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const part = () => Array.from({ length: 5 }, () => letters[randomInt(letters.length)]).join("");
  return `DN-${part()}-${part()}`;
}
