import { attachmentColumns, type MessageAttachment } from "./message-media";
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
    // Un message transféré avant cette version portait la mention dans son texte.
    text: source.text.replace(/^↪ (?:Transféré\n|Média transféré$)/, ""),
    forwarded: true,
    mentions: [],
    expires_at: null,
    reply_to_id: null,
    story_id: null,
    edited_at: null,
    created_at: createdAt,
    deliveryStatus: "sending",
  };
}

/** Les colonnes qu'un membre envoie ; le reste est posé par la base. */
export function insertColumns(message: DirectMessage): Record<string, unknown> {
  return {
    id: message.id,
    conversation_id: message.conversation_id,
    author_id: message.author_id,
    author_name: message.author_name,
    text: message.text,
    is_code: message.is_code ?? false,
    gif_url: message.gif_url ?? "",
    gif_alt: message.gif_alt ?? "",
    sticker_id: message.sticker_id ?? null,
    media_url: message.media_url ?? "",
    media_type: message.media_type ?? "",
    media_waveform: message.media_waveform ?? "",
    media_duration_ms: message.media_duration_ms ?? 0,
    media_name: message.media_name ?? "",
    media_size: message.media_size ?? 0,
    reply_to_id: message.reply_to_id ?? null,
    forwarded: message.forwarded ?? false,
    mentions: message.mentions ?? [],
    poll: message.poll ?? "",
  };
}

/** Un message neuf, affiché avant d'être arrivé. */
export function draftMessage(
  conversation: string,
  author: { id: string; prenom: string },
  text: string,
  attachment?: MessageAttachment,
  more: Partial<DirectMessage> = {},
): MessageRow {
  return {
    id: crypto.randomUUID(), conversation_id: conversation, author_id: author.id, author_name: author.prenom, text,
    ...attachmentColumns(attachment), created_at: new Date().toISOString(), ...more, deliveryStatus: "sending",
  };
}
