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
  /* Grille Phosphor (256). Le sprite Équerre de repli est en 24 : exiger
     la grille de la famille prouve que chaque nom a sa vraie icône. */
  assert.match(markup, /viewBox="0 0 256 256"/, `renders ${name} on the Phosphor grid`);
  assert.match(markup, /aria-hidden="true"/, `${name} is decorative to assistive tech`);
}

const outlineHeart = renderToStaticMarkup(createElement(Icon, { name: "like" }));
const emphasizedHeart = renderToStaticMarkup(
  createElement(Icon, { name: "like", strokeWidth: 2 }),
);
const filledHeart = renderToStaticMarkup(
  createElement(Icon, { name: "like", fill: "currentColor" }),
);
assert.match(outlineHeart, /aria-hidden="true"/);
/* La charte rend la famille **pleine** par défaut au-dessus de 14 px :
   l'accent se lit donc dans la graisse, et une demande de remplissage
   reste une forme pleine. Les micro-glyphes, eux, gardent un trait pour
   ne pas devenir des blocs d'encre. */
assert.match(outlineHeart, /fill="currentColor"/, "la famille par défaut est pleine");
assert.notEqual(outlineHeart, emphasizedHeart, "emphasis changes the icon stroke");
assert.match(filledHeart, /fill="currentColor"/, "filled state stays in the solid family");
assert.notEqual(
  renderToStaticMarkup(createElement(Icon, { name: "like", size: 11 })),
  filledHeart,
  "micro-glyphes restent en trait, pas en bloc",
);

console.log(`${backRoutes.length + 9 + ICON_NAMES.length * 2} vérifications de navigation et d'icônes réussies.`);
