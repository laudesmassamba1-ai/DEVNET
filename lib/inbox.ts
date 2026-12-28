/** La liste des conversations, et le rangement que chacun en fait. */
import { api } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import type { Peer, Person } from "@/lib/conversations";
import { isArchived } from "@/lib/quiet";
import type { Conversation } from "@/lib/types";

export type NotifyLevel = "tout" | "mentions" | "rien";
export type Standing = {
  id: string;
  archived_at: string | null;
  muted_until: string | null;
  pinned_at: string | null;
  marked_unread: boolean;
  notify_level: NotifyLevel;
  /** Effacée de la liste jusqu'au prochain message. */
  hidden: boolean;
  unread: number;
  mentions: number;
  read_at: string | null;
};
export type Inbox = { peers: Peer[]; standing: Record<string, Standing> };

const PERSON = "id, prenom, pseudo, avatar_color, avatar_url, account_type, verified, dm_media";
const PART = 150;

export async function fetchPeople(ids: string[]): Promise<Map<string, Person>> {
  const unique = [...new Set(ids)];
  const parts = Array.from({ length: Math.ceil(unique.length / PART) }, (_, i) => unique.slice(i * PART, (i + 1) * PART));
  const pages = await Promise.all(parts.map((part) => api.from("users").select(PERSON).in("id", part)));
  return new Map(pages.flatMap((page) => ((page.data as Person[] | null) ?? []).map((one) => [one.id, one] as const)));
}

export function toPeer(conv: Conversation, me: string, known: ReadonlyMap<string, Person>): Peer {
  const people = conv.participants.filter((id) => id !== me).flatMap((id) => known.get(id) ?? []);
  return { conv, people, other: conv.kind === "groupe" ? null : people[0] ?? null };
}

export async function fetchInbox(me: string): Promise<Inbox> {
  const [rows, places] = await Promise.all([
    api.from("conversations").select("*").contains("participants", [me]).order("last_message_at", { ascending: false }).limit(300),
    call<Standing[]>("private_inbox"),
  ]);
  if (rows.error) throw new Error(rows.error.message);
  const convs = (rows.data as Conversation[] | null) ?? [];
  const known = await fetchPeople(convs.flatMap((one) => one.participants));
  return {
    peers: convs.map((conv) => toPeer(conv, me, known)),
    standing: Object.fromEntries((places.data ?? []).map((one) => [one.id, one])),
  };
}

export type InboxTab = "all" | "unread" | "groups" | "favorites" | "archived";
export const isUnread = (one: Standing | undefined): boolean => Boolean(one && (one.unread > 0 || one.marked_unread));

/** Les conversations d'un onglet : épinglées d'abord, puis la plus récente. */
export function arrange(peers: Peer[], standing: Record<string, Standing>, tab: InboxTab, searching: boolean): Peer[] {
  return peers
    .filter(({ conv }) => {
      const mine = standing[conv.id];
      if (mine?.hidden) return false;
      const archived = isArchived(mine?.archived_at, conv.last_message_at);
      if (tab === "archived") return archived;
      // Chercher fouille aussi les archives.
      if (archived && !searching) return false;
      if (tab === "unread") return isUnread(mine);
      if (tab === "groups") return conv.kind === "groupe";
      if (tab === "favorites") return Boolean(mine?.pinned_at);
      return true;
    })
    .sort((a, b) => Number(Boolean(standing[b.conv.id]?.pinned_at)) - Number(Boolean(standing[a.conv.id]?.pinned_at))
      || (a.conv.last_message_at < b.conv.last_message_at ? 1 : a.conv.last_message_at > b.conv.last_message_at ? -1 : 0));
}
