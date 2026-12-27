/**
 * Les objets de DevNet : un direct, une publication, un projet, une leçon…
 *
 * Chacun a une adresse, et cette adresse suffit à le transporter : collée dans
 * un message, un commentaire ou une publication, épinglée dans un direct, elle
 * s'affiche partout avec le même visage et son état du moment. Rien n'est
 * recopié : un direct terminé le dit, une publication supprimée disparaît.
 */
import { api } from "@/lib/api/client";
import { HOST_LOST_MS } from "@/lib/lives";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import { fetchProgramme } from "@/lib/shift180/lesson";
import { splitContent } from "@/lib/text";
import type { UserLite } from "@/lib/types";

export type ObjectKind = "direct" | "publication" | "projet" | "lecon" | "chapitre" | "membre" | "communaute";
export type ObjectRef = { kind: ObjectKind; id: string; path: string };
export type FoundObject = ObjectRef & {
  title: string;
  note: string;
  /** L'auteur, l'hôte ou la personne elle-même. */
  who: UserLite | null;
  /** Un direct encore ouvert. */
  live?: boolean;
  action: string;
};

const ROUTES: [ObjectKind, RegExp][] = [
  ["direct", /^\/live\/([\w-]{1,64})$/],
  ["publication", /^\/post\/([\w-]{1,64})$/],
  ["projet", /^\/projects\/([\w-]{1,64})$/],
  ["lecon", /^\/shift180\/jour\/(\d{1,3})$/],
  ["chapitre", /^\/shift180\/cours\/(\d{1,2})$/],
  ["membre", /^\/u\/([\w.%-]{1,64})$/],
  ["communaute", /^\/communities\/([\w-]{1,80})$/],
];

const HOSTS = new Set(["devnet-brown.vercel.app"]);
try {
  if (process.env.NEXT_PUBLIC_SITE_URL) HOSTS.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).host);
} catch {
  /* adresse mal formée : seules les autres comptent */
}

/** L'objet désigné par une adresse, complète ou déjà réduite à son chemin. */
export function objectOf(raw: string): ObjectRef | null {
  let path = raw;
  if (!raw.startsWith("/")) {
    try {
      const url = new URL(raw);
      const here = typeof window !== "undefined" && url.host === window.location.host;
      if (!here && !HOSTS.has(url.host)) return null;
      path = url.pathname;
    } catch {
      return null;
    }
  }
  path = path.split(/[?#]/)[0].replace(/\/+$/, "");
  for (const [kind, shape] of ROUTES) {
    const id = shape.exec(path)?.[1];
    if (!id) continue;
    try {
      return { kind, id: decodeURIComponent(id), path };
    } catch {
      // « /u/%zz » : un code mal formé écrit par un membre reste un simple texte.
      return null;
    }
  }
  return null;
}

/** Les objets cités dans un texte, sans doublon. */
export function objectsIn(text: string, max = 2): ObjectRef[] {
  const found = new Map<string, ObjectRef>();
  for (const part of splitContent(text)) {
    const ref = part.href ? objectOf(part.href) : null;
    if (ref) found.set(ref.path, ref);
  }
  return [...found.values()].slice(0, max);
}

/** Le texte est-il seulement l'adresse d'un objet ? La carte suffit alors. */
export function onlyObject(text: string): boolean {
  const parts = splitContent(text).filter((part) => part.text.trim());
  return parts.length === 1 && Boolean(parts[0].href && objectOf(parts[0].href));
}

const line = (text: string | null | undefined, max: number): string => {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

async function row<T>(table: string, columns: string, key: string, value: string): Promise<T | null> {
  const { data, error } = await api.from(table).select(columns).eq(key, value).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as T | null) ?? null;
}

async function look(ref: ObjectRef): Promise<FoundObject | null> {
  switch (ref.kind) {
    case "direct": {
      const live = await row<{ title: string; state: string; host_seen_at: string; host: UserLite | null }>(
        "lives", `title, state, host_seen_at, host:users(${AUTHOR_COLUMNS})`, "id", ref.id);
      if (!live) return null;
      const on = live.state === "en_direct" && Date.now() - Date.parse(live.host_seen_at) < HOST_LOST_MS;
      return { ...ref, title: live.title, who: live.host, live: on, note: on ? `${live.host?.prenom ?? "Quelqu'un"} est en direct` : "Ce direct est terminé", action: on ? "Rejoindre" : "" };
    }
    case "publication": {
      const post = await row<{ text: string; title?: string | null; author: UserLite | null }>(
        "posts", `text, title, author:users!posts_author_id_fkey(${AUTHOR_COLUMNS})`, "id", ref.id);
      return post && { ...ref, title: line(post.title || post.text, 120) || "Publication", who: post.author, note: `Publié par ${post.author?.prenom ?? "un compte supprimé"}`, action: "Lire" };
    }
    case "projet": {
      const project = await row<{ name: string; description: string; seeking: boolean }>("projects", "name, description, seeking", "id", ref.id);
      return project && { ...ref, title: project.name, who: null, note: line(project.description, 90) || (project.seeking ? "Cherche des membres" : "Projet"), action: "Ouvrir" };
    }
    case "membre": {
      const user = await row<UserLite>("users", AUTHOR_COLUMNS, "pseudo", ref.id);
      return user && { ...ref, title: user.prenom, who: user, note: `@${user.pseudo}`, action: "Voir" };
    }
    case "communaute": {
      const one = await row<{ name: string; member_count: number }>("communities", "name, member_count", "slug", ref.id);
      return one && { ...ref, title: one.name, who: null, note: `${one.member_count} membre${one.member_count > 1 ? "s" : ""}`, action: "Voir" };
    }
    case "lecon": {
      const day = (await fetchProgramme())?.days.find((one) => one.dayNumber === Number(ref.id));
      return day ? { ...ref, title: day.title, who: null, note: `Shift180, jour ${day.dayNumber}`, action: "Ouvrir" } : null;
    }
    case "chapitre": {
      const chapter = (await fetchProgramme())?.chapters.find((one) => one.number === Number(ref.id));
      return chapter ? { ...ref, title: chapter.title, who: null, note: `Shift180, chapitre ${chapter.number}`, action: "Lire" } : null;
    }
  }
}

const FRESH_MS = 30_000;
const known = new Map<string, { at: number; asked: Promise<FoundObject | null> }>();

/** Lit un objet ; dix cartes du même direct ne font qu'une lecture. */
export function fetchObject(ref: ObjectRef): Promise<FoundObject | null> {
  const kept = known.get(ref.path);
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.asked;
  const asked = look(ref).catch(() => {
    known.delete(ref.path);
    return null;
  });
  known.set(ref.path, { at: Date.now(), asked });
  return asked;
}
