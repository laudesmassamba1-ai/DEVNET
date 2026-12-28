/**
 * Les annonces : offres, hackathons, rendez-vous et projets qui recrutent,
 * dans une seule forme. Le fil, l'onglet « Annonces » et la page `/annonces`
 * lisent la même liste.
 *
 * Ce fichier ne lit rien : il range, date et place. Il se teste sans base.
 */
import { roleSpec, type SeekingRole } from "@/lib/match";
import type { UserLite } from "@/lib/types";

export type Nature = "offre" | "hackathon" | "evenement" | "projet";

export type Annonce = {
  id: string;
  nature: Nature;
  /** `stage`, `emploi`, `hackathon`, `atelier`, `projet`… */
  kind: string;
  title: string;
  /** Qui recrute, pour une offre. */
  org: string;
  place: string;
  remote: "sur_place" | "hybride" | "distance" | null;
  /** Les langages demandés, puis les rôles pour un projet. */
  stack: string[];
  pay: string;
  about: string;
  starts_at: string | null;
  /** La fin du rendez-vous, ou la date limite de l'offre. */
  ends_at: string | null;
  created_at: string;
  people: number;
  /** J'ai candidaté, ou j'y vais. */
  mine: boolean;
  followed: boolean;
  author: UserLite | null;
};

/** Un message de l'équipe DevNet, publié depuis la console. */
export type Communique = { id: string; title: string; body: string; level: "info" | "warning" | "critical"; created_at: string };
export type Tableau = { annonces: Annonce[]; communiques: Communique[] };

export const keyOf = (one: Pick<Annonce, "nature" | "id">) => `${one.nature}:${one.id}`;

export const hrefOf = (one: Pick<Annonce, "nature" | "id">) =>
  one.nature === "offre" ? `/offres/${one.id}`
    : one.nature === "hackathon" ? `/hackathons/${one.id}`
      : one.nature === "projet" ? `/projects/${one.id}` : `/agenda?e=${one.id}`;

export type Reader = { id: string; langages: string[]; ville: string | null };

/** Un rôle est gardé par son identifiant ; un langage est déjà son nom. */
export const wordOf = (word: string) => roleSpec(word as SeekingRole)?.label ?? word;

const DAY = 86_400_000;
const low = (word: string) => word.trim().toLocaleLowerCase("fr");
/** L'instant qui compte : le début d'un rendez-vous, la limite d'une offre. */
const dueOf = (one: Annonce) => {
  const at = one.nature === "offre" ? one.ends_at : one.starts_at;
  return at ? Date.parse(at) : null;
};

/**
 * Ce qui te concerne d'abord : tes langages, ta ville, les gens que tu suis,
 * ce qui vient de paraître et ce qui arrive bientôt. Tes propres annonces et
 * celles où tu as déjà répondu n'ont rien à faire dans ton fil.
 *
 * Deux annonces de même nature ne se suivent pas tant qu'une autre attend.
 */
export function rank(annonces: Annonce[], reader: Reader, now = Date.now()): Annonce[] {
  const mine = new Set(reader.langages.map(low));
  const ville = low(reader.ville ?? "");
  const score = (one: Annonce) => {
    const due = dueOf(one);
    const age = (now - Date.parse(one.created_at)) / DAY;
    return (
      Math.min(3, one.stack.filter((lang) => mine.has(low(lang))).length) * 3 +
      (ville && low(one.place).includes(ville) ? 3 : 0) +
      (one.followed ? 3 : 0) +
      (age < 2 ? 3 : age < 7 ? 2 : age < 21 ? 1 : 0) +
      (due !== null && due - now < 5 * DAY ? 2 : 0)
    );
  };
  const waiting = annonces
    .filter((one) => !one.mine && one.author?.id !== reader.id)
    .map((one) => ({ one, score: score(one) }))
    .sort((a, b) => b.score - a.score || b.one.created_at.localeCompare(a.one.created_at))
    .map((entry) => entry.one);
  return alternate(waiting);
}

/** Garde l'ordre reçu, sans deux annonces de même nature à la suite tant qu'une autre attend. */
export function alternate(annonces: Annonce[]): Annonce[] {
  const waiting = [...annonces];
  const mixed: Annonce[] = [];
  while (waiting.length > 0) {
    const last = mixed.at(-1)?.nature;
    const next = waiting.findIndex((one) => one.nature !== last);
    mixed.push(...waiting.splice(Math.max(0, next), 1));
  }
  return mixed;
}

export type Line<P> = { post: P; annonce?: undefined } | { post?: undefined; annonce: Annonce };

/** Première annonce après la 3e publication, puis une toutes les six. */
const FIRST = 3;
const EVERY = 6;
/** En ordre de date, au moins trois publications entre deux annonces. */
const GAP = 3;

/**
 * Glisse les annonces entre les publications.
 *
 * `regulier` les pose à intervalle fixe, dans l'ordre reçu. `date` les range à
 * leur date, sans jamais en coller deux.
 */
export function weave<P extends { created_at: string; feed_at?: string | null }>(
  posts: P[],
  annonces: Annonce[],
  mode: "regulier" | "date",
  more = false,
): Line<P>[] {
  const lines: Line<P>[] = [];
  if (posts.length === 0) return lines;
  const queue = mode === "date" ? [...annonces].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)) : [...annonces];
  let since = mode === "date" ? GAP : EVERY - FIRST;
  for (const post of posts) {
    const next = queue[0];
    const due = mode === "date"
      ? since >= GAP && next && Date.parse(next.created_at) >= Date.parse(post.feed_at ?? post.created_at)
      : since >= EVERY;
    if (next && due) {
      lines.push({ annonce: queue.shift()! });
      since = 0;
    }
    lines.push({ post });
    since += 1;
  }
  /* Un fil court et déjà complet : ce qui n'a pas trouvé sa place le termine. */
  if (!more && queue.length > 0 && (mode === "date" || posts.length < FIRST + 1)) {
    lines.push(...queue.slice(0, mode === "date" ? 3 : 1).map((annonce) => ({ annonce })));
  }
  return lines;
}

const midnight = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
export const daysTo = (at: string, now = new Date()) => Math.round((midnight(new Date(at)) - midnight(now)) / DAY);
const date = (at: string, weekday = false) =>
  new Date(at).toLocaleDateString("fr", { ...(weekday ? { weekday: "short" as const } : null), day: "numeric", month: "short" });
const hour = (at: string) => new Date(at).toLocaleTimeString("fr", { hour: "2-digit", minute: "2-digit" });

/** Le jour en grand sur l'affiche d'un rendez-vous. */
export function dayTile(one: Annonce): { day: string; month: string } | null {
  if (one.nature === "offre" || !one.starts_at) return null;
  const at = new Date(one.starts_at);
  return { day: String(at.getDate()), month: at.toLocaleDateString("fr", { month: "short" }) };
}

/** Quand ça se passe, ou quand ça ferme, en une phrase. */
export function whenOf(one: Annonce, now = new Date()): string {
  if (one.nature === "offre") {
    if (!one.ends_at) return "";
    const left = daysTo(one.ends_at, now);
    return left <= 0 ? "Dernier jour" : left === 1 ? "Ferme demain" : left <= 10 ? `Ferme dans ${left} jours` : `Ouverte jusqu’au ${date(one.ends_at)}`;
  }
  if (!one.starts_at || !one.ends_at) return "";
  if (Date.parse(one.starts_at) <= now.getTime()) {
    return daysTo(one.ends_at, now) <= 0 ? `En cours, jusqu’à ${hour(one.ends_at)}` : `En cours, jusqu’au ${date(one.ends_at, true)}`;
  }
  const left = daysTo(one.starts_at, now);
  const day = left === 0 ? "Aujourd’hui" : left === 1 ? "Demain" : date(one.starts_at, true);
  const long = daysTo(one.ends_at, new Date(one.starts_at)) > 1;
  return long ? `${day}, jusqu’au ${date(one.ends_at)}` : `${day} à ${hour(one.starts_at)}`;
}
