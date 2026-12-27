import { NextResponse } from "next/server";
import { publicOrigin } from "@/lib/github/oauth";
import { recordSecurityEvent, requestIp } from "@/lib/security/events";
import { rateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";
import { safeNextPath } from "@/modules/auth";
import { readObjectBody, stringField } from "@/modules/auth/http/request";
import { readChallengeToken, setChallengeCookie, setSessionCookie } from "@/modules/auth/http/session-cookie";
import { getServerAuthService, serverHandoff, serverOAuthClient, serverSecurity } from "@/platform/auth-container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/** Deuxième étape de la connexion : le code de l'application, ou un code de secours. */
export async function POST(request: Request): Promise<NextResponse> {
  const body = await readObjectBody(request);
  const code = (body && stringField(body, "code"))?.trim().slice(0, 40);
  if (!code) return NextResponse.json({ error: "Écris le code." }, { status: 400, headers });

  const ip = requestIp(request);
  const limit = rateLimit(`auth:code:${ip ?? "unknown"}`, { limit: 20, windowMs: 10 * 60_000, blockMs: 15 * 60_000 });
  if (!limit.allowed) {
    return NextResponse.json({ error: "Trop de tentatives. Réessaie dans quelques minutes." }, { status: 429, headers: rateLimitHeaders(limit) });
  }

  try {
    const pending = await serverSecurity.tryChallenge("second_facteur", await readChallengeToken());
    if (!pending?.userId) {
      return NextResponse.json({ error: "Cette connexion a expiré. Recommence.", expired: true }, { status: 410, headers });
    }
    // Le compteur du compte tient même si l'on rouvre un défi à chaque fois.
    const account = rateLimit(`auth:code:compte:${pending.userId}`, { limit: 12, windowMs: 15 * 60_000, blockMs: 15 * 60_000 });
    if (!account.allowed || !(await serverSecurity.takeAnyCode(pending.userId, code))) {
      await recordSecurityEvent({ kind: "auth.failed", severity: "warning", subject: pending.userId, ip, userAgent: request.headers.get("user-agent"), details: { step: "code" } });
      return NextResponse.json({ error: account.allowed ? "Ce code n'est pas bon, ou il a déjà servi." : "Trop de tentatives. Réessaie dans un quart d'heure." }, { status: 401, headers });
    }
    const email = await serverSecurity.emailOf(pending.userId);
    if (!email || !(await serverSecurity.closeChallenge(pending.id))) {
      return NextResponse.json({ error: "Cette connexion a expiré. Recommence.", expired: true }, { status: 410, headers });
    }
    const session = await getServerAuthService().openVerifiedSession({ userId: pending.userId, email, userAgent: request.headers.get("user-agent") });
    await setChallengeCookie("");
    await setSessionCookie(session.token, session.expiresAt);

    const back = JSON.parse(pending.challenge || "{}") as { next?: string; desktop?: string | null };
    let next = back.next ? safeNextPath(back.next) : null;
    const secret = serverOAuthClient.stateSecret();
    if (back.desktop && secret) {
      const deposited = await serverHandoff.deposit(back.desktop, session.token, session.expiresAt, secret).catch(() => false);
      const wait = new URL("/desktop-auth", publicOrigin(request));
      wait.searchParams.set("state", deposited ? "ok" : "expired");
      next = wait.pathname + wait.search;
    }
    return NextResponse.json({ user: { id: session.userId, email }, expiresAt: session.expiresAt.toISOString(), next }, { headers });
  } catch (error) {
    console.error("[auth] second facteur impossible", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "Vérification impossible. Réessaie dans un instant." }, { status: 503, headers });
  }
}
