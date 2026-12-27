/**
 * Clés d'accès (WebAuthn) : vérification côté serveur — module pur.
 *
 * L'attestation n'est pas demandée : savoir quel fabricant a produit la clé ne
 * sert à rien ici. Le navigateur rend la clé publique au format SPKI, que Node
 * sait lire sans décodeur CBOR.
 */
import { createHash, createPublicKey, verify } from "node:crypto";

const sha256 = (data: Uint8Array | string) => createHash("sha256").update(data).digest();
const bytes = (value: string) => Buffer.from(value, "base64url");

export type Expected = { challenge: string; origin: string; rpId: string };

function checkClientData(raw: Buffer, type: string, expected: Expected): void {
  const data = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;
  if (data.type !== type) throw new Error("type");
  if (data.challenge !== expected.challenge) throw new Error("défi");
  if (data.origin !== expected.origin || data.crossOrigin === true) throw new Error("origine");
}

function readAuthData(raw: Buffer, rpId: string) {
  if (raw.length < 37 || !raw.subarray(0, 32).equals(sha256(rpId))) throw new Error("site");
  const flags = raw[32];
  // Présence et vérification (empreinte, visage, code) : la clé vaut deux
  // facteurs à cette seule condition.
  if ((flags & 1) === 0 || (flags & 4) === 0) throw new Error("vérification");
  return { flags, counter: raw.readUInt32BE(33), rest: raw.subarray(37) };
}

export type NewKey = { credentialId: string; publicKey: string; algorithm: number; counter: number };

export function checkRegistration(
  input: { id: string; clientData: string; authData: string; publicKey: string; algorithm: number },
  expected: Expected,
): NewKey {
  checkClientData(bytes(input.clientData), "webauthn.create", expected);
  const { flags, counter, rest } = readAuthData(bytes(input.authData), expected.rpId);
  if ((flags & 64) === 0 || rest.length < 18) throw new Error("clé absente");
  const id = rest.subarray(18, 18 + rest.readUInt16BE(16));
  if (id.length < 12 || !id.equals(bytes(input.id))) throw new Error("identifiant");
  const key = createPublicKey({ key: bytes(input.publicKey), format: "der", type: "spki" });
  const kind = input.algorithm === -7 ? "ec" : input.algorithm === -257 ? "rsa" : null;
  if (!kind || key.asymmetricKeyType !== kind) throw new Error("algorithme");
  if (kind === "rsa" && (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) throw new Error("clé trop courte");
  return { credentialId: id.toString("base64url"), publicKey: bytes(input.publicKey).toString("base64"), algorithm: input.algorithm, counter };
}

/** Rend le nouveau compteur. Lève une erreur au moindre écart. */
export function checkAssertion(
  input: { clientData: string; authData: string; signature: string },
  stored: { publicKey: string; counter: number },
  expected: Expected,
): number {
  const client = bytes(input.clientData);
  const auth = bytes(input.authData);
  checkClientData(client, "webauthn.get", expected);
  const { counter } = readAuthData(auth, expected.rpId);
  const key = createPublicKey({ key: Buffer.from(stored.publicKey, "base64"), format: "der", type: "spki" });
  if (!verify("sha256", Buffer.concat([auth, sha256(client)]), key, bytes(input.signature))) throw new Error("signature");
  // Un compteur qui recule trahit une clé copiée. Les clés synchronisées
  // restent à zéro : il n'y a alors rien à comparer.
  if ((counter > 0 || stored.counter > 0) && counter <= stored.counter) throw new Error("compteur");
  return counter;
}
