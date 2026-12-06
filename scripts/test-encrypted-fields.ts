import { webcrypto } from "node:crypto";
import {
  openProtectedRow,
  openProtectedRows,
  openProtectedValue,
  protectedFields,
  sealProtectedRow,
  sealProtectedValue,
} from "@/lib/security/fields";
import { isEnvelope } from "@/lib/security/envelope";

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

function withEnv<T>(publicKey: string, privateKey: string, run: () => Promise<T>): Promise<T> {
  const saved = {
    id: process.env.DATA_ENCRYPTION_KEY_ID,
    publicKey: process.env.DATA_ENCRYPTION_PUBLIC_KEY,
    privateKey: process.env.DATA_ENCRYPTION_PRIVATE_KEY,
  };
  process.env.DATA_ENCRYPTION_KEY_ID = "fields-v1";
  process.env.DATA_ENCRYPTION_PUBLIC_KEY = publicKey;
  process.env.DATA_ENCRYPTION_PRIVATE_KEY = privateKey;
  return run().finally(() => {
    if (saved.id === undefined) delete process.env.DATA_ENCRYPTION_KEY_ID;
    else process.env.DATA_ENCRYPTION_KEY_ID = saved.id;
    if (saved.publicKey === undefined) delete process.env.DATA_ENCRYPTION_PUBLIC_KEY;
    else process.env.DATA_ENCRYPTION_PUBLIC_KEY = saved.publicKey;
    if (saved.privateKey === undefined) delete process.env.DATA_ENCRYPTION_PRIVATE_KEY;
    else process.env.DATA_ENCRYPTION_PRIVATE_KEY = saved.privateKey;
  });
}

function clearEnv(): void {
  delete process.env.DATA_ENCRYPTION_KEY_ID;
  delete process.env.DATA_ENCRYPTION_PUBLIC_KEY;
  delete process.env.DATA_ENCRYPTION_PRIVATE_KEY;
}

async function main(): Promise<void> {
  check(
    "les champs protégés couvrent messages, réponses, aperçus, signalements et push",
    ["direct_messages", "group_messages", "story_replies", "conversations", "reports", "push_subscriptions"]
      .every((table) => protectedFields(table).length > 0),
  );
  check(
    "les posts et commentaires restent publics",
    protectedFields("posts").length === 0 && protectedFields("comments").length === 0,
  );

  const pair = await keyPair();
  const publicPem = (await pem(pair.publicKey, "spki", "PUBLIC KEY")).replace(/\n/g, "\\n");
  const privatePem = (await pem(pair.privateKey, "pkcs8", "PRIVATE KEY")).replace(/\n/g, "\\n");

  await withEnv(publicPem, privatePem, async () => {
    const message = await sealProtectedRow("direct_messages", {
      id: "m1",
      author_id: "u1",
      text: "un message privé",
    });
    check("le texte du message est chiffré", typeof message.text === "string" && isEnvelope(message.text));
    check("les autres colonnes du message restent intactes", message.id === "m1" && message.author_id === "u1");
    const opened = await openProtectedRow("direct_messages", message);
    check("le texte du message se rouvre", opened.text === "un message privé");

    const report = await sealProtectedRow("reports", { id: "r1", details: "contexte sensible" });
    check("les détails du signalement sont chiffrés", typeof report.details === "string" && isEnvelope(report.details));
    check(
      "les détails du signalement se rouvrent",
      (await openProtectedRow("reports", report)).details === "contexte sensible",
    );

    const preview = await sealProtectedRow("conversations", { id: "c1", last_message: "dernier aperçu" });
    check("l'aperçu de conversation est chiffré", typeof preview.last_message === "string" && isEnvelope(preview.last_message));
    check(
      "l'aperçu de conversation se rouvre",
      (await openProtectedRow("conversations", preview)).last_message === "dernier aperçu",
    );

    const push = await sealProtectedRow("push_subscriptions", {
      endpoint: "https://push.example/device",
      p256dh: "cle-publique",
      auth: "secret-auth",
    });
    check(
      "les secrets push sont chiffrés, pas l'endpoint",
      push.endpoint === "https://push.example/device" &&
        typeof push.p256dh === "string" &&
        isEnvelope(push.p256dh) &&
        typeof push.auth === "string" &&
        isEnvelope(push.auth),
    );
    const pushOpened = await openProtectedRow("push_subscriptions", push);
    check(
      "les secrets push se rouvrent",
      pushOpened.p256dh === "cle-publique" && pushOpened.auth === "secret-auth",
    );

    const storyReply = await sealProtectedRow("story_replies", { body: "réponse à la story" });
    check("la réponse à une story est chiffrée", typeof storyReply.body === "string" && isEnvelope(storyReply.body));
    check(
      "la réponse à une story se rouvre",
      (await openProtectedRow("story_replies", storyReply)).body === "réponse à la story",
    );

    const publicRow = await sealProtectedRow("posts", { text: "public" });
    check("les posts ne sont pas chiffrés", publicRow.text === "public");

    const legacy = await openProtectedRow("direct_messages", { text: "ancien message en clair" });
    check("les anciennes valeurs en clair restent lisibles", legacy.text === "ancien message en clair");

    const once = await sealProtectedValue("valeur");
    const twice = await sealProtectedValue(once);
    check("une enveloppe n'est pas rechiffrée", once === twice);

    const rows = await openProtectedRows("direct_messages", [
      { text: message.text },
      { text: "clair" },
    ]);
    check("le déchiffrement par lot tient", rows[0].text === "un message privé" && rows[1].text === "clair");
  });

  clearEnv();
  const plain = await sealProtectedRow("direct_messages", { text: "sans clé" });
  check("sans clé configurée, l'écriture reste en clair", plain.text === "sans clé");

  const sealed = "devnet:rsa-oaep:v1:fields-v1:AAAA:AAAA:AAAA";
  const unreadable = await openProtectedValue(sealed);
  check("sans clé, une enveloppe ne fuit pas son chiffré", unreadable === "");

  console.log(`\n${passed} vérification(s) passée(s), ${failed} échec(s)`);
  if (failed > 0) process.exitCode = 1;
}

void main();
