/**
 * Idempotence côté D1.
 *
 * La livraison est « au moins une fois » : un webhook rejoué, une reprise
 * de workflow, un double clic de cron — tout peut arriver deux fois. Une
 * clé déjà consignée ne sera jamais traitée à nouveau ; l'insertion atomique
 * fait office de verrou.
 */
import type { D1Database } from "@cloudflare/workers-types";

export interface IdempotencyStore {
  /** Vrai si la clé est nouvelle et vient d'être réservée. */
  first(key: string): Promise<boolean>;
}

export function idempotencyStore(db: D1Database): IdempotencyStore {
  return {
    async first(key: string): Promise<boolean> {
      const result = await db
        .prepare("insert or ignore into idempotency (key, created_at) values (?1, ?2)")
        .bind(key, Date.now())
        .run();
      return (result.meta.changes ?? 0) > 0;
    },
  };
}
