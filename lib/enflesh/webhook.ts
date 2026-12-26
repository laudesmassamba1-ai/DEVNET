/**
 * Vérification des webhooks Enflesh (CloudEvents + Standard Webhooks).
 *
 * La signature est calculée sur `${webhook-id}.${webhook-timestamp}.${corps_brut}`
 * en HMAC-SHA256, encodée `v1,<base64>`. Elle se vérifie sur le corps
 * **brut**, avant tout parsing JSON, avec comparaison à temps constant
 * et tolérance de 5 minutes. Un webhook non vérifié permet à n'importe
 * qui de fabriquer de faux événements.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export const WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

export interface EnfleshWebhookEvent {
  id: string;
  type: string;
  datacontenttype?: string;
  time?: string;
  source?: string;
  data: Record<string, unknown>;
}

export function expectedWebhookSignature(
  id: string,
  timestamp: string,
  rawBody: string,
  secret: string,
): string {
  return `v1,${createHmac("sha256", secret).update(`${id}.${timestamp}.${rawBody}`).digest("base64")}`;
}

export function verifyWebhookSignature(input: {
  rawBody: string;
  id: string;
  timestamp: string;
  signature: string;
  secret: string;
  now?: number;
}): boolean {
  const { rawBody, id, timestamp, signature, secret } = input;
  if (!id || !timestamp || !signature || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const now = input.now ?? Date.now();
  if (Math.abs(now - ts * 1000) > WEBHOOK_TOLERANCE_MS) return false;
  const expected = Buffer.from(expectedWebhookSignature(id, timestamp, rawBody, secret));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function parseWebhookEvent(rawBody: string): EnfleshWebhookEvent | null {
  try {
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    if (typeof parsed.id !== "string" || typeof parsed.type !== "string") return null;
    if (!parsed.data || typeof parsed.data !== "object") return null;
    return {
      id: parsed.id,
      type: parsed.type,
      datacontenttype: typeof parsed.datacontenttype === "string" ? parsed.datacontenttype : undefined,
      time: typeof parsed.time === "string" ? parsed.time : undefined,
      source: typeof parsed.source === "string" ? parsed.source : undefined,
      data: parsed.data as Record<string, unknown>,
    };
  } catch {
    return null;
  }
}
