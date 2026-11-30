/**
 * Complétion des mentions — fonctions pures.
 *
 * Exécuter avec : npx tsx scripts/test-mention-suggest.ts
 *
 * Ce que ce test protège : on ne propose des personnes que là où l'auteur
 * écrit un pseudo, jamais au milieu d'une adresse électronique ; accepter
 * une suggestion ne casse ni le texte autour ni le curseur ; et le
 * classement reste stable entre deux frappes.
 */
import {
  applyMention,
  mentionQueryAt,
  rankMentionCandidates,
} from "../lib/mention-suggest";

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : ` → ${JSON.stringify(detail)}`}`);
}

/** Curseur en fin de texte, cas le plus courant. */
const atEnd = (text: string) => mentionQueryAt(text, text.length);

// ── Détection ────────────────────────────────────────────────────────
check("un @ seul ouvre la saisie", atEnd("@")?.query === "", atEnd("@"));
check("le pseudo tapé est la requête", atEnd("salut @kof")?.query === "kof", atEnd("salut @kof"));
check("la position du @ est juste", atEnd("salut @kof")?.start === 6, atEnd("salut @kof"));
check("un pseudo complet reste complétable", atEnd("@aminata_dev")?.query === "aminata_dev");

// ── Ce qui n'est pas une mention ─────────────────────────────────────
check("un texte sans @ ne propose rien", atEnd("bonjour tout le monde") === null);
check("une adresse électronique n'est pas une mention",
  atEnd("écris à jean.dupont@ecole") === null, atEnd("écris à jean.dupont@ecole"));
check("un @ collé à un mot n'est pas une mention",
  atEnd("mail@domaine") === null, atEnd("mail@domaine"));
check("le curseur avant le @ ne propose rien",
  mentionQueryAt("@koffi", 0) === null, mentionQueryAt("@koffi", 0));
check("un espace après le pseudo ferme la saisie",
  atEnd("@koffi ") === null, atEnd("@koffi "));
check("une requête démesurée n'est plus une saisie",
  atEnd(`@${"a".repeat(40)}`) === null);

// ── Curseur au milieu du texte ───────────────────────────────────────
const mid = mentionQueryAt("bonjour @kof et bienvenue", 12);
check("la saisie se lit au curseur, pas en fin de texte", mid?.query === "kof", mid);

// ── Acceptation ──────────────────────────────────────────────────────
const q = atEnd("salut @kof");
check("accepter remplace la saisie", q !== null && applyMention("salut @kof", 10, q, "koffi").text === "salut @koffi ",
  q && applyMention("salut @kof", 10, q, "koffi"));
check("le curseur suit le pseudo inséré",
  q !== null && applyMention("salut @kof", 10, q, "koffi").caret === "salut @koffi ".length);

const midQ = mentionQueryAt("bonjour @kof et bienvenue", 12);
check("le texte après la mention est conservé",
  midQ !== null && applyMention("bonjour @kof et bienvenue", 12, midQ, "koffi").text
    === "bonjour @koffi et bienvenue",
  midQ && applyMention("bonjour @kof et bienvenue", 12, midQ, "koffi"));

const punctQ = mentionQueryAt("merci @kof.", 10);
check("aucun espace ajouté devant une ponctuation",
  punctQ !== null && applyMention("merci @kof.", 10, punctQ, "koffi").text === "merci @koffi.",
  punctQ && applyMention("merci @kof.", 10, punctQ, "koffi"));

const tailQ = mentionQueryAt("merci @kof", 10);
check("un espace ferme la mention en fin de phrase",
  tailQ !== null && applyMention("merci @kof", 10, tailQ, "koffi").text === "merci @koffi ",
  tailQ && applyMention("merci @kof", 10, tailQ, "koffi"));

// ── Classement ───────────────────────────────────────────────────────
const people = [
  { pseudo: "zoe", prenom: "Zoé" },
  { pseudo: "koffi_dev", prenom: "Koffi" },
  { pseudo: "aminata", prenom: "Aminata" },
  { pseudo: "koffi", prenom: "Jean" },
];
const ranked = rankMentionCandidates(people, "koffi");
check("le pseudo exact passe devant", ranked[0]?.pseudo === "koffi", ranked.map((p) => p.pseudo));
check("le pseudo préfixé suit", ranked[1]?.pseudo === "koffi_dev", ranked.map((p) => p.pseudo));

const prefixed = rankMentionCandidates(people, "kof");
check("à préfixe égal, l'ordre du serveur décide",
  prefixed[0]?.pseudo === "koffi_dev" && prefixed[1]?.pseudo === "koffi",
  prefixed.map((p) => p.pseudo));

const byPrenom = rankMentionCandidates(people, "ami");
check("le prénom est aussi une piste", byPrenom[0]?.pseudo === "aminata", byPrenom.map((p) => p.pseudo));

const stable = rankMentionCandidates(people, "");
check("sans requête, l'ordre du serveur est gardé",
  stable.map((p) => p.pseudo).join(",") === "zoe,koffi_dev,aminata,koffi",
  stable.map((p) => p.pseudo));
check("la liste est bornée", rankMentionCandidates(people, "", 2).length === 2);

const total = passed + failures.length;
if (failures.length > 0) {
  console.error(`✗ ${failures.length}/${total} échecs — complétion des mentions`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ ${passed} assertions — complétion des mentions`);
