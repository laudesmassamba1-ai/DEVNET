/**
 * Icônes, favicon et écrans de démarrage du PWA DevNet.
 *
 * Une seule source de vérité : le tracé de `lib/brand-mark.json`, le même que
 * `components/Logo.tsx`, posé en SVG autonome. Les tailles iOS, Android
 * et navigateur sortent de ce signe.
 *
 *   node scripts/pwa/generate-assets.mjs
 *
 * À relancer si le mark ou la palette change. Les fichiers produits sont
 * versionnés : aucun build ne dépend d'un décodeur d'images pour servir un
 * icône.
 *
 * Le rendu utilise `@napi-rs/image` (MIT) — `sharp` est écarté parce que ses
 * binaires embarquent `libvips`, sous LGPL-3.0 (voir
 * `docs/legal/LICENSE_CLEANUP_REPORT.md`).
 */
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Transformer, ResizeFit } from "@napi-rs/image";

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const ICONS_DIR = path.join(PUBLIC_DIR, "icons");
const SPLASH_DIR = path.join(PUBLIC_DIR, "splash");

/** Un « D » en flèche, sur sa grille de 96, partagé avec `components/Logo.tsx`. */
const MARK_DATA = JSON.parse(readFileSync(path.join(ROOT, "lib", "brand-mark.json"), "utf8"));
const COLORS = { bg: "#0D0E10", ...MARK_DATA.colors };

/** Le signe nu, dans la couleur demandée. */
const mark = (color) => `<path fill="${color}" fill-rule="evenodd" d="${MARK_DATA.body}" />`;

/** Pose le signe au centre d'une surface ; `side` est le côté de sa grille. */
function centered(width, height, side, body) {
  const x = ((width - side) / 2).toFixed(2);
  const y = ((height - side) / 2).toFixed(2);
  return `<g transform="translate(${x} ${y}) scale(${(side / MARK_DATA.box).toFixed(4)})">${body}</g>`;
}

/**
 * L'icône installée. iOS et Android exigent un fond plein : c'est celui de
 * l'écran de démarrage, pour qu'aucun cadre ne s'y dessine. `coverage` est la
 * part du côté occupée par la grille, plus petite pour une icône maskable,
 * dont le bord peut être rogné.
 */
function iconSvg({ coverage = 0.68, background = COLORS.bg, mono = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  ${background ? `<rect width="512" height="512" fill="${background}" />` : ""}
  ${centered(512, 512, 512 * coverage, mark(mono ? "#FFFFFF" : COLORS.cream))}
</svg>`;
}

/** La marque sans fond. Sa couleur suit le thème, clair ou sombre, du navigateur. */
function bareSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="DevNet">
  <style>.s{fill:${COLORS.ink}}@media (prefers-color-scheme:dark){.s{fill:${COLORS.cream}}}</style>
  <path class="s" fill-rule="evenodd" d="${MARK_DATA.body}" />
</svg>`;
}

/** Écran de démarrage iOS : fond plein, marque centrée, rien d'autre. */
function splashSvg(width, height) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${COLORS.bg}" />
  ${centered(width, height, Math.min(width, height) * 0.24, mark(COLORS.cream))}
</svg>`;
}

const ICON_SIZES = [48, 72, 96, 144, 192, 256, 384, 512];

/**
 * Tailles d'écran de démarrage — celles qu'iOS demande réellement dans une
 * `apple-touch-startup-image`, en pixels physiques. La requête média
 * correspondante est générée à côté, dans `lib/pwa.ts`.
 */
const SPLASHES = [
  [640, 1136],
  [750, 1334],
  [828, 1792],
  [1125, 2436],
  [1170, 2532],
  [1179, 2556],
  [1242, 2208],
  [1242, 2688],
  [1284, 2778],
  [1290, 2796],
  [1320, 2868],
  [1536, 2048],
  [1620, 2160],
  [1668, 2224],
  [2048, 2732],
  [1206, 2622],
  [1260, 2736],
  [1488, 2266],
  [1640, 2360],
  [1668, 2388],
  [1668, 2420],
  [2064, 2752],
];

/**
 * Rasterise un SVG puis l'écrit en PNG à la taille demandée.
 *
 * `flatten` pose le fond de l'écran de démarrage sous le dessin : un écran
 * iOS a besoin d'une image opaque, pas d'un PNG transparent (iOS composerait
 * du noir).
 */
async function render(svg, width, height, file, { flatten = false } = {}) {
  const source = Transformer.fromSvg(svg, flatten ? COLORS.bg : null);
  const png = await source.resize({ width, height, fit: ResizeFit.Fill }).png();
  await writeFile(file, png);
}

async function main() {
  await mkdir(ICONS_DIR, { recursive: true });
  await mkdir(SPLASH_DIR, { recursive: true });

  const icon = iconSvg();
  const maskable = iconSvg({ coverage: 0.52 });
  const mono = iconSvg({ background: null, mono: true, coverage: 0.7 });

  // La source SVG est servie : elle reste nette à toutes les tailles et
  // documente le dessin pour qui veut le reprendre.
  await writeFile(path.join(ICONS_DIR, "app-icon.svg"), icon);
  await writeFile(path.join(ICONS_DIR, "app-icon-maskable.svg"), maskable);
  await writeFile(path.join(ICONS_DIR, "app-icon-monochrome.svg"), mono);
  // `logo.svg` est la marque détourée pour les usages hors application
  // (partages, documents) ; le favicon reprend le même signe.
  await writeFile(path.join(PUBLIC_DIR, "logo.svg"), bareSvg());
  await writeFile(path.join(PUBLIC_DIR, "favicon.svg"), bareSvg());

  for (const size of ICON_SIZES) {
    await render(icon, size, size, path.join(ICONS_DIR, `icon-${size}.png`));
  }
  await render(maskable, 512, 512, path.join(ICONS_DIR, "maskable-512.png"));
  await render(mono, 512, 512, path.join(ICONS_DIR, "monochrome-512.png"));
  // iOS arrondit lui-même : l'icône est pleine, sans coins pré-peints.
  await render(icon, 180, 180, path.join(ICONS_DIR, "apple-touch-icon.png"));
  await render(icon, 1024, 1024, path.join(ICONS_DIR, "icon-1024.png"));

  for (const [width, height] of SPLASHES) {
    await render(
      splashSvg(width, height),
      width,
      height,
      path.join(SPLASH_DIR, `splash-${width}x${height}.png`),
      { flatten: true },
    );
  }

  console.log(
    `PWA : ${ICON_SIZES.length + 3} icônes, le favicon et ${SPLASHES.length} écrans de démarrage générés.`,
  );
}

void main();
