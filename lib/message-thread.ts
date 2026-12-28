/** Mise en forme d'un fil : suites d'un même auteur, jours, extraits, personnes citées. */
import type { Person } from "@/lib/conversations";
import { fold } from "@/lib/fold";

type Written = { author_id: string; created_at: string; event?: string };

export function dayStamp(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Deux messages du même auteur, à moins de cinq minutes : une seule suite. */
export function follows(a: Written | undefined, b: Written | undefined): boolean {
  return Boolean(a && b && !a.event && !b.event && a.author_id === b.author_id && dayStamp(a.created_at) === dayStamp(b.created_at)
    && Date.parse(b.created_at) - Date.parse(a.created_at) < 300_000);
}

/** « Aujourd'hui », « Hier », puis la date complète. */
export function dayHeading(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const start = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
  const days = Math.round((start(now) - start(d)) / 86_400_000);
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Hier";
  const label = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", ...(d.getFullYear() === now.getFullYear() ? null : { year: "numeric" }) });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function extractOf(text: string, max = 66): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Tout le monde, d'un mot. */
export const EVERYONE = "tous";

/** Les personnes citées par leur pseudo ; `@tous` cite tout le groupe. */
export function mentionsIn(text: string, people: Pick<Person, "id" | "pseudo">[]): string[] {
  const words = new Set([...text.matchAll(/(?<![\w@])@([a-zA-Z0-9_]{2,30})/g)].map((one) => fold(one[1])));
  if (words.size === 0) return [];
  if (words.has(EVERYONE)) return people.map((one) => one.id);
  return people.filter((one) => words.has(fold(one.pseudo))).map((one) => one.id);
}

/** Une couleur de nom par personne, toujours la même. */
export const toneOf = (id: string): number => ([...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7) % 6) + 1;
