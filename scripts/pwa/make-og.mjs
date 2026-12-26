/**
 * La carte de partage de DevNet — `public/og/devnet.png`.
 *
 *   node scripts/pwa/make-og.mjs
 *
 * La carte est une page HTML peinte par Chromium (Playwright) : c'est le
 * seul moyen d'avoir la vraie typographie de la marque, un texte net et un
 * contrôle exact du cadrage en 1200×630. Elle suit la maquette — le noir,
 * l’orange, les étiquettes de couleur — et reprend le signe de
 * `components/Logo.tsx`.
 *
 * Les polices sont celles que Next.js a déjà téléchargées dans `.next`
 * (lancer `next dev` ou `next build` avant) ; si elles manquent, le
 * navigateur retombe proprement sur une sans neutre et la carte reste
 * lisible. Aucune requête réseau n'est faite : la carte se régénère hors
 * ligne.
 */
import { mkdir } from "node:fs/promises";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "public", "og", "devnet.png");

/** Les faces latines posées par `next/font`, relues dans les CSS générés. */
function faceRules() {
  const rules = [];
  for (const dir of [".next/dev/static", ".next/static"]) {
    const base = path.join(ROOT, dir);
    if (!existsSync(base)) continue;
    for (const file of readdirSync(base, { recursive: true })) {
      if (!String(file).endsWith(".css")) continue;
      const css = readFileSync(path.join(base, String(file)), "utf8");
      for (const [face] of css.matchAll(/@font-face\s*\{[^}]*\}/g)) {
        if (!/Archivo/.test(face) || !/U\+(\?\?|0000-00FF)/i.test(face)) continue;
        const url = face.match(/url\("?([^")]+)"?\)/)?.[1];
        const font = url && path.resolve(path.dirname(path.join(base, String(file))), url);
        if (!font || !existsSync(font)) continue;
        const data = readFileSync(font).toString("base64");
        rules.push(face.replace(/url\([^)]*\)/, `url(data:font/woff2;base64,${data})`));
      }
    }
    if (rules.length > 0) break;
  }
  return [...new Set(rules)].join("\n");
}

const MARK = readFileSync(path.join(ROOT, "public", "favicon.svg"), "utf8");

const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<style>
  ${faceRules()}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    position: relative; width: 1200px; height: 630px; overflow: hidden;
    padding: 60px 68px; background: #0D0E10; color: #F4F4F5;
    font-family: "Archivo", system-ui, sans-serif;
  }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand svg { width: 64px; height: 64px; }
  .brand b, h1, .tag { font-family: "Archivo", system-ui, sans-serif; font-weight: 800; font-stretch: 116%; letter-spacing: -.035em; }
  .brand b { font-size: 46px; }
  h1 { margin-top: 74px; font-size: 92px; line-height: .98; }
  p { margin-top: 30px; max-width: 640px; font-size: 27px; line-height: 1.45; color: #AAAFB7; }
  .tag { position: absolute; padding: 16px 28px; border-radius: 26px; font-size: 38px; }
</style>
</head>
<body>
  <div class="brand">${MARK}<b>devnet</b></div>
  <h1>Publie, apprends,<br />construis à plusieurs.</h1>
  <p>Le réseau des développeurs africains : publications, projets, salons et code qui s’exécute.</p>
  <span class="tag" style="background:#7DD3FC;color:#04222F;right:70px;top:70px;transform:rotate(5deg)">ça compile</span>
  <span class="tag" style="background:#FFC53D;color:#1F1400;right:360px;top:78px;transform:rotate(-4deg)">+40 XP</span>
  <span class="tag" style="background:#3DDC84;color:#04210F;right:64px;bottom:150px;transform:rotate(-5deg)">en direct</span>
  <span class="tag" style="background:#F9A8D4;color:#3B0A22;right:210px;bottom:60px;transform:rotate(4deg)">LGTM</span>
</body>
</html>`;

async function main() {
  await mkdir(path.dirname(OUT), { recursive: true });

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
      // La carte est noire : la marque y prend sa couleur claire.
      colorScheme: "dark",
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
