/**
 * Porte de contraste — WCAG 2 x AA, sur chaque thème.
 *
 *     node scripts/check-contrast.mjs
 *
 * Ce que cette porte vérifie, et pourquoi ces paires-là :
 *
 * 1. **Texte** (4,5:1) — les quatre niveaux d'encre sur la page, la carte
 *    et `surface-2` ; les couleurs sémantiques ; l'accent. Une paire
 *    oubliée est une paire qui dérive : les jetons changent, la mesure non.
 * 2. **Contour de contrôle** (3:1, WCAG 1.4.11) — `line-2`, `line-3`,
 *    `edge-strong` sur la page, la surface et `surface-2`. Un champ n'est
 *    délimité que par son filet ; un filet à 1,7:1 est un champ invisible.
 * 3. **Encre sur aplat d'action** (4,5:1) — le bouton plein, dans chaque
 *    thème, y compris le survol en thème clair où l'encre change.
 * 4. **Avatars** (4,5:1) — cinq pastilles par thème, partagées par les
 *    mêmes noms (`lib/ui/avatar.ts`) qui ne sont que des étiquettes.
 * 5. **Filets composés** (3:1) — `border-line-2/40`, `border-signal/60`…
 *    Une opacité n'est pas une couleur : elle se compose avec la surface
 *    dessous, donc elle ne peut pas être jugée sur le jeton seul.
 *
 * ## Pourquoi la porte modélise la cascade
 *
 * Mesurer `border-line-2/40` à 1,53:1 serait faux : `globals.css` réécrit
 * déjà ce filet. Deux règles décident de la couleur **rendue** :
 *
 * - `button[class*="border-line"]` et les champs forment les contrôles à
 *   `--color-edge-strong` (3,2:1) — un `border-line-2/40` sur un bouton est
 *   donc opaque, quelle que soit son opacité déclarée ;
 * - la règle générale des surfaces arrondies peint `--color-line-2`
 *   (3,2:1) et sa spécificité 0,2,0 gagne sur ces utilitaires.
 *
 * La porte applique ces deux règles avant de composer. Ce qu'elle mesure
 * est donc la couleur que le navigateur peint, pas celle qu'on a écrite.
 * Toute nouvelle règle globale de filet doit être ajoutée ici : c'est le
 * prix d'une mesure statique, et c'est dit dans `docs/ARCHITECTURE.md`.
 *
 * ## Ce qui n'échoue pas
 *
 * Un filet **décoratif** (séparateur `/20`, bord de pastille, alerte) n'a
 * pas à atteindre 3:1 : WCAG 1.4.11 ne vise que l'information nécessaire
 * pour identifier un composant. Ces filets sont comptés dans la sortie,
 * jamais condamnés — sinon la porte exigerait de dessiner des cadres
 * partout et personne ne la garderait.
 *
 * La porte lit `app/globals.css` et les composants — pas une copie : une
 * valeur corrigée est mesurée le jour même. Sortie 1 dès qu'une paire ou un
 * filet de contrôle passe sous son seuil, avec le ratio exact, le fichier et
 * la ligne.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const CSS = readFileSync("app/globals.css", "utf8");

function slice(startMarker, endMarker, source = CSS) {
  const i = source.indexOf(startMarker);
  if (i === -1) return "";
  const j = source.indexOf(endMarker, i + startMarker.length);
  return source.slice(i + startMarker.length, j === -1 ? source.length : j);
}

function parse(text) {
  const out = {};
  for (const [, raw, value] of text.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    out[raw.replace(/^color-/, "")] = value.trim();
  }
  return out;
}

/* Les valeurs brutes des deux thèmes vivent dans `app/tokens.css` depuis la
   DA Bauhaus : la porte les lit, sinon elle ne résout plus un seul jeton
   et elle condamne des contrastes parfaitement tenus. */
const TOKENS = existsSync("app/tokens.css") ? readFileSync("app/tokens.css", "utf8") : "";

const rawDark = parse(slice('[data-theme="dark"] {', "\n}", TOKENS));
const rawLight = parse(slice('[data-theme="charte"] {', "\n}", TOKENS));
const rawClassique = parse(slice('[data-theme="classique"] {', "\n}", TOKENS));
const rawFlamme = parse(slice('[data-theme="flamme"] {', "\n}", TOKENS));
const rawFlammeSombre = parse(slice('[data-theme="flamme"][data-mode="sombre"] {', "\n}", TOKENS));
const alias = parse(slice("@theme {", "\n}"));

/* Deux namespaces, comme dans le CSS réel : les jetons bruts de
   `app/tokens.css` (`--or`, `--tx`) et les alias Tailwind de `globals.css`
   (`--color-or`, qui devient `bg-or`). Les confondre fait une
   auto-référence : `--color-or: var(--or)` écrasait le `#FF5B1F` brut. */
const dark = { raw: rawDark, alias };
const light = { raw: { ...rawDark, ...rawLight }, alias };
const classique = { raw: { ...rawDark, ...rawClassique }, alias };
/* Un thème peut redéfinir un alias Tailwind (`--color-signal`) dans son
   bloc : la porte le lit comme le navigateur, par-dessus `@theme`. */
function aliasOverrides(block) {
  const out = {};
  for (const m of block.matchAll(/--color-([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
const flammeBlock = slice('[data-theme="flamme"] {', "\n}", TOKENS);
const flamme = { raw: { ...rawLight, ...rawFlamme }, alias: { ...alias, ...aliasOverrides(flammeBlock) } };
const flammeSombre = { raw: { ...rawDark, ...rawFlamme, ...rawFlammeSombre }, alias };

/* Trois lectures de la même échelle, toutes peintes par l'app : la base
   sombre, la charte papier (`charte`) et le classique orange/noir. La porte
   mesure ce qu'un utilisateur lira — thème par thème, jamais l'un pour les
   autres : un contraste tenu en papier ne dit rien du classique. */
const THEMES = [
  ["sombre", dark],
  ["clair", light],
  ["classique", classique],
  ["flamme", flamme],
  ["flamme sombre", flammeSombre],
];

const hex = (value) => {
  const m = String(value).match(/^#([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/**
 * Résout un jeton en RGB. Les formes rencontrées dans la cascade :
 * un hex, un `var(--x)`, un `rgb(r g b / a)`, un `color-mix(in srgb, …)`.
 * Une opacité n'est pas une couleur : elle est composée sur la surface
 * appelante plus loin, ici on rend le RGB opaque du premier terme.
 */
function resolve(ctx, expr, depth = 0) {
  if (typeof expr !== "string" || depth > 6) return null;
  const value = expr.trim();

  const direct = hex(value);
  if (direct) return direct;

  const ref = value.match(/^var\(--([a-z0-9-]+)\)$/);
  if (ref) {
    const key = ref[1];
    if (key.startsWith("color-")) {
      const bare = key.slice(6);
      return resolve(ctx, ctx.alias[bare] ?? ctx.raw[bare], depth + 1);
    }
    return resolve(ctx, ctx.raw[key] ?? ctx.alias[key], depth + 1);
  }

  const mix = value.match(/^color-mix\(in\s+srgb,\s*(.+)\)$/i);
  if (mix) {
    const parts = splitTop(mix[1]);
    const terms = parts.map((part) => {
      const m = part.trim().match(/^(.*?)(?:\s+(-?[\d.]+)%)?$/);
      const rgb = resolve(ctx, m[1], depth + 1);
      return { rgb, w: m[2] === undefined ? null : Number(m[2]) };
    }).filter((t) => t.rgb);
    if (terms.length !== 2) return null;
    const [a, b] = terms;
    /* `color-mix` normalise les poids quand un seul est donné ; on suit la
       même règle plutôt que d'inventer un pourcentage. */
    let wa = a.w;
    let wb = b.w;
    if (wa === null && wb === null) { wa = 50; wb = 50; }
    else if (wa === null) wa = 100 - wb;
    else if (wb === null) wb = 100 - wa;
    const total = wa + wb;
    if (!(total > 0)) return null;
    return a.rgb.map((c, i) => (c * wa + b.rgb[i] * wb) / total);
  }

  const rgbm = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (rgbm) return [Number(rgbm[1]), Number(rgbm[2]), Number(rgbm[3])];

  return null;
}

/** Découpe sur les virgules de niveau 0 (les `color-mix` imbriqués passent). */
function splitTop(text) {
  const out = [];
  let depth = 0;
  let current = "";
  for (const ch of text) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      out.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current);
  return out;
}

/** Résout un nom de rôle (`chalk`, `signal`, `line-2`) en RGB. */
function color(ctx, name) {
  return resolve(ctx, ctx.alias[name] ?? ctx.raw[name]);
}

const luminance = ([r, g, b]) => {
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const ratio = (fg, bg) => {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

/** Composition source-over : une opacité sur une surface opaque. */
const blend = (fg, bg, alpha) => fg.map((c, i) => c * alpha + bg[i] * (1 - alpha));

const TEXT_PAIRS = [
  ["chalk", "page"],
  ["chalk", "surface"],
  ["chalk-2", "page"],
  ["chalk-2", "surface"],
  ["chalk-3", "page"],
  ["chalk-3", "surface"],
  ["chalk-4", "page"],
  ["chalk-4", "surface"],
  ["chalk-4", "surface-2"],
  ["signal", "page"],
  ["signal", "surface"],
  ["signal", "surface-2"],
  ["signal-d", "page"],
  ["danger", "page"],
  ["danger", "surface"],
  ["ok", "page"],
  ["ok", "surface"],
  ["warn", "page"],
  ["warn", "surface"],
  ["info", "page"],
];

const BORDER_PAIRS = [
  ["line-2", "surface"],
  ["line-3", "surface"],
  ["edge-strong", "surface"],
  ["line-2", "page"],
  ["line-2", "surface-2"],
  ["edge-strong", "surface-2"],
];

const problems = [];

function check(themeName, tokens) {
  /* En thème clair, une règle globale de `globals.css` repeint déjà
     `.text-signal` en `--or-tx` (l'orange tenu pour le texte). La porte
     mesure la couleur peinte, pas celle écrite : on applique la même
     règle, comme pour les filets composés plus bas. */
  const textToken = themeName === "clair"
    ? { signal: "or-tx", "signal-d": "or-tx" }
    : {};
  for (const [rawFg, bgName] of TEXT_PAIRS) {
    const fgName = textToken[rawFg] ?? rawFg;
    const fg = color(tokens, fgName);
    const bg = color(tokens, bgName);
    if (!fg || !bg) {
      problems.push(`${themeName} : jeton non résolu (${fgName} / ${bgName})`);
      continue;
    }
    const r = ratio(fg, bg);
    if (r < 4.5) {
      problems.push(
        `${themeName} : texte ${fgName} sur ${bgName} = ${r.toFixed(2)}:1 (min 4,5)`,
      );
    }
  }

  for (const [fgName, bgName] of BORDER_PAIRS) {
    const fg = color(tokens, fgName);
    const bg = color(tokens, bgName);
    if (!fg || !bg) {
      problems.push(`${themeName} : jeton non résolu (${fgName} / ${bgName})`);
      continue;
    }
    const r = ratio(fg, bg);
    if (r < 3) {
      problems.push(
        `${themeName} : contour ${fgName} sur ${bgName} = ${r.toFixed(2)}:1 (min 3)`,
      );
    }
  }

  /* Encre du bouton plein : `text-void` sur `signal` en sombre et en
     classique ; en clair, la règle force une encre papier (#FBFAF7) —
     c'est elle qu'on mesure. */
  const ink = themeName === "clair" ? hex("#FBFAF7") : color(tokens, "void");
  /* Le remplissage peint des boutons primaires vient de `.bg-signal`, qui
     utilise `--color-signal-fill` : mesurer `signal` jugerait une couleur
     que le navigateur ne peint pas. */
  const fill = color(tokens, "signal-fill") ?? color(tokens, "signal");
  if (ink && fill) {
    const r = ratio(ink, fill);
    if (r < 4.5) {
      problems.push(
        `${themeName} : encre du bouton signal = ${r.toFixed(2)}:1 (min 4,5)`,
      );
    }
  }
}

/* ── Filets composés, résolus comme le navigateur les peint ───────────── */

const CONTROL_TAGS = new Set(["button", "a", "Link", "input", "select", "textarea"]);
const SURFACES = ["page", "surface", "surface-2"];
const SOURCE_ROOTS = ["app", "components", "modules", "lib"];

function sources(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) sources(path, out);
    else if (/\.(tsx|jsx)$/.test(entry.name)) out.push(path);
  }
  return out;
}

/** Balise ouvrante qui contient la classe, avec sa ligne. */
function tagAt(text, index) {
  const start = text.lastIndexOf("<", index);
  if (start === -1) return null;
  const name = text.slice(start, index).match(/^<([A-Za-z][\w.]*)/)?.[1];
  if (!name) return null;
  const end = text.indexOf(">", index);
  if (end === -1) return null;
  return {
    name,
    open: text.slice(start, end + 1),
    line: text.slice(0, index).split("\n").length,
  };
}

/* Un fond propre (hors variante `hover:`) définit la cible : le filet n'est
   alors qu'un ornement, et sa mesure ne dit rien de la lisibilité. */
const ownFill = (open) => /(^|[\s"'`])bg-[a-z0-9]/.test(open);
/* `button[class*="border-line"]` : la règle des contrôles réécrit le filet. */
const controlRewritten = (cls) => /border-line/.test(cls);

const composites = [];
let decorative = 0;

for (const root of SOURCE_ROOTS) {
  if (!existsSync(root)) continue;
  for (const file of sources(root)) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/\bborder-([a-z][a-z0-9-]*)\/(\d{1,3})\b/g)) {
      const tag = tagAt(text, match.index);
      if (!tag) continue;
      if (!CONTROL_TAGS.has(tag.name)) {
        decorative += 1;
        continue;
      }
      composites.push({
        file,
        line: tag.line,
        tag: tag.name,
        token: match[1],
        alpha: Math.min(100, Number(match[2])) / 100,
        rewritten: controlRewritten(match[0]),
        filled: ownFill(tag.open),
      });
    }
  }
}

function worstComposite(layer, tokens, themeName) {
  const declared = color(tokens, layer.token);
  if (!declared) {
    problems.push(
      `${layer.file}:${layer.line} : jeton non résolu (${layer.token})`,
    );
    return null;
  }
  /* La règle des contrôles gagne sur l'utilitaire : couleur opaque. */
  const forced = layer.rewritten ? color(tokens, "edge-strong") : null;
  let worst = { ratio: Infinity, surface: SURFACES[0] };
  for (const surface of SURFACES) {
    const base = color(tokens, surface);
    if (!base) continue;
    const painted = forced ?? blend(declared, base, layer.alpha);
    const r = ratio(painted, base);
    if (r < worst.ratio) worst = { ratio: r, surface };
  }
  return { ...worst, theme: themeName };
}

for (const layer of composites) {
  const results = THEMES.map(([name, tokens]) =>
    worstComposite(layer, tokens, name),
  ).filter(Boolean);
  if (!results.length) continue;
  const worst = results.reduce((a, b) => (a.ratio <= b.ratio ? a : b));
  if (layer.filled || worst.ratio >= 3) continue;
  problems.push(
    `${layer.file}:${layer.line} : filet ${layer.token}/${Math.round(layer.alpha * 100)} ` +
      `sur <${layer.tag}> = ${worst.ratio.toFixed(2)}:1 en ${worst.theme} ` +
      `sur ${worst.surface} (min 3)`,
  );
}

/* La règle générale des surfaces doit émettre un filet mesuré : c'est elle
   qui a rendu le rond « Votre story » à 1,54:1 en écrasant `border-line-3`. */
const generalRule = CSS.match(
  /\[class\*="rounded"\]\s*\{\s*border-color:\s*var\(--color-([a-z0-9-]+)\)/,
);
if (!generalRule) {
  problems.push("globals.css : règle générale des surfaces arrondies introuvable");
} else {
  for (const [themeName, tokens] of THEMES) {
    const painted = color(tokens, generalRule[1]);
    for (const surface of ["surface", "surface-2"]) {
      const base = color(tokens, surface);
      if (!painted || !base) {
        problems.push(`${themeName} : filet général non résolu (${generalRule[1]})`);
        continue;
      }
      const r = ratio(painted, base);
      if (r < 3) {
        problems.push(
          `${themeName} : filet général ${generalRule[1]} sur ${surface} = ` +
            `${r.toFixed(2)}:1 (min 3)`,
        );
      }
    }
  }
}

for (const [themeName, tokens] of THEMES) {
  check(themeName, tokens);

  for (const name of ["lime", "sage", "pink", "orange", "violet"]) {
    const fg = color(tokens, `av-${name}-fg`);
    const bg = color(tokens, `av-${name}-bg`);
    if (fg && bg) {
      const r = ratio(fg, bg);
      if (r < 4.5) {
        problems.push(`avatar ${name} (${themeName}) = ${r.toFixed(2)}:1 (min 4,5)`);
      }
    }
  }
}

if (problems.length) {
  console.error("contraste : échec");
  for (const line of problems) console.error(`  ✗ ${line}`);
  process.exit(1);
}

console.log(
  `contraste : tenu (${TEXT_PAIRS.length * THEMES.length} paires de texte, ` +
    `${BORDER_PAIRS.length * THEMES.length} contours, ${THEMES.length} boutons, ` +
    `${5 * THEMES.length} avatars, ` +
    `${composites.length} filets composés de contrôle + ${decorative} décoratifs ` +
    `— ${THEMES.length} thèmes)`,
);
