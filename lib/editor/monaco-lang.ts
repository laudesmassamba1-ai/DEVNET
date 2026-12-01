/**
 * Monaco : langage déduit d'un chemin, et thème DevNet.
 *
 * ## Pourquoi un fichier séparé
 *
 * `components/MonacoCodeEditor.tsx` est un composant client : il ne peut
 * pas tourner en Node, donc il ne peut pas être testé par une suite de
 * `scripts/`. La table de correspondance chemin → langage, elle, est
 * **pure** : une extension, une chaîne. La garder ici, c'est pouvoir
 * prouver que `.tsx` donne bien `typescript` sans ouvrir un navigateur —
 * un langage mal reconnu ne lève aucune erreur, il colorie simplement
 * faux, et c'est exactement le genre de régression qui ne se voit pas.
 *
 * ## Une seconde table, et pourquoi
 *
 * `lib/highlight.ts` a déjà sa propre table, orientée **coloration
 * maison** (13 langages, libellés humains « C / C++ »). Monaco attend des
 * **identifiants** (`cpp`, `plaintext`) et connaît une centaine de
 * langages. Réutiliser `guessLanguage` produirait « C / C++ », que Monaco
 * ne reconnaît pas — d'où une table distincte, orientée identifiants.
 */

/** Extension (sans point, en minuscules) → identifiant de langage Monaco. */
const BY_EXT: Record<string, string> = {
  py: "python",
  pyw: "python",
  pyi: "python",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  mts: "typescript",
  cts: "typescript",
  json: "json",
  jsonc: "json",
  html: "html",
  htm: "html",
  vue: "html",
  css: "css",
  scss: "scss",
  less: "less",
  md: "markdown",
  markdown: "markdown",
  yml: "yaml",
  yaml: "yaml",
  toml: "ini",
  ini: "ini",
  cfg: "ini",
  sql: "sql",
  psql: "sql",
  rs: "rust",
  go: "go",
  java: "java",
  kt: "kotlin",
  kts: "kotlin",
  dart: "dart",
  swift: "swift",
  rb: "ruby",
  php: "php",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  hh: "cpp",
  cs: "csharp",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  xml: "xml",
  svg: "xml",
  lua: "lua",
  r: "r",
  pl: "perl",
  txt: "plaintext",
  log: "plaintext",
};

/**
 * L'identifiant Monaco d'un chemin de fichier.
 *
 * `plaintext` plutôt que `""` : Monaco retombe de toute façon sur du texte
 * brut, mais un identifiant explicite se lit et se teste ; une chaîne vide
 * donnerait un « langage vide » qui ne dit pas la même chose.
 */
export function monacoLanguage(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return "plaintext";
  return BY_EXT[name.slice(dot + 1).toLowerCase()] ?? "plaintext";
}

/** Langages pour lesquels Monaco offre une **vraie** analyse (pas qu'une coloration). */
const INTELLISENSE = new Set([
  "javascript",
  "typescript",
  "json",
  "html",
  "css",
  "scss",
  "less",
]);

/**
 * Monaco a-t-il un service de langage pour ce fichier ?
 *
 * L'information sert à annoncer ce qu'on tient : un fichier TypeScript
 * bénéficie de la complétion, des erreurs et du survol **du vrai
 * compilateur TypeScript** (embarqué par Monaco), tandis qu'un fichier Go
 * ne reçoit que de la coloration et une complétion de mots. Promettre
 * l'analyse partout serait faux.
 */
export function hasIntelliSense(path: string): boolean {
  return INTELLISENSE.has(monacoLanguage(path));
}

/**
 * Le nom du thème DevNet dans Monaco.
 *
 * Il est défini dans `MonacoCodeEditor` (avant le premier rendu de
 * l'éditeur) à partir des couleurs de `globals.css`, transposées en
 * littéraux — Monaco ne sait pas lire une variable CSS. Garder la table
 * ici permet à un test de vérifier que chaque couleur attendue y est.
 */
export const DEVNET_THEME_NAME = "devnet-liquid";

/**
 * Le thème, en données pures.
 *
 * `base` reste `vs-dark` et `inherit: true` : on ne redéfinit que ce qui
 * porte l'identité DevNet (fond encre, ambre/vert/rose des jetons), et on
 * hérite du reste — réécrire chaque règle de Monaco à la main donnerait
 * un thème qui dérive à chaque version de l'éditeur.
 */
export const DEVNET_THEME = {
  base: "vs-dark" as const,
  inherit: true,
  rules: [
    { token: "", foreground: "E9EDF8", background: "0A0E1A" },
    { token: "comment", foreground: "96A0AB", fontStyle: "italic" },
    { token: "keyword", foreground: "FF9E64" },
    { token: "keyword.control", foreground: "FF9E64" },
    { token: "string", foreground: "8FF25C" },
    { token: "number", foreground: "FFC46B" },
    { token: "type", foreground: "FFD166" },
    { token: "type.identifier", foreground: "FFD166" },
    { token: "identifier", foreground: "E9EDF8" },
    { token: "function", foreground: "C9A0E8" },
    { token: "delimiter", foreground: "A8B1BA" },
    { token: "operator", foreground: "A8B1BA" },
    { token: "tag", foreground: "FF9E64" },
    { token: "attribute.name", foreground: "FFD166" },
    { token: "attribute.value", foreground: "8FF25C" },
    { token: "variable", foreground: "E9EDF8" },
    { token: "constant", foreground: "FFC46B" },
  ],
  colors: {
    "editor.background": "#0A0E1A",
    "editor.foreground": "#E9EDF8",
    "editorCursor.foreground": "#16A34A",
    "editor.lineHighlightBackground": "#12182B",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#16A34A55",
    "editor.inactiveSelectionBackground": "#16A34A33",
    "editor.selectionHighlightBackground": "#16A34A22",
    "editorLineNumber.foreground": "#4A5568",
    "editorLineNumber.activeForeground": "#8FF25C",
    "editorIndentGuide.background1": "#1E2536",
    "editorIndentGuide.activeBackground1": "#2E3A52",
    "editorBracketHighlight.foreground1": "#FF9E64",
    "editorBracketHighlight.foreground2": "#8FF25C",
    "editorBracketHighlight.foreground3": "#C9A0E8",
    "editorBracketHighlight.unexpectedBracket.foreground": "#DC2626",
    "editorGutter.background": "#0A0E1A",
    "editorGutter.modifiedBackground": "#16A34A",
    "editorWidget.background": "#101828",
    "editorWidget.border": "#2E3A52",
    "editorSuggestWidget.background": "#101828",
    "editorSuggestWidget.selectedBackground": "#1E2B45",
    "editorSuggestWidget.highlightForeground": "#8FF25C",
    "editorHoverWidget.background": "#101828",
    "editorHoverWidget.border": "#2E3A52",
    "editorError.foreground": "#DC2626",
    "editorWarning.foreground": "#FFC46B",
    "editorInfo.foreground": "#3B8CFF",
    "editorOverviewRuler.border": "#00000000",
    "scrollbarSlider.background": "#2E3A5288",
    "scrollbarSlider.hoverBackground": "#3B8CFF88",
    "scrollbarSlider.activeBackground": "#16A34A99",
    "minimap.background": "#0A0E1A",
  },
};

/* ============================================================
   Thème dérivé du thème actif

   `DEVNET_THEME` ci-dessus reste le repli de première peinture, mais il
   était figé sur une palette froide (#0A0E1A, #E9EDF8, #12182B) : les
   cinq thèmes de l'app n'avaient aucun effet sur l'éditeur, et un écran
   d'encre chaude se retrouvait percé d'un rectangle bleu nuit. Or le
   système définit déjà `--color-code-*` **par thème** (globals.css :
   défaut, light, savane, savane-clair, bleu-nuit). Monaco ne sait pas
   lire une variable CSS — donc on la lit sur le DOM rendu et on
   reconstruit le thème.
   ============================================================ */

/** Une couleur calculée (`#rgb`, `#rrggbb`, `rgb()`, `rgba()`, `oklab()`) en hex Monaco. */
function toHex(value: string, fallback: string): string {
  const v = (value || "").trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) {
    if (v.length === 4) {
      const r = v[1], g = v[2], b = v[3];
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    return v.toUpperCase();
  }
  /* Les thèmes récents déclarent certaines teintes en `oklab(...)` : le
     seul moyen fiable de le convertir reste le navigateur lui-même. */
  if (typeof document !== "undefined") {
    const probe = document.createElement("span");
    probe.style.color = v || fallback;
    probe.style.display = "none";
    document.body?.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    const m = resolved.match(/[\d.]+/g);
    if (m && m.length >= 3) {
      const [r, g, b] = m.slice(0, 3).map((x) => Math.round(Number(x)));
      const a = m.length >= 4 ? Math.round(Number(m[3]) * 255) : 255;
      const h = (n: number) => n.toString(16).padStart(2, "0");
      return `#${h(r)}${h(g)}${h(b)}${a === 255 ? "" : h(a)}`.toUpperCase();
    }
  }
  return fallback;
}

/** Les couleurs du thème actif, telles qu'elles sont réellement rendues. */
export type CodePalette = ReturnType<typeof readCodePalette>;

export function readCodePalette() {
  /* Repli rendu avant la première feuille de style : les mêmes valeurs
     que `app/tokens.css`, dans le même ordre. Un repli plus chaud que
     la palette réelle fait vaciller les couleurs au premier rendu. */
  const F = {
    bg: "#08080A",
    plain: "#E6E6E3",
    keyword: "#FF7B72",
    string: "#A5D6FF",
    number: "#79C0FF",
    function: "#D2A8FF",
    type: "#7EE787",
    comment: "#8B949E",
    punct: "#B9BDC1",
    app: "#0B0B0C",
    surface: "#121213",
    surface2: "#1A1A1B",
    line: "#282828",
    line2: "#3A3A3C",
    chalk2: "#D8D8D5",
    chalk4: "#8C8C8C",
    signal: "#FFFFFF",
    success: "#86E58F",
    danger: "#FF9B91",
  };
  if (typeof window === "undefined") return F;
  const s = getComputedStyle(document.documentElement);
  const g = (name: string, fallback: string) =>
    toHex(s.getPropertyValue(name) || "", fallback);
  return {
    bg: g("--color-code-bg", F.bg),
    plain: g("--color-code-plain", F.plain),
    keyword: g("--color-code-keyword", F.keyword),
    string: g("--color-code-string", F.string),
    number: g("--color-code-number", F.number),
    function: g("--color-code-function", F.function),
    type: g("--color-code-type", F.type),
    comment: g("--color-code-comment", F.comment),
    punct: g("--color-code-punct", F.punct),
    app: g("--color-bg", F.app),
    surface: g("--color-surface", F.surface),
    surface2: g("--color-surface-2", F.surface2),
    line: g("--color-line", F.line),
    line2: g("--color-line-2", F.line2),
    chalk2: g("--color-chalk-2", F.chalk2),
    chalk4: g("--color-chalk-4", F.chalk4),
    signal: g("--color-signal", F.signal),
    success: g("--color-success", F.success),
    danger: g("--color-danger", F.danger),
  };
}

/**
 * Un thème Monaco construit à partir du thème de l'app. Une seule
 * dérive est volontaire : le fond de l'éditeur prend `--color-code-bg`
 * (une nuance plus creusée que la surface), pas `--color-bg`, sinon
 * l'éditeur se confond avec la page et perd son statut de zone de travail.
 */
export function buildMonacoTheme(p: CodePalette) {
  /* Une couleur de thème peut porter un alpha (oklab translucide) ; les
     champs Monaco attendent du #RRGGBB ou #RRGGBBAA, jamais un nom. */
  const solid = (h: string) => (h.length === 9 ? h.slice(0, 7) : h);
  const mix = (h: string, aa: string) => `${solid(h)}${aa}`;
  return {
    base: p.bg > p.app ? ("vs" as const) : ("vs-dark" as const),
    inherit: true,
    rules: [
      { token: "", foreground: solid(p.plain).slice(1) },
      { token: "comment", foreground: solid(p.comment).slice(1), fontStyle: "italic" },
      { token: "keyword", foreground: solid(p.keyword).slice(1) },
      { token: "keyword.control", foreground: solid(p.keyword).slice(1) },
      { token: "string", foreground: solid(p.string).slice(1) },
      { token: "number", foreground: solid(p.number).slice(1) },
      { token: "type", foreground: solid(p.type).slice(1) },
      { token: "type.identifier", foreground: solid(p.type).slice(1) },
      { token: "identifier", foreground: solid(p.plain).slice(1) },
      { token: "function", foreground: solid(p.function).slice(1) },
      { token: "delimiter", foreground: solid(p.punct).slice(1) },
      { token: "operator", foreground: solid(p.punct).slice(1) },
      { token: "tag", foreground: solid(p.keyword).slice(1) },
      { token: "attribute.name", foreground: solid(p.type).slice(1) },
      { token: "attribute.value", foreground: solid(p.string).slice(1) },
      { token: "variable", foreground: solid(p.plain).slice(1) },
      { token: "constant", foreground: solid(p.number).slice(1) },
    ],
    colors: {
      "editor.background": p.bg,
      "editor.foreground": p.plain,
      "editorCursor.foreground": p.signal,
      "editor.lineHighlightBackground": mix(p.surface2, "66"),
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": mix(p.signal, "33"),
      "editor.inactiveSelectionBackground": mix(p.signal, "1F"),
      "editor.selectionHighlightBackground": mix(p.signal, "14"),
      "editorLineNumber.foreground": solid(p.chalk4),
      "editorLineNumber.activeForeground": solid(p.signal),
      "editorIndentGuide.background1": mix(p.line, "88"),
      "editorIndentGuide.activeBackground1": solid(p.line2),
      "editorBracketMatch.background": mix(p.signal, "22"),
      "editorBracketMatch.border": solid(p.signal),
      "editorBracketHighlight.foreground1": solid(p.keyword),
      "editorBracketHighlight.foreground2": solid(p.string),
      "editorBracketHighlight.foreground3": solid(p.function),
      "editorBracketHighlight.unexpectedBracket.foreground": solid(p.danger),
      "editorGutter.background": p.bg,
      "editorGutter.modifiedBackground": solid(p.success),
      "editorWidget.background": solid(p.surface),
      "editorWidget.border": solid(p.line),
      "editorSuggestWidget.background": solid(p.surface),
      "editorSuggestWidget.selectedBackground": solid(p.surface2),
      "editorSuggestWidget.highlightForeground": solid(p.signal),
      "editorSuggestWidget.border": solid(p.line),
      "editorHoverWidget.background": solid(p.surface),
      "editorHoverWidget.border": solid(p.line),
      "editorError.foreground": solid(p.danger),
      "editorWarning.foreground": solid(p.number),
      "editorInfo.foreground": solid(p.type),
      "editorOverviewRuler.border": "#00000000",
      "scrollbarSlider.background": mix(p.line2, "88"),
      "scrollbarSlider.hoverBackground": mix(p.signal, "66"),
      "scrollbarSlider.activeBackground": mix(p.signal, "99"),
      "minimap.background": p.bg,
    },
  };
}
