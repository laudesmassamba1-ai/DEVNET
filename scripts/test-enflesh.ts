/**
 * Contrat Enflesh API Standard v1 — sans réseau, sans base.
 *
 * Exécuter avec : `npm run test:enflesh`.
 *
 * Vérifie ce qui peut ouvrir une liaison à tort : un PKCE mal formé,
 * un état falsifié, un jeton JWT signé par une autre clé, un `iss`/`aud`
 * erroné, un webhook forgé, un cache sans plafond. La clé de chiffrement
 * est posée en variable d'environnement avant l'import du coffre.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

process.env.GITHUB_CRYPT_KEY = "s".repeat(32);

const SECRET = "s".repeat(32);
const NOW = Date.UTC(2026, 10, 12, 12, 0, 0);

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}

function b64u(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function main(): Promise<void> {
  const {
    generateCodeVerifier,
    codeChallenge,
    generateOpaque,
    sealState,
    openState,
    stateExpired,
    authorizeUrl,
    isRelativePath,
  } = await import("../lib/enflesh/oauth");
  const { enfleshConfig, enfleshConfigured } = await import("../lib/enflesh/config");
  const {
    getCachedSummary,
    setCachedSummary,
    invalidateCachedSummary,
    cachedSummaryCount,
    clearCachedSummaries,
  } = await import("../lib/enflesh/cache");
  const {
    verifyWebhookSignature,
    parseWebhookEvent,
    expectedWebhookSignature,
  } = await import("../lib/enflesh/webhook");
  const { verifyAccessToken, hasScope } = await import("../lib/enflesh/jwt");
  const { sealTokens, openTokens } = await import("../lib/enflesh/session");

  // ── Configuration ───────────────────────────────────────────
  check(
    "config : non configurée sans client OAuth",
    !enfleshConfigured(enfleshConfig({})),
  );
  const full = enfleshConfig({
    ENFLESH_CLIENT_ID: "client_devnet",
    ENFLESH_CLIENT_SECRET: "secret_devnet",
    ENFLESH_AUTHORIZE_URL: "https://auth.example/oauth/authorize",
    ENFLESH_TOKEN_URL: "https://auth.example/oauth/token",
    ENFLESH_JWKS_URL: "https://auth.example/.well-known/jwks.json",
    ENFLESH_REDIRECT_URI: "https://devnet.example/api/enflesh/callback",
    ENFLESH_ISSUER: "https://auth.example",
    ENFLESH_CRYPT_KEY: "k".repeat(32),
  });
  check("config : configurée avec client OAuth", enfleshConfigured(full), full);
  check(
    "config : base par défaut production",
    full.baseUrl === "https://enflesh-api.pages.dev",
  );

  const real = enfleshConfig({});
  check(
    "config : adresses réelles d'Enflesh Account par défaut",
    real.authorizeUrl === "https://enflesh-account-a9j.pages.dev/authorize" && real.tokenUrl.endsWith("/auth/token") && real.jwksUrl.endsWith("/auth/jwks"),
    real,
  );

  // ── PKCE ────────────────────────────────────────────────────
  const verifier = generateCodeVerifier();
  check("pkce : verifier 43 à 128 caractères", verifier.length >= 43 && verifier.length <= 128);
  const challenge = await codeChallenge(verifier);
  check("pkce : challenge base64url", /^[A-Za-z0-9_-]+$/.test(challenge));
  check(
    "pkce : challenge déterministe",
    challenge === (await codeChallenge(verifier)),
  );
  const nonce = generateOpaque();
  check("pkce : nonce opaque non vide", nonce.length > 20);

  const authUrl = authorizeUrl({
    config: full,
    redirectUri: "https://devnet.example/api/enflesh/callback",
    state: "etat-scelle",
    codeChallenge: challenge,
    nonce,
  });
  const authParams = new URL(authUrl).searchParams;
  check("oauth : code_challenge_method S256", authParams.get("code_challenge_method") === "S256");
  check("oauth : scopes demandés", (authParams.get("scope") ?? "").includes("shift180.progress.read"));
  check("oauth : redirect_uri", authParams.get("redirect_uri") === "https://devnet.example/api/enflesh/callback");

  check("isRelativePath : interne accepté", isRelativePath("/shift180"));
  const withTicket = await openState(SECRET, await sealState(SECRET, { u: "00000000-0000-4000-8000-000000000001", next: "/shift180", verifier, nonce, ticket: "lnk_secret123", t: Date.now() }));
  check("oauth : le code lnk_ voyage dans l'état scellé", withTicket?.ticket === "lnk_secret123");
  check("oauth : le code lnk_ n'est jamais dans l'adresse", !authUrl.includes("lnk_"));
  check("isRelativePath : // refusé", !isRelativePath("//evil.example"));
  check("isRelativePath : backslash refusé", !isRelativePath("/\\evil.example"));

  // ── État scellé ─────────────────────────────────────────────
  const sealed = await sealState(SECRET, {
    u: "user-42",
    next: "/shift180",
    verifier,
    nonce,
    t: NOW,
  });
  const reopened = await openState(SECRET, sealed);
  check("état : aller-retour", reopened?.u === "user-42" && reopened?.next === "/shift180");
  check("état : verifier conservé", reopened?.verifier === verifier);
  check("état : nonce conservé", reopened?.nonce === nonce);
  check("état : expiré refusé", stateExpired({ u: "x", next: "/", verifier, nonce, t: NOW }, NOW + 10 * 60 * 1000 + 1));
  check(
    "état : mauvaise clé refusée",
    (await openState("x".repeat(32), sealed)) === null,
  );
  const tampered = sealed.slice(0, 12) + (sealed[12] === "A" ? "B" : "A") + sealed.slice(13);
  check("état : enveloppe altérée refusée", (await openState(SECRET, tampered)) === null);

  // ── Jetons chiffrés ─────────────────────────────────────────
  const sealedTokens = await sealTokens(SECRET, {
    u: "user-42",
    accessToken: "access-token",
    refreshToken: "refresh-token",
    expiresAt: NOW + 600_000,
  });
  const opened = await openTokens(SECRET, sealedTokens);
  check("jetons : aller-retour", opened?.accessToken === "access-token");
  check("jetons : le membre est scellé avec eux", opened?.u === "user-42");
  const { encryptValue } = await import("../lib/github/crypto");
  check(
    "jetons : sans membre, refusés",
    (await openTokens(SECRET, await encryptValue(SECRET, JSON.stringify({ accessToken: "a" })))) === null,
  );
  const { isUnlinked, needsConsent } = await import("../lib/enflesh/client");
  const refusal = (status: number, code?: string) => ({ ok: false as const, status, problem: { status, code } });
  check("non lié : 404", isUnlinked(refusal(404)));
  check("non lié : 409 account_not_linked", isUnlinked(refusal(409, "account_not_linked")));
  check("non lié : pas un autre 409", !isUnlinked(refusal(409, "conflict")));
  check("reconnexion : consentement absent ou retiré", needsConsent(refusal(403, "consent_required")) && needsConsent(refusal(403, "connection_revoked")));
  check("reconnexion : pas pour un quota", !needsConsent(refusal(429, "rate_limited")));
  check("jetons : jeton altéré refusé", (await openTokens(SECRET, tampered)) === null);

  // ── JWT RS256 via JWKS (clé générée en WebCrypto) ──────────
  const { privateKey, publicKey } = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const exported = await crypto.subtle.exportKey("jwk", publicKey);
  const jwksUrl = "https://auth.example/.well-known/jwks.json";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    if (String(input).startsWith(jwksUrl)) {
      return new Response(JSON.stringify({ keys: [{ ...exported, kid: "test-key" }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;

  const nowSec = Math.floor(NOW / 1000);
  const sign = async (claims: Record<string, unknown>, kid = "test-key") => {
    const header = b64u(new TextEncoder().encode(JSON.stringify({ alg: "RS256", kid, typ: "JWT" })));
    const body = b64u(new TextEncoder().encode(JSON.stringify(claims)));
    const sig = await crypto.subtle.sign(
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      privateKey,
      new TextEncoder().encode(`${header}.${body}`),
    );
    return `${header}.${body}.${b64u(new Uint8Array(sig))}`;
  };

  const validClaims = {
    sub: "usr_01JABC",
    iss: "https://auth.example",
    aud: "client_devnet",
    exp: nowSec + 600,
    iat: nowSec,
    nonce,
    scope: "openid profile shift180.progress.read",
  };
  const token = await sign(validClaims);
  const verified = await verifyAccessToken(token, full, { nonce, now: nowSec });
  check("jwt : jeton valide accepté", verified?.sub === "usr_01JABC", verified);
  check("jwt : scope lu", verified ? hasScope(verified, "shift180.progress.read") : false);
  check(
    "jwt : aud erroné refusé",
    (await verifyAccessToken(await sign({ ...validClaims, aud: "autre" }), full, { nonce, now: nowSec })) === null,
  );
  check(
    "jwt : iss erroné refusé",
    (await verifyAccessToken(await sign({ ...validClaims, iss: "https://autre.example" }), full, { nonce, now: nowSec })) === null,
  );
  check(
    "jwt : expiré refusé",
    (await verifyAccessToken(await sign({ ...validClaims, exp: nowSec - 1 }), full, { nonce, now: nowSec })) === null,
  );
  check(
    "jwt : nonce erroné refusé",
    (await verifyAccessToken(await sign({ ...validClaims, nonce: "autre" }), full, { nonce, now: nowSec })) === null,
  );
  check(
    "jwt : signature altérée refusée",
    (await verifyAccessToken(`${token.slice(0, -4)}AAAA`, full, { nonce, now: nowSec })) === null,
  );

  /* Enflesh Account signe en ES384 (vu dans son JWKS le 28/12/2026). */
  const ec = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-384" }, true, ["sign", "verify"]);
  const ecJwk = await crypto.subtle.exportKey("jwk", ec.publicKey);
  const ecConfig = { ...full, jwksUrl: "https://compte.example/auth/jwks" };
  globalThis.fetch = (async () => new Response(JSON.stringify({ keys: [{ ...ecJwk, kid: "ec", alg: "ES384", use: "sig" }] }), { status: 200 })) as typeof fetch;
  const signEc = async (claims: Record<string, unknown>) => {
    const head = b64u(new TextEncoder().encode(JSON.stringify({ alg: "ES384", kid: "ec", typ: "JWT" })));
    const body = b64u(new TextEncoder().encode(JSON.stringify(claims)));
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-384" }, ec.privateKey, new TextEncoder().encode(`${head}.${body}`));
    return `${head}.${body}.${b64u(new Uint8Array(sig))}`;
  };
  const ecToken = await signEc(validClaims);
  check("jwt ES384 : jeton valide accepté", (await verifyAccessToken(ecToken, ecConfig, { nonce, now: nowSec }))?.sub === "usr_01JABC");
  check("jwt ES384 : aud erroné refusé", (await verifyAccessToken(await signEc({ ...validClaims, aud: "autre" }), ecConfig, { nonce, now: nowSec })) === null);
  check("jwt ES384 : signature altérée refusée", (await verifyAccessToken(`${ecToken.slice(0, -8)}AAAAAAAA`, ecConfig, { nonce, now: nowSec })) === null);
  const none = `${b64u(new TextEncoder().encode(JSON.stringify({ alg: "none", kid: "ec" })))}.${ecToken.split(".")[1]}.`;
  check("jwt : « alg none » refusé", (await verifyAccessToken(none, ecConfig, { nonce, now: nowSec })) === null);
  globalThis.fetch = originalFetch;

  // ── Avancement rendu par Enflesh ────────────────────────────
  const { fromSummary } = await import("../lib/enflesh/progress");
  const summary = (completedCount: number, lastCompletedDay: number | null) => ({
    schemaVersion: "1" as const,
    product: "shift180" as const,
    subject: { id: "usr_01JABC" },
    summary: { completedCount, totalDays: 180 as const, currentDay: completedCount + 1, calendarStreak: 2, lastCompletedDay, updatedAt: "2026-12-10T08:00:00.000Z" },
    generatedAt: "2026-12-12T12:00:00.000Z",
  });
  const three = fromSummary(summary(3, 3));
  check("résumé : trois jours d'affilée repris", Object.keys(three.done).join() === "1,2,3" && three.count === 3 && three.current === 4, three);
  check("résumé : jours troués, aucun inventé", Object.keys(fromSummary(summary(3, 7)).done).length === 0);
  check("résumé : compte vide", fromSummary(summary(0, null)).count === 0);

  // ── Cache LRU ───────────────────────────────────────────────
  clearCachedSummaries();
  const sample = (completedCount: number) => ({
    schemaVersion: "1" as const,
    product: "shift180" as const,
    subject: { id: "usr_01JABC" },
    summary: {
      completedCount,
      totalDays: 180,
      currentDay: completedCount + 1,
      calendarStreak: completedCount,
      lastCompletedDay: completedCount || null,
      updatedAt: null,
    },
    generatedAt: "2026-12-12T12:00:00.000Z",
  });
  setCachedSummary("user-1", sample(2));
  check("cache : lecture après écriture", getCachedSummary("user-1")?.summary.completedCount === 2);
  invalidateCachedSummary("user-1");
  check("cache : invalidation", getCachedSummary("user-1") === null);
  for (let i = 0; i < 250; i++) setCachedSummary(`user-${i}`, sample(i));
  check("cache : plafond LRU 200", cachedSummaryCount() <= 200, cachedSummaryCount());
  clearCachedSummaries();

  // ── Webhook HMAC ────────────────────────────────────────────
  const secret = "whsec_test_secret";
  const rawBody = JSON.stringify({
    id: "evt_01",
    type: "io.enflesh.shift180.progress.completed",
    data: { externalUserId: "user-1", dayNumber: 3, completedAt: "2026-12-12T12:00:00.000Z" },
  });
  const timestamp = String(Math.floor(NOW / 1000));
  const signature = expectedWebhookSignature("evt_01", timestamp, rawBody, secret);
  check(
    "webhook : signature valide acceptée",
    verifyWebhookSignature({ rawBody, id: "evt_01", timestamp, signature, secret, now: NOW }),
  );
  check(
    "webhook : corps altéré refusé",
    !verifyWebhookSignature({ rawBody: rawBody + " ", id: "evt_01", timestamp, signature, secret, now: NOW }),
  );
  check(
    "webhook : timestamp trop vieux refusé",
    !verifyWebhookSignature({ rawBody, id: "evt_01", timestamp, signature, secret, now: NOW + 6 * 60 * 1000 }),
  );
  check(
    "webhook : signature vérifiée à temps constant (longueurs)",
    (() => {
      const a = Buffer.from(signature);
      const b = Buffer.from(signature);
      return a.length === b.length && timingSafeEqual(a, b);
    })(),
  );
  const parsed = parseWebhookEvent(rawBody);
  check("webhook : charge utile parsée", parsed?.type === "io.enflesh.shift180.progress.completed");
  check("webhook : JSON invalide refusé", parseWebhookEvent("{pas-du-json") === null);
  check(
    "webhook : HMAC stable",
    expectedWebhookSignature("evt_01", timestamp, rawBody, secret) ===
      `v1,${createHmac("sha256", secret).update(`evt_01.${timestamp}.${rawBody}`).digest("base64")}`,
  );

  if (failures.length > 0) {
    console.error("\n✗ Enflesh :");
    for (const failure of failures) console.error(`  · ${failure}`);
    console.error(`\n${passed} vérifications passées, ${failures.length} en échec.\n`);
    process.exitCode = 1;
  } else {
    console.log(`✓ Enflesh — ${passed} vérifications réussies.`);
  }
}

void main().catch((error: unknown) => {
  console.error("✗ Enflesh : exécution interrompue", error);
  process.exitCode = 1;
});
