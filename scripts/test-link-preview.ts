/**
 * Tests de l'aperçu d'article — fonctions pures, aucune réseau.
 *
 * Exécuter avec : npx tsx scripts/test-link-preview.ts
 *
 * Ce qui compte ici n'est pas « la carte s'affiche » mais les décisions
 * qui protègent la publication : refuser un schéma dangereux, accepter
 * une adresse sans protocole, résoudre une image relative et ne jamais
 * laisser un texte de 4 000 caractères casser une contrainte de base.
 */
import { firstUrl, normalizeUrl, parseLinkPreview } from "../lib/link-preview";

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}

// ── Normalisation ────────────────────────────────────────────────────
check("adresse nue : https ajouté",
  normalizeUrl("example.com/article") === "https://example.com/article");
check("https conservé",
  normalizeUrl("https://example.com/a") === "https://example.com/a");
check("javascript refusé", normalizeUrl("javascript:alert(1)") === null);
check("data refusé", normalizeUrl("data:text/html,<h1>x</h1>") === null);
check("hôte sans point refusé", normalizeUrl("intranet/secret") === null);
check("adresse trop longue refusée", normalizeUrl(`https://a.dev/${"x".repeat(3000)}`) === null);

// ── Détection dans le texte ─────────────────────────────────────────
check("première adresse détectée",
  firstUrl("Regarde https://example.com/post, c'est excellent.") === "https://example.com/post",
  firstUrl("Regarde https://example.com/post, c'est excellent."));
check("ponctuation finale retirée",
  firstUrl("(voir https://example.com/a)") === "https://example.com/a");
check("aucune adresse", firstUrl("pas de lien ici") === null);

// ── Open Graph ───────────────────────────────────────────────────────
const html = `<!doctype html><html><head>
  <title>Titre de l'onglet</title>
  <meta content="Un article sur les parseurs" name="description" />
  <meta property="og:title" content="Parser le web &amp; rester sain" />
  <meta property="og:description" content="Une description." />
  <meta property="og:site_name" content="Dev Blog" />
  <meta property="og:image" content="/images/cover.png" />
</head></html>`;

const preview = parseLinkPreview(html, "https://blog.example.com/posts/1");
check("titre Open Graph prioritaire", preview.title === "Parser le web & rester sain", preview.title);
check("description Open Graph", preview.description === "Une description.", preview.description);
check("site Open Graph", preview.site === "Dev Blog", preview.site);
check("image relative résolue",
  preview.image === "https://blog.example.com/images/cover.png", preview.image);

const twitterOnly = `<meta name="twitter:title" content="Titre X">
  <meta name="twitter:image" content="https://cdn.example.com/x.jpg">`;
const second = parseLinkPreview(twitterOnly, "https://example.com/a");
check("repli Twitter", second.title === "Titre X", second.title);
check("image Twitter", second.image === "https://cdn.example.com/x.jpg", second.image);
check("site replié sur le domaine", second.site === "example.com", second.site);

const empty = parseLinkPreview("<html><head></head></html>", "https://www.example.com/a");
check("aucune métadonnée : domaine comme titre", empty.title === "example.com", empty.title);
check("aucune image", empty.image === "", empty.image);

const long = parseLinkPreview(
  `<meta property="og:title" content="${"a".repeat(500)}">`,
  "https://example.com/a",
);
check("titre borné à 300", long.title.length <= 300, long.title.length);

const unsafeImage = parseLinkPreview(
  `<meta property="og:image" content="javascript:alert(1)">`,
  "https://example.com/a",
);
check("image javascript refusée", unsafeImage.image === "", unsafeImage.image);

if (failures.length > 0) {
  console.error(`\n✗ ${failures.length} échec(s) :`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(`✓ ${passed} assertions — aperçu d'article`);
