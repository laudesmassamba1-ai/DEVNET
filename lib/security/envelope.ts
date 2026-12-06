const PREFIX = "devnet:rsa-oaep:v1";
const AAD_PREFIX = `${PREFIX}:`;
const KEY_ID_PATTERN = /^[A-Za-z0-9._-]{1,32}$/;
const MAX_PLAINTEXT_BYTES = 1_048_576;
const MIN_RSA_MODULUS_BITS = 2048;
const DEK_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface EnvelopeKeyring {
  keyId: string;
  publicKey?: CryptoKey;
  privateKey?: CryptoKey;
}

function env(name: string): string {
  return typeof process === "undefined" ? "" : process.env[name]?.trim() ?? "";
}

function normalizePem(value: string): string {
  return value.trim().replace(/\\n/g, "\n");
}

function pemDer(pem: string, label: string): Uint8Array | null {
  const normalized = normalizePem(pem);
  const begin = `-----BEGIN ${label}-----`;
  const end = `-----END ${label}-----`;
  const start = normalized.indexOf(begin);
  const stop = normalized.indexOf(end);
  if (start === -1 || stop === -1 || stop <= start) return null;

  const body = normalized.slice(start + begin.length, stop).replace(/\s+/g, "");
  if (!body || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return null;

  try {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

function toArrayBuffer(value: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(value.byteLength);
  copy.set(value);
  return copy.buffer;
}

function modulusBits(key: CryptoKey): number {
  return (key.algorithm as RsaHashedKeyAlgorithm).modulusLength ?? 0;
}

export async function importEnvelopePublicKeyPem(pem: string): Promise<CryptoKey | null> {
  const der = pemDer(pem, "PUBLIC KEY");
  if (!der) return null;

  try {
    const key = await crypto.subtle.importKey(
      "spki",
      toArrayBuffer(der),
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["encrypt"],
    );
    return modulusBits(key) >= MIN_RSA_MODULUS_BITS ? key : null;
  } catch {
    return null;
  }
}

export async function importEnvelopePrivateKeyPem(pem: string): Promise<CryptoKey | null> {
  const der = pemDer(pem, "PRIVATE KEY");
  if (!der) return null;

  try {
    const key = await crypto.subtle.importKey(
      "pkcs8",
      toArrayBuffer(der),
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["decrypt"],
    );
    return modulusBits(key) >= MIN_RSA_MODULUS_BITS ? key : null;
  } catch {
    return null;
  }
}

export function createEnvelopeKeyring(input: {
  keyId: string;
  publicKey?: CryptoKey;
  privateKey?: CryptoKey;
}): EnvelopeKeyring {
  if (!KEY_ID_PATTERN.test(input.keyId)) {
    throw new Error("Invalid envelope key id");
  }
  if (!input.publicKey && !input.privateKey) {
    throw new Error("Envelope keyring is empty");
  }
  if (input.publicKey && modulusBits(input.publicKey) < MIN_RSA_MODULUS_BITS) {
    throw new Error("Envelope public key is too small");
  }
  if (input.privateKey && modulusBits(input.privateKey) < MIN_RSA_MODULUS_BITS) {
    throw new Error("Envelope private key is too small");
  }
  return {
    keyId: input.keyId,
    publicKey: input.publicKey,
    privateKey: input.privateKey,
  };
}

let cachedFingerprint = "";
let cachedKeyring: EnvelopeKeyring | null = null;

export async function loadEnvelopeKeyring(): Promise<EnvelopeKeyring | null> {
  const keyId = env("DATA_ENCRYPTION_KEY_ID") || "v1";
  const publicPem = env("DATA_ENCRYPTION_PUBLIC_KEY");
  const privatePem = env("DATA_ENCRYPTION_PRIVATE_KEY");
  const fingerprint = `${keyId}\u0000${publicPem}\u0000${privatePem}`;

  if (fingerprint === cachedFingerprint) return cachedKeyring;
  cachedFingerprint = fingerprint;

  if ((!publicPem && !privatePem) || !KEY_ID_PATTERN.test(keyId)) {
    cachedKeyring = null;
    return null;
  }

  const publicKey = publicPem ? await importEnvelopePublicKeyPem(publicPem) : undefined;
  const privateKey = privatePem ? await importEnvelopePrivateKeyPem(privatePem) : undefined;

  if ((publicPem && !publicKey) || (privatePem && !privateKey)) {
    cachedKeyring = null;
    return null;
  }

  try {
    cachedKeyring = createEnvelopeKeyring({
      keyId,
      publicKey: publicKey ?? undefined,
      privateKey: privateKey ?? undefined,
    });
  } catch {
    cachedKeyring = null;
  }
  return cachedKeyring;
}

export function hasEnvelopeKeyPair(): boolean {
  return Boolean(
    env("DATA_ENCRYPTION_PUBLIC_KEY") && env("DATA_ENCRYPTION_PRIVATE_KEY"),
  );
}

export function isEnvelope(value: string): boolean {
  return value.startsWith(`${PREFIX}:`);
}

export async function sealEnvelope(
  plaintext: string,
  keyring?: EnvelopeKeyring | null,
): Promise<string> {
  const active = keyring ?? (await loadEnvelopeKeyring());
  if (!active?.publicKey) {
    throw new Error("Envelope public key is not configured");
  }

  const bytes = encoder.encode(plaintext);
  if (bytes.byteLength > MAX_PLAINTEXT_BYTES) {
    throw new Error("Envelope plaintext is too large");
  }

  const dek = crypto.getRandomValues(new Uint8Array(DEK_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const aes = await crypto.subtle.importKey("raw", dek, { name: "AES-GCM" }, false, [
    "encrypt",
  ]);
  const aad = encoder.encode(`${AAD_PREFIX}${active.keyId}`);
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad, tagLength: 128 },
    aes,
    bytes,
  );
  const wrapped = await crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    active.publicKey,
    dek,
  );

  return [
    PREFIX,
    active.keyId,
    toBase64Url(new Uint8Array(wrapped)),
    toBase64Url(iv),
    toBase64Url(new Uint8Array(cipher)),
  ].join(":");
}

export async function openEnvelope(
  envelope: string,
  keyring?: EnvelopeKeyring | null,
): Promise<string | null> {
  const active = keyring ?? (await loadEnvelopeKeyring());
  if (!active?.privateKey) return null;

  const parts = envelope.split(":");
  if (parts.length !== 7) return null;
  if (parts[0] !== "devnet" || parts[1] !== "rsa-oaep" || parts[2] !== "v1") {
    return null;
  }
  if (parts[3] !== active.keyId) return null;

  try {
    const wrapped = fromBase64Url(parts[4]);
    const iv = fromBase64Url(parts[5]);
    const cipher = fromBase64Url(parts[6]);
    if (!wrapped.length || iv.length !== IV_BYTES || cipher.length < TAG_BYTES) {
      return null;
    }

    const dek = await crypto.subtle.decrypt(
      { name: "RSA-OAEP" },
      active.privateKey,
      toArrayBuffer(wrapped),
    );
    if (dek.byteLength !== DEK_BYTES) return null;

    const aes = await crypto.subtle.importKey("raw", dek, { name: "AES-GCM" }, false, [
      "decrypt",
    ]);
    const aad = encoder.encode(`${AAD_PREFIX}${active.keyId}`);
    const plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
        tagLength: 128,
      },
      aes,
      toArrayBuffer(cipher),
    );
    return decoder.decode(plain);
  } catch {
    return null;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let out = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    out += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(out).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1) {
    throw new Error("Invalid base64url value");
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
