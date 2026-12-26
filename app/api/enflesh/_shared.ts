/**
 * Socle commun des routes Enflesh : session DevNet, jetons chiffrés,
 * refresh rotatif. La clé client Enflesh ne vit que dans l'environnement
 * serveur ; sans configuration, chaque route répond 503 propre — jamais
 * une redirection de succès, jamais un appel sans clé.
 */

import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import {
  enfleshConfigured,
  enfleshConfig,
  type EnfleshConfig,
} from "@/lib/enflesh/config";
import { refreshTokens } from "@/lib/enflesh/client";
import { verifyAccessToken } from "@/lib/enflesh/jwt";
import { openTokens, sealTokens, type EnfleshTokens } from "@/lib/enflesh/session";
import {
  readCookie,
  TOKEN_COOKIE,
} from "@/lib/enflesh/oauth";

export type EnfleshRouteError =
  | "unconfigured"
  | "no-session"
  | "no-token"
  | "expired";

export function errorResponse(kind: EnfleshRouteError, status = 503): Response {
  const messages: Record<EnfleshRouteError, string> = {
    unconfigured: "Enflesh n'est pas configuré.",
    "no-session": "Session DevNet requise.",
    "no-token": "Connexion Enflesh requise.",
    expired: "Session Enflesh expirée.",
  };
  return NextResponse.json(
    { error: messages[kind], kind },
    { status, headers: { "cache-control": "no-store" } },
  );
}

export async function requireConfig(): Promise<
  { config: EnfleshConfig } | { response: Response }
> {
  const config = enfleshConfig();
  if (!enfleshConfigured(config)) return { response: errorResponse("unconfigured", 503) };
  return { config };
}

/** Identifiant DevNet de la session, ou `null`. */
export async function sessionUserId(): Promise<string | null> {
  try {
    return await currentUserId();
  } catch {
    return null;
  }
}

/** Lit les jetons chiffrés de ce membre, ou `null` (absents, ou d'un autre). */
export async function readTokens(
  request: Request,
  config: EnfleshConfig,
  userId: string,
): Promise<EnfleshTokens | null> {
  const envelope = readCookie(request.headers.get("cookie"), TOKEN_COOKIE);
  const tokens = await openTokens(config.cryptSecret, envelope);
  return tokens?.u === userId ? tokens : null;
}

/**
 * Renvoie un jeton d'accès valide : le cookie, ou un refresh rotatif
 * quand il est expiré. Le refresh token est alors **remplacé** par le
 * nouveau, comme le standard l'exige.
 */
export async function validAccessToken(
  request: Request,
  config: EnfleshConfig,
  userId: string,
): Promise<
  | { tokens: EnfleshTokens; refreshed?: EnfleshTokens }
  | { response: Response }
> {
  const tokens = await readTokens(request, config, userId);
  if (!tokens) return { response: errorResponse("no-token", 401) };
  const verified = await verifyAccessToken(tokens.accessToken, config);
  if (verified) return { tokens };
  if (!tokens.refreshToken) return { response: errorResponse("expired", 401) };
  const refreshed = await refreshTokens(config, tokens.refreshToken);
  if (!refreshed?.accessToken) return { response: errorResponse("expired", 401) };
  const next: EnfleshTokens = {
    u: userId,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken ?? tokens.refreshToken,
    expiresAt: refreshed.expiresIn ? Date.now() + refreshed.expiresIn * 1000 : undefined,
  };
  const checked = await verifyAccessToken(next.accessToken, config);
  if (!checked) return { response: errorResponse("expired", 401) };
  return { tokens: next, refreshed: next };
}

/** Écrit les jetons chiffrés dans le cookie `httpOnly` du navigateur. */
export async function setTokenCookie(
  response: NextResponse,
  request: Request,
  config: EnfleshConfig,
  tokens: EnfleshTokens,
  maxAgeSeconds = 30 * 24 * 60 * 60,
): Promise<void> {
  const sealed = await sealTokens(config.cryptSecret, tokens);
  const secure = publicOriginOf(request).startsWith("https:");
  response.cookies.set(TOKEN_COOKIE, sealed, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/api/enflesh",
    maxAge: maxAgeSeconds,
  });
}

export function clearTokenCookie(response: NextResponse, request: Request): void {
  response.cookies.set(TOKEN_COOKIE, "", {
    httpOnly: true,
    secure: publicOriginOf(request).startsWith("https:"),
    sameSite: "lax",
    path: "/api/enflesh",
    maxAge: 0,
  });
}

function publicOriginOf(request: Request): string {
  try {
    return new URL(request.url).origin;
  } catch {
    return "";
  }
}

/** Réécrit le cookie quand un refresh rotatif a tourné, sinon no-op. */
export async function persistRefreshed(
  response: NextResponse,
  request: Request,
  config: EnfleshConfig,
  access: { refreshed?: EnfleshTokens },
): Promise<NextResponse> {
  if (access.refreshed) {
    await setTokenCookie(response, request, config, access.refreshed);
  }
  return response;
}
