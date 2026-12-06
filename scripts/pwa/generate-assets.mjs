/**
 * Icônes, favicon et écrans de démarrage du PWA DevNet.
 *
 * Une seule source de vérité : le cadre graphite et le nœud rouge de
 * `components/Logo.tsx`, redessinés en SVG autonome aux mêmes coordonnées.
 * La palette suit `docs/CHARTE-DESIGN.md` : papier ivoire, encre graphite,
 * accent rouge. Les tailles iOS, Android et navigateur sortent de ce mark.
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
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Transformer, ResizeFit } from "@napi-rs/image";

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const ICONS_DIR = path.join(PUBLIC_DIR, "icons");
const SPLASH_DIR = path.join(PUBLIC_DIR, "splash");

/** Les trois matières de la charte, lues dans `app/tokens.css`. */
const COLORS = {
  bg: "#EFEAE0",
  ink: "#0B0B0B",
  signal: "#B3120F",
};

/**
 * Le signe, en coordonnées 48×48 — celles de `components/Logo.tsx`.
 * Cadre de 33 unités, trait de 6, angle de 8 ; pastille de 13 en coin.
 */
const MARK = `
  <rect x="7.5" y="7.5" width="33" height="33" rx="8"
    fill="none" stroke="${COLORS.ink}" stroke-width="6" />
  <rect x="27.5" y="3.5" width="13" height="13" rx="3.5"
    fill="${COLORS.signal}" />
`;

/**
 * Même signe en monochrome : un seul aplat clair, pour les contextes qui
 * teintent eux-mêmes l'icône (badge Android, barre d'état).
 */
const MARK_MONO = `
  <rect x="7.5" y="7.5" width="33" height="33" rx="8"
    fill="none" stroke="#FFFFFF" stroke-width="6" />
  <rect x="27.5" y="3.5" width="13" height="13" rx="3.5"
    fill="#FFFFFF" />
`;

/**
 * Un carré plein : le mark est centré, jamais collé au bord. `coverage` est
 * la part du côté occupée par le dessin — 0,82 pour une icône classique,
 * 0,56 pour une icône maskable, dont le bord peut être rogné.
 */
function iconSvg({ coverage = 0.82, background = COLORS.paper, mono = false } = {}) {
  const scale = (512 * coverage) / 48;
  const offset = (512 - 48 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  ${background ? `<rect width="512" height="512" fill="${background}" />` : ""}
  <g transform="translate(${offset.toFixed(3)} ${offset.toFixed(3)}) scale(${scale.toFixed(4)})">
    ${mono ? MARK_MONO : MARK}
  </g>
</svg>`;
}

/** Le favicon : le même signe, dans un carré de papier aux angles doux. */
function faviconSvg() {
  const scale = 1.1;
  const offset = (64 - 48 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="DevNet">
  <rect width="64" height="64" rx="12" fill="${COLORS.paper}" />
  <g transform="translate(${offset} ${offset}) scale(${scale})">
    ${MARK}
  </g>
</svg>`;
}

/** Écran de démarrage iOS : fond plein, mark centré, rien d'autre. */
function splashSvg(width, height) {
  const side = Math.round(Math.min(width, height) * 0.26);
  const scale = side / 48;
  const x = (width - side) / 2;
  const y = (height - side) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${COLORS.paper}" />
  <g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})">
    ${MARK}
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
  const source = Transformer.fromSvg(svg, flatten ? COLORS.paper : null);
  const png = await source.resize({ width, height, fit: ResizeFit.Fill }).png();
  await writeFile(file, png);
}

async function main() {
  await mkdir(ICONS_DIR, { recursive: true });
  await mkdir(SPLASH_DIR, { recursive: true });

  const icon = iconSvg();
  const maskable = iconSvg({ coverage: 0.56 });
  const mono = iconSvg({ background: null, mono: true, coverage: 0.86 });

  // La source SVG est servie : elle reste nette à toutes les tailles et
  // documente le dessin pour qui veut le reprendre.
  await writeFile(path.join(ICONS_DIR, "app-icon.svg"), icon);
  await writeFile(path.join(ICONS_DIR, "app-icon-maskable.svg"), maskable);
  await writeFile(path.join(ICONS_DIR, "app-icon-monochrome.svg"), mono);
  // `logo.svg` est la marque détourée pour les usages hors application
  // (partages, documents) ; le favicon reprend le carré de papier.
  await writeFile(path.join(PUBLIC_DIR, "logo.svg"), icon);
  await writeFile(path.join(PUBLIC_DIR, "favicon.svg"), faviconSvg());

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
