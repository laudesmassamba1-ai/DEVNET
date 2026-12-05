import type { DirectMessage } from "./types";

export type MessageDeliveryStatus = "sending" | "queued" | "failed";
export type MessageRow = DirectMessage & { deliveryStatus?: MessageDeliveryStatus };

export function sortMessages(messages: MessageRow[]): MessageRow[] {
  return [...messages].sort((a, b) =>
    a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0,
  );
}

export function mergeMessage(messages: MessageRow[], message: DirectMessage): MessageRow[] {
  const found = messages.some((item) => item.id === message.id);
  const merged = found
    ? messages.map((item) => item.id === message.id ? message : item)
    : [...messages, message];
  return sortMessages(merged);
}

export function setMessageDeliveryStatus(
  messages: MessageRow[] | null,
  id: string,
  status: MessageDeliveryStatus,
): MessageRow[] | null {
  return messages?.map((message) =>
    message.id === id ? { ...message, deliveryStatus: status } : message,
  ) ?? null;
}


/**
 * Construit une copie transférée d'un message vers une autre conversation.
 * Le nouvel enregistrement appartient à l'expéditeur actuel, garde les
 * pièces jointes compatibles et ne conserve ni réponse ni story expirante.
 */
export function createForwardedMessage(
  source: DirectMessage,
  targetConversationId: string,
  author: { id: string; name: string },
  id: string,
  createdAt: string,
): MessageRow {
  return {
    ...source,
    id,
    conversation_id: targetConversationId,
    author_id: author.id,
    author_name: author.name,
    text: source.text.trim()
      ? `↪ Transféré\n${source.text}`
      : "↪ Média transféré",
    reply_to_id: null,
    story_id: null,
    edited_at: null,
    created_at: createdAt,
    deliveryStatus: "sending",
  };
}
