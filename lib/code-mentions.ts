/**
 * Les mentions de code, côté données.
 *
 * Une mention de code est un **fait** : « telle personne a été appelée
 * sur cette ligne, avec ce message ». L’écran écrit la ligne dans
 * `code_mentions` ; le déclencheur `notify_code_mention` (migration 084)
 * fabrique la notification. Le client n’écrit jamais directement dans
 * `notifications`.
 *
 * Le mode démonstration suit le même chemin : `replayNotifications`
 * rejoue le déclencheur sur les lignes de `code_mentions`, comme il le
 * fait pour les likes et les commentaires.
 */

import { api } from "@/lib/api/client";

export interface SendCodeMentionInput {
  projectId: string;
  path: string;
  line: number;
  message: string;
  authorId: string;
  recipientId: string;
}

/** Longueur maximale d’un message de mention — la borne de la migration. */
export const CODE_MENTION_MAX = 1000;

/**
 * Envoie une mention de code.
 *
 * Les refus sont rendus avant la requête : un message vide ou une
 * auto-mention ne doit pas laisser une ligne que le déclencheur ignorerait
 * ensuite, avec un écran qui croit avoir réussi.
 */
export async function sendCodeMention(
  input: SendCodeMentionInput,
): Promise<{ error: string | null }> {
  const path = input.path.trim();
  const message = input.message.trim();

  if (!path) return { error: "Aucun fichier ouvert." };
  if (!Number.isInteger(input.line) || input.line < 1) {
    return { error: "Ligne invalide." };
  }
  if (!message) return { error: "Écris un message pour accompagner la mention." };
  if (message.length > CODE_MENTION_MAX) {
    return { error: `Message limité à ${CODE_MENTION_MAX} caractères.` };
  }
  if (!input.recipientId) return { error: "Choisis la personne à mentionner." };
  if (input.recipientId === input.authorId) {
    return { error: "Tu ne peux pas te mentionner toi-même." };
  }

  const { error } = await api.from("code_mentions").insert({
    project_id: input.projectId,
    path,
    line: input.line,
    message,
    author_id: input.authorId,
    recipient_id: input.recipientId,
  });

  return { error: error?.message ?? null };
}
