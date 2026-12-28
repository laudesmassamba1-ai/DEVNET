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
import { errorResponse, requireConfig, sessionUserId } from "@/app/api/enflesh/_shared";
import type { EnfleshConfig } from "@/lib/enflesh/config";
import { readTicket } from "@/lib/shift180/account";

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

  const { url: target, state, secure } = await prepare(request, gate.config, user, next);
  return withState(NextResponse.redirect(target), state, secure);
}

/**
 * Le même départ, demandé par l'écran : le code `lnk_…` voyage dans le corps
 * puis dans l'état scellé, jamais dans une adresse.
 */
export async function POST(request: Request) {
  const gate = await requireConfig();
  if ("response" in gate) return gate.response;
  const user = await sessionUserId();
  if (!user) return errorResponse("no-session", 401);
  const body = (await request.json().catch(() => null)) as { ticket?: unknown; next?: unknown } | null;
  const next = typeof body?.next === "string" && isRelativePath(body.next) ? body.next : "/shift180";
  const ticket = readTicket(body?.ticket);
  if (body?.ticket && !ticket) return NextResponse.json({ error: "Code illisible." }, { status: 400, headers: { "cache-control": "no-store" } });
  const { url, state, secure } = await prepare(request, gate.config, user, next, ticket ?? undefined);
  return withState(NextResponse.json({ url }), state, secure);
}

async function prepare(request: Request, config: EnfleshConfig, user: string, next: string, ticket?: string) {
  const origin = publicOrigin(request);
  const verifier = generateCodeVerifier();
  const nonce = generateOpaque();
  const state = await sealState(config.cryptSecret, { u: user, next, verifier, nonce, ...(ticket ? { ticket } : {}), t: Date.now() });
  const url = authorizeUrl({ config, redirectUri: `${origin}/api/enflesh/callback`, state, codeChallenge: await codeChallenge(verifier), nonce });
  return { url, state, secure: origin.startsWith("https:") };
}

function withState(response: NextResponse, state: string, secure: boolean): NextResponse {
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
