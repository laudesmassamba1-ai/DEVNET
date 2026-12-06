/**
 * Demandes d'ami.
 *
 * Le suivi est public et instantané ; écrire à quelqu'un demande un
 * accord mutuel. Une demande est donc une ligne `friend_requests`, et
 * l'acceptation pose les deux suivis. Le client peut faire les deux
 * écritures lui-même : la RLS l'autorise à créer son propre suivi et à
 * répondre à une demande qu'il a reçue.
 */
import { api } from "@/lib/api/client";
import { isFollowing } from "@/lib/social";
import type { UserLite } from "@/lib/types";

export type FriendshipState = "self" | "friends" | "outgoing" | "incoming" | "none";

export type Friendship = {
  state: FriendshipState;
  requestId?: string;
};

export type IncomingFriendRequest = {
  id: string;
  sender_id: string;
  recipient_id: string;
  created_at: string;
  sender: UserLite | null;
};

function duplicate(error: { message?: string } | null): boolean {
  return Boolean(error && /duplicate key|23505/i.test(error.message ?? ""));
}

/** L'état complet d'un lien, du point de vue de `me`. */
export async function fetchFriendship(me: string, other: string): Promise<Friendship> {
  if (!me || !other) return { state: "none" };
  if (me === other) return { state: "self" };

  const [iFollow, followsMe] = await Promise.all([
    isFollowing(me, other),
    isFollowing(other, me),
  ]);
  if (iFollow && followsMe) return { state: "friends" };

  const { data: outgoing } = await api
    .from("friend_requests")
    .select("id, sender_id, recipient_id")
    .eq("status", "pending")
    .eq("sender_id", me)
    .eq("recipient_id", other)
    .maybeSingle();
  if (outgoing) return { state: "outgoing", requestId: outgoing.id };

  const { data: incoming } = await api
    .from("friend_requests")
    .select("id, sender_id, recipient_id")
    .eq("status", "pending")
    .eq("sender_id", other)
    .eq("recipient_id", me)
    .maybeSingle();
  if (incoming) return { state: "incoming", requestId: incoming.id };

  return { state: "none" };
}

/**
 * Envoie une demande. On suit aussi la personne : c'est la moitié
 * publique du lien, et l'acceptation n'aura qu'à poser l'autre moitié.
 * Une demande déjà en attente n'est pas une erreur.
 */
export async function sendFriendRequest(
  me: string,
  other: string,
): Promise<{ friendship: Friendship; error: string | null }> {
  if (!me || !other || me === other) {
    return { friendship: { state: "none" }, error: "Demande impossible" };
  }

  /*
   * Si la personne me suit déjà, mon suivi inverse suffit : le lien
   * devient mutuel à l'instant. On n'écrit alors **aucune** demande :
   * la RLS n'autorise que les insertions « pending » (le destinataire
   * est seul à pouvoir répondre), et une demande déjà satisfaite
   * n'aurait rien à faire dans sa boîte.
   */
  const followsMe = await isFollowing(other, me);

  const follow = await api
    .from("follows")
    .insert({ follower_id: me, followee_id: other });
  if (follow.error && !duplicate(follow.error)) {
    return { friendship: { state: "none" }, error: follow.error.message };
  }

  if (followsMe) {
    return { friendship: await fetchFriendship(me, other), error: null };
  }

  const request = await api
    .from("friend_requests")
    .insert({ sender_id: me, recipient_id: other, status: "pending" })
    .select("id")
    .single();

  if (request.error && !duplicate(request.error)) {
    return { friendship: { state: "none" }, error: request.error.message };
  }

  const friendship = await fetchFriendship(me, other);
  return { friendship, error: null };
}

/** Retire une demande encore en attente, et le suivi qu'elle avait posé. */
export async function cancelFriendRequest(
  me: string,
  other: string,
): Promise<string | null> {
  const { error } = await api
    .from("friend_requests")
    .delete()
    .eq("sender_id", me)
    .eq("recipient_id", other)
    .eq("status", "pending");
  if (error) return error.message;

  await api.from("follows").delete().eq("follower_id", me).eq("followee_id", other);
  return null;
}

/** Accepte une demande reçue : le suivi inverse ouvre la messagerie. */
export async function acceptFriendRequest(
  me: string,
  other: string,
  requestId: string,
): Promise<string | null> {
  const follow = await api
    .from("follows")
    .insert({ follower_id: me, followee_id: other });
  if (follow.error && !duplicate(follow.error)) return follow.error.message;

  const { error } = await api
    .from("friend_requests")
    .update({ status: "accepted", responded_at: new Date().toISOString() })
    .eq("id", requestId)
    .eq("recipient_id", me);
  return error?.message ?? null;
}

export async function declineFriendRequest(
  me: string,
  requestId: string,
): Promise<string | null> {
  const { error } = await api
    .from("friend_requests")
    .update({ status: "declined", responded_at: new Date().toISOString() })
    .eq("id", requestId)
    .eq("recipient_id", me);
  return error?.message ?? null;
}

/** Les demandes reçues, avec l'identité de l'expéditeur pour la liste. */
export async function fetchIncomingFriendRequests(
  me: string,
): Promise<IncomingFriendRequest[]> {
  const { data } = await api
    .from("friend_requests")
    .select("id, sender_id, recipient_id, created_at, sender:users!friend_requests_sender_id_fkey(id, prenom, pseudo, avatar_color, avatar_url, verified, account_type)")
    .eq("recipient_id", me)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(30);

  return (data as IncomingFriendRequest[] | null) ?? [];
}
