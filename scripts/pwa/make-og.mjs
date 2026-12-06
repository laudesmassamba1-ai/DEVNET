/**
 * La carte de partage de DevNet — `public/og/devnet.png`.
 *
 *   node scripts/pwa/make-og.mjs
 *
 * La carte est une page HTML peinte par Chromium (Playwright) : c'est le
 * seul moyen d'avoir la vraie typographie de la marque, un texte net et un
 * contrôle exact du cadrage en 1200×630. Elle suit la charte — papier,
 * encre, un seul rouge — et reprend le signe de `components/Logo.tsx`, pas
 * l'ancien mark « terminal ».
 *
 * Les polices sont cherchées sur le système ; si elles manquent, le
 * navigateur retombe proprement sur une sans neutre et la carte reste
 * lisible. Aucune requête réseau n'est faite : la carte se régénère hors
 * ligne.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "public", "og", "devnet.png");

const COLORS = { paper: "#EFEAE0", ink: "#0B0B0B", red: "#B3120F", rule: "#D8D0C2" };

/** Les polices de la charte, si elles sont installées localement. */
const FONTS = [
  { family: "Space Grotesk", weight: "700", file: "/home/laudes/.local/share/fonts/devnet/SpaceGrotesk.ttf" },
  { family: "Inter", weight: "400", file: "/usr/share/fonts/opentype/inter/Inter-Regular.otf" },
  { family: "JetBrains Mono", weight: "500", file: "/home/laudes/.fonts/JetBrainsMono/JetBrainsMono-Regular.ttf" },
];

function faceRules() {
  return FONTS.filter((font) => existsSync(font.file))
    .map(
      (font) => `@font-face{font-family:"${font.family}";font-weight:${font.weight};src:url("${pathToFileURL(font.file).href}");}`,
    )
    .join("\n");
}

/** Le signe en coordonnées 48×48, comme `components/Logo.tsx`. */
const MARK = `<svg width="72" height="72" viewBox="0 0 48 48" aria-hidden="true">
  <rect x="7.5" y="7.5" width="33" height="33" rx="8" fill="none" stroke="${COLORS.ink}" stroke-width="6" />
  <rect x="27.5" y="3.5" width="13" height="13" rx="3.5" fill="${COLORS.red}" />
</svg>`;

const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<style>
  ${faceRules()}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1200px; height: 630px; }
  body {
    position: relative;
    overflow: hidden;
    background: ${COLORS.paper};
    color: ${COLORS.ink};
    font-family: "Inter", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  /* Une composition par carte : un filet rouge porteur, deux filets de
     papier pour situer la grille — rien de décoratif de plus. */
  .edge { position: absolute; inset: 0 auto 0 0; width: 10px; background: ${COLORS.red}; }
  .rule-h { position: absolute; left: 76px; right: 76px; top: 498px; height: 1px; background: ${COLORS.rule}; }
  .rule-v { position: absolute; top: 0; bottom: 0; right: 412px; width: 1px; background: ${COLORS.rule}; }

  .frame { position: relative; height: 100%; padding: 58px 76px 52px; display: flex; flex-direction: column; }

  .brand { display: flex; align-items: center; gap: 18px; }
  .brand .word {
    font-family: "Space Grotesk", system-ui, sans-serif;
    font-weight: 700; font-size: 40px; letter-spacing: -0.045em; line-height: 1;
  }
  .brand .word i { color: ${COLORS.red}; font-style: normal; }

  .eyebrow {
    margin-top: 96px;
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 19px; font-weight: 500; letter-spacing: 0.14em;
    text-transform: uppercase; color: ${COLORS.red};
  }
  h1 {
    margin-top: 22px;
    max-width: 760px;
    font-family: "Space Grotesk", system-ui, sans-serif;
    font-weight: 700; font-size: 74px; line-height: 1.02; letter-spacing: -0.045em;
  }
  .lede {
    margin-top: 26px; max-width: 720px;
    font-size: 24px; line-height: 1.5; color: #4A4238;
  }
  .foot {
    margin-top: auto; padding-top: 26px;
    display: flex; align-items: baseline; justify-content: space-between;
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 18px; color: #4A4238;
  }
  .foot .status { display: flex; align-items: center; gap: 10px; color: ${COLORS.ink}; }
  .foot .dot { width: 10px; height: 10px; background: ${COLORS.red}; }
  .foot .nav { letter-spacing: 0.12em; text-transform: uppercase; font-size: 15px; }
</style>
</head>
<body>
  <div class="edge"></div>
  <div class="rule-v"></div>
  <div class="rule-h"></div>
  <div class="frame">
    <div class="brand">
      ${MARK}
      <div class="word">DevNet<i>.</i></div>
    </div>

    <p class="eyebrow">Le réseau des développeurs africains</p>
    <h1>Publier, apprendre,<br />construire ensemble.</h1>
    <p class="lede">
      Publications, projets, communautés et exécution de code :
      un seul endroit pour montrer ce qu’on sait faire.
    </p>

    <div class="foot">
      <span class="status"><span class="dot"></span>devnet — prêt à compiler</span>
      <span class="nav">Fil · Projets · Communautés</span>
    </div>
  </div>
</body>
</html>`;

async function main() {
  await mkdir(path.dirname(OUT), { recursive: true });

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });
    await page.setContent(html, { waitUntil: "load" });
    // Les polices locales doivent être prêtes avant la capture : sans cette
    // attente, Chromium peut peindre la carte avec la police de secours.
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: OUT, type: "png" });
  } finally {
    await browser.close();
  }

  console.log(`OG : ${path.relative(ROOT, OUT)} régénéré (1200×630).`);
}

void main();
