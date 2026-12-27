import { NextResponse } from "next/server";
import {
  isOAuthProvider,
  OAUTH_STATE_COOKIE,
  openOAuthState,
  oauthRedirectUri,
} from "@/modules/auth";
import { setChallengeCookie, setSessionCookie } from "@/modules/auth/http/session-cookie";
import { getServerAuthService, serverHandoff, serverOAuthClient, serverSecurity } from "@/platform/auth-container";
import { publicOrigin, readCookie } from "@/lib/github/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Failure =
  | "state"
  | "denied"
  | "failed"
  | "unconfigured"
  | "email";

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
): Promise<NextResponse> {
  const { provider } = await context.params;
  if (!isOAuthProvider(provider)) {
    return NextResponse.json(
      { error: "Fournisseur de connexion inconnu." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const errorParam = url.searchParams.get("error") ?? "";
  const stateParam = url.searchParams.get("state") ?? "";
  const sealed = readCookie(
    request.headers.get("cookie"),
    OAUTH_STATE_COOKIE,
  );

  const origin = publicOrigin(request);
  const secure = origin.startsWith("https:");
  const secret = serverOAuthClient.stateSecret();
  const config = serverOAuthClient.config(provider);
  const state = secret
    ? openOAuthState(secret, sealed, provider)
    : null;

  const fail = (kind: Failure, next = state?.next ?? "/feed") => {
    // Le bureau attend un dépôt : on ferme le billet pour qu'il rende la
    // main maintenant, et le navigateur dit pourquoi à l'écran.
    if (state?.desktop) {
      void serverHandoff.cancel(state.desktop);
      const wait = new URL("/desktop-auth", origin);
      wait.searchParams.set("state", "failed");
      wait.searchParams.set("reason", kind);
      const response = NextResponse.redirect(wait);
      response.headers.set("Cache-Control", "no-store");
      clearState(response, secure);
      return response;
    }

    const destination = new URL("/login", origin);
    destination.searchParams.set("oauth", kind);
    destination.searchParams.set("next", next);
    const response = NextResponse.redirect(destination);
    response.headers.set("Cache-Control", "no-store");
    clearState(response, secure);
    return response;
  };

  if (!config || !secret) return fail("unconfigured");
  if (!state || !sealed || stateParam !== sealed) return fail("state");
  if (errorParam) return fail("denied");
  if (!code) return fail("failed");

  try {
    const accessToken = await serverOAuthClient.exchangeCode({
      provider,
      config,
      code,
      redirectUri: oauthRedirectUri(origin, provider),
    });
    if (!accessToken) return fail("failed");

    const profileResult = await serverOAuthClient.fetchProfile(
      provider,
      accessToken,
    );
    if (!profileResult.ok) {
      return fail(
        profileResult.reason === "email-unavailable" ? "email" : "failed",
      );
    }

    const { profile } = profileResult;
    const result = await getServerAuthService().signInWithExternalIdentity({
      provider,
      subject: profile.subject,
      email: profile.email,
      emailVerified: profile.emailVerified,
      metadata: profile.metadata,
      userAgent: request.headers.get("user-agent"),
    });

    if (!result.ok && result.reason === "second-factor") {
      // Le retour (page voulue, billet du bureau) attend avec le défi.
      const back = JSON.stringify({ next: state.next, desktop: state.desktop ?? null });
      await setChallengeCookie(await serverSecurity.openChallenge("second_facteur", result.userId, back));
      const ask = NextResponse.redirect(new URL("/login?etape=code", origin));
      ask.headers.set("Cache-Control", "no-store");
      clearState(ask, secure);
      return ask;
    }
    if (!result.ok) {
      return fail(result.reason === "email-unverified" ? "email" : "failed");
    }

    await setSessionCookie(result.token, result.expiresAt);

    // Bureau : la session part dans l'application, pas seulement dans ce
    // navigateur. Le cookie posé ci-dessus reste pour la page web ; le
    // billet, lui, ne sert qu'une fois et expire en dix minutes.
    let destination = new URL(result.accountCreated ? "/bienvenue" : state.next, origin);
    if (state.desktop) {
      const deposited = await serverHandoff.deposit(
        state.desktop,
        result.token,
        result.expiresAt,
        secret,
      ).catch(() => false);
      if (deposited) {
        destination = new URL("/desktop-auth", origin);
        destination.searchParams.set("state", "ok");
      } else {
        destination = new URL("/desktop-auth", origin);
        destination.searchParams.set("state", "expired");
      }
    }

    const response = NextResponse.redirect(destination);
    response.headers.set("Cache-Control", "no-store");
    clearState(response, secure);
    return response;
  } catch (error) {
    console.error(`[auth] connexion ${provider} impossible`, error);
    return fail("failed");
  }
}

function clearState(response: NextResponse, secure: boolean): void {
  response.cookies.set(OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/api/auth/oauth",
    maxAge: 0,
  });
}
