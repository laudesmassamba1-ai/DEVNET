/**
 * Republier crée une **publication** qui apparaît dans le fil.
 *
 * Exécuter avec : npx tsx scripts/test-repost-feed.ts
 *
 * Depuis la migration 086, republier n'écrit plus une ligne dans `reposts`
 * mais une publication au nom du lecteur : le texte de l'original suivi
 * d'une mention de son auteur, visible de tous. Ce test passe par
 * `toggleRepost` (la vraie fonction de l'application) sur l'adaptateur de
 * démonstration, et vérifie :
 *
 *  1. une publication d'un auteur **non suivi**, reprise par le lecteur,
 *     entre dans le fil sous le nom du lecteur, avec le texte d'origine et
 *     la mention de l'auteur ;
 *  2. republier une seconde fois **retire** la republication (bascule) ;
 *  3. une publication ne peut pas se republier elle-même (contrainte) ;
 *  4. le compteur `reposts` de l'original compte la republication.
 */
import { demoFrom } from "../lib/demo/query";
import { getStore, resetStore } from "../lib/demo/store";
import { saveSessionId } from "../lib/demo/session";
import { toggleRepost } from "../lib/social";
import { MemoryFeedRepository } from "../modules/feed/infrastructure/memory/memory-feed-repository";

type DemoPost = {
  id: string;
  text: string;
  author_id: string;
  reposted_post_id?: string | null;
  reposts?: number;
};

const demoPosts = (): DemoPost[] => getStore().posts as unknown as DemoPost[];

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}

async function main() {
  resetStore();
  saveSessionId("u-koffi");
  const repository = new MemoryFeedRepository();

  const request = {
    scope: "followed" as const,
    readerId: "u-koffi",
    before: null,
    pageSize: 50,
  };

  const original = demoPosts().find((p) => p.id === "p-6");
  const originalAuthor = getStore().users.find((u) => u.id === original?.author_id);
  check("la publication p-6 existe", original !== undefined);

  const before = await repository.fetchPage(request);
  check(
    "avant la republication, la publication d'un auteur non suivi est absente",
    !before.rows.some((row) => row.id === "p-6"),
    before.rows.map((row) => row.id),
  );

  const first = await toggleRepost("p-6", "u-koffi");
  check("republier réussit", first.error === null && first.reposted === true, first);

  const reposted = demoPosts().find(
    (p) => p.author_id === "u-koffi" && p.reposted_post_id === "p-6",
  );
  check("la republication est une publication au nom du lecteur", reposted !== undefined);
  check(
    "elle porte le texte de l'original",
    reposted?.text.startsWith(String(original?.text ?? "\u0000")) === true,
    reposted?.text,
  );
  check(
    "elle mentionne l'auteur de l'original",
    reposted?.text.includes(`@${originalAuthor?.pseudo}`) === true,
    { text: reposted?.text, pseudo: originalAuthor?.pseudo },
  );

  const after = await repository.fetchPage(request);
  check(
    "la republication entre dans le fil",
    after.rows.some((row) => row.id === reposted?.id),
    after.rows.map((row) => row.id),
  );

  const twice = await toggleRepost("p-6", "u-koffi");
  check("une seconde bascule retire la republication", twice.reposted === false && twice.error === null, twice);
  check(
    "la republication n'existe plus",
    !demoPosts().some((p) => p.id === reposted?.id),
  );

  // Une publication ne se republie pas elle-même.
  const self = await demoFrom("posts").insert({
    id: "probe-self-repost",
    author_id: "u-koffi",
    text: "auto",
    reposted_post_id: "probe-self-repost",
  });
  check(
    "auto-republication refusée",
    self.error !== null && /posts_repost_not_self|23514/.test(self.error.message),
    self.error,
  );

  // Le compteur de l'original compte la republication.
  await toggleRepost("p-6", "u-koffi");
  const counted = demoPosts().find((p) => p.id === "p-6");
  const repostRows = demoPosts().filter((p) => p.reposted_post_id === "p-6").length;
  check(
    "le compteur de reposts de l'original compte la republication",
    (counted?.reposts ?? 0) >= repostRows && repostRows >= 1,
    { counter: counted?.reposts, repostRows },
  );

  if (failures.length > 0) {
    console.error(`\n✗ ${failures.length} échec(s) :`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }

  console.log(`✓ ${passed} assertions — republication dans le fil`);
}

void main();
