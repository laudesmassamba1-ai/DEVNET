import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { publicOrigin } from "@/lib/github/oauth";
import { recordSecurityEvent, requestIp } from "@/lib/security/events";
import { rateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";
import { checkAssertion } from "@/lib/security/webauthn";
import { readObjectBody, stringField } from "@/modules/auth/http/request";
import { readChallengeToken, setChallengeCookie, setSessionCookie } from "@/modules/auth/http/session-cookie";
import { getServerAuthService, serverSecurity } from "@/platform/auth-container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/** Connexion par clé d'accès : `{}` ouvre un défi, `{ id, … }` y répond. */
export async function POST(request: Request): Promise<NextResponse> {
  const ip = requestIp(request);
  const limit = rateLimit(`auth:passkey:${ip ?? "unknown"}`, { limit: 30, windowMs: 5 * 60_000, blockMs: 10 * 60_000 });
  if (!limit.allowed) {
    return NextResponse.json({ error: "Trop de tentatives. Réessaie dans quelques minutes." }, { status: 429, headers: rateLimitHeaders(limit) });
  }
  const body = (await readObjectBody(request)) ?? {};
  const origin = publicOrigin(request);
  const rpId = new URL(origin).hostname;
  const id = stringField(body, "id");
  try {
    if (!id) {
      const challenge = randomBytes(32).toString("base64url");
      await setChallengeCookie(await serverSecurity.openChallenge("passkey_connexion", null, challenge, 5));
      return NextResponse.json({ challenge, rpId }, { headers });
    }
    const pending = await serverSecurity.tryChallenge("passkey_connexion", await readChallengeToken());
    const key = pending ? await serverSecurity.findKey(id) : null;
    // Le défi ne sert qu'une fois, que la réponse soit bonne ou non.
    if (!pending || !(await serverSecurity.closeChallenge(pending.id))) {
      return NextResponse.json({ error: "Cette connexion a expiré. Recommence." }, { status: 410, headers });
    }
    if (!key) return NextResponse.json({ error: "Cette clé n'est liée à aucun compte." }, { status: 401, headers });
    try {
      const counter = checkAssertion(
        { clientData: stringField(body, "clientData") ?? "", authData: stringField(body, "authData") ?? "", signature: stringField(body, "signature") ?? "" },
        key,
        { challenge: pending.challenge, origin, rpId },
      );
      if (!(await serverSecurity.markKey(key.id, key.counter, counter))) throw new Error("compteur");
    } catch (error) {
      await recordSecurityEvent({ kind: "auth.failed", severity: "warning", subject: key.userId, ip, userAgent: request.headers.get("user-agent"), details: { step: "passkey", why: error instanceof Error ? error.message : "" } });
      return NextResponse.json({ error: "Cette clé n'a pas pu être vérifiée." }, { status: 401, headers });
    }
    const session = await getServerAuthService().openVerifiedSession({ userId: key.userId, email: key.email, userAgent: request.headers.get("user-agent") });
    await setChallengeCookie("");
    await setSessionCookie(session.token, session.expiresAt);
    return NextResponse.json({ user: { id: key.userId, email: key.email }, expiresAt: session.expiresAt.toISOString() }, { headers });
  } catch (error) {
    console.error("[auth] clé d'accès impossible", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "Connexion impossible. Réessaie dans un instant." }, { status: 503, headers });
  }
}
