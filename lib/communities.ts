import { api } from "@/lib/api/client";
import { call, plainError } from "@/lib/api/call";
import { withAuthorXp } from "@/lib/author-xp";
import { withQuotedPosts } from "@/lib/quoted-posts";
import { AUTHOR_COLUMNS } from "@/lib/social";
import type {
  AvatarColor, Community, CommunityFlair, CommunityGuide, CommunityMember, CommunityRole, CommunityRule,
  CommunityVisibility, PostWithAuthor,
} from "@/lib/types";

/**
 * Les communautés : des fils par sujet, distincts des salons.
 *
 * Cette couche ne décide de rien. La base dit ce qui se lit et s'écrit
 * (migrations 028 et 148) ; l'écran le montre pour qu'un bouton n'apparaisse
 * que là où il marche.
 */

const COMMUNITY_COLUMNS =
  "id, slug, name, description, rules, icon, visibility, created_by, member_count, created_at, photo_url, banner_url, topic, welcome, approval, flair_required";
const POST_COLUMNS = `*, author:users!posts_author_id_fkey(${AUTHOR_COLUMNS}), community:communities(id, slug, name, visibility), flair:community_flairs(id, name, tone)`;

export type Flair = Pick<CommunityFlair, "id" | "name" | "tone">;

/** Une adhésion avec le profil résolu, pour la liste des membres. */
export interface CommunityMemberRow extends CommunityMember {
  user: { id: string; prenom: string; pseudo: string; avatar_color: AvatarColor; avatar_url?: string; account_type: string } | null;
  flair?: Flair | null;
}

export const ROLE_LABEL: Record<CommunityRole, string> = { owner: "Créateur", moderator: "Modération", member: "Membre" };
export const VISIBILITY_LABEL: Record<CommunityVisibility, string> = { public: "Ouverte", restricted: "Membres seulement", private: "Privée" };
/** Ce que dit l'accès, sous le choix. */
export const VISIBILITY_HELP: Record<CommunityVisibility, string> = {
  public: "Tout le monde peut la lire et y publier.",
  restricted: "Tout le monde peut la lire. Il faut la rejoindre pour publier.",
  private: "Seuls ses membres la voient. On y entre sur demande ou invitation.",
};
export const VISIBILITY_ICON: Record<CommunityVisibility, "globe" | "users" | "lock"> = { public: "globe", restricted: "users", private: "lock" };
export const TOPICS = ["Web", "Algorithmique", "Python", "Data & IA", "Cybersécurité", "Mobile", "Systèmes", "Carrière", "École"];

/** L'équipe : les deux rôles qui modèrent. Même liste que la base. */
export function isCommunityStaff(role: CommunityRole | null | undefined): boolean {
  return role === "owner" || role === "moderator";
}

/** Mes adhésions, une photo ou un nom ont changé : la colonne de gauche se relit. */
export const COMMUNITIES_EVENT = "devnet:communities-changed";
export const communitiesChanged = () => window.dispatchEvent(new Event(COMMUNITIES_EVENT));

/** Toutes les communautés lisibles, les plus peuplées d'abord. */
export async function fetchCommunities(): Promise<Community[]> {
  const { data } = await api.from("communities").select(COMMUNITY_COLUMNS).order("member_count", { ascending: false }).order("created_at", { ascending: false });
  return (data as Community[] | null) ?? [];
}

/** Une communauté par son adresse ; `null` si je n'ai pas le droit de la lire. */
export async function fetchCommunityBySlug(slug: string): Promise<Community | null> {
  const { data } = await api.from("communities").select(COMMUNITY_COLUMNS).eq("slug", slug).maybeSingle();
  return (data as Community | null) ?? null;
}

/** Ce qu'on voit d'une communauté avant d'y entrer. */
export interface CommunityCard {
  id: string; slug: string; name: string; description: string; photo_url: string; topic: string; visibility: CommunityVisibility; member_count: number;
  asked: boolean; invited: boolean; ban: { reason: string; until: string | null } | null;
}
export const fetchCard = async (slug: string): Promise<CommunityCard | null> => (await call<CommunityCard>("community_card", { p_slug: slug })).data;

/** Où j'en suis avec les miennes : rôle, nouveautés, et ce qui attend l'équipe. */
export interface MyCommunity { id: string; role: CommunityRole; notify: boolean; flair_id: string | null; can_manage_content: boolean; fresh: number; waiting: number }
export const fetchMine = async (): Promise<MyCommunity[]> => (await call<MyCommunity[]>("my_communities")).data ?? [];
export const seeCommunity = (id: string) => call<null>("see_community", { p_community: id });

export async function fetchMyCommunityIds(userId: string): Promise<Set<string>> {
  const { data } = await api.from("community_members").select("community_id").eq("user_id", userId);
  return new Set(((data as { community_id: string }[] | null) ?? []).map((r) => r.community_id));
}

const MEMBER_COLUMNS = "community_id, user_id, role, joined_at, flair_id, can_manage_content, user:users(id, prenom, pseudo, avatar_color, avatar_url, account_type), flair:community_flairs(id, name, tone)";
const RANK: Record<CommunityRole, number> = { owner: 0, moderator: 1, member: 2 };
export async function fetchCommunityMembers(communityId: string): Promise<CommunityMemberRow[]> {
  const { data } = await api.from("community_members").select(MEMBER_COLUMNS).eq("community_id", communityId).order("joined_at", { ascending: true }).limit(500);
  return ((data as CommunityMemberRow[] | null) ?? []).sort((a, b) => RANK[a.role] - RANK[b.role]);
}

/** Ce qui entoure le fil : règles, étiquettes, guides et équipe. */
export interface CommunityParts { rules: CommunityRule[]; flairs: CommunityFlair[]; guides: CommunityGuide[]; team: CommunityMemberRow[] }
export const NO_PARTS: CommunityParts = { rules: [], flairs: [], guides: [], team: [] };
export async function fetchParts(communityId: string): Promise<CommunityParts> {
  const of = (table: string, columns: string) => api.from(table).select(columns).eq("community_id", communityId).order("position", { ascending: true });
  const [rules, flairs, guides, team] = await Promise.all([
    of("community_rules", "id, community_id, title, body, position"),
    of("community_flairs", "id, community_id, kind, name, tone, staff_only, position"),
    of("community_pages", "id, community_id, title, body, position, updated_at"),
    api.from("community_members").select(MEMBER_COLUMNS).eq("community_id", communityId).in("role", ["owner", "moderator"]),
  ]);
  return {
    rules: (rules.data as CommunityRule[] | null) ?? [],
    flairs: (flairs.data as CommunityFlair[] | null) ?? [],
    guides: (guides.data as CommunityGuide[] | null) ?? [],
    team: ((team.data as CommunityMemberRow[] | null) ?? []).sort((a, b) => RANK[a.role] - RANK[b.role]),
  };
}

export const createCommunity = async (values: { name: string; about: string; topic: string; access: CommunityVisibility; model: string; photo: string }): Promise<{ slug?: string; error?: string }> => {
  const { data, error } = await call<string>("create_community", { p_name: values.name, p_about: values.about, p_topic: values.topic, p_visibility: values.access, p_model: values.model, p_photo: values.photo });
  return data ? { slug: data } : { error: plainError(error, "La communauté n'a pas été créée, réessaie") };
};
export type CommunityPatch = Partial<Pick<Community, "name" | "description" | "visibility" | "photo_url" | "banner_url" | "topic" | "welcome" | "approval" | "flair_required">>;
export async function updateCommunity(id: string, patch: CommunityPatch): Promise<{ error: string | null }> {
  const { data, error } = await api.from("communities").update(patch).eq("id", id).select("id");
  // Sans `return=representation`, un refus de RLS ne touchait aucune ligne
  // et l'écran annonçait un réglage enregistré alors que rien n'avait bougé.
  if (!error && Array.isArray(data) && data.length === 0) {
    return { error: "Réglage non gardé : seul l'équipe de la communauté peut le changer." };
  }
  return { error: error?.message ?? null };
}
export async function deleteCommunity(id: string): Promise<{ error: string | null }> {
  const { error } = await api.from("communities").delete().eq("id", id);
  return { error: error?.message ?? null };
}

/** Rejoindre : ma ligne, en simple membre. Rejoindre deux fois n'est pas une erreur. */
export async function joinCommunity(communityId: string, userId: string): Promise<{ error: string | null }> {
  const { error } = await api.from("community_members").insert({ community_id: communityId, user_id: userId, role: "member" });
  return { error: error && !/duplicate|unique/i.test(error.message) ? error.message : null };
}
export async function leaveCommunity(communityId: string, userId: string): Promise<{ error: string | null }> {
  const { error } = await api.from("community_members").delete().eq("community_id", communityId).eq("user_id", userId);
  return { error: error?.message ?? null };
}
export const askCommunity = async (id: string, note: string) => (await call<null>("request_community", { p_community: id, p_note: note })).error;
export const inviteTo = async (id: string, user: string) => (await call<null>("invite_to_community", { p_community: id, p_user: user })).error;
/** Mon étiquette ici, ou l'annonce des nouvelles publications. */
export async function setMine(communityId: string, userId: string, patch: { flair_id?: string | null; notify?: boolean }): Promise<string | null> {
  const { error } = await api.from("community_members").update(patch).eq("community_id", communityId).eq("user_id", userId);
  return error?.message ?? null;
}

/* ── Le fil ── */

/** Une publication lue dans une communauté. */
export type CommunityPost = PostWithAuthor;

export type FeedSort = "chaud" | "nouveau" | "top" | "discute";
export const SORTS: { id: FeedSort; label: string }[] = [{ id: "chaud", label: "En vue" }, { id: "nouveau", label: "Récentes" }, { id: "top", label: "Mieux notées" }, { id: "discute", label: "Discutées" }];
export const PERIODS: { days: number; label: string }[] = [{ days: 1, label: "Aujourd'hui" }, { days: 7, label: "Semaine" }, { days: 30, label: "Mois" }, { days: 365, label: "Année" }, { days: 0, label: "Toujours" }];
export interface FeedAsk { community?: string | null; sort: FeedSort; days?: number; flair?: string | null; words?: string; offset?: number }
export const FEED_PAGE = 20;

/** Ce que des gens sont dans une communauté : leur rôle et leur étiquette. */
export async function fetchStanding(communityId: string, users: (string | null)[]): Promise<Map<string, { role: CommunityRole; flair: Flair | null }>> {
  const ids = [...new Set(users.filter((one): one is string => Boolean(one)))];
  if (ids.length === 0) return new Map();
  const { data } = await api.from("community_members").select("user_id, role, flair_id, flair:community_flairs(id, name, tone)").eq("community_id", communityId).in("user_id", ids);
  return new Map(((data as { user_id: string; role: CommunityRole; flair: Flair | null }[] | null) ?? []).map((one) => [one.user_id, { role: one.role, flair: one.flair }]));
}

async function dress(rows: CommunityPost[], community?: string | null): Promise<CommunityPost[]> {
  const [full, standing] = await Promise.all([withAuthorXp(rows).then(withQuotedPosts), community ? fetchStanding(community, rows.map((one) => one.author_id)) : null]);
  return standing ? full.map((one) => ({ ...one, author_role: standing.get(String(one.author_id))?.role ?? null, author_flair: standing.get(String(one.author_id))?.flair ?? null })) : full;
}
async function byIds(ids: string[], community?: string | null): Promise<CommunityPost[]> {
  if (ids.length === 0) return [];
  const { data } = await api.from("posts").select(POST_COLUMNS).in("id", ids);
  const place = new Map(ids.map((id, i) => [id, i]));
  return dress(((data as CommunityPost[] | null) ?? []).sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0)), community);
}

/** Une page de fil, dans l'ordre que la base a calculé. */
export async function fetchFeed(ask: FeedAsk): Promise<{ posts: CommunityPost[]; more: boolean; failed: boolean }> {
  const { data, error } = await call<string[]>("community_feed", {
    p_community: ask.community ?? null, p_sort: ask.sort, p_days: ask.sort === "top" || ask.sort === "discute" ? ask.days || null : null,
    p_flair: ask.flair ?? null, p_words: ask.words?.trim() || null, p_offset: ask.offset ?? 0, p_limit: FEED_PAGE,
  });
  return { posts: await byIds(data ?? [], ask.community), more: (data ?? []).length === FEED_PAGE, failed: Boolean(error) };
}
export async function fetchPinned(communityId: string): Promise<CommunityPost[]> {
  const { data } = await api.from("community_pinned_posts").select("post_id, created_at").eq("community_id", communityId).order("created_at", { ascending: false }).limit(6);
  return (await byIds(((data as { post_id: string }[] | null) ?? []).map((one) => one.post_id), communityId)).filter((one) => !one.state).map((one) => ({ ...one, is_pinned: true }));
}
/** Mes publications qui attendent l'équipe, pour qu'elles ne semblent pas perdues. */
export async function fetchMyWaiting(communityId: string, userId: string): Promise<CommunityPost[]> {
  const { data } = await api.from("posts").select(POST_COLUMNS).eq("community_id", communityId).eq("author_id", userId).neq("state", "").order("created_at", { ascending: false }).limit(5);
  return dress((data as CommunityPost[] | null) ?? [], communityId);
}
/** L'onglet « Communautés » du fil : les miennes, ou toutes si je n'en suis aucune. */
export const fetchCommunityFeed = async (): Promise<CommunityPost[]> => (await fetchFeed({ sort: "chaud" })).posts;

/** Épingle ou détache une publication ; la base réserve ce geste à l'équipe. */
export async function pinPost(communityId: string, postId: string, me: string, on: boolean): Promise<string | null> {
  const { error } = on
    ? await api.from("community_pinned_posts").insert({ community_id: communityId, post_id: postId, pinned_by: me })
    : await api.from("community_pinned_posts").delete().eq("community_id", communityId).eq("post_id", postId);
  return error && !/duplicate|23505/i.test(error.message) ? error.message : null;
}
