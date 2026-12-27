/** Projets, salons, communautés et code : le reste de la recherche. */
import { api, usingDemoData } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import { withQuotedPosts } from "@/lib/quoted-posts";
import { PROJECT_FIELDS } from "@/lib/repo";
import type { Community, Group, PostWithAuthor, Project, UserLite } from "@/lib/types";

export type CodeHit = { project_id: string; project: string; path: string; line: number; text: string };
export type Found = { projects: Project[]; groups: Group[]; communities: Community[]; code: CodeHit[] };
export type FoundKind = "projects" | "places" | "code";
export const NOTHING: Found = { projects: [], groups: [], communities: [], code: [] };

/** Les signes que le filtre composé réserve n'ont pas de sens dans un nom. */
const pattern = (query: string) => `%${query.replace(/[,()%*\\"]/g, " ").trim()}%`;

export async function findMore(kind: FoundKind, query: string): Promise<{ found: Found; error: string | null }> {
  const q = query.trim();
  if (q.length < 2) return { found: NOTHING, error: null };
  const like = pattern(q);
  if (like === "%%" && kind !== "code") return { found: NOTHING, error: null };
  if (kind === "code") {
    const { data, error } = await call<CodeHit[]>("search_code", { p_query: q, p_limit: 60 });
    return { found: { ...NOTHING, code: data ?? [] }, error };
  }
  if (kind === "projects") {
    const { data, error } = await api.from("projects").select(PROJECT_FIELDS)
      .or(`name.ilike.${like},description.ilike.${like}`).order("created_at", { ascending: false }).limit(30);
    return { found: { ...NOTHING, projects: (data as Project[] | null) ?? [] }, error: error?.message ?? null };
  }
  const [groups, communities] = await Promise.all([
    api.from("groups").select("*").or(`name.ilike.${like},description.ilike.${like}`).order("member_count", { ascending: false }).limit(20),
    api.from("communities").select("*").or(`name.ilike.${like},description.ilike.${like}`).order("member_count", { ascending: false }).limit(20),
  ]);
  return {
    found: { ...NOTHING, groups: (groups.data as Group[] | null) ?? [], communities: (communities.data as Community[] | null) ?? [] },
    error: groups.error?.message ?? communities.error?.message ?? null,
  };
}

/* ── Recherches gardées ── */
export type SavedSearch = { id: string; query: string };
export async function fetchSavedSearches(me: string): Promise<SavedSearch[]> {
  if (usingDemoData()) return [];
  const { data } = await api.from("saved_searches").select("id, query").eq("user_id", me).order("created_at", { ascending: false }).limit(20);
  return (data as SavedSearch[] | null) ?? [];
}
export async function keepSearch(me: string, query: string): Promise<string | null> {
  const { error } = await api.from("saved_searches").insert({ user_id: me, query: query.trim().slice(0, 100) });
  return error && !/duplicate|23505/i.test(error.message) ? error.message : null;
}
export async function forgetSearch(id: string): Promise<string | null> {
  const { error } = await api.from("saved_searches").delete().eq("id", id);
  return error?.message ?? null;
}

/* ── Autour d'un langage ou d'une ville ── */
export type Around = { people: (UserLite & { followers: number })[]; posts: PostWithAuthor[]; projects: Project[]; error: string | null };

export async function fetchAround(by: { lang?: string; city?: string }): Promise<Around> {
  const users = api.from("users").select(`${AUTHOR_COLUMNS}, followers, ville, langages`).order("followers", { ascending: false }).limit(24);
  const { data: people, error } = await (by.lang ? users.overlaps("langages", [by.lang]) : users.ilike("ville", (by.city ?? "").replace(/[%_*]/g, " ").trim()));
  const rows = (people as Around["people"] | null) ?? [];
  const posts = api.from("posts").select(`*, author:users!posts_author_id_fkey(${AUTHOR_COLUMNS})`).order("created_at", { ascending: false }).limit(30);
  const ids = rows.map((one) => one.id);
  const [written, projects] = await Promise.all([
    by.lang ? posts.ilike("lang", by.lang) : ids.length ? posts.in("author_id", ids) : { data: [], error: null },
    by.lang
      ? api.from("projects").select(PROJECT_FIELDS).ilike("language", by.lang).order("created_at", { ascending: false }).limit(12)
      : ids.length ? api.from("projects").select(PROJECT_FIELDS).in("created_by", ids).order("created_at", { ascending: false }).limit(12) : { data: [], error: null },
  ]);
  return {
    people: rows,
    posts: await withQuotedPosts((written.data as PostWithAuthor[] | null) ?? []),
    projects: (projects.data as Project[] | null) ?? [],
    error: error?.message ?? written.error?.message ?? null,
  };
}
export const aroundLang = (lang: string) => `/autour?langage=${encodeURIComponent(lang)}`;
export const aroundCity = (city: string) => `/autour?ville=${encodeURIComponent(city)}`;
