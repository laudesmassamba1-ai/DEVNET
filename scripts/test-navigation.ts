import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getBackFallback } from "../lib/navigation";
import {
  asIconName,
  Icon,
  ICON_NAMES,
  isIconName,
} from "../components/Icon";

const backRoutes: Array<[string, string | null]> = [
  ["/feed", null],
  ["/projects/abc123", "/projects"],
  ["/post/abc123", "/feed"],
  ["/u/awa/posts", "/u/awa"],
  ["/admin/settings", "/admin"],
  ["/settings", "/feed"],
  ["/offres", "/annonces"],
  ["/offres/abc123", "/offres"],
  ["/hackathons/abc123", "/hackathons"],
  ["/shift180", "/feed"],
  ["/shift180/examen/3", "/shift180"],
  ["/shift180/jour/12", "/shift180"],
];

for (const [pathname, expected] of backRoutes) {
  assert.equal(getBackFallback(pathname), expected, `fallback for ${pathname}`);
}

assert.equal(isIconName("package"), true);
assert.equal(isIconName("terminal"), true);
assert.equal(isIconName("compass"), true);
assert.equal(isIconName("custom-project"), false);
assert.equal(isIconName("🌍"), false);
assert.equal(asIconName("custom-project", "package"), "package");

for (const name of ICON_NAMES) {
  const markup = renderToStaticMarkup(createElement(Icon, { name }));
  /* Le trait de la maquette (24) quand elle dessine l'icône, Phosphor (256)
     sinon : dans les deux cas une vraie forme, jamais un cadre vide. */
  assert.match(markup, /viewBox="0 0 (24 24|256 256)"/, `renders ${name}`);
  assert.match(markup, /<(path|circle|rect|line|polyline|polygon|g)\b/, `${name} draws something`);
  assert.match(markup, /aria-hidden="true"/, `${name} is decorative to assistive tech`);
}

const outlineHeart = renderToStaticMarkup(createElement(Icon, { name: "like" }));
const filledHeart = renderToStaticMarkup(
  createElement(Icon, { name: "like", fill: "currentColor" }),
);
assert.match(outlineHeart, /aria-hidden="true"/);
/* La maquette dessine au trait ; une icône active se remplit. */
assert.match(outlineHeart, /fill="none"|stroke="currentColor"/, "la famille par défaut est au trait");
assert.match(filledHeart, /fill="currentColor"/, "l'état actif est plein");
assert.notEqual(outlineHeart, filledHeart, "l'état actif se distingue du repos");

console.log(`${backRoutes.length + 9 + ICON_NAMES.length * 2} vérifications de navigation et d'icônes réussies.`);
