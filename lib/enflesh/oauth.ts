/**
 * Le flux OAuth 2.1 Enflesh, côté protocole.
 *
 * PKCE S256 obligatoire (standard §3.1), `state` scellé comme GitHub
 * (`lib/github/oauth.ts`) : l'état porte l'utilisateur DevNet, la page
 * de retour et le `code_verifier`, chiffrés par l'enveloppe AES-GCM.
 * Un état falsifié ne s'ouvre pas, donc ne lie jamais un compte
 * Enflesh à un autre utilisateur DevNet.
 *
 * Le jeton d'accès (5 à 15 minutes) et le refresh token rotatif vivent
 * chiffrés dans un cookie `httpOnly` `devnet_enflesh`, path
 * `/api/enflesh`. Le jeton n'est jamais dans la base, jamais dans le
 * navigateur en clair.
 */

import { decryptValue, encryptValue } from "@/lib/github/crypto";
import { ENFLESH_SCOPES, type EnfleshConfig } from "./config";

/** Cookie qui porte les jetons Enflesh chiffrés. */
export const TOKEN_COOKIE = "devnet_enflesh";

/** Cookie qui porte l'état scellé (PKCE + retour) — vivant dix minutes. */
export const STATE_COOKIE = "devnet_enflesh_state";

export const STATE_TTL_MS = 10 * 60 * 1000;

/**
 * Durée de vie du cookie de jetons. Le refresh token est rotatif, mais
 * un cookie qui ne meurt jamais transforme un ordinateur partagé en
 * session permanente : 30 jours, comme GitHub.
 */
export const TOKEN_MAX_AGE = 60 * 60 * 24 * 30;

export interface OAuthState {
  /** L'utilisateur DevNet qui demande la connexion. */
  u: string;
  /** Page de retour après le callback. */
  next: string;
  /** PKCE verifier (S256) — jamais envoyé au navigateur. */
  verifier: string;
  /** `nonce` OIDC, vérifié dans le jeton d'accès. */
  nonce: string;
  /** Code `lnk_…` à échanger au retour, quand le membre en a collé un. */
  ticket?: string;
  /** Date de scellement, en millisecondes. */
  t: number;
}

export async function sealState(secret: string, state: OAuthState): Promise<string> {
  return encryptValue(secret, JSON.stringify(state));
}

export async function openState(
  secret: string,
  envelope: string | undefined,
): Promise<OAuthState | null> {
  if (!envelope) return null;
  const raw = await decryptValue(secret, envelope);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as OAuthState;
    if (
      typeof parsed.u !== "string" ||
      typeof parsed.next !== "string" ||
      typeof parsed.verifier !== "string" ||
      typeof parsed.nonce !== "string" ||
      (parsed.ticket !== undefined && typeof parsed.ticket !== "string") ||
      typeof parsed.t !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function stateExpired(state: OAuthState, now = Date.now()): boolean {
  return now - state.t > STATE_TTL_MS;
}

export function validUserId(value: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,63}$/i.test(value);
}

export function authenticatedUserMatchesRequest(
  requestedUserId: string,
  authenticatedUserId: string | null,
): boolean {
  return Boolean(requestedUserId && authenticatedUserId === requestedUserId);
}

/**
 * La page de retour doit rester **dans** l'application.
 *
 * `//` et `\\` sont refusés parce que les navigateurs les lisent comme
 * un protocole (`//evil.example` = `https://evil.example`).
 */
export function isRelativePath(value: string): boolean {
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  if (value.includes("\\")) return false;
  if (/[\s<>]/.test(value)) return false;
  return true;
}

/** Lit un cookie dans l'en-tête brut, sans dépendance. */
export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) {
      const value = part.slice(eq + 1).trim();
      return value ? value : undefined;
    }
  }
  return undefined;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(out).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Génère un `code_verifier` PKCE (43 à 128 caractères, S256). */
export function generateCodeVerifier(): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(64)));
}

/** Génère un `state` / `nonce` opaque (32 octets). */
export function generateOpaque(): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/** `code_challenge = BASE64URL(SHA-256(verifier))`. */
export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return bytesToBase64Url(new Uint8Array(digest));
}

export function authorizeUrl(input: {
  config: EnfleshConfig;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  nonce: string;
  scope?: readonly string[];
}): string {
  const url = new URL(input.config.authorizeUrl);
  url.searchParams.set("client_id", input.config.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("scope", (input.scope ?? ENFLESH_SCOPES).join(" "));
  url.searchParams.set("state", input.state);
  url.searchParams.set("nonce", input.nonce);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

/**
 * L'URL publique de l'application, telle que le navigateur la voit.
 *
 * `APP_PUBLIC_ORIGIN` est la source de vérité en production ; les
 * en-têtes forwarded ne sont acceptés qu'en développement.
 */
export function publicOrigin(
  request: Request,
  environment: { nodeEnv?: string; configuredOrigin?: string } = {
    nodeEnv: process.env.NODE_ENV,
    configuredOrigin: process.env.APP_PUBLIC_ORIGIN,
  },
): string {
  const configured = environment.configuredOrigin?.trim();
  if (configured) {
    let url: URL;
    try {
      url = new URL(configured);
    } catch {
      throw new Error("APP_PUBLIC_ORIGIN doit être une origine HTTP(S) absolue.");
    }
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      throw new Error("APP_PUBLIC_ORIGIN doit contenir uniquement une origine HTTP(S).");
    }
    return url.origin;
  }
  if (environment.nodeEnv === "production") {
    throw new Error("APP_PUBLIC_ORIGIN doit être configurée en production.");
  }
  const headers = request.headers;
  const proto = (headers.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  const host = (headers.get("x-forwarded-host") ?? "").split(",")[0].trim();
  if (host) {
    const scheme = proto || "https";
    if (scheme !== "http" && scheme !== "https") return "";
    try {
      const forwarded = new URL(`${scheme}://${host}`);
      if (
        forwarded.username ||
        forwarded.password ||
        forwarded.pathname !== "/" ||
        forwarded.search ||
        forwarded.hash
      ) {
        return "";
      }
      return forwarded.origin;
    } catch {
      return "";
    }
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return "";
  }
}

export function base64UrlToUtf8(value: string): string {
  return new TextDecoder().decode(base64UrlToBytes(value));
}
