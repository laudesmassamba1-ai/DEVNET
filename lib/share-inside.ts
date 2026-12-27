/** Envoyer un objet de DevNet à un ami, dans la conversation qu'ils ont déjà. */
import { api } from "@/lib/api/client";
import { convKey } from "@/lib/conversations";
import { messagePreview } from "@/lib/message-preview";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import type { UserLite } from "@/lib/types";

/** Les amis (suivi des deux côtés), les conversations récentes d'abord. */
export async function fetchFriends(me: string): Promise<UserLite[]> {
  const [mine, theirs, talks] = await Promise.all([
    api.from("follows").select("followee_id").eq("follower_id", me).limit(500),
    api.from("follows").select("follower_id").eq("followee_id", me).limit(500),
    api.from("conversations").select("participants, last_message_at").contains("participants", [me]).order("last_message_at", { ascending: false }).limit(60),
  ]);
  const back = new Set(((theirs.data as { follower_id: string }[] | null) ?? []).map((row) => row.follower_id));
  const ids = ((mine.data as { followee_id: string }[] | null) ?? []).map((row) => row.followee_id).filter((id) => back.has(id));
  if (ids.length === 0) return [];
  const { data } = await api.from("users").select(AUTHOR_COLUMNS).in("id", ids);
  const recent = ((talks.data as { participants: string[] }[] | null) ?? []).map((row) => row.participants.find((id) => id !== me));
  const rank = (user: UserLite) => (recent.indexOf(user.id) + 1 || 999);
  return ((data as UserLite[] | null) ?? []).sort((a, b) => rank(a) - rank(b) || a.prenom.localeCompare(b.prenom));
}

export async function sendInside(me: { id: string; prenom: string }, to: string, text: string): Promise<boolean> {
  const id = convKey(me.id, to);
  const { data } = await api.from("conversations").select("id").eq("id", id).maybeSingle();
  const at = new Date().toISOString();
  if (!data) {
    const { error } = await api.from("conversations").insert({ id, participants: [me.id, to].sort(), last_message: "", last_message_at: at });
    if (error) return false;
  }
  const { error } = await api.from("direct_messages").insert({ id: crypto.randomUUID(), conversation_id: id, author_id: me.id, author_name: me.prenom, text });
  if (error) return false;
  await api.from("conversations").update({ last_message: messagePreview({ text }), last_message_at: at }).eq("id", id);
  return true;
}
