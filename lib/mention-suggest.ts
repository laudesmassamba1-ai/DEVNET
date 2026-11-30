/**
 * Compléter une mention pendant la frappe.
 *
 * Écrire `@koffi` à la main suppose de connaître le pseudo exact, et un
 * pseudo mal orthographié produit un lien mort. Ce module répond à une
 * seule question, sans toucher au DOM : **le curseur est-il en train de
 * saisir une mention, et laquelle ?** L'interface s'en sert pour proposer
 * des personnes ; le texte publié reste du texte, avec un `@pseudo` que
 * `splitContent` transformera en lien comme avant.
 *
 * Deux règles portent tout le reste :
 *
 * 1. Un `@` collé à un mot n'est pas une mention. `mail@domaine.fr` est
 *    une adresse, pas un appel à compléter.
 * 2. Un pseudo ne contient que `[a-z0-9_]` (voir `app/register`). La
 *    recherche arrière s'arrête donc au premier caractère qui n'en fait
 *    pas partie — c'est ce qui délimite la requête sans deviner.
 */

/** Ce que le curseur est en train de saisir après un `@`. */
export interface MentionQuery {
  /** Position du `@` dans le texte. */
  start: number;
  /** Ce qui est déjà tapé après le `@`, jusqu'au curseur. */
  query: string;
}

/** Caractères autorisés dans un pseudo. */
const PSEUDO_CHAR = /[a-z0-9_]/i;

/**
 * Caractères qui, juste avant un `@`, en font une adresse et non une
 * mention. Le point est inclus : `jean.dupont@ecole.fr` reste une adresse.
 */
const ADDRESS_BEFORE = /[a-z0-9_@.]/i;

/** Au-delà, ce n'est plus une saisie de pseudo mais du texte. */
const MAX_QUERY = 30;

/**
 * La mention en cours de saisie au curseur, ou `null`.
 *
 * `caret` est la position du curseur (0 = avant le premier caractère).
 * Une position hors bornes est ramenée dans le texte plutôt que de
 * renvoyer une erreur : un curseur périmé ne doit pas casser la frappe.
 */
export function mentionQueryAt(text: string, caret: number): MentionQuery | null {
  if (!text) return null;

  const end = Math.max(0, Math.min(caret, text.length));

  let i = end;
  while (i > 0 && PSEUDO_CHAR.test(text[i - 1])) i -= 1;

  // Rien à compléter : le curseur n'est pas après un `@`.
  if (i === 0 || text[i - 1] !== "@") return null;

  const at = i - 1;

  // Un `@` précédé d'un caractère de mot ou d'un point termine une
  // adresse électronique. Proposer des personnes au milieu d'un courriel
  // serait une gêne, pas une aide.
  if (at > 0 && ADDRESS_BEFORE.test(text[at - 1])) return null;

  const query = text.slice(at + 1, end);
  if (query.length > MAX_QUERY) return null;

  return { start: at, query };
}

/**
 * Remplace la mention en cours par `@pseudo`, et dit où remettre le
 * curseur.
 *
 * L'espace final n'est ajouté que s'il en manque un : accepter une
 * suggestion au milieu d'une phrase ne doit pas créer de double espace,
 * et accepter en fin de ligne ne doit pas coller le mot suivant au pseudo.
 */
export function applyMention(
  text: string,
  caret: number,
  mention: MentionQuery,
  pseudo: string,
): { text: string; caret: number } {
  const end = Math.max(mention.start, Math.min(caret, text.length));
  const before = text.slice(0, mention.start);
  const after = text.slice(end);

  const needsSpace = !/^[\s.,;:!?)]/.test(after);
  const insert = `@${pseudo}${needsSpace ? " " : ""}`;

  return { text: `${before}${insert}${after}`, caret: mention.start + insert.length };
}

/**
 * Classe les candidats : le pseudo exactement tapé d'abord, puis ceux
 * dont le pseudo commence par la requête, puis ceux dont le prénom
 * commence par elle, puis le reste.
 *
 * L'ordre du serveur (les plus suivis d'abord) est conservé à rang égal :
 * un tri stable évite que la liste se réordonne sous le doigt entre deux
 * frappes. On ne réordonne pas par pertinence floue — le tri exact est
 * celui qu'on peut expliquer à l'utilisateur.
 */
export function rankMentionCandidates<
  T extends { pseudo?: string | null; prenom?: string | null },
>(items: T[], query: string, limit = 6): T[] {
  const q = query.trim().toLowerCase();

  const rank = (item: T): number => {
    const pseudo = (item.pseudo ?? "").toLowerCase();
    const prenom = (item.prenom ?? "").toLowerCase();
    if (!q) return 0;
    // Le pseudo exactement tapé passe avant tout : si quelqu'un s'appelle
    // « koffi », c'est lui qu'on veut en premier, pas « koffi_dev ».
    if (pseudo === q) return 0;
    if (pseudo.startsWith(q)) return 1;
    if (prenom.startsWith(q)) return 2;
    if (pseudo.includes(q)) return 3;
    if (prenom.includes(q)) return 4;
    return 5;
  };

  return items
    .map((item, index) => ({ item, index, rank: rank(item) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, Math.max(0, limit))
    .map((entry) => entry.item);
}
