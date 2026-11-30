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
import { fetchRepostIds, toggleRepost } from "../lib/social";
import { MemoryFeedRepository } from "../modules/feed/infrastructure/memory/memory-feed-repository";

type DemoPost = {
  id: string;
  text: string;
  author_id: string;
  reposted_post_id?: string | null;
  reposts?: number;
  has_code?: boolean;
  code?: string;
  lang?: string;
  gif_url?: string;
  gif_alt?: string;
  media_url?: string;
  media_type?: string;
  link_url?: string;
  link_title?: string;
  link_description?: string;
  link_image?: string;
  link_site?: string;
  quoted_post_id?: string | null;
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

  const hydratedIds = ["p-6", String(reposted?.id ?? "")].filter(Boolean);
  const hydrated = await fetchRepostIds("u-koffi", hydratedIds);
  check(
    "l'hydratation marque l'original comme republié",
    hydrated.includes("p-6"),
    hydrated,
  );
  check(
    "l'hydratation marque aussi la publication de reprise",
    reposted?.id !== undefined && hydrated.includes(String(reposted.id)),
    hydrated,
  );

  const twice = await toggleRepost("p-6", "u-koffi");
  check("une seconde bascule retire la republication", twice.reposted === false && twice.error === null, twice);
  check(
    "la republication n'existe plus",
    !demoPosts().some((p) => p.id === reposted?.id),
  );

  const afterRemoval = await fetchRepostIds("u-koffi", hydratedIds);
  check("le retrait efface l'état republié", afterRemoval.length === 0, afterRemoval);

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

  // Le contenu de l'original est recopié : média, GIF, article, code et citation.
  const richAuthor = getStore().users.find((u) => u.id !== "u-koffi");
  check("un auteur distinct existe pour la publication riche", richAuthor !== undefined);
  const rich = await demoFrom("posts").insert({
    id: "probe-rich-post",
    author_id: richAuthor?.id,
    text: "Publication riche",
    has_code: true,
    code: "const answer = 42;",
    lang: "ts",
    gif_url: "https://media.example/gif.gif",
    gif_alt: "un gif",
    media_url: "https://media.example/photo.png",
    media_type: "image",
    link_url: "https://example.com/article",
    link_title: "Un article",
    link_description: "Description",
    link_image: "https://example.com/og.png",
    link_site: "example.com",
    quoted_post_id: "p-1",
  });
  check("publication riche insérée", rich.error === null, rich.error);

  const richToggle = await toggleRepost("probe-rich-post", "u-koffi");
  check(
    "republication riche réussie",
    richToggle.error === null && richToggle.reposted === true,
    richToggle,
  );
  const richRepost = demoPosts().find((p) => p.id === richToggle.repostId);
  check(
    "le contenu de l'original est recopié",
    richRepost?.has_code === true &&
      richRepost?.code === "const answer = 42;" &&
      richRepost?.lang === "ts" &&
      richRepost?.gif_url === "https://media.example/gif.gif" &&
      richRepost?.gif_alt === "un gif" &&
      richRepost?.media_url === "https://media.example/photo.png" &&
      richRepost?.media_type === "image" &&
      richRepost?.link_url === "https://example.com/article" &&
      richRepost?.link_title === "Un article" &&
      richRepost?.link_description === "Description" &&
      richRepost?.link_image === "https://example.com/og.png" &&
      richRepost?.link_site === "example.com" &&
      richRepost?.quoted_post_id === "p-1",
    richRepost,
  );
  await toggleRepost("probe-rich-post", "u-koffi");

  // Une reprise historique (`reposts`) se retire au premier clic au lieu
  // de créer une seconde reprise sous forme de publication.
  const legacy = await demoFrom("reposts").insert({ post_id: "p-1", user_id: "u-koffi" });
  check("reprise historique insérée", legacy.error === null, legacy.error);
  const legacyToggle = await toggleRepost("p-1", "u-koffi");
  check(
    "le clic retire la reprise historique",
    legacyToggle.reposted === false && legacyToggle.error === null,
    legacyToggle,
  );
  const legacyLeft = await demoFrom("reposts")
    .select("post_id")
    .eq("post_id", "p-1")
    .eq("user_id", "u-koffi");
  check(
    "la ligne historique a disparu",
    ((legacyLeft.data as unknown[]) ?? []).length === 0,
    legacyLeft.data,
  );

  if (failures.length > 0) {
    console.error(`\n✗ ${failures.length} échec(s) :`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }

  console.log(`✓ ${passed} assertions — republication dans le fil`);
}

void main();
