import { api } from "@/lib/api/client";

/** Épingles du salon — visibles par chaque membre du groupe. */
export async function fetchSharedGroupPinnedIds(
  groupId: string,
  channelId: string,
): Promise<Set<string>> {
  if (!groupId || !channelId) return new Set();
  const { data, error } = await api
    .from("group_message_pins")
    .select("message_id")
    .eq("group_id", groupId)
    .eq("channel_id", channelId);
  if (error) return new Set();
  return new Set(((data as { message_id: string }[] | null) ?? []).map((row) => row.message_id));
}

/** Pose ou retire une épingle commune ; la RLS n'autorise que owner/moderator. */
export async function toggleSharedGroupPin(
  groupId: string,
  channelId: string,
  messageId: string,
  actorId: string,
): Promise<{ pinned: boolean; error: string | null }> {
  if (!groupId || !channelId || !messageId || !actorId) {
    return { pinned: false, error: "Message ou canal introuvable" };
  }
  const { data: existing, error: readError } = await api
    .from("group_message_pins")
    .select("message_id")
    .eq("group_id", groupId)
    .eq("message_id", messageId)
    .maybeSingle();
  if (readError) return { pinned: false, error: readError.message };

  if (existing) {
    const { error } = await api
      .from("group_message_pins")
      .delete()
      .eq("group_id", groupId)
      .eq("message_id", messageId);
    return error ? { pinned: true, error: error.message } : { pinned: false, error: null };
  }

  const { error } = await api.from("group_message_pins").insert({
    group_id: groupId,
    channel_id: channelId,
    message_id: messageId,
    pinned_by: actorId,
    created_at: new Date().toISOString(),
  });
  if (error && /duplicate key|23505/i.test(error.message)) {
    return { pinned: true, error: null };
  }
  return error ? { pinned: false, error: error.message } : { pinned: true, error: null };
}
