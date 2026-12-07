/**
 * Garde des routes internes d'automatisation.
 *
 * Deux verrous, jamais l'un sans l'autre : le jeton interne (qui parle) et
 * la signature HMAC (ce qui est dit n'a pas été modifié). Fenêtre de cinq
 * minutes, comparaisons en temps constant — les mêmes règles que le Worker,
 * des deux côtés du même canal.
 */
import { createHmac, timingSafeEqual as nodeTimingSafeEqual } from "node:crypto";

export const SIGNATURE_HEADER = "x-devnet-signature";
export const TIMESTAMP_HEADER = "x-devnet-timestamp";
export const MAX_CLOCK_SKEW_SECONDS = 300;

function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return nodeTimingSafeEqual(bufferA, bufferB);
}

export function sign(secret: string, timestamp: string, rawBody: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

export interface GuardResult {
  ok: boolean;
  status?: number;
  error?: string;
}

export function verifyInternalRequest(
  request: Request,
  rawBody: string,
  secrets: { hmacSecret: string; internalToken: string },
  nowSeconds: number = Math.floor(Date.now() / 1000),
): GuardResult {
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token || !safeEqual(token, secrets.internalToken)) {
    return { ok: false, status: 401, error: "jeton interne refusé" };
  }

  const timestamp = request.headers.get(TIMESTAMP_HEADER);
  const signature = request.headers.get(SIGNATURE_HEADER);
  if (!timestamp || !signature) {
    return { ok: false, status: 401, error: "signature absente" };
  }

  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || Math.abs(nowSeconds - seconds) > MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, status: 401, error: "signature expirée" };
  }

  const expected = sign(secrets.hmacSecret, timestamp, rawBody);
  if (!safeEqual(expected, signature)) {
    return { ok: false, status: 401, error: "signature invalide" };
  }

  return { ok: true };
}
