import { fold } from "@/lib/fold";
import type { Conversation, UserLite } from "@/lib/types";

export type Person = UserLite & { xp?: number };

export type Peer = {
  conv: Conversation;
  /** L'autre personne, à deux. `null` dans un groupe. */
  other: Person | null;
  /** Toutes les personnes connues de la conversation, sauf soi. */
  people: Person[];
};

/** Clé de conversation stable entre deux participants, triée. */
export function convKey(a: string, b: string): string {
  return [a, b].sort().join("|");
}

export const isGroup = (conv: Pick<Conversation, "kind">): boolean => conv.kind === "groupe";

/** Le nom à afficher : celui du groupe, ou de l'autre personne. */
export function titleOf(peer: Peer): string {
  if (isGroup(peer.conv)) return peer.conv.title?.trim() || "Groupe";
  return peer.other?.prenom ?? "Compte supprimé";
}

export const isAdminOf = (conv: Conversation, me: string | null | undefined): boolean =>
  Boolean(me && isGroup(conv) && conv.admins?.includes(me));

/** Qui peut quoi : à deux, tout le monde ; en groupe, selon les réglages. */
export const mayWriteIn = (conv: Conversation, me: string): boolean =>
  conv.participants.includes(me) && (!isGroup(conv) || !conv.only_admins_write || isAdminOf(conv, me));
export const mayEditIn = (conv: Conversation, me: string): boolean =>
  conv.participants.includes(me) && (!isGroup(conv) || !conv.only_admins_edit || isAdminOf(conv, me));
export const mayAddTo = (conv: Conversation, me: string): boolean =>
  isGroup(conv) && conv.participants.includes(me) && (!conv.only_admins_add || isAdminOf(conv, me));

const plain = (value: string | null | undefined): string => fold(value ?? "");

/**
 * Filtre d'affichage de la liste : nom, pseudo, membres et dernier message.
 * `null` (chargement) reste `null`.
 */
export function filterConversations(convs: Peer[] | null, search: string): Peer[] | null {
  if (convs === null) return null;
  const needle = plain(search.trim());
  if (!needle) return convs;
  return convs.filter((peer) =>
    [titleOf(peer), peer.conv.last_message, ...peer.people.flatMap((one) => [one.prenom, one.pseudo])]
      .some((value) => plain(value).includes(needle)));
}

/** Filtre les messages d'une conversation par texte recherché. */
export function filterMessagesByText<T extends { text: string }>(messages: T[] | null, search: string): T[] | null {
  if (messages === null) return null;
  const needle = plain(search.trim());
  if (!needle) return messages;
  return messages.filter((m) => plain(m.text).includes(needle));
}
