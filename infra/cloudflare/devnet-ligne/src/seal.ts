/** Billets et signatures partagés avec l'application (`lib/news/line.ts`). */
const encoder = new TextEncoder();
const SKEW_S = 300;

async function hmac(secret: string, text: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
}

const hex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Compare sans que la durée révèle où se trouve la différence. */
function same(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export async function readTicket(secret: string, ticket: string | null, now = Date.now()): Promise<string | null> {
  const [body, seal, rest] = (ticket ?? "").split(".");
  if (!body || !seal || rest !== undefined || body.length > 400) return null;
  if (!same(seal, base64url(await hmac(secret, `ticket.${body}`)))) return null;
  try {
    const { u, x } = JSON.parse(atob(body.replace(/-/g, "+").replace(/_/g, "/"))) as { u?: unknown; x?: unknown };
    return typeof u === "string" && /^[\w-]{1,64}$/.test(u) && typeof x === "number" && x * 1000 > now ? u : null;
  } catch {
    return null;
  }
}

export async function signedByApp(secret: string, headers: Headers, body: string, now = Date.now()): Promise<boolean> {
  const stamp = headers.get("x-devnet-timestamp") ?? "";
  if (!/^\d{1,12}$/.test(stamp) || Math.abs(now / 1000 - Number(stamp)) > SKEW_S) return false;
  return same(headers.get("x-devnet-signature") ?? "", hex(await hmac(secret, `${stamp}.${body}`)));
}
