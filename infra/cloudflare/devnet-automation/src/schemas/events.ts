/**
 * Schéma des événements — la table de correspondance de l'AUDIT.md.
 *
 * Le format suit la convention du dépôt (`shared/plugin-sdk`) : enveloppe
 * versionnée, clé `type@version`. `data` ne porte que des identifiants :
 * jamais de contenu privé, jamais de donnée personnelle brute.
 */

export interface AutomationEvent {
  id: string;
  type: string;
  version: number;
  occurredAt: string;
  actor: string | null;
  subject: Record<string, string>;
  data: Record<string, unknown>;
  correlationId: string | null;
}

/** Versions courantes — mirroir de `shared/plugin-sdk/catalog.ts`. */
export const EVENT_VERSIONS: Record<string, number> = {
  "user.registered": 1,
  "user.profile_completed": 1,
  "user.profile_updated": 1,
  "user.deletion_requested": 1,
  "user.deletion_completed": 1,
  "post.created": 1,
  "post.edited": 1,
  "post.deleted": 1,
  "comment.created": 1,
  "comment.deleted": 1,
  "follow.created": 1,
  "follow.removed": 1,
  "mention.created": 1,
  "reaction.summary_ready": 1,
  "status.created": 1,
  "status.expired": 1,
  "media.uploaded": 1,
  "media.ready": 1,
  "media.failed": 1,
  "poll.created": 1,
  "poll.closed": 1,
  "message.offline_notification_requested": 1,
  "report.created": 1,
  "moderation.decision_recorded": 1,
  "security.suspicious_activity": 1,
  "digest.requested": 1,
  "maintenance.requested": 1,
};

/** Limite de taille d'un corps d'événement : 64 Ko, au-delà c'est un refus. */
export const MAX_EVENT_BYTES = 64 * 1024;

export type ParseResult =
  | { ok: true; event: AutomationEvent }
  | { ok: false; reason: string };

export function parseEvent(raw: unknown): ParseResult {
  if (typeof raw !== "object" || raw === null) return { ok: false, reason: "corps invalide" };
  const candidate = raw as Record<string, unknown>;

  const id = candidate.id;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
    return { ok: false, reason: "identifiant invalide" };
  }

  const type = candidate.type;
  const version = candidate.version;
  if (typeof type !== "string" || !(type in EVENT_VERSIONS)) {
    return { ok: false, reason: "type inconnu" };
  }
  if (typeof version !== "number" || EVENT_VERSIONS[type] !== version) {
    return { ok: false, reason: "version inconnue" };
  }

  const occurredAt = candidate.occurredAt;
  if (typeof occurredAt !== "string" || Number.isNaN(Date.parse(occurredAt))) {
    return { ok: false, reason: "date invalide" };
  }

  const actor = candidate.actor;
  if (actor !== null && typeof actor !== "string") {
    return { ok: false, reason: "acteur invalide" };
  }

  const subject = candidate.subject;
  if (typeof subject !== "object" || subject === null || Array.isArray(subject)) {
    return { ok: false, reason: "sujet invalide" };
  }
  for (const [key, value] of Object.entries(subject)) {
    if (typeof value !== "string") return { ok: false, reason: `sujet.${key} invalide` };
  }

  const data = candidate.data;
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return { ok: false, reason: "données invalides" };
  }

  const correlationId = candidate.correlationId;
  if (correlationId !== null && typeof correlationId !== "string") {
    return { ok: false, reason: "corrélation invalide" };
  }

  return {
    ok: true,
    event: {
      id,
      type,
      version,
      occurredAt,
      actor: (actor as string | null) ?? null,
      subject: subject as Record<string, string>,
      data: data as Record<string, unknown>,
      correlationId: (correlationId as string | null) ?? null,
    },
  };
}

/** Le routage : quelle famille de workflow traite quelle clé d'événement. */
export type WorkflowFamily =
  | "content"
  | "social"
  | "message"
  | "moderation"
  | "account"
  | "maintenance";

const ROUTING: Record<string, WorkflowFamily> = {
  "post.created": "content",
  "post.edited": "content",
  "post.deleted": "content",
  "comment.created": "content",
  "comment.deleted": "content",
  "media.uploaded": "content",
  "media.ready": "content",
  "media.failed": "content",
  "poll.created": "content",
  "poll.closed": "content",
  "status.created": "content",
  "status.expired": "content",
  "follow.created": "social",
  "follow.removed": "social",
  "mention.created": "social",
  "reaction.summary_ready": "social",
  "message.offline_notification_requested": "message",
  "report.created": "moderation",
  "moderation.decision_recorded": "moderation",
  "security.suspicious_activity": "moderation",
  "user.registered": "account",
  "user.profile_completed": "account",
  "user.profile_updated": "account",
  "user.deletion_requested": "account",
  "user.deletion_completed": "account",
  "digest.requested": "maintenance",
  "maintenance.requested": "maintenance",
};

export function workflowFamilyFor(event: AutomationEvent): WorkflowFamily | null {
  // La table est indexée par le type seul : la version est déjà validée par
  // parseEvent, elle ne doit pas entrer dans la clé de routage.
  return ROUTING[event.type] ?? null;
}
