/**
 * Écriture de la progression d'un jour (scope `shift180.progress.write`).
 *
 * Geste explicite, idempotent, jamais automatique : le corps ne
 * contient que `completed` (booléen). Les règles pédagogiques
 * (checklist obligatoire, déblocage séquentiel) sont appliquées par la
 * passerelle ; DevNet transmet, il ne valide pas à la place.
 */

import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { writeShift180Progress } from "@/lib/enflesh/client";
import { invalidateCachedSummary } from "@/lib/enflesh/cache";
import {
  persistRefreshed,
  requireConfig,
  sessionUserId,
  validAccessToken,
} from "@/app/api/enflesh/_shared";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ day: string }> },
) {
  const gate = await requireConfig();
  if ("response" in gate) return gate.response;

  const userId = await sessionUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "Session DevNet requise." },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  const { day: rawDay } = await params;
  const day = Number(rawDay);
  if (!Number.isInteger(day) || day < 1 || day > 180) {
    return NextResponse.json({ error: "Jour invalide (1 à 180)." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }
  const completed = (body as { completed?: unknown })?.completed;
  if (typeof completed !== "boolean") {
    return NextResponse.json(
      { error: "Le champ completed (booléen) est requis." },
      { status: 400 },
    );
  }

  const access = await validAccessToken(request, gate.config, userId);
  if ("response" in access) return access.response;

  const result = await writeShift180Progress(
    gate.config,
    access.tokens.accessToken,
    day,
    completed,
    `day-${userId}-${day}-${randomUUID()}`,
  );
  if (!result.ok) {
    // Un jeton renouvelé a déjà remplacé l'ancien chez Enflesh : ne pas le
    // réécrire, même sur un refus, fermerait la connexion.
    const refused = NextResponse.json(
      {
        error: result.problem.title ?? "Écriture refusée.",
        code: result.problem.code ?? "upstream_error",
        details: result.problem.detail ?? null,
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
