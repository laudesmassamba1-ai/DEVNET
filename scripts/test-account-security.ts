/** Codes à usage unique, clés d'accès et QR code : vecteurs publiés et cas refusés. */
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { base32, fromBase32, hashRecoveryCode, matchTotp, newRecoveryCodes, newTotpSecret, totpAt, totpUri } from "../lib/security/totp";
import { checkAssertion, checkRegistration } from "../lib/security/webauthn";
import { formatBits, qrMatrix, reedSolomon } from "../lib/qr";
import { ageProblem } from "../lib/age";

let passed = 0;
const failures: string[] = [];
const check = (name: string, ok: boolean) => (ok ? (passed += 1) : failures.push(name));
const throws = (name: string, run: () => unknown) => {
  try {
    run();
    failures.push(name);
  } catch {
    passed += 1;
  }
};

// RFC 6238, annexe B (six derniers chiffres).
const secret = base32(Buffer.from("12345678901234567890"));
for (const [time, code] of [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"]] as const) {
  check(`code à ${time}`, totpAt(secret, Math.floor(time / 30)) === code);
}
check("base 32", base32(Buffer.from("foobar")) === "MZXW6YTBOI" && fromBase32("MZXW6YTBOI").toString() === "foobar");
const now = 1_111_111_109_000;
const step = Math.floor(now / 30_000);
check("le code du moment passe", matchTotp(secret, "081 804", 0, now) === step);
check("un code déjà servi ne repasse pas", matchTotp(secret, "081804", step, now) === null);
check("un cran de retard passe", matchTotp(secret, "081804", 0, now + 30_000) === step);
check("deux minutes de retard, non", matchTotp(secret, "081804", 0, now + 120_000) === null);
check("un code mal formé, non", matchTotp(secret, "08180", 0, now) === null);
check("secret de 160 bits", newTotpSecret().length === 32);
check("adresse de l'application", totpUri("ABC", "ana@x.fr") === "otpauth://totp/DevNet%3Aana%40x.fr?secret=ABC&issuer=DevNet");
const codes = newRecoveryCodes();
check("dix codes de secours distincts", new Set(codes).size === 10);
check("la casse et le tiret ne comptent pas", hashRecoveryCode("u", "abcde-fghjk") === hashRecoveryCode("u", "ABCDEFGHJK"));
check("l'empreinte dépend du compte", hashRecoveryCode("u", codes[0]) !== hashRecoveryCode("v", codes[0]));

// Une clé d'accès simulée.
const site = { challenge: randomBytes(32).toString("base64url"), origin: "https://devnet.test", rpId: "devnet.test" };
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const id = randomBytes(32);
const auth = (flags: number, counter: number, tail = Buffer.alloc(0), rp = site.rpId) => {
  const head = Buffer.alloc(5);
  head[0] = flags;
  head.writeUInt32BE(counter, 1);
  return Buffer.concat([createHash("sha256").update(rp).digest(), head, tail]);
};
const client = (type: string, over: object = {}) => Buffer.from(JSON.stringify({ type, challenge: site.challenge, origin: site.origin, ...over }));
const attested = Buffer.concat([Buffer.alloc(16), Buffer.from([0, 32]), id, Buffer.from([0xa0])]);
const spki = publicKey.export({ format: "der", type: "spki" });
const made = { id: id.toString("base64url"), clientData: client("webauthn.create").toString("base64url"), authData: auth(0x45, 0, attested).toString("base64url"), publicKey: spki.toString("base64url"), algorithm: -7 };
const key = checkRegistration(made, site);
check("la clé s'enregistre", key.credentialId === made.id && key.counter === 0);
throws("pas d'autre site", () => checkRegistration(made, { ...site, rpId: "autre.test" }));
throws("pas d'autre défi", () => checkRegistration(made, { ...site, challenge: "x" }));
throws("pas d'autre algorithme", () => checkRegistration({ ...made, algorithm: -257 }, site));
throws("pas sans vérification", () => checkRegistration({ ...made, authData: auth(0x41, 0, attested).toString("base64url") }, site));
const assertion = (flags = 5, counter = 1, over: object = {}, type = "webauthn.get") => {
  const authData = auth(flags, counter);
  const clientData = client(type, over);
  const signature = sign("sha256", Buffer.concat([authData, createHash("sha256").update(clientData).digest()]), privateKey);
  return { clientData: clientData.toString("base64url"), authData: authData.toString("base64url"), signature: signature.toString("base64url") };
};
const stored = { publicKey: key.publicKey, counter: 0 };
check("la clé ouvre", checkAssertion(assertion(), stored, site) === 1);
check("une clé synchronisée reste à zéro", checkAssertion(assertion(5, 0), stored, site) === 0);
throws("un compteur ne recule pas", () => checkAssertion(assertion(5, 3), { ...stored, counter: 3 }, site));
throws("une autre origine est refusée", () => checkAssertion(assertion(5, 1, { origin: "https://faux.test" }), stored, site));
throws("une création ne sert pas à entrer", () => checkAssertion(assertion(5, 1, {}, "webauthn.create"), stored, site));
throws("sans vérification, refusée", () => checkAssertion(assertion(1), stored, site));
throws("une signature modifiée est refusée", () => {
  const one = assertion();
  const bad = Buffer.from(one.signature, "base64url");
  bad[bad.length - 1] ^= 1;
  checkAssertion({ ...one, signature: bad.toString("base64url") }, stored, site);
});

// QR : exemple de la norme (« 01234567 », 1-M), format, puis relecture.
const hex = (text: string) => text.split(" ").map((one) => parseInt(one, 16));
check("correction de la norme", reedSolomon(hex("10 20 0C 56 61 80 EC 11 EC 11 EC 11 EC 11 EC 11"), 10).join() === hex("A5 24 D4 C1 ED 36 C7 87 2C 55").join());
check("format M, masque 0 et 5", formatBits(0) === 0b101010000010010 && formatBits(5) === 0b100000011001110);
for (const text of ["a", "https://devnet-brown.vercel.app/u/laudes", "é".repeat(60), "x".repeat(213)]) {
  const m = qrMatrix(text)!;
  const n = m.length;
  const eye = (x: number, y: number) => m[y][x] && m[y + 6][x + 6] && !m[y + 1][x + 1] && m[y + 3][x + 3];
  check(`repères (${n})`, eye(0, 0) && eye(n - 7, 0) && eye(0, n - 7) && m[n - 8][8]);
  const a = qrMatrix(text, 0)!;
  const b = qrMatrix(text, 1)!;
  // Les données ne changent que par le masque ; les repères jamais.
  let same = true;
  for (let y = 9; y < n - 8; y++) for (let x = 9; x < n - 8; x++) {
    const flips = ((x + y) % 2 === 0) !== (y % 2 === 0);
    if (a[y][x] !== b[y][x] && !flips) same = false;
  }
  check(`masque (${n})`, same);
}
check("un texte trop long est refusé", qrMatrix("x".repeat(214)) === null);

const today = new Date("2026-12-27T12:00:00Z");
check("quinze ans aujourd'hui", ageProblem("2011-12-27", today) === null);
check("quinze ans demain", ageProblem("2011-12-28", today) !== null);
check("une date impossible", ageProblem("2011-02-31", today) !== null && ageProblem("1890-01-01", today) !== null && ageProblem("", today) !== null);

if (failures.length > 0) {
  console.error(failures.map((one) => `  - ${one}`).join("\n"));
  process.exit(1);
}
console.log(`account-security : ${passed} vérifications passent.`);
