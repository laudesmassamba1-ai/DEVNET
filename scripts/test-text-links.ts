/**
 * Adresses cliquables dans le texte d'une publication — fonctions pures.
 *
 * Exécuter avec : npx tsx scripts/test-text-links.ts
 *
 * Une adresse écrite dans le texte est un lien, pas une carte d'article.
 * Ce test protège trois choses : le lien est produit, la ponctuation
 * qui suit n'entre pas dans le lien, et un schéma dangereux reste du texte.
 */
import { objectOf, objectsIn, onlyObject } from "../lib/objects";
import { cleanUrl, splitContent } from "../lib/text";

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}

const hrefs = (body: string) => splitContent(body).filter((s) => s.href).map((s) => s.href);

// ── Création du lien ─────────────────────────────────────────────────
const seg = splitContent("Lis https://example.com/a aujourd'hui");
check("l'adresse devient un segment lien",
  seg.some((s) => s.href === "https://example.com/a"), seg);
check("le texte autour reste du texte",
  seg[0]?.text === "Lis " && !seg[0]?.href && seg[2]?.text === " aujourd'hui", seg);

// ── Ponctuation finale ───────────────────────────────────────────────
check("point final hors du lien",
  hrefs("voir https://example.com/a.")[0] === "https://example.com/a");
check("virgule hors du lien",
  hrefs("https://example.com/a, puis")[0] === "https://example.com/a");
check("parenthèse externe hors du lien",
  hrefs("(voir https://example.com/a)")[0] === "https://example.com/a");
check("parenthèse interne gardée",
  hrefs("https://fr.wikipedia.org/wiki/Java_(langage)")[0]
    === "https://fr.wikipedia.org/wiki/Java_(langage)");

// ── Domaine nu : ce qu’on écrit vraiment dans une phrase ─────────────
check("domaine nu cliquable, schéma ajouté",
  hrefs("voir exemple.com/a")[0] === "https://exemple.com/a");
check("www sans protocole reste lisible",
  splitContent("www.exemple.com").find((s) => s.href)?.text === "www.exemple.com");
check("www sans protocole devient absolu",
  hrefs("www.exemple.com")[0] === "https://www.exemple.com");
check("point final hors du domaine nu",
  hrefs("je lis exemple.com.")[0] === "https://exemple.com");
check("courriel jamais coupé en site",
  hrefs("écris à koffi@exemple.com").length === 0);
check("fichier source jamais transformé en lien",
  hrefs("ouvre package.json et regarde Next.js").length === 0);

// ── Dièse et arobase dans une adresse : pas de hashtag ni de mention ──
const anchored = splitContent("voir https://example.com/a#intro @koffi");
check("un dièse dans une adresse n'est pas un hashtag",
  !anchored.some((s) => s.tag), anchored);
check("l'arobase après l'adresse reste une mention",
  anchored.some((s) => s.mention === "koffi"), anchored);

// ── Schémas refusés : restent du texte ───────────────────────────────
check("javascript n'est jamais un lien", cleanUrl("javascript:alert(1)") === null);
check("data n'est jamais un lien", cleanUrl("data:text/html,<h1>x</h1>") === null);
check("aucun lien pour un texte sans adresse", hrefs("bonjour tout le monde").length === 0);

// ── Mentions et hashtags inchangés ───────────────────────────────────
const plain = splitContent("bonjour @koffi #python");
check("mention toujours détectée", plain.some((s) => s.mention === "koffi"), plain);
check("hashtag toujours détecté", plain.some((s) => s.tag === "python"), plain);
check("le texte reconstitue l'original",
  splitContent("bonjour @koffi #python").map((s) => s.text).join("") === "bonjour @koffi #python");

// ── Objets de DevNet cités dans un texte ─────────────────────────────
const SITE = "https://devnet-brown.vercel.app";
check("une leçon devient une carte", objectOf(`${SITE}/shift180/jour/12`)?.kind === "lecon");
check("une adresse seule suffit", onlyObject(`${SITE}/shift180/jour/12`) && !onlyObject(`Lis ${SITE}/shift180/jour/12`));
check("un autre site n'est pas un objet", objectOf("https://example.com/shift180/jour/12") === null);
check("un pseudo mal codé ne casse pas l'affichage", objectOf(`${SITE}/u/%zz`) === null && objectsIn(`voir ${SITE}/u/%zz`).length === 0);

const total = passed + failures.length;
if (failures.length > 0) {
  console.error(`✗ ${failures.length}/${total} échecs — liens dans le texte`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ ${passed} assertions — liens dans le texte`);
