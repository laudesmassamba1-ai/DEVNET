/** Un salon côté écran : canaux, catégories, fils, lecture, emojis (migration 147). */
import { api } from "@/lib/api/client";
import { call, plainError } from "@/lib/api/call";
import type { HouseEmoji } from "@/components/messages/EmojiSheet";
import { orderChannels, slugify, uniqueSlug, type ChannelLite } from "@/lib/groups/channels";
import type { FxIconName } from "@/components/flamme/FxIcon";
import type { NotifyLevel } from "@/lib/inbox";
import type { MessageDeliveryStatus } from "@/lib/message-delivery";
import { mentionsIn } from "@/lib/message-thread";
import type { Group, GroupMessage, GroupRole } from "@/lib/types";

export type ChannelKind = "texte" | "annonces" | "vocal" | "forum";
export type SalonChannel = ChannelLite & { kind: ChannelKind; category_id: string | null; allowed_roles: string[]; last_at: string | null; slow_s: number };
export type Category = { id: string; name: string; position: number };
export type SalonThread = {
  id: string; group_id: string; channel_id: string; title: string; created_by: string | null; created_at: string; last_at: string;
  replies: number; closed: boolean; pinned: boolean;
};
export type RoomRow = GroupMessage & { deliveryStatus?: MessageDeliveryStatus };
/** Où j'en suis dans un canal. `notify_level` vide : le réglage du salon. */
export type ChannelState = { read_at: string | null; notify_level: "" | NotifyLevel; muted_until: string | null; unread: number; mentions: number; voices: string[] };
export type Board = Record<string, ChannelState>;
export type MyGroup = { id: string; role: GroupRole; muted_until: string | null; notify_level: "" | NotifyLevel; last_at: string | null; unread: boolean; mentions: number };

export const KINDS: { id: ChannelKind; label: string; say: string; icon: FxIconName }[] = [
  { id: "texte", label: "Texte", say: "Tout le monde y écrit.", icon: "hash" },
  { id: "annonces", label: "Annonces", say: "Tout le monde lit. L'équipe et les rôles autorisés écrivent.", icon: "live" },
  { id: "forum", label: "Forum", say: "Un sujet par question, chacun avec ses réponses.", icon: "layers" },
  { id: "vocal", label: "Vocal", say: "On entre et on parle, sans faire sonner personne.", icon: "vol" },
];
export const kindIcon = (channel: Pick<SalonChannel, "kind" | "is_private">): FxIconName =>
  channel.is_private && channel.kind === "texte" ? "lock" : KINDS.find((one) => one.id === channel.kind)?.icon ?? "hash";
export const nameOfChannel = (channel: Pick<ChannelLite, "name" | "slug">): string => channel.name || channel.slug;

const COLUMNS = "id, slug, name, topic, position, is_private, slow_s, kind, category_id, allowed_roles, last_at";
export async function fetchChannels(group: string): Promise<{ channels: SalonChannel[]; categories: Category[] } | null> {
  const [rows, blocks] = await Promise.all([
    api.from("channels").select(COLUMNS).eq("group_id", group).order("position", { ascending: true }),
    api.from("channel_categories").select("id, name, position").eq("group_id", group).order("position", { ascending: true }),
  ]);
  if (rows.error) return null;
  const channels = ((rows.data as Partial<SalonChannel>[] | null) ?? []).map((one) => ({
    ...one, kind: one.kind ?? "texte", category_id: one.category_id ?? null, allowed_roles: one.allowed_roles ?? [], last_at: one.last_at ?? null, slow_s: one.slow_s ?? 0,
  }) as SalonChannel);
  return { channels: orderChannels(channels) as SalonChannel[], categories: (blocks.data as Category[] | null) ?? [] };
}

/** Les canaux sans catégorie d'abord, puis chaque catégorie dans son ordre. */
export function shelves(channels: SalonChannel[], categories: Category[]): { category: Category | null; channels: SalonChannel[] }[] {
  const known = new Set(categories.map((one) => one.id));
  const loose = channels.filter((one) => !one.category_id || !known.has(one.category_id));
  const sorted = [...categories].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  return [...(loose.length > 0 ? [{ category: null, channels: loose }] : []), ...sorted.map((category) => ({ category, channels: channels.filter((one) => one.category_id === category.id) }))];
}
/** Le canal qui s'ouvre en arrivant : le premier où l'on lit du texte. */
export const landing = (channels: SalonChannel[], categories: Category[]): SalonChannel | null => {
  const all = shelves(channels, categories).flatMap((one) => one.channels);
  return all.find((one) => one.kind === "texte" && !one.is_private) ?? all.find((one) => one.kind !== "vocal") ?? all[0] ?? null;
};

/* ── Lire ── */
export async function fetchBoard(group: string): Promise<Board> {
  const { data } = await call<(ChannelState & { id: string })[]>("group_board", { p_group: group });
  return Object.fromEntries((data ?? []).map(({ id, ...state }) => [id, state]));
}
export async function fetchMyGroupsSnapshot(): Promise<{ rows: MyGroup[]; error: string | null }> {
  const { data, error } = await call<MyGroup[]>("my_groups");
  return { rows: data ?? [], error };
}
export async function fetchMyGroups(): Promise<MyGroup[]> {
  return (await fetchMyGroupsSnapshot()).rows;
}

/** Entrée publique idempotente : la base vérifie l'accès et confirme l'adhésion. */
export async function joinPublicGroup(group: string): Promise<{ error: string | null }> {
  const { data, error } = await call<boolean>("join_public_group", { p_group: group });
  if (error) return { error: plainError(error, "Tu n'as pas pu entrer dans ce salon, réessaie") };
  return { error: data ? null : "Tu n'as pas pu entrer dans ce salon, réessaie" };
}
export const readChannel = (channel: string) => call("read_channel", { p_channel: channel });
export const unreadChannel = (channel: string, message: string) => call("unread_channel", { p_channel: channel, p_message: message });
export const readGroup = (group: string) => call("read_group", { p_group: group });
export async function fetchChannelReads(channel: string): Promise<Record<string, string | null>> {
  const { data } = await call<{ user_id: string; at: string | null }[]>("channel_reads", { p_channel: channel });
  return Object.fromEntries((data ?? []).map((one) => [one.user_id, one.at]));
}
export async function setGroupNotify(group: string, level: "" | NotifyLevel, until: string | null): Promise<string | null> {
  const { error } = await call("set_group_notify", { p_group: group, p_level: level, p_until: until });
  return error && plainError(error, "Ton réglage n'a pas été enregistré");
}
export async function setChannelNotify(channel: string, level: "" | NotifyLevel, until: string | null): Promise<string | null> {
  const { error } = await call("set_channel_notify", { p_channel: channel, p_level: level, p_until: until });
  return error && plainError(error, "Ton réglage n'a pas été enregistré");
}

/* ── Les fils ── */
export async function fetchThreads(channel: string): Promise<SalonThread[]> {
  const { data } = await api.from("group_threads").select("*").eq("channel_id", channel).order("last_at", { ascending: false }).limit(200);
  return (data as SalonThread[] | null) ?? [];
}
export async function openThread(group: string, channel: string, message: string, me: string, title: string): Promise<{ thread?: SalonThread; error?: string }> {
  const { data, error } = await api.from("group_threads").insert({ id: message, group_id: group, channel_id: channel, created_by: me, title }).select("*").single();
  if (!error && data) return { thread: data as SalonThread };
  // Quelqu'un l'a ouvert juste avant : on entre dans le sien.
  const { data: there } = await api.from("group_threads").select("*").eq("id", message).maybeSingle();
  return there ? { thread: there as SalonThread } : { error: plainError(error?.message, "Le fil ne s'est pas ouvert, réessaie") };
}
export async function changeThread(id: string, values: Partial<Pick<SalonThread, "title" | "closed" | "pinned">>): Promise<string | null> {
  const { data, error } = await api.from("group_threads").update(values).eq("id", id).select("id");
  if (error) return plainError(error.message, "Ça n'a pas marché, réessaie");
  return Array.isArray(data) && data.length === 0 ? "Tu ne peux pas changer ce fil" : null;
}

/* ── Tenir les canaux ── */
export type ChannelDraft = { name: string; topic: string; kind: ChannelKind; category_id: string | null; slow_s: number };
export async function addChannel(group: string, me: string, draft: ChannelDraft, all: SalonChannel[]): Promise<{ channel?: SalonChannel; error?: string }> {
  const { data, error } = await api.from("channels").insert({
    group_id: group, slug: uniqueSlug(draft.name, all.map((one) => one.slug)), name: draft.name.trim(), topic: draft.topic.trim(), kind: draft.kind,
    category_id: draft.category_id, slow_s: draft.slow_s, position: Math.max(0, ...all.map((one) => one.position)) + 1, created_by: me,
  }).select(COLUMNS).single();
  if (error || !data) return { error: plainError(error?.message, "Le canal n'a pas été créé, réessaie") };
  return { channel: { ...(data as SalonChannel), allowed_roles: [] } };
}
export async function changeChannel(id: string, values: Partial<ChannelDraft>): Promise<string | null> {
  const { data, error } = await api.from("channels").update(values).eq("id", id).select("id");
  if (error) return plainError(error.message, "Canal non modifié, réessaie");
  return Array.isArray(data) && data.length === 0 ? "Canal non modifié, réessaie" : null;
}
export async function dropChannel(id: string): Promise<string | null> {
  const { error } = await api.from("channels").delete().eq("id", id);
  return error ? plainError(error.message, "Canal non supprimé, réessaie") : null;
}
export async function fetchChannelPeople(channel: string): Promise<string[]> {
  const { data } = await api.from("channel_access").select("user_id").eq("channel_id", channel);
  return ((data as { user_id: string }[] | null) ?? []).map((one) => one.user_id);
}
export async function saveChannelAccess(channel: string, closed: boolean, roles: string[], people: string[]): Promise<string | null> {
  const { error } = await call("save_channel_access", { p_channel: channel, p_private: closed, p_roles: roles, p_people: people });
  return error && plainError(error, "L'accès n'a pas changé, réessaie");
}
export async function addCategory(group: string, name: string, position: number): Promise<string | null> {
  const { error } = await api.from("channel_categories").insert({ group_id: group, name: name.trim(), position });
  return error ? plainError(error.message, "Catégorie non créée, réessaie") : null;
}
export async function renameCategory(id: string, name: string): Promise<string | null> {
  const { error } = await api.from("channel_categories").update({ name: name.trim() }).eq("id", id);
  return error ? plainError(error.message, "Catégorie non modifiée, réessaie") : null;
}
export async function dropCategory(id: string): Promise<string | null> {
  const { error } = await api.from("channel_categories").delete().eq("id", id);
  return error ? plainError(error.message, "Catégorie non supprimée, réessaie") : null;
}
/** Range tout le salon d'un coup, dans l'ordre donné. */
export async function arrangeChannels(group: string, rows: { category: Category | null; channels: SalonChannel[] }[]): Promise<string | null> {
  let at = 0;
  const order = {
    categories: rows.flatMap((one, position) => (one.category ? [{ id: one.category.id, position }] : [])),
    channels: rows.flatMap((one) => one.channels.map((channel) => ({ id: channel.id, position: at++, category_id: one.category?.id ?? null }))),
  };
  const { error } = await call("arrange_channels", { p_group: group, p_order: order });
  return error && plainError(error, "L'ordre n'a pas été gardé, réessaie");
}

/* ── Emojis et robots ── */
export async function fetchEmojis(group: string): Promise<HouseEmoji[]> {
  const { data } = await api.from("group_emojis").select("id, name, url").eq("group_id", group).order("name", { ascending: true });
  return (data as HouseEmoji[] | null) ?? [];
}
export const emojiName = (value: string): string => slugify(value).replace(/-/g, "_").slice(0, 24);
export async function addEmoji(group: string, me: string, name: string, url: string): Promise<string | null> {
  const { error } = await api.from("group_emojis").insert({ group_id: group, name, url, created_by: me });
  if (error?.code === "23505") return "Ce nom est déjà pris";
  return error ? plainError(error.message, "Emoji non ajouté, réessaie") : null;
}
export async function dropEmoji(id: string): Promise<string | null> {
  const { error } = await api.from("group_emojis").delete().eq("id", id);
  return error ? plainError(error.message, "Emoji non supprimé, réessaie") : null;
}
export type Robot = { id: string; channel_id: string; name: string; created_at: string; last_used_at: string | null };
export async function fetchRobots(group: string): Promise<Robot[]> {
  const { data } = await api.from("group_webhooks").select("id, channel_id, name, created_at, last_used_at").eq("group_id", group).order("created_at", { ascending: true });
  return (data as Robot[] | null) ?? [];
}
export async function addRobot(channel: string, name: string): Promise<{ address?: string; error?: string }> {
  const { data, error } = await call<{ id: string; token: string }>("create_channel_webhook", { p_channel: channel, p_name: name });
  return data ? { address: `${window.location.origin}/api/salons/robot/${data.id}/${data.token}` } : { error: plainError(error, "Robot non créé, réessaie") };
}
export async function dropRobot(id: string): Promise<string | null> {
  const { error } = await api.from("group_webhooks").delete().eq("id", id);
  return error ? plainError(error.message, "Robot non supprimé, réessaie") : null;
}

/* ── Créer ── */
export const MODELS = [
  { id: "simple", label: "Vide", say: "Un canal général, tu ajoutes le reste." },
  { id: "classe", label: "Classe", say: "Annonces, entraide, ressources et une salle d'étude." },
  { id: "projet", label: "Projet", say: "Décisions, code, bugs et un point du jour." },
  { id: "communaute", label: "Communauté", say: "Présentations, entraide, projets et un comptoir vocal." },
] as const;
export type Model = (typeof MODELS)[number]["id"];
export const GROUP_CATEGORIES = ["Groupe", "Algorithmique", "Web", "Data & IA", "Cybersécurité", "Mobile", "Carrière"];
export async function createSalon(values: { name: string; about: string; category: string; access: string; model: Model; photo: string }): Promise<{ id?: string; error?: string }> {
  const { data, error } = await call<string>("create_group", { p_name: values.name, p_about: values.about, p_category: values.category, p_visibility: values.access, p_model: values.model, p_photo: values.photo });
  return data ? { id: data } : { error: plainError(error, "Le salon n'a pas été créé, réessaie") };
}

export const salonAddress = (group: string, channel?: string, thread?: string | null, message?: string | null): string => {
  const query = new URLSearchParams();
  if (channel) query.set("c", channel);
  if (thread) query.set("fil", thread);
  if (message) query.set("m", message);
  const tail = query.toString();
  return `/groups/${group}${tail ? `?${tail}` : ""}`;
};
export const faceOf = (group: Pick<Group, "photo_url">): string | undefined => group.photo_url || undefined;

/* ── Écrire ── */
/** Les colonnes qu'un membre envoie ; le nom et la date sont posés par la base. */
export function salonColumns(row: RoomRow): Record<string, unknown> {
  return {
    id: row.id, group_id: row.group_id, channel_id: row.channel_id, thread_id: row.thread_id ?? null, author_id: row.author_id, author_name: row.author_name, author_color: row.author_color,
    text: row.text, is_code: row.is_code ?? false, gif_url: row.gif_url ?? "", gif_alt: row.gif_alt ?? "", sticker_id: row.sticker_id ?? null,
    media_url: row.media_url ?? "", media_type: row.media_type ?? "", media_waveform: row.media_waveform ?? "", media_duration_ms: row.media_duration_ms ?? 0,
    media_name: row.media_name ?? "", media_size: row.media_size ?? 0, reply_to_id: row.reply_to_id ?? null, forwarded: row.forwarded ?? false, mentions: row.mentions ?? [], poll: row.poll ?? "",
  };
}
/** Qui un texte cite : des personnes, un rôle entier, ou tout le monde. */
export function citedIn(text: string, members: { user_id: string; role_id?: string | null; user: { pseudo: string } | null }[], roles: { id: string; name: string }[]): string[] {
  const people = members.flatMap((one) => (one.user ? [{ id: one.user_id, pseudo: one.user.pseudo }] : []));
  const words = new Set([...text.matchAll(/(?<![\w@])@([a-zA-Z0-9_]{2,30})/g)].map((one) => one[1].toLowerCase()));
  const called = roles.filter((one) => words.has(roleTag(one.name))).map((one) => one.id);
  return [...new Set([...mentionsIn(text, people), ...members.filter((one) => one.role_id && called.includes(one.role_id)).map((one) => one.user_id)])];
}
/** « Relecteurs du soir » se cite `@relecteurs_du_soir`. */
export const roleTag = (name: string): string => slugify(name).replace(/-/g, "_");

/* ── Les gens ── */
export async function setNickname(group: string, user: string, name: string): Promise<string | null> {
  const { error } = await call("set_group_nickname", { p_group: group, p_user: user, p_name: name });
  return error && plainError(error, "Surnom non gardé, réessaie");
}
/** Zéro minute rend la parole. */
export async function silence(group: string, user: string, minutes: number): Promise<string | null> {
  const { error } = await call("silence_group_member", { p_group: group, p_user: user, p_minutes: minutes });
  return error && plainError(error, "Ça n'a pas marché, réessaie");
}
export async function giveSalon(group: string, user: string): Promise<string | null> {
  const { error } = await call("give_group", { p_group: group, p_user: user });
  return error && plainError(error, "Le salon n'a pas changé de main, réessaie");
}
export async function fetchRows(ids: string[]): Promise<GroupMessage[]> {
  if (ids.length === 0) return [];
  const { data } = await api.from("group_messages").select("*").in("id", ids);
  return (data as GroupMessage[] | null) ?? [];
}

/* ── Ce que l'écran retient, sur cet appareil ── */
const FOLDED = "devnet:salon-plis:";
export function readFolded(group: string): string[] {
  try { return JSON.parse(localStorage.getItem(FOLDED + group) ?? "[]") as string[]; } catch { return []; }
}
export function writeFolded(group: string, ids: string[]): void {
  try { localStorage.setItem(FOLDED + group, JSON.stringify(ids)); } catch { /* stockage plein ou refusé : rien à retenir */ }
}
