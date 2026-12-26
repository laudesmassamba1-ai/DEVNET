/**
 * Résumé de progression Shift180 de l'utilisateur connecté.
 *
 * Lit la passerelle avec le jeton vérifié, met en cache 5 minutes
 * (plafond LRU). Un `404` ou `account_not_linked` signifie « non lié » : c'est un
 * état de l'écran, pas une erreur serveur.
 */

import { NextResponse } from "next/server";
import { getShift180Summary, isUnlinked, needsConsent } from "@/lib/enflesh/client";
import {
  getCachedSummary,
  setCachedSummary,
} from "@/lib/enflesh/cache";
import {
  errorResponse,
  persistRefreshed,
  requireConfig,
  sessionUserId,
  validAccessToken,
} from "@/app/api/enflesh/_shared";

export async function GET(request: Request) {
  const gate = await requireConfig();
  if ("response" in gate) return gate.response;

  const userId = await sessionUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "Session DevNet requise." },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  const access = await validAccessToken(request, gate.config, userId);
  if ("response" in access) return access.response;

  const cached = getCachedSummary(userId);
  if (cached) {
    return persistRefreshed(
      NextResponse.json({ linked: true, summary: cached }, {
        headers: { "cache-control": "no-store" },
      }),
      request,
      gate.config,
      access,
    );
  }

  const result = await getShift180Summary(gate.config, access.tokens.accessToken);
  if (!result.ok) {
    if (needsConsent(result)) return errorResponse("expired", 401);
    if (isUnlinked(result)) {
      return persistRefreshed(
        NextResponse.json({ linked: false }, { status: 404 }),
        request,
        gate.config,
        access,
      );
    }
    return persistRefreshed(
      NextResponse.json(
        { error: result.problem.title ?? "Enflesh indisponible.", code: result.problem.code ?? "upstream_error" },
        { status: result.status >= 500 ? 502 : result.status },
      ),
      request,
      gate.config,
      access,
    );
  }
  setCachedSummary(userId, result.data);
  return persistRefreshed(
    NextResponse.json({ linked: true, summary: result.data }, {
      headers: { "cache-control": "no-store" },
    }),
    request,
    gate.config,
    access,
  );
}
