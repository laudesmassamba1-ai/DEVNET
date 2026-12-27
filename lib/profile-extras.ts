/** Compte privé, demandes d'abonnement et « je cherche » (migrations 124 et 126). */
import { api, usingDemoData } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import type { UserLite } from "@/lib/types";

export const OPEN_TO = [
  { id: "stage", label: "Un stage" },
  { id: "alternance", label: "Une alternance" },
  { id: "emploi", label: "Un emploi" },
  { id: "freelance", label: "Des missions" },
  { id: "coequipiers", label: "Des coéquipiers" },
  { id: "mentorat", label: "Un mentor" },
] as const;
export type OpenTo = (typeof OPEN_TO)[number]["id"];

/** « Cherche un stage et des coéquipiers », ou rien. */
export function openToPhrase(ids: readonly string[] | null | undefined): string {
  const words = OPEN_TO.filter((one) => ids?.includes(one.id)).map((one) => one.label.charAt(0).toLowerCase() + one.label.slice(1));
  if (words.length === 0) return "";
  return `Cherche ${words.length > 1 ? `${words.slice(0, -1).join(", ")} et ${words[words.length - 1]}` : words[0]}`;
}

export type FollowRequest = { follower_id: string; created_at: string; person: UserLite };

export async function fetchFollowRequests(me: string): Promise<{ list: FollowRequest[]; error: boolean }> {
  if (usingDemoData()) return { list: [], error: false };
  const { data, error } = await api
    .from("follow_requests")
    .select(`follower_id, created_at, person:users!follow_requests_follower_id_fkey(${AUTHOR_COLUMNS})`)
    .eq("followee_id", me)
    .order("created_at", { ascending: false })
    .limit(100);
  return { list: (data as FollowRequest[] | null) ?? [], error: Boolean(error) };
}
export const answerFollowRequest = (follower: string, accept: boolean) =>
  call("answer_follow_request", { p_follower: follower, p_accept: accept });

/** As-tu déjà demandé à suivre ce compte privé ? */
export async function hasAsked(me: string, target: string): Promise<boolean> {
  if (usingDemoData()) return false;
  const { data } = await api.from("follow_requests").select("followee_id").eq("follower_id", me).eq("followee_id", target).maybeSingle();
  return Boolean(data);
}

/** Demande, ou retire la demande. Rend l'état obtenu. */
export async function toggleFollowRequest(me: string, target: string): Promise<{ asked: boolean; error: string | null }> {
  const { error } = await api.from("follow_requests").insert({ follower_id: me, followee_id: target });
  if (!error) return { asked: true, error: null };
  if (!/duplicate key|23505/i.test(`${error.message} ${error.code ?? ""}`)) return { asked: false, error: error.message };
  const { error: gone } = await api.from("follow_requests").delete().eq("follower_id", me).eq("followee_id", target);
  return { asked: Boolean(gone), error: gone?.message ?? null };
}

/**
 * Des personnes proches du nouveau membre : langages communs d'abord, puis la
 * ville, puis les plus suivies. Chaque nom porte sa raison.
 */
export async function fetchClosePeople(me: { id: string; langages: string[]; ville: string }, limit = 8): Promise<(UserLite & { why: string })[]> {
  const columns = `${AUTHOR_COLUMNS}, langages, ville, followers`;
  type Person = UserLite & { langages: string[] | null; ville: string | null; followers: number };
  const read = (ask: PromiseLike<{ data: unknown }>) => Promise.resolve(ask).then((res) => (res.data as Person[] | null) ?? []);
  const base = () => api.from("users").select(columns).neq("id", me.id).order("followers", { ascending: false }).limit(40);
  const [near, shared, known, follows] = await Promise.all([
    me.ville ? read(base().ilike("ville", me.ville)) : [],
    me.langages.length ? read(base().overlaps("langages", me.langages)) : [],
    read(base()),
    api.from("follows").select("followee_id").eq("follower_id", me.id),
  ]);
  const mine = new Set(((follows.data as { followee_id: string }[] | null) ?? []).map((one) => one.followee_id));
  const all = new Map([...shared, ...near, ...known].map((one) => [one.id, one]));
  return [...all.values()]
    .filter((one) => !mine.has(one.id))
    .map((one) => {
      const common = (one.langages ?? []).filter((lang) => me.langages.includes(lang));
      const town = Boolean(me.ville) && one.ville?.toLowerCase() === me.ville.toLowerCase();
      return { ...one, score: common.length * 3 + (town ? 4 : 0) + Math.min(3, Math.log10(1 + one.followers)),
        why: common.length ? `Écrit aussi en ${common.slice(0, 2).join(" et ")}` : town ? `Aussi à ${one.ville}` : [one.filiere, one.niveau].filter(Boolean).join(", ") };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
