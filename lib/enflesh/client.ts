/**
 * Client de la passerelle Enflesh API Standard v1.
 *
 * Serveur uniquement : le jeton d'accès Enflesh ne traverse jamais le
 * navigateur. Les erreurs suivent RFC 9457 (`application/problem+json`)
 * avec un `code` stable. `404` sur `/v1/me` ou sur un résumé signifie
 * « non lié » — pas une erreur serveur. `401`/`403`/`429` ne se
 * retentent jamais en boucle.
 */

import { hasScope, type EnfleshAccessToken } from "./jwt";
import type { EnfleshConfig } from "./config";

export interface EnfleshProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  requestId?: string;
  retryAfter?: number;
}

export type EnfleshResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; status: number; problem: EnfleshProblem; requestId?: string };

export interface EnfleshIdentity {
  id: string;
  createdAt?: string;
}

export interface EnfleshProfile {
  displayName: string | null;
  avatarUrl: string | null;
  updatedAt: string | null;
}

export interface EnfleshShift180Summary {
  schemaVersion: "1";
  product: "shift180";
  subject: { id: string };
  summary: {
    completedCount: number;
    totalDays: number;
    currentDay: number;
    calendarStreak: number;
    lastCompletedDay: number | null;
    updatedAt: string | null;
  };
  generatedAt: string;
}

export interface EnfleshProgressWrite {
  dayNumber: number;
  completed: boolean;
  completedAt: string | null;
  newlyCompleted: boolean;
}

export interface EnfleshLinkResult {
  product: "shift180";
  linked: boolean;
  enfleshUserId: string;
}

async function parseProblem(response: Response): Promise<EnfleshProblem> {
  const body = (await response.json().catch(() => null)) as EnfleshProblem | null;
  return body ?? { status: response.status };
}

export async function enfleshRequest<T>(
  config: EnfleshConfig,
  token: string,
  path: string,
  init: {
    method?: string;
    body?: unknown;
    idempotencyKey?: string;
    signal?: AbortSignal;
  } = {},
): Promise<EnfleshResult<T>> {
  const response = await fetch(`${config.baseUrl}${path}`, {
    method: init.method ?? "GET",
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/json",
      ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(init.idempotencyKey ? { "idempotency-key": init.idempotencyKey } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
    cache: "no-store",
  });
  const requestId = response.headers.get("x-request-id") ?? undefined;
  if (!response.ok) {
    return { ok: false, status: response.status, problem: await parseProblem(response), requestId };
  }
  if (response.status === 204) return { ok: true, data: undefined as T, status: 204 };
  const data = (await response.json().catch(() => null)) as T | null;
  if (data === null) return { ok: false, status: 502, problem: { status: 502, code: "upstream_error" }, requestId };
  return { ok: true, data, status: response.status };
}

export function getMe(config: EnfleshConfig, token: string) {
  return enfleshRequest<EnfleshIdentity>(config, token, "/v1/me");
}

export function getProfile(config: EnfleshConfig, token: string) {
  return enfleshRequest<EnfleshProfile>(config, token, "/v1/me/profile");
}

export function getShift180Summary(config: EnfleshConfig, token: string) {
  return enfleshRequest<EnfleshShift180Summary>(
    config,
    token,
    "/v1/products/shift180/me/summary",
  );
}

export function writeShift180Progress(
  config: EnfleshConfig,
  token: string,
  day: number,
  completed: boolean,
  idempotencyKey?: string,
) {
  return enfleshRequest<EnfleshProgressWrite>(
    config,
    token,
    `/v1/products/shift180/me/progress/${day}`,
    { method: "PUT", body: { completed }, idempotencyKey },
  );
}

export function linkShift180(
  config: EnfleshConfig,
  token: string,
  ticket: string,
  idempotencyKey?: string,
) {
  return enfleshRequest<EnfleshLinkResult>(
    config,
    token,
    "/v1/products/shift180/me/link",
    { method: "POST", body: { ticket }, idempotencyKey },
  );
}

export function revokeConnection(
  config: EnfleshConfig,
  token: string,
  clientId: string,
) {
  return enfleshRequest<unknown>(
    config,
    token,
    `/v1/me/connections/${encodeURIComponent(clientId)}`,
    { method: "DELETE" },
  );
}

export function isUnlinked(result: EnfleshResult<unknown>): boolean {
  return !result.ok && (result.status === 404 || result.problem.code === "account_not_linked");
}

/** L'accès a été retiré ou n'a jamais été accordé : seule une nouvelle connexion le rend. */
export function needsConsent(result: EnfleshResult<unknown>): boolean {
  return (
    !result.ok &&
    (result.status === 401 ||
      result.problem.code === "consent_required" ||
      result.problem.code === "connection_revoked")
  );
}

export function requireScope(
  token: EnfleshAccessToken,
  scope: string,
): EnfleshResult<never> | null {
  if (hasScope(token, scope)) return null;
  return {
    ok: false,
    status: 403,
    problem: { status: 403, code: "insufficient_scope", title: "Scope manquant" },
  };
}

export interface TokenResponse {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  scope?: string;
}

export async function exchangeCode(
  config: EnfleshConfig,
  input: { code: string; verifier: string; redirectUri: string },
): Promise<TokenResponse | null> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code: input.code,
    redirect_uri: input.redirectUri,
    code_verifier: input.verifier,
  });
  return tokenRequest(config, body);
}

export async function refreshTokens(
  config: EnfleshConfig,
  refreshToken: string,
): Promise<TokenResponse | null> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: refreshToken,
  });
  return tokenRequest(config, body);
}

async function tokenRequest(
  config: EnfleshConfig,
  body: URLSearchParams,
): Promise<TokenResponse | null> {
  try {
    const response = await fetch(config.tokenUrl, {
      method: "POST",
      /* Enflesh Account ne lit que du JSON (vérifié le 28/12/2026). */
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(Object.fromEntries(body)),
    });
    if (!response.ok) return null;
    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!data || typeof data.access_token !== "string") return null;
    return {
      accessToken: data.access_token,
      refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : undefined,
      expiresIn: typeof data.expires_in === "number" ? data.expires_in : undefined,
      scope: typeof data.scope === "string" ? data.scope : undefined,
    };
  } catch {
    return null;
  }
}
