/**
 * Vérification des jetons d'accès Enflesh (JWT ES384 ou RS256) via le
 * JWKS du fournisseur OIDC, en WebCrypto natif — aucune dépendance.
 *
 * Le jeton est vérifié **avant** tout appel : signature, `iss`, `aud`,
 * `exp`, `iat`, et `nonce` quand il est attendu. Un jeton qui ne passe
 * pas n'ouvre rien. Le JWKS est mis en cache 10 minutes, avec un
 * rechargement unique si la clé `kid` est inconnue (rotation).
 */

import type { EnfleshConfig } from "./config";

export interface EnfleshAccessToken {
  sub: string;
  iss: string;
  aud: string | string[];
  exp: number;
  iat: number;
  nonce?: string;
  scope?: string;
  clientId?: string;
  [claim: string]: unknown;
}

interface Jwk {
  kty: string;
  kid?: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
  crv?: string;
  x?: string;
  y?: string;
}

/** Enflesh Account signe en ES384 ; WorkOS, qu'il remplace, signait en RS256. */
const SIGNATURES = {
  RS256: { kty: "RSA", key: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, check: { name: "RSASSA-PKCS1-v1_5" } },
  ES384: { kty: "EC", key: { name: "ECDSA", namedCurve: "P-384" }, check: { name: "ECDSA", hash: "SHA-384" } },
} as const;

let jwksCache: { url: string; keys: Jwk[]; at: number } | null = null;
const JWKS_TTL_MS = 10 * 60 * 1000;

async function fetchJwks(url: string, force = false): Promise<Jwk[]> {
  if (!force && jwksCache && jwksCache.url === url && Date.now() - jwksCache.at < JWKS_TTL_MS) {
    return jwksCache.keys;
  }
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`JWKS ${response.status}`);
  const body = (await response.json().catch(() => null)) as { keys?: Jwk[] } | null;
  if (!body || !Array.isArray(body.keys)) throw new Error("JWKS illisible");
  jwksCache = { url, keys: body.keys, at: Date.now() };
  return body.keys;
}

function base64UrlToBytes(value: string): Uint8Array {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function base64UrlToJson<T>(value: string): T {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(value))) as T;
}

async function importKey(jwk: Jwk, alg: keyof typeof SIGNATURES): Promise<CryptoKey> {
  const { kty, key } = SIGNATURES[alg];
  const whole = kty === "RSA" ? jwk.n && jwk.e : jwk.crv === "P-384" && jwk.x && jwk.y;
  /* Le type de clé doit suivre l'algorithme annoncé : jamais l'inverse. */
  if (jwk.kty !== kty || !whole) throw new Error("Clé JWKS inattendue");
  const parts = kty === "RSA" ? { n: jwk.n, e: jwk.e } : { crv: jwk.crv, x: jwk.x, y: jwk.y };
  return crypto.subtle.importKey("jwk", { kty, ...parts, ext: true }, key, true, ["verify"]);
}

function audienceMatches(aud: string | string[] | undefined, audience: string): boolean {
  return Array.isArray(aud) ? aud.includes(audience) : aud === audience;
}

/**
 * Vérifie un jeton d'accès et renvoie ses claims, ou `null` pour toute
 * anomalie. Ne lève jamais : un jeton corrompu est un jeton refusé.
 */
export async function verifyAccessToken(
  token: string,
  config: Pick<EnfleshConfig, "jwksUrl" | "issuer" | "clientId">,
  options: { nonce?: string; now?: number } = {},
): Promise<EnfleshAccessToken | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const header = base64UrlToJson<{ alg?: string; kid?: string }>(parts[0]);
    const alg = header.alg;
    if (alg !== "RS256" && alg !== "ES384") return null;
    const payload = base64UrlToJson<EnfleshAccessToken>(parts[1]);
    if (!payload || typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;

    const now = options.now ?? Math.floor(Date.now() / 1000);
    if (payload.exp <= now) return null;
    if (typeof payload.iat === "number" && payload.iat > now + 60) return null;
    if (payload.iss !== config.issuer) return null;
    if (!audienceMatches(payload.aud, config.clientId)) return null;
    if (options.nonce !== undefined && payload.nonce !== options.nonce) return null;

    const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlToBytes(parts[2]);

    const tryKey = async (keys: Jwk[]): Promise<boolean> => {
      const jwk = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
      if (!jwk) return false;
      return crypto.subtle.verify(
        SIGNATURES[alg].check,
        await importKey(jwk, alg),
        signature as BufferSource,
        signed as BufferSource,
      );
    };

    let ok = await tryKey(await fetchJwks(config.jwksUrl));
    if (!ok && header.kid) ok = await tryKey(await fetchJwks(config.jwksUrl, true));
    return ok ? payload : null;
  } catch {
    return null;
  }
}

export function scopesOf(token: EnfleshAccessToken): string[] {
  return (token.scope ?? "").split(/\s+/).filter(Boolean);
}

export function hasScope(token: EnfleshAccessToken, scope: string): boolean {
  return scopesOf(token).includes(scope);
}
