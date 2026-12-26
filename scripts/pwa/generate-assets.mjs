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

/** Le « dn » en okapi, sur sa grille de 96, partagé avec `components/Logo.tsx`. */
const MARK_DATA = JSON.parse(readFileSync(path.join(ROOT, "lib", "brand-mark.json"), "utf8"));
const COLORS = { bg: "#0D0E10", signal: MARK_DATA.colors.tile };

/** Le signe, ramené à une grille de 48. */
const mark = (scale, body, details) => `
  <g transform="translate(24 24) scale(${scale / 2}) translate(-46.25 -47.25)">
    ${body}
    ${details}
  </g>`;
const circle = `<circle cx="${MARK_DATA.eye.cx}" cy="${MARK_DATA.eye.cy}" r="${MARK_DATA.eye.r}" />`;
const MARK = mark(
  0.94,
  `<path fill="${MARK_DATA.colors.ink}" d="${MARK_DATA.body}" />`,
  `<g fill="${MARK_DATA.colors.cream}">${circle}<path d="${MARK_DATA.stripes}" /></g>`,
);

/**
 * Même signe en monochrome, pour les contextes qui teintent eux-mêmes
 * l'icône (badge Android, barre d'état) : l'œil et les rayures y sont des
 * trous, pour rester lisibles sans deuxième couleur.
 */
const MARK_MONO = mark(
  1.1,
  `<mask id="trous" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96"><rect width="96" height="96" fill="#fff" /><g fill="#000">${circle}<path d="${MARK_DATA.stripes}" /></g></mask>`,
  `<path fill="#FFFFFF" mask="url(#trous)" d="${MARK_DATA.body}" />`,
);

/** La tuile complète, coins arrondis : favicon, logo, écran de démarrage. */
const TILE = `<rect width="48" height="48" rx="12.5" fill="${COLORS.signal}" />${MARK}`;

/**
 * Un carré plein : le mark est centré, jamais collé au bord. `coverage` est
 * la part du côté occupée par le dessin — 1,02 pour une icône classique,
 * 0,7 pour une icône maskable, dont le bord peut être rogné.
 */
function iconSvg({ coverage = 1.02, background = COLORS.signal, mono = false } = {}) {
  const scale = (512 * coverage) / 48;
  const offset = (512 - 48 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  ${background ? `<rect width="512" height="512" fill="${background}" />` : ""}
  <g transform="translate(${offset.toFixed(3)} ${offset.toFixed(3)}) scale(${scale.toFixed(4)})">
    ${mono ? MARK_MONO : MARK}
  </g>
</svg>`;
}

/** Le favicon et le logo détouré : la tuile, coins arrondis. */
function tileSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" role="img" aria-label="DevNet">
  ${TILE}
</svg>`;
}

/** Écran de démarrage iOS : fond plein, mark centré, rien d'autre. */
function splashSvg(width, height) {
  const side = Math.round(Math.min(width, height) * 0.26);
  const scale = side / 48;
  const x = (width - side) / 2;
  const y = (height - side) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${COLORS.bg}" />
  <g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})">
    ${TILE}
  </g>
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
  const maskable = iconSvg({ coverage: 0.7 });
  const mono = iconSvg({ background: null, mono: true, coverage: 0.86 });

  // La source SVG est servie : elle reste nette à toutes les tailles et
  // documente le dessin pour qui veut le reprendre.
  await writeFile(path.join(ICONS_DIR, "app-icon.svg"), icon);
  await writeFile(path.join(ICONS_DIR, "app-icon-maskable.svg"), maskable);
  await writeFile(path.join(ICONS_DIR, "app-icon-monochrome.svg"), mono);
  // `logo.svg` est la marque détourée pour les usages hors application
  // (partages, documents) ; le favicon reprend la même tuile.
  await writeFile(path.join(PUBLIC_DIR, "logo.svg"), tileSvg());
  await writeFile(path.join(PUBLIC_DIR, "favicon.svg"), tileSvg());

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
