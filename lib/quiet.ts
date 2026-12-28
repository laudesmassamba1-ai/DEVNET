/** Conversations archivées, conversations et salons en sourdine (migration 127). */
import { api, usingDemoData } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import type { Standing } from "@/lib/inbox";

export type Quiet = { conversations: { id: string; archived_at: string | null; muted_until: string | null }[]; groups: { id: string; muted_until: string }[] };
const NONE: Quiet = { conversations: [], groups: [] };
let last: { at: number; quiet: Quiet } | null = null;

/** Lu souvent par la cloche : gardé trente secondes. */
export async function fetchQuiet(fresh = false): Promise<Quiet> {
  if (usingDemoData()) return NONE;
  if (!fresh && last && Date.now() - last.at < 30_000) return last.quiet;
  const { data } = await call<Quiet>("quiet_places");
  last = { at: Date.now(), quiet: data ?? last?.quiet ?? NONE };
  return last.quiet;
}

/** Loin dans le temps : « jusqu'à ce que je le remette ». */
export const FOREVER = "2100-01-01T00:00:00.000Z";
export const MUTES = [
  { label: "1 heure", hours: 1 },
  { label: "8 heures", hours: 8 },
  { label: "1 semaine", hours: 168 },
  { label: "Toujours", hours: 0 },
] as const;
export const muteEnd = (hours: number) => (hours ? new Date(Date.now() + hours * 3_600_000).toISOString() : FOREVER);
export const isMuted = (until: string | null | undefined) => Boolean(until && Date.parse(until) > Date.now());
export const isArchived = (archived: string | null | undefined, lastMessage: string | null | undefined) =>
  Boolean(archived && (!lastMessage || Date.parse(archived) >= Date.parse(lastMessage)));

export async function setConversation(me: string, id: string, values: Partial<Pick<Standing, "archived_at" | "muted_until" | "pinned_at" | "marked_unread" | "notify_level">>): Promise<string | null> {
  const { error } = await api.from("conversation_members").update(values).eq("conversation_id", id).eq("user_id", me);
  last = null;
  return error?.message ?? null;
}
export async function setGroupMute(group: string, until: string | null): Promise<string | null> {
  const { error } = await call("mute_group", { p_group: group, p_until: until });
  last = null;
  return error;
}
