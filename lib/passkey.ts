/** Clés d'accès, côté navigateur : les octets deviennent du texte pour l'envoi. */
import { adoptSession, apiUrl } from "@/lib/rest/client";

export const passkeysHere = () => typeof window !== "undefined" && "PublicKeyCredential" in window && Boolean(navigator.credentials);

const toText = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export async function post<T>(path: string, body: unknown): Promise<{ data: T | null; error: string | null }> {
  try {
    const response = await fetch(apiUrl(path), { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) });
    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    return response.ok ? { data, error: null } : { data: null, error: data.error ?? "Réessaie dans un instant." };
  } catch {
    return { data: null, error: "Pas de connexion. Réessaie quand le réseau revient." };
  }
}

/** La personne a fermé la fenêtre du navigateur : ce n'est pas une erreur. */
const cancelled = (error: unknown) => error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "AbortError");

export async function signInWithPasskey(): Promise<{ ok: boolean; error: string | null }> {
  const asked = await post<{ challenge: string; rpId: string }>("/api/auth/passkey", {});
  if (!asked.data) return { ok: false, error: asked.error };
  try {
    const found = (await navigator.credentials.get({
      publicKey: { challenge: toBytes(asked.data.challenge), rpId: asked.data.rpId, userVerification: "required", timeout: 120_000 },
    })) as PublicKeyCredential | null;
    if (!found) return { ok: false, error: null };
    const answer = found.response as AuthenticatorAssertionResponse;
    const done = await post<{ user: { id: string; email: string }; expiresAt: string }>("/api/auth/passkey", {
      id: found.id, clientData: toText(answer.clientDataJSON), authData: toText(answer.authenticatorData), signature: toText(answer.signature),
    });
    if (!done.data) return { ok: false, error: done.error };
    adoptSession(done.data.user, done.data.expiresAt);
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: cancelled(error) ? null : "Ton appareil n'a pas pu lire la clé." };
  }
}

/** Crée une clé sur cet appareil et l'attache au compte. */
export async function addPasskey(password: string, label: string): Promise<{ ok: boolean; error: string | null }> {
  type Start = { challenge: string; rpId: string; userId: string; name: string; known: string[] };
  const asked = await post<Start>("/api/account/security", { action: "key-start", password });
  if (!asked.data) return { ok: false, error: asked.error };
  try {
    const made = (await navigator.credentials.create({
      publicKey: {
        challenge: toBytes(asked.data.challenge),
        rp: { id: asked.data.rpId, name: "DevNet" },
        user: { id: toBytes(asked.data.userId), name: asked.data.name, displayName: asked.data.name },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        excludeCredentials: asked.data.known.map((id) => ({ type: "public-key" as const, id: toBytes(id) })),
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        attestation: "none",
        timeout: 120_000,
      },
    })) as PublicKeyCredential | null;
    if (!made) return { ok: false, error: null };
    const answer = made.response as AuthenticatorAttestationResponse;
    const key = answer.getPublicKey();
    if (!key) return { ok: false, error: "Ce type de clé n'est pas pris en charge." };
    const done = await post("/api/account/security", {
      action: "key-add", id: made.id, label, clientData: toText(answer.clientDataJSON), authData: toText(answer.getAuthenticatorData()),
      publicKey: toText(key), algorithm: answer.getPublicKeyAlgorithm(),
    });
    return { ok: !done.error, error: done.error };
  } catch (error) {
    if (error instanceof DOMException && error.name === "InvalidStateError") return { ok: false, error: "Cet appareil a déjà une clé pour ce compte." };
    return { ok: false, error: cancelled(error) ? null : "Ton appareil n'a pas pu créer la clé." };
  }
}
