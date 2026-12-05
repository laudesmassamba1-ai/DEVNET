import { NextResponse } from "next/server";
import { apiOptions, authorizeApi, API_NO_STORE } from "@/lib/api/authorize";
import { readOverview, readTelemetry, systemStatus } from "@/lib/api/v1-data";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Vue de pilotage pour devnet-connect.
 *
 * Un seul appel, un seul jeton : la tour n'a pas à ouvrir trois sessions ou
 * trois requêtes pour afficher son écran d'accueil. Les détails restent sur
 * leurs routes dédiées.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const auth = await authorizeApi(request, "analytics:read");
  if (!auth.ok) return auth.response;

  const limited = rateLimit(`api-v1-connect:${auth.identity.tokenId}`, {
    limit: 120,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Trop de requêtes." },
      {
        status: 429,
        headers: { ...API_NO_STORE, "Retry-After": String(limited.retryAfterSeconds) },
      },
    );
  }

  try {
    const [overview, telemetry, system] = await Promise.all([
      readOverview(auth.identity.userId),
      readTelemetry(auth.identity.userId).catch(() => null),
      systemStatus(auth.identity.userId).catch(() => null),
    ]);
    return NextResponse.json(
      {
        data: {
          overview,
          telemetry,
          system,
        },
        meta: {
          tokenId: auth.identity.tokenId,
          scopes: auth.identity.scopes,
        },
      },
      { headers: API_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Vue de pilotage indisponible." },
      { status: 503, headers: API_NO_STORE },
    );
  }
}

export const OPTIONS = apiOptions;
