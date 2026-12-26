/**
 * Lecture de la progression par jour. Par défaut, lecture seule :
 * l'écriture reste un geste explicite sur `/api/enflesh/progress/[day]`.
 */

import { NextResponse } from "next/server";
import { getShift180Summary, isUnlinked } from "@/lib/enflesh/client";
import {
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

  const result = await getShift180Summary(gate.config, access.tokens.accessToken);
  if (!result.ok) {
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
        { error: result.problem.title ?? "Enflesh indisponible." },
        { status: result.status >= 500 ? 502 : result.status },
      ),
      request,
      gate.config,
      access,
    );
  }
  const day = Number(new URL(request.url).searchParams.get("day"));
  if (Number.isInteger(day) && day >= 1 && day <= 180) {
    // Le résumé Enflesh n'expose pas le détail par jour : on renvoie le
    // résumé minimal, l'appelant compare `day` à `currentDay` et
    // `lastCompletedDay` pour l'affichage.
    return persistRefreshed(
      NextResponse.json({ day, summary: result.data }, {
        headers: { "cache-control": "no-store" },
      }),
      request,
      gate.config,
      access,
    );
  }
  return persistRefreshed(
    NextResponse.json({ summary: result.data }, { headers: { "cache-control": "no-store" } }),
    request,
    gate.config,
    access,
  );
}
