import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "devnet_session";

function secureCookie(): boolean {
  return process.env.NODE_ENV === "production";
}

export async function readSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

/**
 * Le jeton lu dans un en-tête brut, pour les routes qui n'ont pas de
 * contexte de cookies de Next (`/api/auth/desktop/redeem`). Même nom,
 * même origine, même politique : seule la source change.
 */
export function sessionTokenFrom(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() !== SESSION_COOKIE_NAME) continue;
    const value = part.slice(index + 1).trim();
    return value.length > 0 ? value : null;
  }
  return null;
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(),
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(),
    path: "/",
    maxAge: 0,
  });
}

/** Le défi en cours (code ou clé d'accès) : lu par les seules routes de connexion. */
export const CHALLENGE_COOKIE_NAME = "devnet_defi";

export async function setChallengeCookie(token: string, path = "/api/"): Promise<void> {
  const store = await cookies();
  store.set({ name: CHALLENGE_COOKIE_NAME, value: token, httpOnly: true, sameSite: "lax", secure: secureCookie(), path, maxAge: token ? 600 : 0 });
}
export async function readChallengeToken(): Promise<string | null> {
  return (await cookies()).get(CHALLENGE_COOKIE_NAME)?.value ?? null;
}
