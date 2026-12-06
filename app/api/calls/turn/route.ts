import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const TTL_SECONDS = 3600;

/**
 * Identifiants TURN courts, générés côté serveur.
 *
 * La clé Cloudflare Realtime ne doit jamais atteindre le navigateur. Sans
 * clé configurée, la route répond une liste vide : les appels restent en
 * pair-à-pair au lieu d'échouer.
 */
export async function GET(): Promise<NextResponse> {
  let userId: string | null = null;
  try {
    userId = await currentUserId();
  } catch {
    userId = null;
  }
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }

  const keyId = process.env.TURN_KEY_ID?.trim();
  const token = process.env.TURN_KEY_API_TOKEN?.trim();
  if (!keyId || !token) {
    return NextResponse.json({ iceServers: [] }, { headers: NO_STORE });
  }

  const limited = rateLimit(`calls:turn:${userId}`, {
    limit: 12,
    windowMs: 60_000,
    blockMs: 30_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "trop de demandes" },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(limited.retryAfterSeconds) } },
    );
  }

  try {
    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: TTL_SECONDS }),
        cache: "no-store",
      },
    );
    if (!response.ok) {
      return NextResponse.json({ error: "TURN indisponible" }, { status: 503, headers: NO_STORE });
    }
    const data = (await response.json()) as { iceServers?: unknown };
    const iceServers = Array.isArray(data.iceServers) ? data.iceServers : [];
    return NextResponse.json(
      { iceServers, expiresAt: Date.now() + (TTL_SECONDS - 300) * 1000 },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json({ error: "TURN indisponible" }, { status: 503, headers: NO_STORE });
  }
}
