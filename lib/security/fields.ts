import {
  hasEnvelopeKeyPair,
  isEnvelope,
  openEnvelope,
  sealEnvelope,
} from "./envelope";

/**
 * Champs sensibles chiffrés au repos.
 *
 * Le chiffrement se fait à la frontière serveur (passerelle REST, routes
 * d'écriture directes) et le déchiffrement au même endroit, avant que la
 * ligne ne reparte vers l'écran. Le client ne voit jamais d'enveloppe, et
 * la modération continue de lire le texte en clair avant l'écriture.
 *
 * Ce qui n'est **pas** dans cette liste est public ou déjà haché :
 * pseudos, posts, commentaires, adresses e-mail, mots de passe, jetons API.
 *
 * `push_subscriptions.endpoint` reste en clair : c'est la clé d'unicité et
 * de suppression d'un appareil. Les deux secrets qui permettent de chiffrer
 * un envoi pour cet appareil (`p256dh`, `auth`) sont, eux, protégés.
 */
const PROTECTED_FIELDS: Record<string, readonly string[]> = {
  direct_messages: ["text"],
  group_messages: ["text"],
  message_requests: ["text"],
  story_replies: ["body"],
  conversations: ["last_message"],
  reports: ["details"],
  push_subscriptions: ["p256dh", "auth"],
};

export function protectedFields(table: string): readonly string[] {
  return PROTECTED_FIELDS[table] ?? [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Chiffre une valeur isolée ; laisse passer le clair si aucune clé n'est configurée. */
export async function sealProtectedValue(value: string): Promise<string> {
  if (!value || !hasEnvelopeKeyPair() || isEnvelope(value)) return value;
  return sealEnvelope(value);
}

/** Déchiffre une valeur isolée ; les anciennes valeurs en clair restent lisibles. */
export async function openProtectedValue(value: string): Promise<string> {
  if (!value || !isEnvelope(value)) return value;
  const plain = await openEnvelope(value);
  // Une clé absente ou erronée ne doit pas renvoyer le chiffré à l'écran :
  // mieux vaut un champ vide qu'une fuite d'enveloppe ou un faux texte.
  return plain ?? "";
}

/** Chiffre les champs protégés d'une ligne, sans toucher aux autres. */
export async function sealProtectedRow(
  table: string,
  row: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const fields = protectedFields(table);
  if (fields.length === 0 || !isRecord(row)) return row;

  const sealed: Record<string, unknown> = { ...row };
  for (const field of fields) {
    const value = sealed[field];
    if (typeof value === "string") {
      sealed[field] = await sealProtectedValue(value);
    }
  }
  return sealed;
}

/** Déchiffre les champs protégés d'une ligne, sans toucher aux autres. */
export async function openProtectedRow(
  table: string,
  row: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const fields = protectedFields(table);
  if (fields.length === 0 || !isRecord(row)) return row;

  const opened: Record<string, unknown> = { ...row };
  for (const field of fields) {
    const value = opened[field];
    if (typeof value === "string") {
      opened[field] = await openProtectedValue(value);
    }
  }
  return opened;
}

export async function openProtectedRows(
  table: string,
  rows: Record<string, unknown>[],
): Promise<Record<string, unknown>[]> {
  if (protectedFields(table).length === 0) return rows;
  return Promise.all(rows.map((row) => openProtectedRow(table, row)));
}
