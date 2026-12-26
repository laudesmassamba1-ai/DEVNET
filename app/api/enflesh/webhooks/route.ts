/**
 * Webhooks Enflesh (CloudEvents + Standard Webhooks).
 *
 * Vérification sur le corps **brut**, avant tout parsing : HMAC-SHA256
 * sur `${webhook-id}.${webhook-timestamp}.${corps}`, tolérance 5 min.
 * Réponse 2xx immédiate, traitement ensuite : invalidation du cache
 * du résumé et journalisation du statut. Le secret `whsec_…` ne quitte
 * jamais l'environnement serveur.
 */

import { NextResponse } from "next/server";
import { invalidateCachedSummary } from "@/lib/enflesh/cache";
import {
  parseWebhookEvent,
  verifyWebhookSignature,
} from "@/lib/enflesh/webhook";

export const runtime = "nodejs";

/** Livraisons déjà vues, bornées : la livraison est au moins une fois. */
const seenDeliveries = new Set<string>();
const MAX_SEEN = 2000;

function alreadySeen(id: string): boolean {
  if (seenDeliveries.has(id)) return true;
  seenDeliveries.add(id);
  if (seenDeliveries.size > MAX_SEEN) {
    const oldest = seenDeliveries.values().next().value;
    if (oldest !== undefined) seenDeliveries.delete(oldest);
  }
  return false;
}

export async function POST(request: Request) {
  const secret = process.env.ENFLESH_WEBHOOK_SECRET ?? "";
  if (!secret) {
    return NextResponse.json({ error: "Webhooks non configurés." }, { status: 503 });
  }

  const rawBody = await request.text();
  const id = request.headers.get("webhook-id") ?? "";
  const timestamp = request.headers.get("webhook-timestamp") ?? "";
  const signature = request.headers.get("webhook-signature") ?? "";

  if (
    !verifyWebhookSignature({ rawBody, id, timestamp, signature, secret })
  ) {
    return NextResponse.json({ error: "Signature invalide." }, { status: 401 });
  }

  const event = parseWebhookEvent(rawBody);
  if (!event) {
    return NextResponse.json({ error: "Charge utile invalide." }, { status: 400 });
  }
  // Déduplication par `id` : la livraison est au moins une fois.
  if (alreadySeen(event.id)) {
    return new NextResponse(null, { status: 204 });
  }

  if (event.type === "io.enflesh.shift180.progress.completed") {
    const externalUserId = event.data?.externalUserId;
    if (typeof externalUserId === "string" && externalUserId) {
      // L'identifiant externe est le `user_id` DevNet : le cache est
      // invalidé par cet identifiant, sans toucher à la base.
      invalidateCachedSummary(externalUserId);
    }
  }

  return new NextResponse(null, { status: 204 });
}
