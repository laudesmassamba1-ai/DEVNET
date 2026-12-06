import { webcrypto } from "node:crypto";
import { decryptValue, encryptValue } from "@/lib/github/crypto";
import {
  createEnvelopeKeyring,
  hasEnvelopeKeyPair,
  isEnvelope,
  loadEnvelopeKeyring,
  openEnvelope,
  sealEnvelope,
} from "@/lib/security/envelope";

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean): void {
  console.log(`${condition ? "ok  " : "FAIL"} ${label}`);
  if (condition) passed += 1;
  else failed += 1;
}

async function keyPair(): Promise<CryptoKeyPair> {
  return webcrypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt"],
  ) as Promise<CryptoKeyPair>;
}

async function pem(key: CryptoKey, format: "spki" | "pkcs8", label: string): Promise<string> {
  const der = await webcrypto.subtle.exportKey(format, key);
  const base64 = Buffer.from(der).toString("base64");
  const lines = base64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----`;
}

async function main(): Promise<void> {
  const pair = await keyPair();
  const other = await keyPair();
  const keyring = createEnvelopeKeyring({
    keyId: "test-v1",
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
  });

  const plaintext = "donnée secrète de test";
  const first = await sealEnvelope(plaintext, keyring);
  const second = await sealEnvelope(plaintext, keyring);

  check("l'enveloppe porte le préfixe et l'identifiant de clé", first.startsWith("devnet:rsa-oaep:v1:test-v1:"));
  check("chaque chiffrement utilise une enveloppe neuve", first !== second);
  check("une enveloppe se rouvre avec la bonne clé", (await openEnvelope(first, keyring)) === plaintext);
  check("une clé privée étrangère est refusée", (await openEnvelope(first, createEnvelopeKeyring({ keyId: "test-v1", privateKey: other.privateKey }))) === null);
  check("un identifiant de clé différent est refusé", (await openEnvelope(first, createEnvelopeKeyring({ keyId: "test-v2", privateKey: pair.privateKey }))) === null);
  check("une enveloppe sans clé privée est refusée", (await openEnvelope(first, createEnvelopeKeyring({ keyId: "test-v1", publicKey: pair.publicKey }))) === null);
  check("une enveloppe mal formée est refusée", (await openEnvelope("not-an-envelope", keyring)) === null);
  check("une enveloppe tronquée est refusée", (await openEnvelope(first.slice(0, -1), keyring)) === null);

  const parts = first.split(":");
  const tampered = [...parts];
  const cipher = Buffer.from(tampered[6], "base64");
  cipher[0] ^= 1;
  tampered[6] = cipher.toString("base64");
  check("une enveloppe altérée est refusée", (await openEnvelope(tampered.join(":"), keyring)) === null);

  let tooLarge = false;
  try {
    await sealEnvelope("a".repeat(1_048_577), keyring);
  } catch {
    tooLarge = true;
  }
  check("un texte au-delà de la borne est refusé", tooLarge);

  let missingPublicKey = false;
  try {
    await sealEnvelope(
      "x",
      createEnvelopeKeyring({ keyId: "test-v1", privateKey: pair.privateKey }),
    );
  } catch {
    missingPublicKey = true;
  }
  check("un porte-clés sans clé publique refuse de sceller", missingPublicKey);

  check("la détection d'enveloppe est stricte", isEnvelope(first) && !isEnvelope("v2.abc"));

  const publicPem = await pem(pair.publicKey, "spki", "PUBLIC KEY");
  const privatePem = await pem(pair.privateKey, "pkcs8", "PRIVATE KEY");
  const saved = {
    id: process.env.DATA_ENCRYPTION_KEY_ID,
    publicKey: process.env.DATA_ENCRYPTION_PUBLIC_KEY,
    privateKey: process.env.DATA_ENCRYPTION_PRIVATE_KEY,
  };

  try {
    process.env.DATA_ENCRYPTION_KEY_ID = "env-v1";
    process.env.DATA_ENCRYPTION_PUBLIC_KEY = publicPem.replace(/\n/g, "\\n");
    process.env.DATA_ENCRYPTION_PRIVATE_KEY = privatePem.replace(/\n/g, "\\n");

    check("la paire de clés d'environnement est détectée", hasEnvelopeKeyPair());
    const loaded = await loadEnvelopeKeyring();
    check(
      "les PEM d'environnement sont importables",
      loaded !== null &&
        loaded.keyId === "env-v1" &&
        Boolean(loaded.publicKey) &&
        Boolean(loaded.privateKey),
    );
    if (loaded) {
      const sealed = await sealEnvelope("environnement", loaded);
      check("une enveloppe d'environnement se rouvre", (await openEnvelope(sealed, loaded)) === "environnement");

      const githubSealed = await encryptValue("", "jeton-github-test");
      check("le coffre GitHub utilise RSA quand il est configuré", githubSealed.startsWith("devnet:rsa-oaep:v1:env-v1:"));
      check("le coffre GitHub rouvre l'enveloppe RSA", (await decryptValue("", githubSealed)) === "jeton-github-test");
    }
  } finally {
    if (saved.id === undefined) delete process.env.DATA_ENCRYPTION_KEY_ID;
    else process.env.DATA_ENCRYPTION_KEY_ID = saved.id;
    if (saved.publicKey === undefined) delete process.env.DATA_ENCRYPTION_PUBLIC_KEY;
    else process.env.DATA_ENCRYPTION_PUBLIC_KEY = saved.publicKey;
    if (saved.privateKey === undefined) delete process.env.DATA_ENCRYPTION_PRIVATE_KEY;
    else process.env.DATA_ENCRYPTION_PRIVATE_KEY = saved.privateKey;
  }

  console.log(`\n${passed} vérification(s) passée(s), ${failed} échec(s)`);
  if (failed > 0) process.exitCode = 1;
}

void main();
