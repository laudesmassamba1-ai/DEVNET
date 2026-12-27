/**
 * Brouillons gardés sur le compte et publications programmées (migration 124).
 *
 * Le brouillon local (`lib/feed-composer.ts`) protège la frappe en cours ; ceux
 * d'ici se rangent, se retrouvent sur un autre appareil et peuvent partir à une
 * heure choisie.
 */
import { api } from "@/lib/api/client";
import type { PollDraft } from "@/lib/polls";

export type Audience = "public" | "abonnes" | "prive";
export const AUDIENCES: { id: Audience; label: string; hint: string; icon: "globe" | "users" | "lock" }[] = [
  { id: "public", label: "Tout le monde", hint: "Tous les membres de DevNet", icon: "globe" },
  { id: "abonnes", label: "Mes abonnés", hint: "Les personnes qui te suivent", icon: "users" },
  { id: "prive", label: "Moi seul", hint: "Une note que toi seul relis", icon: "lock" },
];

const POST_COLUMNS = [
  "title", "text", "has_code", "code", "lang", "output", "diff", "gif_url", "gif_alt", "media_url", "media_type",
  "link_url", "link_title", "link_description", "link_image", "link_site", "visibility", "content_warning",
] as const;
export type PostFields = Partial<Record<(typeof POST_COLUMNS)[number], string | boolean>>;

/** Seules les colonnes que l'auteur peut écrire passent du brouillon à la publication. */
export function postColumns(raw: Record<string, unknown>): PostFields {
  const out: PostFields = {};
  for (const key of POST_COLUMNS) {
    const value = raw[key];
    if (key === "has_code") out[key] = value === true;
    else if (typeof value === "string") out[key] = value;
  }
  return out;
}

export type DraftPayload = { post: PostFields; poll?: PollDraft | null; projectId?: string | null };
export type SavedDraft = {
  id: string;
  payload: DraftPayload;
  publish_at: string | null;
  state: "brouillon" | "programme" | "envoi" | "refuse";
  problem: string;
  updated_at: string;
};

export async function fetchDrafts(me: string): Promise<{ drafts: SavedDraft[]; error: string | null }> {
  const { data, error } = await api
    .from("post_drafts")
    .select("id, payload, publish_at, state, problem, updated_at")
    .eq("author_id", me)
    .order("updated_at", { ascending: false })
    .limit(50);
  return { drafts: (data as SavedDraft[] | null) ?? [], error: error?.message ?? null };
}

/** Range un brouillon, ou le programme si une date est donnée. */
export async function keepDraft(me: string, payload: DraftPayload, publishAt: Date | null, id?: string | null): Promise<string | null> {
  const row = {
    author_id: me,
    payload,
    publish_at: publishAt?.toISOString() ?? null,
    state: publishAt ? "programme" : "brouillon",
    problem: "",
    updated_at: new Date().toISOString(),
  };
  const { error } = id ? await api.from("post_drafts").update(row).eq("id", id) : await api.from("post_drafts").insert(row);
  if (!error) return null;
  return /cinquante/.test(error.message) ? "Tu as déjà cinquante brouillons" : "Le brouillon n'a pas pu être gardé, réessaie";
}

export async function dropDraft(id: string): Promise<string | null> {
  const { error } = await api.from("post_drafts").delete().eq("id", id);
  return error?.message ?? null;
}

/** L'heure proposée : demain matin, à neuf heures. */
export function defaultSlot(now = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return toLocalInput(d);
}
export function toLocalInput(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** Ce qui empêche de programmer à cette date, ou `null`. */
export function slotProblem(value: string, now = new Date()): string | null {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return "Choisis une date et une heure";
  if (at.getTime() < now.getTime() + 60_000) return "Choisis une heure à venir";
  if (at.getTime() > now.getTime() + 366 * 86_400_000) return "Choisis une date dans l'année";
  return null;
}
export function slotLabel(iso: string): string {
  return new Date(iso).toLocaleString("fr", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
