#!/usr/bin/env node
import { readdirSync, readFileSync, statSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOTS = ['app', 'components', 'lib'];
const EXT = new Set(['.tsx', '.ts', '.css']);
const SKIP = /(node_modules|\.next|tokens\.css|da-check)/;
const RATCHET = 'docs/design/ratchet.json';

const RULES = {
  'couleur-en-dur': /#[0-9a-fA-F]{3,8}\b/g,
  'rayon-interdit': /\brounded-(xl|2xl|3xl|full)\b/g,
  'ombre': /\bshadow-(sm|md|lg|xl|2xl)\b|box-shadow\s*:/g,
  'texte-sous-12': /\btext-\[(9|10|11)px\]/g,
  'emoji': /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}]/gu,
  'focus-supprime': /\boutline-none\b/g,
  'mot-ia': /\b(Découvrez|Plongez|Libérez|Révolutionn\w+|Boostez|N['’]hésitez pas|Oups|seamless|sans effort)\b/gi,
  'degrade': /(linear|radial|conic)-gradient\(/g,
  'animation-autonome': /\binfinite\b|animate-(spin|pulse|bounce|ping)\b/g,
  'clignotement': /@keyframes\s+(blink|pulse)\b/g,
};

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (SKIP.test(p)) continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (EXT.has(extname(p))) out.push(p);
  }
  return out;
}

const counts = Object.fromEntries(Object.keys(RULES).map((k) => [k, 0]));
for (const file of ROOTS.flatMap((r) => walk(r))) {
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    for (const [name, re] of Object.entries(RULES)) {
      if (name === 'focus-supprime' && line.includes('focus-visible')) continue;
      // Charte Laudes (bloc 1 du correctif) : les pastilles de statut sont
      // des cercles pleins (`rounded-full size-5`) et les points d'état des
      // petits cercles — c'est le seul usage admis de `rounded-full` ; les
      // avatars restent des carrés (rayon 3-8). L'exception vise ces
      // indicateurs, pas les pilules ni les médaillons.
      if (name === 'rayon-interdit' && /rounded-full/.test(line) &&
          (/size-(1|1\.5|2|2\.5|3|4|5)\b/.test(line) || /aria-hidden/.test(line)) &&
          !/(px-|min-w|w-\d)/.test(line)) {
        continue;
      }
      counts[name] += (line.match(re) || []).length;
    }
  }
}

if (process.argv.includes('--init')) {
  const previous = existsSync(RATCHET)
    ? JSON.parse(readFileSync(RATCHET, 'utf8'))
    : {};
  const next = Object.fromEntries(
    Object.keys(RULES).map((key) => [
      key,
      key in previous ? Math.min(previous[key], counts[key]) : counts[key],
    ]),
  );
  mkdirSync('docs/design', { recursive: true });
  writeFileSync(RATCHET, JSON.stringify(next, null, 2));
  console.log('Cliquet initialisé (resserré) :', next);
  process.exit(0);
}

const base = existsSync(RATCHET) ? JSON.parse(readFileSync(RATCHET, 'utf8')) : null;
console.log('Compteurs :', counts);
if (!base) { console.log('Aucun cliquet : lance --init.'); process.exit(1); }
const bad = Object.keys(counts).filter((k) => counts[k] > (base[k] ?? 0));
if (bad.length) { console.error('RÉGRESSION :', bad.map((k) => `${k} ${base[k]} → ${counts[k]}`).join(', ')); process.exit(1); }
console.log('OK : aucun compteur n’a augmenté.');
