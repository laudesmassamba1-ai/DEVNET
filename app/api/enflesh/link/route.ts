/**
 * Lier le compte Enflesh à un compte Shift180 via un ticket `lnk_…`
 * (15 minutes, usage unique, généré dans Shift180). Le jeton d'accès
 * doit être vérifié ; le ticket ne traverse jamais le navigateur
 * au-delà de ce POST.
 */

import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { invalidateCachedSummary } from "@/lib/enflesh/cache";
import { linkShift180 } from "@/lib/enflesh/client";
import {
  persistRefreshed,
  requireConfig,
  sessionUserId,
  validAccessToken,
} from "@/app/api/enflesh/_shared";

export async function POST(request: Request) {
  const gate = await requireConfig();
  if ("response" in gate) return gate.response;

  const userId = await sessionUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "Session DevNet requise." },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }
  const ticket = (body as { ticket?: unknown })?.ticket;
  if (typeof ticket !== "string" || !/^lnk_[A-Za-z0-9_-]{4,124}$/.test(ticket)) {
    return NextResponse.json({ error: "Ticket de liaison invalide." }, { status: 400 });
  }

  const access = await validAccessToken(request, gate.config, userId);
  if ("response" in access) return access.response;

  const result = await linkShift180(
    gate.config,
    access.tokens.accessToken,
    ticket,
    `link-${randomUUID()}`,
  );
  if (!result.ok) {
    // Un jeton renouvelé a déjà remplacé l'ancien chez Enflesh : ne pas le
    // réécrire, même sur un refus, fermerait la connexion.
    const refused = NextResponse.json(
      {
        error: result.problem.title ?? "Liaison refusée.",
        code: result.problem.code ?? "upstream_error",
      },
      { status: result.status >= 500 ? 502 : result.status },
    );
    return persistRefreshed(refused, request, gate.config, access);
  }
  invalidateCachedSummary(userId);
  return persistRefreshed(
    NextResponse.json(result.data, { headers: { "cache-control": "no-store" } }),
    request,
    gate.config,
    access,
  );
}
