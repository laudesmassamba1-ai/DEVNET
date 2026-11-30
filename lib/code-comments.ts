/**
 * Le commentaire d’une ligne, selon le langage du fichier.
 *
 * Une mention de code vit dans un commentaire : c’est le seul endroit où
 * l’on peut écrire un mot sans changer ce que le programme fait. Le
 * symbole dépend du langage (`//`, `#`, `--`, `<!-- -->`…) ; le choisir
 * ici, une fois, évite qu’un écran invente un `//` dans un fichier Python.
 *
 * Le module est pur : un chemin entre, un couple d’ouvrants/fermants
 * sort. C’est testable sans navigateur, et c’est ce qui permet à
 * l’éditeur de rester un composant de rendu.
 */

export interface CommentStyle {
  /** Le symbole qui ouvre le commentaire de fin de ligne. */
  open: string;
  /** Le symbole qui le referme, pour les commentaires en bloc. */
  close?: string;
}

/** Les extensions dont le commentaire n’est pas `//`. */
const BY_EXT: Record<string, CommentStyle> = {
  // Python, Ruby, shell, configuration, R, Perl, PowerShell.
  py: { open: "#" },
  pyw: { open: "#" },
  pyi: { open: "#" },
  rb: { open: "#" },
  sh: { open: "#" },
  bash: { open: "#" },
  zsh: { open: "#" },
  fish: { open: "#" },
  yml: { open: "#" },
  yaml: { open: "#" },
  toml: { open: "#" },
  ini: { open: ";" },
  cfg: { open: ";" },
  conf: { open: "#" },
  r: { open: "#" },
  pl: { open: "#" },
  pm: { open: "#" },
  ps1: { open: "#" },
  // SQL, Lua, Haskell, Elm.
  sql: { open: "--" },
  psql: { open: "--" },
  lua: { open: "--" },
  hs: { open: "--" },
  elm: { open: "--" },
  // Balisage : le commentaire doit être refermé.
  html: { open: "<!--", close: "-->" },
  htm: { open: "<!--", close: "-->" },
  xhtml: { open: "<!--", close: "-->" },
  xml: { open: "<!--", close: "-->" },
  svg: { open: "<!--", close: "-->" },
  vue: { open: "<!--", close: "-->" },
  svelte: { open: "<!--", close: "-->" },
  md: { open: "<!--", close: "-->" },
  markdown: { open: "<!--", close: "-->" },
  // CSS n’a que le commentaire en bloc ; SCSS et Less acceptent `//`.
  css: { open: "/*", close: "*/" },
  scss: { open: "//" },
  less: { open: "//" },
  // Lisp, Clojure, assembleur.
  clj: { open: ";" },
  cljs: { open: ";" },
  cljc: { open: ";" },
  lisp: { open: ";" },
  el: { open: ";" },
  asm: { open: ";" },
  s: { open: ";" },
  // LaTeX, Erlang.
  tex: { open: "%" },
  erl: { open: "%" },
};

/**
 * Le style de commentaire d’un chemin.
 *
 * Le défaut est `//` : c’est le symbole de la majorité des langages que
 * DevNet affiche, et un fichier sans extension reste lisible avec un
 * commentaire en `//` plutôt qu’avec aucun repère.
 */
export function commentStyleForPath(path: string): CommentStyle {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  return BY_EXT[extension] ?? { open: "//" };
}

/** Vrai si la ligne contient déjà le symbole d’ouverture du commentaire. */
export function hasCommentMarker(line: string, style: CommentStyle): boolean {
  return line.includes(style.open);
}

/**
 * Ajoute un commentaire vide à la fin d’une ligne.
 *
 * On garde l’indentation et le code existants ; on n’insère pas `@` ici,
 * parce que la bulle de mention le portera. Une ligne vide commence
 * simplement par le symbole, sans espace parasite.
 */
export function appendCommentMarker(
  line: string,
  style: CommentStyle,
): string {
  const body = line.replace(/\s+$/, "");
  const marker = style.close
    ? `${style.open}  ${style.close}`
    : style.open;
  return body.length > 0 ? `${body} ${marker} ` : `${marker} `;
}

/**
 * Insère le pseudo dans un commentaire préparé.
 *
 * `close` est le symbole de fermeture, ou `undefined` pour un commentaire
 * de fin de ligne. Le `@` n’est ajouté qu’ici : tant que la personne n’a
 * pas choisi son destinataire, la ligne ne prétend pas mentionner
 * quelqu’un.
 */
export function insertMentionPseudo(
  line: string,
  pseudo: string,
  close?: string,
): string {
  const handle = `@${pseudo}`;
  if (!close) return `${line.replace(/\s+$/, "")} ${handle} `;
  const closeIndex = line.lastIndexOf(close);
  if (closeIndex === -1) return `${line} ${handle} `;
  const before = line.slice(0, closeIndex).replace(/\s+$/, " ");
  return `${before}${handle} ${line.slice(closeIndex)}`;
}

/** Retire un commentaire préparé, seulement s’il n’a pas été rempli. */
export function removePreparedComment(
  line: string,
  original: string,
  style: CommentStyle,
): string {
  const marker = appendCommentMarker(original, style).trimEnd();
  return line.trimEnd() === marker ? original : line;
}
