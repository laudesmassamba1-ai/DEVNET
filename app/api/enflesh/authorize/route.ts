/**
 * Point de départ du flux OAuth 2.1 Enflesh.
 *
 * Exception bornée à la règle « pas de route handler » : l'échange
 * OAuth exige `client_secret`, qui ne peut pas vivre dans le
 * navigateur. La borne est explicite :
 *
 *   · ce route ne lit **aucune** donnée applicative ;
 *   · l'utilisateur de `?u=` doit correspondre à la session DevNet
 *     vérifiée côté serveur ;
 *   · il n'écrit qu'un cookie d'état scellé (PKCE + retour).
 *
 * Une configuration absente ne doit jamais provoquer une
 * redirection de succès : elle répond 503.
 */

import { NextResponse } from "next/server";
import {
  authenticatedUserMatchesRequest,
  authorizeUrl,
  codeChallenge,
  generateCodeVerifier,
  generateOpaque,
  isRelativePath,
  publicOrigin,
  sealState,
  STATE_COOKIE,
  STATE_TTL_MS,
  validUserId,
} from "@/lib/enflesh/oauth";
import { requireConfig, sessionUserId } from "@/app/api/enflesh/_shared";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const user = url.searchParams.get("u") ?? "";
  const next = url.searchParams.get("next") ?? "/shift180";

  if (!validUserId(user)) {
    return NextResponse.json(
      { error: "Identifiant DevNet absent ou invalide." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }
  if (!isRelativePath(next)) {
    return NextResponse.json(
      { error: "Redirection refusée." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const gate = await requireConfig();
  if ("response" in gate) return gate.response;

  const sessionUser = await sessionUserId();
  if (!authenticatedUserMatchesRequest(user, sessionUser)) {
    return NextResponse.json(
      { error: "Session invalide." },
      { status: sessionUser ? 403 : 401, headers: { "cache-control": "no-store" } },
    );
  }

  const origin = publicOrigin(request);
  const secure = origin.startsWith("https:");
  const verifier = generateCodeVerifier();
  const nonce = generateOpaque();
  const state = await sealState(gate.config.cryptSecret, {
    u: user,
    next,
    verifier,
    nonce,
    t: Date.now(),
  });

  const response = NextResponse.redirect(
    authorizeUrl({
      config: gate.config,
      redirectUri: `${origin}/api/enflesh/callback`,
      state,
      codeChallenge: await codeChallenge(verifier),
      nonce,
    }),
  );
  response.headers.set("cache-control", "no-store");
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/api/enflesh/callback",
    maxAge: Math.floor(STATE_TTL_MS / 1000),
  });
  return response;
}
