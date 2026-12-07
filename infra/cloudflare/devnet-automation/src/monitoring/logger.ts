/**
 * Consignation du suivi — ce que l'administration lira.
 *
 * Aucun secret, aucun contenu privé : des identifiants, des statuts, des
 * compteurs. Le reste appartient à la base métier.
 */
import type { D1Database } from "@cloudflare/workers-types";

export type EventStatus =
  | "received"
  | "processing"
  | "completed"
  | "retrying"
  | "failed"
  | "dead_letter";

export interface TrackingStore {
  received(event: {
    id: string;
    type: string;
    version: number;
    correlationId: string | null;
    payloadHash: string;
  }): Promise<void>;
  setStatus(eventId: string, status: EventStatus, error?: string, workflowId?: string): Promise<void>;
  recordAttempt(eventId: string, outcome: "ok" | "retry" | "error" | "dead_letter", detail?: string): Promise<void>;
  quarantine(eventId: string, reason: string): Promise<void>;
  bump(metric: string): Promise<void>;
  log(kind: string, summary: string): Promise<void>;
}

/**
 * Clôture par le workflow lui-même : le runtime ne notifie pas la fin d'une
 * instance, donc la dernière étape consigne le succès dans la base technique.
 */
export async function markCompleted(db: D1Database, eventId: string): Promise<void> {
  await trackingStore(db).setStatus(eventId, "completed");
}

export function trackingStore(db: D1Database): TrackingStore {
  const now = () => Date.now();

  return {
    async received(event) {
      await db
        .prepare(
          `insert or ignore into events
             (id, type, version, status, attempts, correlation_id, payload_hash, received_at, updated_at)
           values (?1, ?2, ?3, 'received', 0, ?4, ?5, ?6, ?6)`,
        )
        .bind(event.id, event.type, event.version, event.correlationId, event.payloadHash, now())
        .run();
    },

    async setStatus(eventId, status, error, workflowId) {
      await db
        .prepare(
          `update events
              set status = ?2,
                  last_error = coalesce(?3, last_error),
                  workflow_id = coalesce(?4, workflow_id),
                  updated_at = ?5
            where id = ?1`,
        )
        .bind(eventId, status, error ?? null, workflowId ?? null, now())
        .run();
    },

    async recordAttempt(eventId, outcome, detail) {
      await db
        .prepare("insert into attempts (event_id, attempted_at, outcome, detail) values (?1, ?2, ?3, ?4)")
        .bind(eventId, now(), outcome, detail ?? null)
        .run();
      await db
        .prepare("update events set attempts = attempts + 1 where id = ?1")
        .bind(eventId)
        .run();
    },

    async quarantine(eventId, reason) {
      await db
        .prepare("insert or ignore into dead_letter (event_id, quarantined_at, reason) values (?1, ?2, ?3)")
        .bind(eventId, now(), reason)
        .run();
      await db
        .prepare("update events set status = 'dead_letter', updated_at = ?2 where id = ?1")
        .bind(eventId, now())
        .run();
    },

    async bump(metric) {
      await db
        .prepare(
          `insert into usage (day, metric, count) values (?1, ?2, 1)
           on conflict (day, metric) do update set count = count + 1`,
        )
        .bind(new Date().toISOString().slice(0, 10), metric)
        .run();
    },

    async log(kind, summary) {
      await db
        .prepare("insert into activity (at, kind, summary) values (?1, ?2, ?3)")
        .bind(now(), kind, summary.slice(0, 200))
        .run();
    },
  };
}
