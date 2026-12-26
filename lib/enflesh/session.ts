/**
 * Jetons Enflesh dans un cookie `httpOnly`, chiffrés par le coffre
 * existant (`lib/github/crypto.ts`). Aucun jeton dans la base, aucun
 * jeton dans le navigateur en clair. Le cookie ne vaut que pour les
 * routes `/api/enflesh`.
 */

import { decryptValue, encryptValue } from "@/lib/github/crypto";
import { TOKEN_COOKIE } from "./oauth";

export interface EnfleshTokens {
  /**
   * Le membre DevNet à qui ces jetons appartiennent. Le cookie survit à un
   * changement de compte sur le même navigateur : sans ce champ, le membre
   * suivant lirait la progression du précédent.
   */
  u: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
}

export async function sealTokens(secret: string, tokens: EnfleshTokens): Promise<string> {
  return encryptValue(secret, JSON.stringify(tokens));
}

export async function openTokens(
  secret: string,
  envelope: string | undefined,
): Promise<EnfleshTokens | null> {
  if (!envelope) return null;
  const raw = await decryptValue(secret, envelope);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as EnfleshTokens;
    if (typeof parsed.u !== "string" || !parsed.u) return null;
    if (typeof parsed.accessToken !== "string" || !parsed.accessToken) return null;
    if (parsed.refreshToken !== undefined && typeof parsed.refreshToken !== "string") return null;
    if (parsed.expiresAt !== undefined && typeof parsed.expiresAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export { TOKEN_COOKIE };
