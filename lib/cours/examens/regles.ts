/** Ce que l'écran et le serveur savent tous deux d'un examen. Aucune question ici. */
export const FINAL = 7;
export const PASS = 0.8;
export const MINUTES = 45;
export const TRIES_A_DAY = 3;

export const SUBJECTS: Record<number, string> = {
  1: "Web, HTML, CSS et Git",
  2: "JavaScript et le DOM",
  3: "React",
  4: "Node.js, API et comptes",
  5: "Données et application complète",
  6: "Sécurité, mise en ligne et projets",
  7: "Développement web complet",
};
export const sizeOf = (exam: number) => (exam === FINAL ? 42 : 15);
export const isExam = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= FINAL;
export const labelOf = (exam: number) => (exam === FINAL ? "Diplôme" : `Certificat du mois ${exam}`);

export type Shown = { id: string; text: string; code?: string; choices: string[] };
export type Opened = { attempt: string; until: string; questions: Shown[] };
export type Graded = { score: number; total: number; passed: boolean; review: { day: number; text: string }[] };
export type Certificate = { code: string; exam: number; name: string; issued_at: string; score: number; demo?: boolean };

/** Ce qu'il faut avoir fait pour ouvrir un examen : les exercices du mois, ou les six certificats. */
export function missingFor(exam: number, passed: number[], certificates: number[]): number {
  if (exam === FINAL) return 6 - new Set(certificates.filter((one) => one < FINAL)).size;
  return 30 - new Set(passed.filter((day) => Math.ceil(day / 30) === exam)).size;
}
export const cleanName = (value: unknown): string | null => {
  const name = typeof value === "string" ? value.replace(/[\p{C}<>]/gu, "").replace(/\s+/g, " ").trim() : "";
  return name.length >= 2 && name.length <= 80 && /\p{L}/u.test(name) ? name : null;
};
