/**
 * Découpage d'un texte en segments affichables.
 *
 * Un post contient deux vocabulaires cliquables : les hashtags
 * (`lib/tags.ts`) et les mentions (`lib/mentions.ts`). Les faire
 * cliquables séparément, avec deux parcours du texte, poserait deux
 * fois la même question — « quel segment commence en premier ? » — et
 * la réponse fausse est facile : deux boucles qui avancent chacune de
 * leur côté finissent par se chevaucher ou par se manger.
 *
 * On les fusionne donc ici, en un seul parcours, et on garde les deux
 * modules de règles intacts : chacun connaît **sa** grammaire, et
 * personne n'a à connaître celle de l'autre.
 *
 * Ce module est pur comme les deux autres, et c'est le troisième point
 * où la règle d'égalité entre les deux modes s'applique : le texte
 * affiché doit porter exactement les mêmes liens que la base, sinon on
 * met en avant un hashtag qui n'est pas indexé, ou une mention qui
 * n'avertit personne.
 */

import { isMentionToken, MENTION_WORD } from "./mentions";
import { isTagToken, TAG_WORD } from "./tags";

/**
 * Un fragment de texte.
 *
 * Le texte reste du **texte** : aucun HTML n'est produit ici. L'écran
 * échappe chaque segment comme il le ferait pour n'importe quelle
 * chaîne, donc un `@` ou un `#` écrit dans un post ne peut pas devenir
 * une balise.
 */
export interface TextSegment {
  text: string;
  /** Renseigné pour un segment qui est un hashtag. */
  tag?: string;
  /** Renseigné pour un segment qui est une mention. */
  mention?: string;
  /** Renseigné pour un segment qui est une adresse web (http ou https). */
  href?: string;
}

/**
 * Une adresse dans un texte : `https://…` ou `http://…`, jusqu'au premier
 * espace ou guillemet. La ponctuation finale n'en fait pas partie
 * (« voir https://x.dev/a. » ne désigne pas « …/a. »).
 */
/*
 * Trois écritures mènent au même endroit : le schéma complet, le
 * préfixe \`www.\` et le domaine nu. Le domaine nu n'est reconnu que sur
 * une fin connue : sans cette borne, \`Next.js\`, \`Node.js\` et
 * \`package.json\` deviendraient des liens. Le regard arrière refuse un
 * mot ou une arobase juste avant, pour ne pas couper un courriel en
 * deux et en faire un site qui n'existe pas.
 */
const URL_WORD =
  /(?<![\w@-])(?:https?:\/\/[^\s<>"'`\u2019\u00ab\u00bb]+|www\.[^\s<>"'`\u2019\u00ab\u00bb]+|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|org|net|dev|io|ai|app|co|fr|africa|afrique|tech|design|studio|blog|site|cloud|xyz|me|info|edu|gov|ci|bj|sn|tg|ml|bf|ne|cm|ga|cd|cg|ma|dz|tn|eg|ch|be|ca|de|es|it|nl|pt|uk|us|eu|news|media|live|world|online|store|link|page|social|network|tools|run|build|works|school|university|academy)(?::\d{1,5})?(?:\/[^\s<>"'`\u2019\u00ab\u00bb]*)?)/gi;

/**
 * Retire la ponctuation qui suit une adresse dans une phrase. Une
 * parenthèse fermante reste si son ouvrante est dans l'adresse
 * (« (voir https://fr.wikipedia.org/wiki/Java_(langage)) »).
 *
 * Renvoie `null` si ce qui reste n'est pas une adresse web : aucun lien
 * n'est alors produit, et le texte reste du texte.
 */
function displayUrl(raw: string): string {
  let s = raw;
  for (;;) {
    const last = s.slice(-1);
    if (/[.,;:!?]/.test(last)) {
      s = s.slice(0, -1);
      continue;
    }
    if (last === ")" && count(s, "(") < count(s, ")")) {
      s = s.slice(0, -1);
      continue;
    }
    break;
  }
  return s;
}

export function cleanUrl(raw: string): string | null {
  const s = displayUrl(raw);
  if (!s) return null;

  /* Le texte affiché garde l'écriture d'origine ; seule l'adresse
     cliquable reçoit le schéma manquant. Un `href="exemple.com"`
     relatif mènerait à un chemin du site, pas au site. */
  const candidate = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    /* `user:pass@hôte` disparaît à l'affichage : le lien mènerait
       ailleurs que ce qu'on lit. On refuse plutôt que de mentir. */
    if (url.username || url.password) return null;
    return candidate;
  } catch {
    return null;
  }
}

function count(s: string, ch: string): number {
  return s.split(ch).length - 1;
}

/**
 * Découpe un texte en segments texte / adresses / hashtags / mentions.
 *
 * Les adresses passent **avant** le reste : une adresse peut contenir un
 * `#` (ancre) ou un `@` (profil d'un réseau), et ces caractères ne doivent
 * pas devenir un hashtag ou une mention à l'intérieur d'un lien. Le texte
 * entre deux adresses est découpé ensuite, par les règles de tags et de
 * mentions, sans les modifier.
 */
export function splitContent(body: string | null | undefined): TextSegment[] {
  if (!body) return [];

  const segments: TextSegment[] = [];
  const url = new RegExp(URL_WORD.source, "gi");
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = url.exec(body)) !== null) {
    const href = cleanUrl(match[0]);
    if (!href) {
      url.lastIndex = match.index + match[0].length;
      continue;
    }
    /* Le texte affiché est l'écriture d'origine, ponctuation finale
       exclue : `www.exemple.com` reste lisible sans `https://`, mais
       le lien, lui, est absolu. */
    const shown = displayUrl(match[0]);
    if (match.index > cursor) segments.push(...splitWords(body.slice(cursor, match.index)));
    segments.push({ text: shown, href });
    cursor = match.index + shown.length;
    url.lastIndex = cursor;
  }

  if (cursor < body.length) segments.push(...splitWords(body.slice(cursor)));
  return segments;
}

/**
 * Découpe un fragment sans adresse en segments texte / hashtags / mentions.
 *
 * À chaque tour on prend **le plus tôt** des deux candidats, donc
 * l'ordre du texte tient même quand les deux vocabulaires se suivent,
 * ce qui arrive dès qu'on écrit « voir #python avec @koffi ».
 *
 * Le point délicat est le groupe de tête de la mention
 * (`(^|[^…])`) : il **consomme** le caractère qui précède le `@`, et
 * ce caractère fait partie du texte affiché. Il faut donc le remettre
 * dans un segment à part — sinon « bonjour @koffi » se lit
 * « bonjour@koffi ». C'est invisible en relecture et très visible à
 * l'écran, d'où le découpage explicite ci-dessous.
 */
function splitWords(body: string): TextSegment[] {
  if (!body) return [];

  const tag = new RegExp(TAG_WORD.source, "gu");
  const mention = new RegExp(MENTION_WORD.source, "g");

  const segments: TextSegment[] = [];
  let last = 0;

  for (;;) {
    tag.lastIndex = last;
    mention.lastIndex = last;

    const t = tag.exec(body);
    const m = mention.exec(body);

    if (!t && !m) break;

    // À égalité de position, la mention l'emporte : son motif commence
    // par le caractère précédent, donc elle ne peut pas se trouver
    // devant un hashtag sans le chevaucher.
    const mentionWins = Boolean(m) && (!t || m!.index <= t.index);

    if (mentionWins) {
      const token = m![2];
      // `pseudoStart` pointe sur le `@` : le motif est
      // « caractère de tête, puis @, puis le mot », donc la fin du mot
      // est à `index + length - token.length`.
      const pseudoStart = m!.index + m![0].length - token.length;
      const end = m!.index + m![0].length;

      // Le caractère de tête et tout ce qui précède restent du texte.
      if (pseudoStart > last) segments.push({ text: body.slice(last, pseudoStart) });

      segments.push(
        isMentionToken(token)
          ? { text: body.slice(pseudoStart, end), mention: token.toLowerCase() }
          : { text: body.slice(pseudoStart, end) },
      );

      last = end;
      continue;
    }

    const token = t![1];
    const end = t!.index + t![0].length;

    if (t!.index > last) segments.push({ text: body.slice(last, t!.index) });

    segments.push(
      isTagToken(token)
        ? { text: body.slice(t!.index, end), tag: token.toLowerCase() }
        : { text: body.slice(t!.index, end) },
    );

    last = end;
  }

  if (last < body.length) segments.push({ text: body.slice(last) });

  return segments;
}
/* ─────────────────────────────────────────────────────────────────────
   Le sujet d'une publication — la première ligne, comme un message de
   commit.
   ───────────────────────────────────────────────────────────────────── */

/** Au-delà, ce n'est plus un sujet : c'est un paragraphe qu'on aurait
 *  coupé. Un message de commit se tient en 50–72 caractères ; on laisse
 *  un peu d'air, pas un texte entier. */
const SUJET_MAX = 90;

export type Sujet = { sujet: string | null; texte: string };

/**
 * Sépare le sujet du corps, sans inventer de donnée.
 *
 * Le schéma n'a pas de colonne `titre`, et en ajouter une signifierait
 * que le formulaire doive la remplir — donc que neuf publications sur dix
 * naîtraient sans titre, et qu'il faudrait l'écrire à la main. L'usage du
 * développeur, lui, a déjà cette forme : la première ligne d'un message
 * de commit est son sujet, et le corps suit après une ligne blanche. On
 * lit donc la même chose, là où elle est déjà écrite.
 *
 * Trois conditions, et pas une de moins : la première ligne est courte,
 * il y a quelque chose après, et ce qui reste n'est pas vide. Une
 * publication d'une seule ligne n'a pas de titre — elle n'en a pas
 * besoin, et un titre répété mot pour mot sous lui serait du remplissage.
 */
export function splitSujet(texte: string | null | undefined): Sujet {
  const brut = (texte ?? "").replace(/^\s+/, "");
  const saut = brut.indexOf("\n");
  if (saut < 0) return { sujet: null, texte: brut };

  const premiere = brut.slice(0, saut).trim();
  const reste = brut.slice(saut + 1).replace(/^\s+/, "");

  if (!premiere || premiere.length > SUJET_MAX || !reste) {
    return { sujet: null, texte: brut };
  }
  return { sujet: premiere, texte: reste };
}
