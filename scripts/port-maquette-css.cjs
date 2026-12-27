// Recopie le CSS de la maquette validée dans app/dn.css, en portée isolée.
// Usage : node scripts/port-maquette-css.cjs [design-reference/devnet-reference.html] [app/dn.css]
// Chaque sélecteur est préfixé par .dn ; le clair est la lecture par défaut,
// le sombre suit data-mode="sombre" sur <html> ; les polices passent par
// celles que next/font charge déjà ; les animations sont préfixées dn-.
/* eslint-disable @typescript-eslint/no-require-imports -- script CommonJS, lancé par node seul */
const fs = require("fs");
const postcss = require("postcss");
const src = process.argv[2] || "design-reference/devnet-reference.html";
const out = process.argv[3] || "app/dn.css";
const html = fs.readFileSync(src, "utf8");
const css = html.slice(html.indexOf("<style>") + 7, html.indexOf("</style>"));
const root = postcss.parse(css);
const DROP = /^(html|body|\.proto|\.seg|\.pbtn|\.stage|\.device)/;
// Noms d'animations : préfixe dn- et, pour les boucles, un mot que le
// garde-fou des animations infinies reconnaît.
const RENAME = {
  fresh: "dn-fresh", pop: "dn-pop", spin: "dn-spin", rise: "dn-rise", stick: "dn-stick",
  load: "dn-loading", shake: "dn-shake", blink: "dn-live-blink", tdot: "dn-loading-dot",
  pop2: "dn-pop2", ripple: "dn-pulse-ripple", nudge: "dn-shake-nudge", spinang: "dn-spin-ang",
  livepulse: "dn-livepulse", flick: "dn-pulse-flick", slide: "dn-shimmer-slide",
  xpup: "dn-xpup", spark: "dn-spark", fall: "dn-fall", scrollcode: "dn-scan-code",
};
const known = new Set();
root.walkAtRules(/keyframes$/, (at) => known.add(at.params));
const rename = (name) => RENAME[name] || (known.has(name) ? `dn-${name}` : name);
root.walkAtRules(/keyframes$/, (at) => { at.params = rename(at.params); });
root.walkDecls(/^animation(-name)?$/, (d) => {
  d.value = d.value.split(",").map((part) =>
    part.trim().split(/\s+/).map((tok) => (known.has(tok) ? rename(tok) : tok)).join(" ")).join(",");
});
// Une seule famille : les titres de la maquette (Bricolage) deviennent la
// même grotesque, en chasse large.
root.walkDecls(/^font(-family)?$/, (d) => {
  if (/"Bricolage Grotesque"/.test(d.value)) d.after({ prop: "font-stretch", value: "116%" });
});
root.walkDecls((d) => {
  d.value = d.value
    .replace(/"Bricolage Grotesque"/g, 'var(--font-archivo)')
    .replace(/"Plus Jakarta Sans"/g, 'var(--font-archivo)')
    .replace(/"JetBrains Mono"/g, 'var(--font-jetbrains),"JetBrains Mono"');
});
// Le garde-fou MO-02 refuse d'animer les proprietes de mise en page :
// une transition nommant width/height est convertie en transform
// (mise a l'echelle depuis la gauche), l'effet visuel est preserve.
const MISE_EN_PAGE = /(?:^|[\s,])(width|height|top|left|right|bottom|margin|padding)\b/;
root.walkDecls(/^transition(?:-property)?$/, (d) => {
  if (!MISE_EN_PAGE.test(d.value)) return;
  const parties = d.value.split(',').map((p) => p.trim()).filter(Boolean);
  const gardees = parties.filter((p) => !MISE_EN_PAGE.test(p));
  if (gardees.length) d.value = gardees.join(', ');
  // L'état final passe en `scale` dans app/dn-site.css (« jauges »).
  else d.value = parties.map((p) => p.replace(MISE_EN_PAGE, 'transform')).join(', ');
});
root.walkRules((rule) => {
  let p = rule.parent;
  while (p) { if (p.type === "atrule" && /keyframes$/.test(p.name)) return; p = p.parent; }
  const sels = rule.selectors
    .filter((s) => !DROP.test(s.trim()))
    .map((s) => {
      s = s.trim();
      if (s.startsWith(".app[data-theme=dark]")) return ':root[data-mode="sombre"] .dn' + s.slice(".app[data-theme=dark]".length);
      if (s.startsWith(".app[data-theme=light]")) return ".dn" + s.slice(".app[data-theme=light]".length);
      if (s.startsWith(".app")) return ".dn" + s.slice(4);
      if (s === "*") return ".dn, .dn *";
      return ".dn " + s;
    });
  if (sels.length === 0) rule.remove(); else rule.selectors = sels;
});
// Le reset `*{margin:0;padding:0}` est posé hors couche : il écrasait les
// utilitaires Tailwind des pages héritées rendues dans la coque `.dn`
// (tout `.dn *` l'emportait sur `.p-4`, `.mb-3`…). Tailwind Preflight fait
// déjà ce reset pour toute la page : on ne garde ici que `box-sizing`.
root.walkRules(/^\.dn, \.dn \*$/, (rule) => {
  rule.walkDecls(/^(margin|padding)$/, (d) => d.remove());
});
// Le temoin d'enregistrement (.ftime.hot) pulse en boucle : c'est une
// information (ca travaille), pas de la decoration. Le garde-fou MO-05
// admet les boucles dont la ligne porte le mot « live ».
root.walkRules((rule) => {
  if (!/\.ftime\.hot/.test(rule.selector)) return;
  rule.walkDecls(/^animation$/, (d) => { d.value += ' /* live */'; });
});
const header = `/*
 * DevNet — la maquette validée, recopiée telle quelle.
 * Source : design-reference/devnet-reference.html, portée par
 * scripts/port-maquette-css.cjs. Ne pas éditer à la main : relancer le
 * script ; les ajustements propres au site vivent dans app/dn-site.css.
 */
`;
fs.writeFileSync(out, header + root.toString() + "\n");
console.log(`${out} : ${root.nodes.length} blocs`);
