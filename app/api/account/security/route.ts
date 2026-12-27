import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { currentSession } from "@/lib/api/server";
import { publicOrigin } from "@/lib/github/oauth";
import { hashIdentifier, recordSecurityEvent, requestIp } from "@/lib/security/events";
import { rateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";
import { totpUri } from "@/lib/security/totp";
import { checkRegistration } from "@/lib/security/webauthn";
import { verifyPassword } from "@/modules/auth";
import { readObjectBody, stringField } from "@/modules/auth/http/request";
import { readChallengeToken, setChallengeCookie } from "@/modules/auth/http/session-cookie";
import { getServerAuthRepository, serverSecurity } from "@/platform/auth-container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const say = (error: string, status = 400) => NextResponse.json({ error }, { status, headers });

export async function GET(): Promise<NextResponse> {
  const session = await currentSession();
  if (!session) return say("Session requise.", 401);
  try {
    return NextResponse.json(await serverSecurity.status(session.userId, session.sessionId), { headers });
  } catch {
    return say("La sécurité du compte est indisponible.", 503);
  }
}

/**
 * Un geste de sécurité à la fois. Activer un facteur redemande le mot de passe
 * quand le compte en a un ; l'enlever redemande un code : un appareil laissé
 * ouvert ne suffit donc pas à changer les serrures.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await currentSession();
  if (!session) return say("Session requise.", 401);
  const me = session.userId;
  const limit = rateLimit(`security:${me}`, { limit: 20, windowMs: 10 * 60_000, blockMs: 15 * 60_000 });
  if (!limit.allowed) return NextResponse.json({ error: "Trop de tentatives. Réessaie dans un quart d'heure." }, { status: 429, headers: rateLimitHeaders(limit) });

  const body = (await readObjectBody(request)) ?? {};
  const text = (name: string) => stringField(body, name)?.trim() ?? "";
  const passwordOk = async () => {
    const known = await getServerAuthRepository().findCredentialsByUserId(me);
    return !known || (await verifyPassword(text("password"), known.passwordHash));
  };
  const note = (action: string) =>
    recordSecurityEvent({ kind: "account.security", severity: "info", subject: hashIdentifier(session.email), ip: requestIp(request), userAgent: request.headers.get("user-agent"), details: { action } });
  const origin = publicOrigin(request);
  const rpId = new URL(origin).hostname;

  try {
    switch (text("action")) {
      case "totp-start": {
        if (!(await passwordOk())) return say("Mot de passe incorrect.", 401);
        const secret = await serverSecurity.startTotp(me);
        return secret ? NextResponse.json({ secret, uri: totpUri(secret, session.email) }, { headers }) : say("La double authentification est déjà active.", 409);
      }
      case "totp-confirm": {
        if (!(await serverSecurity.takeTotp(me, text("code"), true))) return say("Ce code n'est pas bon. Vérifie l'heure de ton téléphone.", 401);
        await note("double authentification activée");
        return NextResponse.json({ codes: await serverSecurity.renewRecovery(me) }, { headers });
      }
      case "totp-stop":
        if (!(await serverSecurity.takeAnyCode(me, text("code")))) return say("Ce code n'est pas bon, ou il a déjà servi.", 401);
        await serverSecurity.stopTotp(me);
        await note("double authentification retirée");
        return NextResponse.json({ ok: true }, { headers });
      case "codes":
        if (!(await serverSecurity.takeTotp(me, text("code")))) return say("Ce code n'est pas bon, ou il a déjà servi.", 401);
        await note("codes de secours renouvelés");
        return NextResponse.json({ codes: await serverSecurity.renewRecovery(me) }, { headers });
      case "key-start": {
        if (!(await passwordOk())) return say("Mot de passe incorrect.", 401);
        const challenge = randomBytes(32).toString("base64url");
        await setChallengeCookie(await serverSecurity.openChallenge("passkey_ajout", me, challenge));
        return NextResponse.json({ challenge, rpId, userId: Buffer.from(me).toString("base64url"), name: session.email, known: await serverSecurity.keyIds(me) }, { headers });
      }
      case "key-add": {
        const pending = await serverSecurity.tryChallenge("passkey_ajout", await readChallengeToken());
        if (!pending || pending.userId !== me || !(await serverSecurity.closeChallenge(pending.id))) return say("La demande a expiré. Recommence.", 410);
        await setChallengeCookie("");
        let key;
        try {
          key = checkRegistration(
            { id: text("id"), clientData: text("clientData"), authData: text("authData"), publicKey: text("publicKey"), algorithm: Number(body.algorithm) },
            { challenge: pending.challenge, origin, rpId },
          );
        } catch {
          return say("Cette clé n'a pas pu être vérifiée.");
        }
        if (!(await serverSecurity.addKey(me, key, text("label")))) return say("Tu as déjà dix clés d'accès.", 409);
        await note("clé d'accès ajoutée");
        return NextResponse.json({ ok: true }, { headers });
      }
      case "key-drop":
        if (!(await serverSecurity.dropKey(me, text("id")))) return say("Cette clé n'existe plus.", 404);
        await note("clé d'accès retirée");
        return NextResponse.json({ ok: true }, { headers });
      case "sessions-close": {
        const closed = await serverSecurity.closeSessions(me, session.sessionId, text("id") || null);
        await note("appareils déconnectés");
        return NextResponse.json({ closed }, { headers });
      }
      default:
        return say("Geste inconnu.");
    }
  } catch (error) {
    console.error("[sécurité] geste impossible", error instanceof Error ? error.message : String(error));
    return say("La sécurité du compte est indisponible. Réessaie dans un instant.", 503);
  }
}
