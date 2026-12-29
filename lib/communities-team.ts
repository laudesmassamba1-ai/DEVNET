import { api } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import type { AvatarColor, CommunityRole } from "@/lib/types";

/** Ce que fait l'équipe d'une communauté : relire, retirer, exclure, régler. */

export interface Face { id: string; prenom: string; pseudo: string; avatar_color: AvatarColor; avatar_url?: string }
export interface Waiting { id: string; title: string; text: string; media_url: string; media_type: string; link_url: string; code: string; created_at: string; author: Face | null }
export interface Reported { type: "post" | "comment"; id: string; post_id: string; title: string; text: string; state: string; count: number; why: { rule: string; note: string }[]; since: string; author: Face | null }
export interface Queue { waiting: Waiting[]; reported: Reported[]; requests: { note: string; created_at: string; user: Face }[] }
export const fetchQueue = async (community: string): Promise<Queue | null> => (await call<Queue>("community_queue", { p_community: community })).data;
export const queueSize = (queue: Queue | null) => (queue ? queue.waiting.length + queue.reported.length + queue.requests.length : 0);

export type Gesture = "retirer" | "remettre" | "fermer" | "rouvrir" | "epingler" | "detacher" | "classer" | "etiqueter";
export const moderate = async (type: "post" | "comment", id: string, action: Gesture, reason = "") =>
  (await call<null>("moderate_community", { p_type: type, p_id: id, p_action: action, p_reason: reason })).error;
export const answerRequest = async (community: string, user: string, accept: boolean) => (await call<null>("answer_community_request", { p_community: community, p_user: user, p_accept: accept })).error;
export const banMember = async (community: string, user: string, reason: string, days: number | null) => (await call<null>("ban_community_member", { p_community: community, p_user: user, p_reason: reason, p_days: days })).error;
export const unbanMember = async (community: string, user: string) => (await call<null>("unban_community_member", { p_community: community, p_user: user })).error;
export const giveCommunity = async (community: string, user: string) => (await call<null>("give_community", { p_community: community, p_user: user })).error;
export const reportToCommunity = async (type: "post" | "comment", id: string, rule: string, note: string) => (await call<null>("report_to_community", { p_type: type, p_id: id, p_rule: rule, p_note: note })).error;

export async function setRole(community: string, user: string, role: CommunityRole): Promise<string | null> {
  const { data, error } = await api.from("community_members").update({ role }).eq("community_id", community).eq("user_id", user).select("user_id");
  // Le déclencheur de la 148 refuse déjà tout changement de rôle qui n'est
  // pas décidé par le créateur ; ici, c'est le refus silencieux qu'on rend visible.
  if (!error && Array.isArray(data) && data.length === 0) {
    return "Le rôle n'a pas pu être changé : seul le créateur de la communauté décide des rôles.";
  }
  return error?.message ?? null;
}
export async function setContentManager(community: string, user: string, enabled: boolean): Promise<string | null> {
  const { data, error } = await api.from("community_members")
    .update({ can_manage_content: enabled })
    .eq("community_id", community)
    .eq("user_id", user)
    .select("user_id");
  if (error) return error.message;
  if (Array.isArray(data) && data.length === 0) return "Seul le créateur peut déléguer cette permission.";
  return null;
}

export async function removeMember(community: string, user: string): Promise<string | null> {
  const { error } = await api.from("community_members").delete().eq("community_id", community).eq("user_id", user);
  return error?.message ?? null;
}

export interface Ban { user_id: string; reason: string; until: string | null; created_at: string; user: Face | null }
export async function fetchBans(community: string): Promise<Ban[]> {
  const { data } = await api.from("community_bans").select("user_id, reason, until, created_at, user:users!community_bans_user_id_fkey(id, prenom, pseudo, avatar_color, avatar_url)").eq("community_id", community).order("created_at", { ascending: false }).limit(200);
  return (data as Ban[] | null) ?? [];
}

/* ── Règles, étiquettes, guides ── */
export type Part = "community_rules" | "community_flairs" | "community_pages";
/** Écrit une ligne : nouvelle sans `id`, corrigée avec. */
export async function savePart(table: Part, community: string, row: Record<string, unknown> & { id?: string }): Promise<string | null> {
  const { id, ...values } = row;
  const { error } = id ? await api.from(table).update(values).eq("id", id) : await api.from(table).insert({ community_id: community, ...values });
  return error?.message ?? null;
}
export async function dropPart(table: Part, id: string): Promise<string | null> {
  const { error } = await api.from(table).delete().eq("id", id);
  return error?.message ?? null;
}
/** Range les lignes dans l'ordre donné ; seules celles qui bougent sont écrites. */
export async function orderParts(table: Part, rows: { id: string; position: number }[]): Promise<string | null> {
  const moved = rows.map((row, i) => ({ id: row.id, position: i + 1, was: row.position })).filter((row) => row.position !== row.was);
  const done = await Promise.all(moved.map((row) => api.from(table).update({ position: row.position }).eq("id", row.id)));
  return done.find((one) => one.error)?.error?.message ?? null;
}

/* ── Chiffres et journal ── */
export interface CommunityStats { members: number; joined: number; posts: number; comments: number; days: number[]; top: (Face & { points: number })[] }
export const fetchCommunityStats = async (community: string): Promise<CommunityStats | null> => (await call<CommunityStats>("community_stats", { p_community: community })).data;

export interface LogRow { id: string; action: string; detail: string; created_at: string; actor: Face | null; target: Face | null }
export async function fetchCommunityLog(community: string): Promise<LogRow[]> {
  const face = "id, prenom, pseudo, avatar_color, avatar_url";
  const { data } = await api.from("community_log").select(`id, action, detail, created_at, actor_id, target_id, actor:users!community_log_actor_id_fkey(${face}), target:users!community_log_target_id_fkey(${face})`)
    .eq("community_id", community).order("created_at", { ascending: false }).limit(100);
  return (data as LogRow[] | null) ?? [];
}
const ROLE_WORD: Record<string, string> = { owner: "créateur", moderator: "modérateur", member: "membre" };
/** « a retiré la publication de Koffi » : ce qu'il s'est passé, sans jargon. */
export function logSentence(row: LogRow): string {
  const who = row.target?.prenom ?? "quelqu'un";
  const about = row.detail ? ` : ${row.detail}` : "";
  const lines: Record<string, string> = {
    retirer: `a retiré la publication de ${who}${about}`, remettre: `a accepté la publication de ${who}${about}`, fermer: `a fermé les commentaires${about}`, rouvrir: `a rouvert les commentaires${about}`,
    classer: `a classé un signalement${about}`, etiqueter: `a changé une étiquette${about}`,
    retirer_commentaire: `a retiré un commentaire de ${who}${about}`, remettre_commentaire: `a remis un commentaire de ${who}${about}`, epingler_commentaire: `a épinglé un commentaire de ${who}`, detacher_commentaire: `a détaché un commentaire de ${who}`, classer_commentaire: `a classé un signalement sur ${who}`,
    role: `a donné à ${who} le rôle ${ROLE_WORD[row.detail] ?? row.detail}`, sorti: `a retiré ${who} de la communauté`, exclu: `a exclu ${who}${about}`, revient: `a levé l'exclusion de ${who}`, accepte: `a accepté ${who}`, refuse: `a refusé la demande de ${who}`,
    reglages: "a changé les réglages", regle_plus: `a ajouté la règle${about}`, regle: `a modifié la règle${about}`, regle_moins: `a retiré la règle${about}`,
    etiquette_plus: `a ajouté l'étiquette${about}`, etiquette: `a modifié l'étiquette${about}`, etiquette_moins: `a retiré l'étiquette${about}`, guide_plus: `a écrit le guide${about}`, guide: `a modifié le guide${about}`, guide_moins: `a retiré le guide${about}`,
  };
  return lines[row.action] ?? row.action;
}
