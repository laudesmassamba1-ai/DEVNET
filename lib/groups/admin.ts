/** Accès, invitations, exclusions et statistiques d'un salon (migration 127). */
import { api } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import { waitText } from "@/lib/groups/roles";
import type { Group, UserLite } from "@/lib/types";

export const ACCESS = [
  { id: "public", label: "Ouvert", hint: "Tout le monde peut entrer." },
  { id: "demande", label: "Sur demande", hint: "Tu acceptes chaque personne." },
  { id: "secret", label: "Secret", hint: "Invisible. On entre avec une invitation." },
] as const;
export type Access = (typeof ACCESS)[number]["id"];
export type GroupRequest = { user_id: string; note: string; created_at: string; person: UserLite | null };
export type GroupInvite = { id: string; code: string; uses: number; max_uses: number | null; expires_at: string | null };
export type GroupBan = { user_id: string; reason: string; person: UserLite | null };
export type GroupEntry = { id: string; action: string; detail: string; created_at: string; actor: UserLite | null; target: UserLite | null };
export type GroupStats = {
  members: number; joined: number; messages: number; writers: number; days: number[];
  channels: { name: string; messages: number }[]; top: (UserLite & { messages: number })[];
};
export type InvitePreview = { id: string; name: string; description: string; emoji: string; member_count: number; rules: string; member: boolean };

export async function fetchKeeping(group: string) {
  const who = (key: string) => `users!${key}(${AUTHOR_COLUMNS})`;
  const [requests, invites, bans, log] = await Promise.all([
    api.from("group_join_requests").select(`user_id, note, created_at, person:${who("group_join_requests_user_id_fkey")}`).eq("group_id", group).order("created_at", { ascending: true }),
    api.from("group_invites").select("id, code, uses, max_uses, expires_at").eq("group_id", group).order("created_at", { ascending: false }).limit(30),
    api.from("group_bans").select(`user_id, reason, person:${who("group_bans_user_id_fkey")}`).eq("group_id", group).order("created_at", { ascending: false }),
    api.from("group_log").select(`id, action, detail, created_at, actor:${who("group_log_actor_id_fkey")}, target:${who("group_log_target_id_fkey")}`).eq("group_id", group).order("created_at", { ascending: false }).limit(60),
  ]);
  return {
    requests: (requests.data as GroupRequest[] | null) ?? [],
    invites: ((invites.data as GroupInvite[] | null) ?? []).filter((one) => (!one.expires_at || Date.parse(one.expires_at) > Date.now()) && (!one.max_uses || one.uses < one.max_uses)),
    bans: (bans.data as GroupBan[] | null) ?? [],
    log: (log.data as GroupEntry[] | null) ?? [],
    error: requests.error?.message ?? invites.error?.message ?? null,
  };
}
export type Keeping = Awaited<ReturnType<typeof fetchKeeping>>;

/** As-tu déjà demandé à entrer ? */
export async function hasRequested(group: string, me: string): Promise<boolean> {
  const { data } = await api.from("group_join_requests").select("user_id").eq("group_id", group).eq("user_id", me).maybeSingle();
  return Boolean(data);
}
export async function dropRequest(group: string, me: string): Promise<string | null> {
  const { error } = await api.from("group_join_requests").delete().eq("group_id", group).eq("user_id", me);
  return error?.message ?? null;
}
export async function createInvite(group: string, me: string, days: number, uses: number | null): Promise<string | null> {
  const { error } = await api.from("group_invites").insert({ group_id: group, created_by: me, max_uses: uses, expires_at: days ? new Date(Date.now() + days * 86_400_000).toISOString() : null });
  return error?.message ?? null;
}
export async function dropInvite(id: string): Promise<string | null> {
  const { error } = await api.from("group_invites").delete().eq("id", id);
  return error?.message ?? null;
}
export async function saveGroup(id: string, values: Partial<Pick<Group, "name" | "description" | "category" | "visibility" | "rules" | "photo_url" | "banner_url" | "welcome_channel" | "default_notify">>): Promise<string | null> {
  const { rules, ...settings } = values;
  if (Object.keys(settings).length > 0) {
    const { data, error } = await api.from("groups").update(settings).eq("id", id).select("id");
    if (error) return error.message;
    if (Array.isArray(data) && data.length === 0) return "réservé au propriétaire";
  }
  if (rules !== undefined) {
    const { error } = await call("set_group_rules", { p_group: id, p_rules: rules });
    if (error) return error.message;
  }
  return null;
}
export const inviteUrl = (code: string) => `${window.location.origin}/groups/rejoindre/${code}`;
export const joinPublicGroup = async (group: string) => (await call<string>("join_public_group", { p_group: group })).error;
export const requestGroup = (group: string, note: string) => call("request_group", { p_group: group, p_note: note });
export const answerGroupRequest = (group: string, user: string, accept: boolean) => call("answer_group_request", { p_group: group, p_user: user, p_accept: accept });
export const invitePreview = (code: string) => call<InvitePreview>("group_invite_preview", { p_code: code });
export const joinByCode = (code: string) => call<string>("join_group_by_code", { p_code: code });
export const inviteMember = (group: string, user: string) => call("invite_to_group", { p_group: group, p_user: user });
export const banMember = (group: string, user: string, reason: string) => call("ban_group_member", { p_group: group, p_user: user, p_reason: reason });
export const unbanMember = (group: string, user: string) => call("unban_group_member", { p_group: group, p_user: user });
export const fetchGroupStats = (group: string) => call<GroupStats>("group_stats", { p_group: group });

const SAID: Record<string, string> = {
  entree: "est entré", accepte: "a été accepté", refuse: "a été refusé", exclu: "a été retiré", banni: "a été exclu", debanni: "peut revenir", message_supprime: "a eu un message supprimé",
  parole: "peut de nouveau écrire", cede: "a reçu le salon",
};
const DID: Record<string, string> = { canal_cree: "a créé le canal", canal_change: "a changé le canal", canal_supprime: "a supprimé le canal", robot: "a ajouté le robot" };
/** Une ligne du journal, en une phrase. */
export function entryText(one: GroupEntry): string {
  const actor = one.actor?.prenom ?? "Quelqu'un";
  if (one.action === "reglages") return `${actor} a changé les réglages`;
  if (DID[one.action]) return `${actor} ${DID[one.action]} ${one.detail}`;
  const by = one.actor && one.actor.id !== one.target?.id && one.action !== "entree" ? ` par ${one.actor.prenom}` : "";
  const target = one.target?.prenom ?? "Un compte supprimé";
  if (one.action === "role") return one.actor && one.actor.id !== one.target?.id ? `${actor} a changé le rôle de ${target}` : `Le rôle de ${target} a changé`;
  if (one.action === "silence") return `${target} ne peut pas écrire pendant ${waitText(Number(one.detail) * 60)}${by}`;
  if (one.action === "surnom") return one.detail ? `${target} s'appelle « ${one.detail} » ici${by}` : `${target} a repris son nom${by}`;
  return `${target} ${SAID[one.action] ?? one.action}${by}`;
}
