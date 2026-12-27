/**
 * Monter sur scène : la demande, l'invitation, l'accord (migration 122).
 *
 * Personne ne passe à l'antenne sans que les deux aient dit oui. La base tient
 * la règle ; ce module ne fait que l'écrire et la relire. Le flux de l'invité,
 * lui, passe par `lib/live-stream.ts`.
 */
import { api } from "@/lib/api/client";
import { VIEWER_FRESH_MS } from "@/lib/lives";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import type { LiveGuest, LiveGuestWithUser, UserLite } from "@/lib/types";

/** Au-delà, les visages deviennent trop petits sur un téléphone. */
export const MAX_GUESTS = 3;

export async function fetchGuests(liveId: string): Promise<LiveGuestWithUser[] | null> {
  const { data, error } = await api
    .from("live_guests")
    .select(`*, user:users(${AUTHOR_COLUMNS})`)
    .eq("live_id", liveId)
    .order("created_at", { ascending: true });
  return error ? null : ((data as LiveGuestWithUser[] | null) ?? []);
}

/** Les personnes dans la salle, pour les inviter. */
export async function fetchAudience(liveId: string, hostId: string): Promise<UserLite[]> {
  const { data } = await api
    .from("live_viewers")
    .select(`user_id, user:users(${AUTHOR_COLUMNS})`)
    .eq("live_id", liveId)
    .gt("seen_at", new Date(Date.now() - VIEWER_FRESH_MS).toISOString())
    .limit(60);
  const rows = (data as { user_id: string; user: UserLite | null }[] | null) ?? [];
  return rows.flatMap((row) => (row.user && row.user_id !== hostId ? [row.user] : []));
}

async function put(row: Pick<LiveGuest, "live_id" | "user_id" | "state"> & Partial<LiveGuest>): Promise<string | null> {
  const { error } = await api.from("live_guests").insert(row);
  return error?.message ?? null;
}

/** Le spectateur demande la parole. */
export const askStage = (liveId: string, me: string, camera: boolean) =>
  put({ live_id: liveId, user_id: me, state: "demande", cam_on: camera });

/** L'hôte propose à quelqu'un. */
export const inviteGuest = (liveId: string, userId: string) => put({ live_id: liveId, user_id: userId, state: "invite" });

export async function changeGuest(
  liveId: string,
  userId: string,
  change: Partial<Pick<LiveGuest, "state" | "mic_on" | "cam_on" | "hushed">>,
): Promise<string | null> {
  const { error } = await api.from("live_guests").update(change).eq("live_id", liveId).eq("user_id", userId);
  return error?.message ?? null;
}

/** Refuser, annuler, descendre ou faire descendre : la place se libère. */
export async function dropGuest(liveId: string, userId: string): Promise<void> {
  await api.from("live_guests").delete().eq("live_id", liveId).eq("user_id", userId);
}
