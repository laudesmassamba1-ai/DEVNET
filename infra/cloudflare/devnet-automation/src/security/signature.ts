/**
 * Signature HMAC-SHA256 des échanges Worker ↔ backend.
 *
 * En-têtes :
 *   X-DEVNET-Timestamp  — secondes Unix
 *   X-DEVNET-Signature  — hex(hmac-sha256(secret, `${timestamp}.${body}`))
 *
 * Fenêtre de validité : cinq minutes dans les deux sens. Une signature se
 * compare en temps constant : une comparaison naïve laisse filtrer le
 * secret octet par octet.
 */

export const SIGNATURE_HEADER = "X-DEVNET-Signature";
export const TIMESTAMP_HEADER = "X-DEVNET-Timestamp";
export const MAX_CLOCK_SKEW_SECONDS = 300;

const encoder = new TextEncoder();

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** Empreinte SHA-256 d'un corps : consignée au lieu du contenu. */
export async function sha256Hex(rawBody: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawBody));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Calcule la signature d'un corps pour un horodatage donné. */
export async function sign(
  secret: string,
  timestamp: string,
  rawBody: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${timestamp}.${rawBody}`),
  );
  return hex(mac);
}

/** Comparaison en temps constant, quelle que soit la longueur des deux côtés. */
export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  // On compare toujours sur la longueur maximale : aucune longueur ne se
  // devine par le temps de réponse.
  const length = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length === bBytes.length ? 0 : 1;
  for (let i = 0; i < length; i += 1) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

export interface VerifyResult {
  ok: boolean;
  reason?: "absent" | "expire" | "invalide";
}

/** Vérifie une requête entrante contre le secret partagé. */
export async function verify(
  secret: string,
  headers: Headers,
  rawBody: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<VerifyResult> {
  const timestamp = headers.get(TIMESTAMP_HEADER);
  const signature = headers.get(SIGNATURE_HEADER);
  if (!timestamp || !signature) return { ok: false, reason: "absent" };

  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds)) return { ok: false, reason: "invalide" };
  if (Math.abs(nowSeconds - seconds) > MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, reason: "expire" };
  }

  const expected = await sign(secret, timestamp, rawBody);
  return timingSafeEqual(expected, signature)
    ? { ok: true }
    : { ok: false, reason: "invalide" };
}
