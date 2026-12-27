# 1 | Le web et le fonctionnement d'un site
@exercice html
Construis ta première page : un titre `h1` qui contient ton prénom, un paragraphe `p`, un bouton « Dire bonjour » qui écrit `Bonjour le web` dans la console quand on clique, et une liste de **trois** réponses de serveur avec leur code : `200`, `404` et `500`, chacune dans un `li` avec son sens en quelques mots.
@depart
<h1>Bonjour</h1>
<p>Modifie ce texte.</p>
<button>Clique</button>

<script>
  console.log("La page est prête");
</script>
@solution
<h1>Bonjour, je suis Awa</h1>
<p>Voici ma première page. Le navigateur l'a demandée, un serveur l'a envoyée.</p>
<button onclick="console.log('Bonjour le web')">Dire bonjour</button>
<ul>
  <li>200 : tout va bien</li>
  <li>404 : cette page n'existe pas</li>
  <li>500 : le serveur a eu une panne</li>
</ul>
@tests
test("Un titre à toi", () => { const t = $("h1")?.textContent.trim() ?? ""; ok(t.length > 3 && t !== "Bonjour", "change le titre h1"); });
test("Un paragraphe écrit par toi", () => ok($("p") && $("p").textContent.trim() !== "Modifie ce texte.", "change le paragraphe"));
test("Le bouton parle dans la console", async () => { await clic(bouton("Dire bonjour")); ok(dit().includes("Bonjour le web"), "rien de tel dans la console"); });
test("Les trois codes sont expliqués", () => { const l = $$("li").map((x) => x.textContent); for (const c of ["200", "404", "500"]) { const x = l.find((t) => t.includes(c)); ok(x && x.replace(/[^a-zà-ÿ]/gi, "").length > 5, `explique ${c} dans un li`); } });

# 2 | Structure HTML et balises
@exercice html
Écris une page **complète**, de `<!DOCTYPE html>` à `</html>` : la langue `fr`, un `head` avec l'encodage `utf-8`, la balise `viewport` et un `title`, puis un `body` avec un `h1` et un `p`. Ajoute un commentaire HTML. Le code de départ a des balises croisées : corrige-les.
@depart
<html>
<body>
  <h1>Ma <em>page</h1></em>
  <p>Un paragraphe <strong>important</p></strong>
</body>
@solution
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Ma page</title>
</head>
<body>
  <!-- Le contenu visible commence ici -->
  <h1>Ma <em>page</em></h1>
  <p>Un paragraphe <strong>important</strong></p>
</body>
</html>
@tests
const s = source.replace(/<!--[\s\S]*?-->/g, "");
test("La page commence par le DOCTYPE", () => ok(/^\s*<!doctype html>/i.test(source), "première ligne : <!DOCTYPE html>"));
test("La langue est déclarée", () => ok(/<html[^>]*\blang=["']?fr/i.test(s), 'ajoute lang="fr" sur html'));
test("Le head est complet", () => { const h = s.match(/<head>([\s\S]*?)<\/head>/i)?.[1] ?? ""; ok(/charset=["']?utf-8/i.test(h), "encodage absent"); ok(/name=["']?viewport/i.test(h), "viewport absent"); ok(/<title>\s*\S[\s\S]*?<\/title>/i.test(h), "title absent ou vide"); });
test("Chaque balise se ferme dans le bon ordre", () => { const pile = []; for (const [, fin, nom] of s.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*>/gi)) { const n = nom.toLowerCase(); if (["meta", "br", "img", "link", "input", "hr"].includes(n)) continue; if (!fin) pile.push(n); else { const o = pile.pop(); ok(o === n, `</${n}> ferme <${o ?? "rien"}>`); } } egal(pile, [], "balises jamais fermées"); });
test("Un commentaire est présent", () => ok(/<!--\s*\S[\s\S]*?-->/.test(source), "écris <!-- … -->"));

# 3 | Titres, paragraphes, listes
@exercice html
Écris une vraie recette : un `h1`, deux `h2` (« Ingrédients » et « Préparation »), un `h3` quelque part, une liste **à puces** des ingrédients dont un élément contient une liste imbriquée, et une liste **numérotée** d'au moins 3 étapes. Mets un mot important en `strong`. Ne saute aucun niveau de titre.
@depart
<h1>Ma recette</h1>
<h4>Ingrédients</h4>
<p>- du riz<br>- de l'eau</p>
@solution
<h1>Riz au poisson</h1>
<p>Pour quatre personnes, en 40 minutes.</p>
<h2>Ingrédients</h2>
<ul>
  <li>400 g de riz</li>
  <li>Pour la sauce
    <ul>
      <li>2 tomates</li>
      <li>1 oignon</li>
    </ul>
  </li>
</ul>
<h2>Préparation</h2>
<ol>
  <li>Rince le riz.</li>
  <li>Fais revenir l'oignon <strong>à feu doux</strong>.</li>
  <li>Ajoute le poisson et couvre.</li>
</ol>
<h3>Astuce</h3>
<p>Garde un peu d'eau de cuisson pour la sauce.</p>
@tests
test("Un seul h1, et les deux parties", () => { egal($$("h1").length, 1, "nombre de h1"); const t = $$("h2").map((x) => x.textContent.trim()); ok(t.some((x) => /ingrédients/i.test(x)) && t.some((x) => /préparation/i.test(x)), `h2 trouvés : ${t.join(", ") || "aucun"}`); });
test("Aucun niveau sauté", () => { let n = 0; for (const h of $$("h1,h2,h3,h4,h5,h6")) { const k = Number(h.tagName[1]); ok(k <= n + 1, `${h.tagName} après h${n}`); n = k; } ok($("h3"), "ajoute un h3"); });
test("Une liste dans une liste", () => ok($("ul li ul li"), "place un ul dans un li"));
test("Trois étapes numérotées", () => ok($$("ol > li").length >= 3, `${$$("ol > li").length} étape(s)`));
test("Un mot important", () => ok($("strong")?.textContent.trim(), "ajoute strong"));

# 4 | Liens, images, attributs
@exercice html
Crée : un lien externe qui s'ouvre dans un nouvel onglet, avec `rel="noopener"` ; un lien interne vers une section `id="contact"` ; un lien `mailto:` dans cette section ; et une image avec un `alt` utile, `width`, `height` et `loading="lazy"` (utilise l'adresse `https://picsum.photos/300/200`).
@depart
<a href="exemple.org">Un site</a>
<img src="https://picsum.photos/300/200">
@solution
<nav>
  <a href="https://developer.mozilla.org/fr/" target="_blank" rel="noopener">Guide MDN</a>
  <a href="#contact">Me contacter</a>
</nav>
<img src="https://picsum.photos/300/200" alt="Un paysage au lever du soleil" width="300" height="200" loading="lazy">
<section id="contact">
  <h2>Contact</h2>
  <a href="mailto:awa@exemple.cg">Écris-moi</a>
</section>
@tests
test("Le lien externe est complet et sûr", () => { const a = $$("a").find((x) => /^https?:\/\//.test(x.getAttribute("href") ?? "")); ok(a, "l’adresse doit commencer par https://"); egal(a.target, "_blank"); ok(a.rel.includes("noopener"), "rel manque"); });
test("Le lien interne trouve sa section", () => { ok($('a[href="#contact"]'), 'lien href="#contact"'); ok($("#contact"), 'id="contact" manque'); });
test("Un lien e-mail dans la section", () => ok(/@/.test($('#contact a[href^="mailto:"]')?.href ?? ""), "mailto: absent"));
test("L’image se décrit", () => { const alt = $("img")?.alt ?? ""; ok(alt.length > 5 && !/^image/i.test(alt), "écris ce que montre l’image"); });
test("L’image garde sa place et attend son tour", () => egal(["width", "height", "loading"].map((n) => Boolean($("img").getAttribute(n))), [true, true, true]));
test("Chaque lien dit où il mène", () => ok($$("a").every((a) => a.textContent.trim().length > 3 && !/^(ici|clique ici|lien)$/i.test(a.textContent.trim())), "texte de lien trop vague"));

# 5 | Tableaux et formulaires
@exercice html
Fais un tableau avec un `caption`, un `thead` de 3 colonnes (`th scope="col"`) et au moins 2 lignes. Puis un formulaire : nom (`required`), e-mail (`type="email"`, `required`), pays (`select` d'au moins 3 choix) et un bouton d'envoi. Chaque champ a un `name` et un `label` relié par `for`.
@depart
<table>
  <tr><td>Nom</td><td>Âge</td></tr>
</table>
<form>
  <input placeholder="Nom">
  <input placeholder="E-mail">
</form>
@solution
<table>
  <caption>Mes horaires</caption>
  <thead>
    <tr><th scope="col">Jour</th><th scope="col">Début</th><th scope="col">Fin</th></tr>
  </thead>
  <tbody>
    <tr><td>Lundi</td><td>9 h</td><td>12 h</td></tr>
    <tr><td>Mardi</td><td>14 h</td><td>18 h</td></tr>
  </tbody>
</table>
<form>
  <label for="nom">Nom</label>
  <input id="nom" name="nom" required>
  <label for="email">E-mail</label>
  <input id="email" name="email" type="email" required>
  <label for="pays">Pays</label>
  <select id="pays" name="pays">
    <option>Congo</option>
    <option>Cameroun</option>
    <option>Gabon</option>
  </select>
  <button>Envoyer</button>
</form>
@tests
test("Le tableau a un titre et des en-têtes", () => { ok($("table caption")?.textContent.trim(), "caption absent"); egal($$('thead th[scope="col"]').length, 3); });
test("Deux lignes de trois cases", () => { const l = $$("tbody tr"); ok(l.length >= 2, `${l.length} ligne(s)`); ok(l.every((r) => r.cells.length === 3), "chaque ligne a 3 cases"); });
test("Les champs et leurs noms", () => { const c = $$("form input, form select"); egal(c.length, 3, "nombre de champs"); ok(c.every((x) => x.name), "un champ n’a pas de name"); ok($$("select option").length >= 3, "3 pays au moins"); });
test("Chaque champ a son étiquette", () => ok($$("form input, form select").every((c) => c.id && $(`label[for="${c.id}"]`)?.textContent.trim()), "label for ↔ id"));
test("Le navigateur refuse un e-mail faux", async () => { const f = $("form"); const e = $('input[type="email"]'); ok(e, 'type="email" absent'); ok(!f.checkValidity(), "un formulaire vide passe"); await ecris($$("form input").find((x) => x !== e), "Awa"); await ecris(e, "awa"); ok(!f.checkValidity(), "« awa » passe"); await ecris(e, "awa@exemple.cg"); ok(f.checkValidity(), "un bon e-mail est refusé"); });
test("Un bouton d’envoi", () => ok($("form button:not([type=button]), form input[type=submit]"), "bouton absent"));

# 6 | HTML sémantique
@exercice html
Cette page n'a que des `div`. Remplace-les par les balises qui ont un **sens** : `header` avec un `nav`, un seul `main`, deux `section` titrées par un `h2`, un `article` dans l'une d'elles, une date dans `time` avec `datetime`, un `aside` et un `footer`. Garde les textes.
@depart
<div class="haut">
  <div class="menu"><a href="#actus">Actus</a> <a href="#equipe">Équipe</a></div>
</div>
<div class="contenu">
  <div id="actus">
    <div class="titre">Actus</div>
    <div class="billet">Atelier samedi, le 2 janvier 2027.</div>
  </div>
  <div id="equipe">
    <div class="titre">Équipe</div>
    <div>Awa et Brice.</div>
  </div>
</div>
<div class="cote">Prochain rendez-vous : bientôt.</div>
<div class="bas">DevNet, 2026</div>
@solution
<header>
  <nav><a href="#actus">Actus</a> <a href="#equipe">Équipe</a></nav>
</header>
<main>
  <section id="actus">
    <h2>Actus</h2>
    <article>
      <p>Atelier samedi, le <time datetime="2027-01-02">2 janvier 2027</time>.</p>
    </article>
  </section>
  <section id="equipe">
    <h2>Équipe</h2>
    <p>Awa et Brice.</p>
  </section>
</main>
<aside>Prochain rendez-vous : bientôt.</aside>
<footer>DevNet, 2026</footer>
@tests
test("Un en-tête avec la navigation", () => ok($$("header nav a").length >= 2, "nav dans header"));
test("Un seul main, avec deux sections", () => { egal($$("main").length, 1); ok($$("main section").length >= 2, "deux section dans main"); });
test("Chaque section a son titre", () => ok($$("section").length && $$("section").every((s) => s.querySelector("h2")?.textContent.trim()), "h2 manquant"));
test("Un article et une date lisible par une machine", () => { ok($("section article"), "article absent"); egal($("time")?.getAttribute("datetime"), "2027-01-02"); });
test("aside et footer", () => ok($("aside") && $("footer"), "il en manque un"));
test("Aucun texte perdu, les ancres marchent", () => { const t = document.body.textContent; ok(["Atelier samedi", "Awa et Brice", "Prochain rendez-vous", "DevNet, 2026"].every((x) => t.includes(x)), "un texte a disparu"); ok($("#actus") && $("#equipe"), "un id a disparu"); });

# 7 | Mini-projet : page de profil
@exercice html
Assemble ta page de profil : `header` avec ton nom en `h1` et une navigation vers `#bio`, `#competences` et `#contact` ; une photo décrite ; une section par lien, titrée ; au moins 4 compétences en liste ; et un formulaire de contact (nom, e-mail, message) complet, avec étiquettes et bouton.
@depart
<h1>Mon profil</h1>
@solution
<header>
  <h1>Awa Mbemba</h1>
  <nav>
    <a href="#bio">Bio</a>
    <a href="#competences">Compétences</a>
    <a href="#contact">Contact</a>
  </nav>
</header>
<main>
  <section id="bio">
    <h2>Bio</h2>
    <img src="https://picsum.photos/160" alt="Portrait d'Awa, souriante" width="160" height="160">
    <p>J'apprends le développement web à Brazzaville.</p>
  </section>
  <section id="competences">
    <h2>Compétences</h2>
    <ul><li>HTML</li><li>CSS</li><li>Git</li><li>Dessin</li></ul>
  </section>
  <section id="contact">
    <h2>Contact</h2>
    <form>
      <label for="nom">Nom</label>
      <input id="nom" name="nom" required>
      <label for="email">E-mail</label>
      <input id="email" name="email" type="email" required>
      <label for="message">Message</label>
      <textarea id="message" name="message" required></textarea>
      <button>Envoyer</button>
    </form>
  </section>
</main>
@tests
test("Trois liens qui mènent quelque part", () => { const l = $$('header nav a[href^="#"]').map((a) => a.getAttribute("href")); egal(["#bio", "#competences", "#contact"].filter((x) => !l.includes(x)), [], "liens manquants"); ok(l.every((x) => $(x)), "un lien ne trouve pas sa section"); });
test("Un seul h1, une section titrée par sujet", () => { egal($$("h1").length, 1); ok(["bio", "competences", "contact"].every((i) => $(`#${i} h2`)), "h2 manquant"); });
test("Une photo décrite", () => ok($("img")?.alt.trim().length > 5, "alt manquant"));
test("Quatre compétences", () => ok($$("#competences li").length >= 4, `${$$("#competences li").length} compétence(s)`));
test("Un formulaire complet", () => { const c = $$("#contact input, #contact textarea"); ok(c.length >= 3 && $("#contact textarea"), "nom, e-mail et message"); ok(c.every((x) => x.name && x.required && (x.labels?.length ?? 0) > 0), "name, required ou label manquant"); ok($('#contact input[type="email"]') && $("#contact button"), "type email ou bouton manquant"); });

# 8 | CSS : bases et sélecteurs
@exercice html
Sans toucher au HTML, écris le CSS : tous les `p` en `rgb(68, 68, 68)` ; `.alerte` en `rgb(180, 30, 30)` et en gras ; `#titre` en majuscules ; les `li` **de** `.menu` sans puce ; les liens changent de couleur au survol. Pas de `!important`.
@depart
<style>
  /* ton CSS ici */
</style>
<h1 id="titre">Bienvenue</h1>
<p>Un texte normal.</p>
<p class="alerte">Attention, places limitées.</p>
<ul class="menu"><li><a href="#">Accueil</a></li><li><a href="#">Cours</a></li></ul>
<ul class="autre"><li>Un point</li></ul>
@solution
<style>
  p { color: rgb(68, 68, 68); }
  .alerte { color: rgb(180, 30, 30); font-weight: bold; }
  #titre { text-transform: uppercase; }
  .menu li { list-style: none; }
  a:hover { color: rgb(180, 30, 30); }
</style>
<h1 id="titre">Bienvenue</h1>
<p>Un texte normal.</p>
<p class="alerte">Attention, places limitées.</p>
<ul class="menu"><li><a href="#">Accueil</a></li><li><a href="#">Cours</a></li></ul>
<ul class="autre"><li>Un point</li></ul>
@tests
test("Les paragraphes", () => egal(style("p:not(.alerte)", "color"), "rgb(68, 68, 68)"));
test("La classe gagne sur la balise", () => egal([style(".alerte", "color"), Number(style(".alerte", "font-weight")) >= 700], ["rgb(180, 30, 30)", true]));
test("Le titre en majuscules, par le CSS", () => { egal(style("#titre", "text-transform"), "uppercase"); egal($("#titre").textContent, "Bienvenue"); });
test("Seul le menu perd ses puces", () => egal([style(".menu li", "list-style-type"), style(".autre li", "list-style-type")], ["none", "disc"]));
test("Les liens réagissent au survol", () => ok(/a:hover\s*\{[^}]*color/.test(regles()), "écris a:hover { color: … }"));
test("Aucun !important", () => ok(!/!\s*important/.test(source), "il y en a un"));

# 9 | Couleurs, polices, unités
@exercice html
Écris le CSS : une base de `18px` sur `html` ; un `h1` de `2rem` ; un `p` de `1rem` avec un interligne de `1.6` et une largeur maximale de `60ch` ; une pile de **trois** polices au moins sur `body`, finie par un générique ; et une couleur de texte en `hsl()` ou `oklch()` **suffisamment contrastée** (4,5 au moins) sur le fond de `body` que tu choisis.
@depart
<style>
  h1 { font-size: 36px; }
  body { color: #aaa; background: #fff; }
</style>
<h1>Un titre</h1>
<p>Un paragraphe assez long pour voir si la ligne est agréable à lire sur un grand écran comme sur un petit téléphone.</p>
@solution
<style>
  html { font-size: 18px; }
  body { font-family: "Source Sans 3", "Segoe UI", Arial, sans-serif; color: hsl(30 15% 15%); background: rgb(250, 246, 238); }
  h1 { font-size: 2rem; }
  p { font-size: 1rem; line-height: 1.6; max-width: 60ch; }
</style>
<h1>Un titre</h1>
<p>Un paragraphe assez long pour voir si la ligne est agréable à lire sur un grand écran comme sur un petit téléphone.</p>
@tests
test("Les tailles partent de la base", () => egal([style("html", "font-size"), style("h1", "font-size"), style("p", "font-size")], ["18px", "36px", "18px"]));
test("Elles sont écrites en rem", () => ok(/h1\s*\{[^}]*font-size:\s*2rem/.test(regles()), "utilise rem pour le h1"));
test("Un texte qui respire", () => { egal(Math.round(parseFloat(style("p", "line-height")) * 10) / 10, 28.8); ok(/max-width:\s*60ch/.test(regles()), "max-width: 60ch"); });
test("Une pile de polices avec un filet", () => { const p = style("body", "font-family").split(",").map((x) => x.trim()); ok(p.length >= 3, `${p.length} police(s)`); ok(["serif", "sans-serif", "monospace", "system-ui"].includes(p.at(-1)), "finis par sans-serif, serif…"); });
test("Le texte se lit", () => { ok(/(hsl|oklch)\(/.test(source), "écris la couleur avec hsl() ou oklch()"); const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); const lum = (x) => { c.fillStyle = x; c.fillRect(0, 0, 1, 1); const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const [a, b] = [lum(style("body", "color")), lum(style("body", "background-color"))].sort((x, y) => y - x); const k = (a + 0.05) / (b + 0.05); ok(k >= 4.5, `contraste ${k.toFixed(1)}, il faut 4,5`); });

# 10 | Box model
@exercice html
La carte doit mesurer **exactement 320 px** de large, bordure et marge intérieure comprises, et être centrée. Donne-lui 24 px de marge intérieure et 2 px de bordure. Les deux cartes sont séparées de 32 px. Applique `box-sizing: border-box` à **tout**.
@depart
<style>
  .carte { width: 320px; padding: 24px; border: 2px solid; }
</style>
<div class="carte">Première</div>
<div class="carte">Deuxième</div>
@solution
<style>
  * { box-sizing: border-box; }
  .carte { width: 320px; padding: 24px; border: 2px solid; margin: 0 auto 32px; }
</style>
<div class="carte">Première</div>
<div class="carte">Deuxième</div>
@tests
const [a, b] = $$(".carte").map((x) => x.getBoundingClientRect());
test("320 px, tout compris", () => egal([a.width, b.width], [320, 320]));
test("Marge intérieure et bordure", () => egal([style(".carte", "padding-left"), style(".carte", "padding-top"), style(".carte", "border-left-width")], ["24px", "24px", "2px"]));
test("border-box partout", () => egal([style("body", "box-sizing"), style(".carte", "box-sizing")], ["border-box", "border-box"]));
test("La carte est centrée", () => { const p = $(".carte").parentElement.getBoundingClientRect(); ok(Math.abs((a.left - p.left) - (p.right - a.right)) < 1, `${Math.round(a.left - p.left)} px à gauche, ${Math.round(p.right - a.right)} à droite`); });
test("32 px entre les deux", () => egal(Math.round(b.top - a.bottom), 32));

# 11 | Display et position
@exercice html
1. L'en-tête reste collé en haut quand on descend. 2. Le badge se place dans le **coin haut droit** de la carte, à 8 px des bords. 3. Le bouton d'aide est fixe, à 16 px du bas et de la droite de l'écran. 4. `.cache` disparaît sans laisser de trou ; `.invisible` disparaît en gardant sa place.
@depart
<style>
  .carte { width: 300px; height: 120px; background: #eee; }
</style>
<header>Mon site</header>
<div class="carte">Produit <span class="badge">Neuf</span></div>
<p class="cache">Je ne prends pas de place</p>
<p class="invisible">Je garde ma place</p>
<p id="fin">Fin</p>
<div style="height: 1500px"></div>
<button class="aide">Aide</button>
@solution
<style>
  header { position: sticky; top: 0; background: #fff; z-index: 1; }
  .carte { width: 300px; height: 120px; background: #eee; position: relative; }
  .badge { position: absolute; top: 8px; right: 8px; }
  .aide { position: fixed; bottom: 16px; right: 16px; }
  .cache { display: none; }
  .invisible { visibility: hidden; }
</style>
<header>Mon site</header>
<div class="carte">Produit <span class="badge">Neuf</span></div>
<p class="cache">Je ne prends pas de place</p>
<p class="invisible">Je garde ma place</p>
<p id="fin">Fin</p>
<div style="height: 1500px"></div>
<button class="aide">Aide</button>
@tests
const boite = (s) => $(s).getBoundingClientRect();
test("Le badge est dans le coin de la carte", () => { const [c, b] = [boite(".carte"), boite(".badge")]; egal([Math.round(c.right - b.right), Math.round(b.top - c.top)], [8, 8]); });
test("cache ne laisse rien, invisible garde sa place", () => { egal(boite(".cache").height, 0); egal(style(".invisible", "visibility"), "hidden"); ok(boite(".invisible").height > 10, "la place a disparu"); });
test("Le bouton est fixe, en bas à droite", () => { const b = boite(".aide"); egal(style(".aide", "position"), "fixed"); egal([style(".aide", "bottom"), style(".aide", "right")], ["16px", "16px"]); ok(b.height > 0, "bouton invisible"); });
test("L’en-tête reste collé", async () => { scrollTo(0, 600); await pause(60); const h = boite("header"); scrollTo(0, 0); ok(Math.abs(h.top) < 1, `il est à ${Math.round(h.top)} px`); });

# 12 | Flexbox
@exercice html
Avec Flexbox : 1. dans `.barre`, le logo est à gauche et les liens à droite, alignés au milieu, avec 16 px entre les liens. 2. Dans `.scene` (300 px de haut), la boîte est centrée dans les deux sens. 3. Dans `.recherche`, le champ prend toute la place restante.
@depart
<style>
  .scene { height: 300px; background: #eee; }
</style>
<div class="barre"><strong>Logo</strong><nav><a href="#">Cours</a><a href="#">Projets</a></nav></div>
<div class="scene"><div class="boite">Au centre</div></div>
<form class="recherche"><input aria-label="Recherche"><button>Chercher</button></form>
@solution
<style>
  .barre { display: flex; justify-content: space-between; align-items: center; }
  .barre nav { display: flex; gap: 16px; }
  .scene { height: 300px; background: #eee; display: flex; justify-content: center; align-items: center; }
  .recherche { display: flex; }
  .recherche input { flex: 1; }
</style>
<div class="barre"><strong>Logo</strong><nav><a href="#">Cours</a><a href="#">Projets</a></nav></div>
<div class="scene"><div class="boite">Au centre</div></div>
<form class="recherche"><input aria-label="Recherche"><button>Chercher</button></form>
@tests
const b = (s) => $(s).getBoundingClientRect(); const pres = (x, y) => Math.abs(x - y) < 1.5;
test("Logo à gauche, liens à droite", () => ok(pres(b(".barre strong").left, b(".barre").left) && pres(b(".barre nav a:last-child").right, b(".barre").right), "les bords ne sont pas alignés"));
test("16 px entre les liens", () => egal(Math.round(b(".barre a:last-child").left - b(".barre a:first-child").right), 16));
test("La boîte est au centre", () => { const [s, x] = [b(".scene"), b(".boite")]; ok(pres(x.left - s.left, s.right - x.right) && x.width < s.width, "pas centrée en largeur"); ok(pres(x.top - s.top, s.bottom - x.bottom), "pas centrée en hauteur"); });
test("Le champ remplit la place", () => { const [r, i, c] = [b(".recherche"), b(".recherche input"), b(".recherche button")]; ok(pres(c.right, r.right) && i.width > r.width * 0.6, `le champ fait ${Math.round(i.width)} px sur ${Math.round(r.width)}`); });
test("Avec Flexbox", () => egal([style(".barre", "display"), style(".scene", "display"), style(".recherche", "display")], ["flex", "flex", "flex"]));

# 13 | Grid
@exercice html
Range les cartes dans une grille : autant de colonnes que possible, chacune d'au moins `200px`, qui se partagent la place (`auto-fill` ou `auto-fit`, `minmax`), avec 16 px d'écart. La carte `.grande` occupe **2 colonnes et 2 lignes**. Aucune media query.
@depart
<style>
  .carte { background: #ddd; padding: 16px; }
</style>
<div class="grille">
  <div class="carte grande">1</div><div class="carte">2</div><div class="carte">3</div>
  <div class="carte">4</div><div class="carte">5</div><div class="carte">6</div>
</div>
@solution
<style>
  .carte { background: #ddd; padding: 16px; }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
  .grande { grid-column: span 2; grid-row: span 2; }
</style>
<div class="grille">
  <div class="carte grande">1</div><div class="carte">2</div><div class="carte">3</div>
  <div class="carte">4</div><div class="carte">5</div><div class="carte">6</div>
</div>
@tests
const g = $(".grille"); const colonnes = () => style(g, "grid-template-columns").split(" ").length;
test("Une grille avec 16 px d’écart", () => egal([style(g, "display"), style(g, "column-gap"), style(g, "row-gap")], ["grid", "16px", "16px"]));
test("Le nombre de colonnes suit la largeur", async () => { const n = []; for (const w of [900, 660, 440]) { g.style.width = `${w}px`; await pause(10); n.push(colonnes()); } g.style.width = ""; egal(n, [4, 3, 2]); });
test("Les colonnes remplissent la ligne", () => { g.style.width = "700px"; const w = style(g, "grid-template-columns").split(" ").map(parseFloat); g.style.width = ""; ok(Math.abs(w.reduce((a, b) => a + b, 0) + 16 * (w.length - 1) - 700) < 2, "il reste un vide à droite"); });
test("La grande carte : 2 sur 2", () => { g.style.width = "900px"; const [x, y] = [$(".grande"), $$(".carte")[1]].map((e) => e.getBoundingClientRect()); g.style.width = ""; ok(Math.abs(x.width - (y.width * 2 + 16)) < 2, "largeur"); ok(Math.abs(x.height - (y.height * 2 + 16)) < 2, "hauteur"); });
test("Sans media query", () => ok(!/@media/.test(source), "il y en a une"));

# 14 | Design responsive
@exercice html
Mobile d'abord : 1. l'image ne dépasse jamais son conteneur et garde ses proportions. 2. Le titre va de `1.5rem` à `3rem` avec `clamp()`. 3. `.pages` est en une colonne, puis en deux à partir de `600px` de large, avec **une** media query `min-width`. 4. Rien ne déborde sur le côté.
@depart
<style>
  .texte { width: 700px; }
</style>
<h1>Un titre qui s'adapte</h1>
<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1600' height='800'/%3E" alt="Un paysage" width="1600" height="800">
<div class="pages"><div class="texte">Première colonne</div><div>Deuxième colonne</div></div>
@solution
<style>
  h1 { font-size: clamp(1.5rem, 5vw, 3rem); }
  img { max-width: 100%; height: auto; }
  .pages { display: grid; gap: 16px; }
  @media (min-width: 600px) {
    .pages { grid-template-columns: 1fr 1fr; }
  }
</style>
<h1>Un titre qui s'adapte</h1>
<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1600' height='800'/%3E" alt="Un paysage" width="1600" height="800">
<div class="pages"><div class="texte">Première colonne</div><div>Deuxième colonne</div></div>
@tests
test("L’image tient et garde ses proportions", () => { const i = $("img").getBoundingClientRect(); ok(i.right <= document.documentElement.clientWidth + 1, "elle dépasse"); ok(Math.abs(i.width / i.height - 2) < 0.05, `proportion ${(i.width / i.height).toFixed(2)}, attendu 2`); });
test("Le titre est fluide, avec des bornes", () => { const c = regles().match(/clamp\(\s*1\.5rem\s*,([^;]+),\s*3rem\s*\)/); ok(c, "clamp(1.5rem, …, 3rem)"); ok(/vw|vi|cqi/.test(c[1]), "la valeur du milieu doit dépendre de la largeur"); });
test("Une colonne d’abord, deux à partir de 600px", () => { const m = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r.media); egal(m.length, 1, "media queries"); ok(/min-width:\s*600px|width\s*>=\s*600px/.test(m[0].conditionText), m[0].conditionText); ok(/\.pages/.test(m[0].cssText), ".pages n’y est pas"); });
test("Les deux colonnes selon l’écran", () => { const [a, b] = [...$(".pages").children].map((e) => e.getBoundingClientRect()); if (innerWidth >= 600) ok(Math.abs(a.top - b.top) < 1 && b.left > a.left, "elles devraient être côte à côte"); else ok(b.top >= a.bottom, "elles devraient être l’une sous l’autre"); });
test("Rien ne déborde", () => ok(document.documentElement.scrollWidth <= innerWidth, `la page fait ${document.documentElement.scrollWidth} px`));

# 15 | Media queries
@exercice html
1. Chaque lien du menu fait au moins **44 px** de haut. 2. En thème sombre (`prefers-color-scheme: dark`), le fond et le texte s'inversent, à l'aide de **variables** CSS changées dans `:root`. 3. À l'impression, le menu disparaît. 4. À partir de `48em`, le menu passe en ligne.
@depart
<style>
  body { background: white; color: black; }
</style>
<nav class="menu"><a href="#">Accueil</a><a href="#">Cours</a><a href="#">Projets</a></nav>
<main><p>Bonjour</p></main>
@solution
<style>
  :root { --fond: #faf6ee; --texte: #1c1a17; }
  body { background: var(--fond); color: var(--texte); }
  .menu { display: flex; flex-direction: column; }
  .menu a { min-height: 44px; display: flex; align-items: center; padding: 0 12px; color: inherit; }
  @media (prefers-color-scheme: dark) {
    :root { --fond: #1c1a17; --texte: #faf6ee; }
  }
  @media print {
    .menu { display: none; }
  }
  @media (min-width: 48em) {
    .menu { flex-direction: row; }
  }
</style>
<nav class="menu"><a href="#">Accueil</a><a href="#">Cours</a><a href="#">Projets</a></nav>
<main><p>Bonjour</p></main>
@tests
const M = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r.media); const trouve = (t) => M.find((r) => t.test(r.conditionText));
test("Des liens faciles à toucher", () => ok($$(".menu a").every((a) => a.getBoundingClientRect().height >= 44), `${Math.round($(".menu a").getBoundingClientRect().height)} px`));
test("Les couleurs viennent de variables", () => ok(/body\s*\{[^}]*var\(--/.test(regles()) && /:root\s*\{[^}]*--/.test(regles()), "déclare-les dans :root, utilise-les dans body"));
test("Le thème sombre change les variables", () => { const r = trouve(/prefers-color-scheme:\s*dark/); ok(r, "media absente"); ok(/:root\s*\{[^}]*--[^}]*--/.test(r.cssText), "change au moins deux variables dans :root"); });
test("Pas de menu sur le papier", () => ok(/\.menu[^}]*display:\s*none/.test(trouve(/print/)?.cssText ?? ""), "@media print"));
test("En ligne à partir de 48em", () => ok(/\.menu/.test(trouve(/(min-width:\s*|width\s*>=\s*)48em/)?.cssText ?? ""), "@media (min-width: 48em)"));

# 16 | Animations et transitions
@exercice html
1. Au survol **et** au focus clavier, la carte monte de 6 px avec `transform`, en 150 à 300 ms ; la transition ne porte que sur `transform`. 2. Le badge apparaît une fois au chargement avec un `@keyframes` (opacité et `transform`), sans boucle. 3. Avec `prefers-reduced-motion: reduce`, plus rien ne bouge.
@depart
<style>
  .carte { display: block; padding: 24px; background: #eee; transition: all 1s; }
  .carte:hover { margin-top: -6px; }
</style>
<a class="carte" href="#">Un projet <span class="badge">Neuf</span></a>
@solution
<style>
  .carte { display: block; padding: 24px; background: #eee; transition: transform 200ms ease-out; }
  .carte:hover, .carte:focus-visible { transform: translateY(-6px); }
  .badge { display: inline-block; animation: arrive 400ms ease-out both; }
  @keyframes arrive {
    from { opacity: 0; transform: translateY(8px); }
  }
  @media (prefers-reduced-motion: reduce) {
    .carte { transition: none; }
    .badge { animation: none; }
  }
</style>
<a class="carte" href="#">Un projet <span class="badge">Neuf</span></a>
@tests
const R = [...document.styleSheets].flatMap((s) => [...s.cssRules]);
test("Une transition courte, sur transform seulement", () => { egal(style(".carte", "transition-property"), "transform"); const d = parseFloat(style(".carte", "transition-duration")) * 1000; ok(d >= 150 && d <= 300, `${d} ms`); });
test("Survol et focus, sans toucher à la mise en page", () => { const r = R.filter((x) => x.selectorText).map((x) => x.cssText); const ici = (e) => r.some((t) => t.includes(e) && /translate(Y|3d)?\([^)]*-6px/.test(t)); ok(ici(":hover"), "survol"); ok(ici(":focus"), "focus clavier"); ok(!r.some((t) => /:hover[^{]*\{[^}]*margin/.test(t)), "pas de margin au survol"); });
test("Le badge s’anime une fois", () => { const n = style(".badge", "animation-name"); const k = R.find((x) => x instanceof CSSKeyframesRule && x.name === n); ok(k, "aucun @keyframes utilisé par .badge"); ok(/opacity/.test(k.cssText) && /transform/.test(k.cssText), "opacité et transform"); egal(style(".badge", "animation-iteration-count"), "1"); });
test("Le calme pour ceux qui le demandent", () => { const m = R.find((x) => x.media && /prefers-reduced-motion:\s*reduce/.test(x.conditionText)); ok(m, "media absente"); ok(/transition/.test(m.cssText) && /animation/.test(m.cssText), "coupe la transition et l’animation"); });

# 17 | Cloner un site simple (1/2)
@exercice html
Reproduis le haut d'une page d'accueil : un `header` collé en haut avec un logo et trois liens ; une section `.hero` avec un `h1`, un paragraphe et un bouton d'appel ; puis `.cartes` avec trois `article`. Déclare dans `:root` au moins **4 couleurs** et **2 tailles**, et n'écris **aucune** couleur ailleurs.
@depart
<style>
  :root { --encre: #1c1a17; }
</style>
<header>Logo</header>
@solution
<style>
  :root {
    --encre: #1c1a17; --papier: #faf6ee; --accent: #b4481e; --bord: #d8cfc0;
    --espace: 24px; --rayon: 14px;
  }
  * { box-sizing: border-box; }
  body { margin: 0; color: var(--encre); background: var(--papier); }
  header { position: sticky; top: 0; display: flex; justify-content: space-between; align-items: center; padding: 12px var(--espace); background: var(--papier); border-bottom: 1px solid var(--bord); }
  nav { display: flex; gap: 16px; }
  nav a { color: inherit; }
  .hero { padding: calc(var(--espace) * 3) var(--espace); max-width: 720px; }
  .hero h1 { font-size: clamp(2rem, 6vw, 3.5rem); line-height: 1.05; margin: 0 0 12px; }
  .bouton { display: inline-block; padding: 14px 22px; border-radius: var(--rayon); background: var(--accent); color: var(--papier); }
  .cartes { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--espace); padding: var(--espace); }
  .cartes article { padding: var(--espace); border: 1px solid var(--bord); border-radius: var(--rayon); }
</style>
<header>
  <strong>Mango</strong>
  <nav><a href="#cours">Cours</a><a href="#prix">Prix</a><a href="#aide">Aide</a></nav>
</header>
<main>
  <section class="hero">
    <h1>Apprends à ton rythme</h1>
    <p>Une leçon par jour, des exercices corrigés, et des gens pour t'aider.</p>
    <a class="bouton" href="#cours">Commencer</a>
  </section>
  <section class="cartes" id="cours">
    <article><h2>HTML</h2><p>La structure.</p></article>
    <article><h2>CSS</h2><p>L'apparence.</p></article>
    <article><h2>JavaScript</h2><p>Le mouvement.</p></article>
  </section>
</main>
@tests
const css = [...source.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n"); const racine = css.match(/:root\s*\{([\s\S]*?)\}/)?.[1] ?? "";
const COULEUR = /#[0-9a-f]{3,8}\b|(?:rgb|hsl|oklch)a?\([^)]*\)/gi;
test("Une palette dans :root", () => { ok((racine.match(COULEUR) ?? []).length >= 4, "4 couleurs au moins"); ok((racine.match(/:\s*[\d.]+(px|rem|em)\s*;/g) ?? []).length >= 2, "2 tailles au moins"); });
test("Aucune couleur en dehors", () => egal(css.replace(/:root\s*\{[\s\S]*?\}/, "").match(COULEUR) ?? [], []));
test("Un en-tête collé avec trois liens", () => { egal([style("header", "position"), style("header", "top")], ["sticky", "0px"]); ok($$("header a").length >= 3, "trois liens"); });
test("L’accroche", () => ok($(".hero h1") && $(".hero p") && $(".hero a, .hero button"), "h1, p et bouton"));
test("Trois cartes côte à côte", () => { const c = $$(".cartes article").map((e) => e.getBoundingClientRect()); egal(c.length, 3); if (innerWidth > 800) ok(c.every((x) => Math.abs(x.top - c[0].top) < 1), "elles sont empilées"); });

# 18 | Cloner un site simple (2/2)
@exercice html
Finis ta page et rends-la **accessible** : `lang="fr"` et un `title` ; un lien « Aller au contenu » en **premier**, vers `#contenu` ; un seul `h1` et aucun niveau sauté ; chaque image a un `alt` ; chaque champ a une étiquette ; un `footer` ; le focus clavier est visible (`:focus-visible` avec `outline`) ; rien ne déborde à 320 px.
@depart
<header><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'/%3E"></header>
<div style="width: 1200px">
  <h3>Bienvenue</h3>
  <input placeholder="Ton e-mail">
</div>
@solution
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mango, apprendre à son rythme</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 16px; font: 1rem/1.5 system-ui, sans-serif; }
    .saut { position: absolute; left: 16px; top: -60px; }
    .saut:focus { top: 8px; }
    :focus-visible { outline: 3px solid #b4481e; outline-offset: 2px; }
    img { max-width: 100%; height: auto; }
    input, button { max-width: 100%; min-height: 44px; }
  </style>
</head>
<body>
  <a class="saut" href="#contenu">Aller au contenu</a>
  <header><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'/%3E" alt="Mango" width="40" height="40"></header>
  <main id="contenu">
    <h1>Bienvenue</h1>
    <h2>Reste au courant</h2>
    <form>
      <label for="email">Ton e-mail</label>
      <input id="email" name="email" type="email" autocomplete="email" required>
      <button>S'inscrire</button>
    </form>
  </main>
  <footer>Mango, 2026</footer>
</body>
</html>
@tests
test("Langue et titre", () => ok(/<html[^>]*lang=["']fr/i.test(source) && /<title>\s*\S/i.test(source), "lang ou title manque"));
test("Un raccourci vers le contenu, en premier", () => { const a = $("body a[href], body button, body input"); egal(a?.getAttribute("href"), "#contenu"); ok($("#contenu"), "#contenu n’existe pas"); });
test("Des titres en ordre", () => { egal($$("h1").length, 1); let n = 0; for (const h of $$("h1,h2,h3,h4,h5,h6")) { const k = Number(h.tagName[1]); ok(k <= n + 1, `${h.tagName} après h${n}`); n = k; } });
test("Images décrites, champs étiquetés", () => { ok($("img") && $$("img").every((i) => i.hasAttribute("alt")), "alt manquant"); ok($("input") && $$("input, select, textarea").every((c) => c.labels?.length || c.getAttribute("aria-label")), "champ sans étiquette"); });
test("Le focus se voit", () => ok(/:focus-visible[^{]*\{[^}]*outline(?!:\s*(none|0))/.test(regles()), ":focus-visible { outline: … }"));
test("Un pied de page, et rien ne déborde à 320 px", () => { ok($("footer"), "footer"); document.body.style.width = "320px"; const trop = $$("body *").find((e) => e.getBoundingClientRect().right > 325 && style(e, "position") !== "absolute"); document.body.style.width = ""; ok(!trop, `${trop?.tagName.toLowerCase()} dépasse`); });

# 19 | Git : bases
@exercice terminal
Dans le terminal : initialise Git, crée un `.gitignore` qui écarte `notes.txt`, fais un premier commit avec tout le reste (« Crée la page d'accueil »), ajoute ensuite une ligne à `index.html` avec `echo "<p>Bonjour</p>" >> index.html`, regarde la différence avec `git diff`, puis fais un second commit. Termine avec `git log --oneline`.
@avant
{"index.html":"<h1>Accueil</h1>\n","style.css":"h1 { color: teal; }\n","notes.txt":"personnel\n"}
@solution
git init
echo "notes.txt" > .gitignore
git add .
git commit -m "Crée la page d'accueil"
echo "<p>Bonjour</p>" >> index.html
git diff
git add index.html
git commit -m "Ajoute un message de bienvenue"
git log --oneline
@tests
Le dépôt existe :: depot
Deux commits au moins sur main :: commits main 2
notes.txt reste chez toi :: passuivi notes.txt
index.html est suivi :: suivi index.html
La ligne est ajoutée :: contient index.html <p>Bonjour</p>
Tu as regardé la différence :: commande ^git diff
Tu as lu l'historique :: commande ^git log --oneline
Tout est enregistré :: propre

# 20 | Workflow GitHub
@exercice terminal
Prépare le projet pour GitHub : un `README.md` avec `# Convertisseur`, `## Installation` et `## Licence` ; un `.gitignore` qui protège `.env` et `node_modules` ; un commit ; le dépôt distant `origin` vers `https://github.com/toi/convertisseur.git` ; un premier envoi de `main` ; puis une modification du README, un second commit et un second envoi.
@avant
{"index.js":"console.log(\"655,957 F = 1 €\");\n",".env":"CLE=abc\n","node_modules/x/index.js":"// lourd\n","$":"git init"}
@solution
echo "# Convertisseur" > README.md
echo "## Installation" >> README.md
echo ".env" > .gitignore
echo "node_modules" >> .gitignore
git add .
git commit -m "Ajoute le convertisseur"
git remote add origin https://github.com/toi/convertisseur.git
git push -u origin main
echo "## Licence" >> README.md
git add README.md
git commit -m "Précise la licence"
git push
@tests
Le README présente le projet :: contient README.md # Convertisseur[\s\S]*## Installation[\s\S]*## Licence
Le secret est protégé :: passuivi .env
node_modules n’est pas envoyé :: passuivi node_modules/x/index.js
origin est relié :: distant origin
Deux commits au moins :: commits main 2
Tout est en ligne :: pousse origin/main

# 21 | Branches et merge
@exercice terminal
La branche `couleur` a changé la même ligne de `style.css` que `main` : un conflit t'attend. Lance `git merge couleur`, regarde le fichier (`cat style.css`), garde **la version de `couleur`** (`h1 { color: teal; }`) sans aucun marqueur, enregistre la fusion, puis supprime la branche `couleur`. Crée enfin une branche `essai` et place-toi dessus.
@avant
{"style.css":"h1 { color: black; }\n","$":"git init\ngit add .\ngit commit -m \"Crée le style\"\ngit switch -c couleur\necho \"h1 { color: teal; }\" > style.css\ngit add .\ngit commit -m \"Passe le titre en bleu canard\"\ngit switch main\necho \"h1 { color: red; }\" > style.css\ngit add .\ngit commit -m \"Passe le titre en rouge\""}
@solution
git merge couleur
cat style.css
echo "h1 { color: teal; }" > style.css
git add style.css
git commit -m "Fusionne couleur"
git log --graph --oneline
git branch -d couleur
git switch -c essai
@tests
Tu as lancé la fusion :: commande ^git merge couleur
La bonne couleur est gardée :: contient style.css h1 \{ color: teal; \}
Aucun marqueur de conflit :: sans style.css <<<<<<<|=======|>>>>>>>
L’historique contient une fusion :: fusion
La branche couleur est supprimée :: pasbranche couleur
Tu es sur essai :: sur essai
Tout est enregistré :: propre

# 22 | Pousser ses projets
@exercice terminal
Refais le trajet complet d'une contribution : depuis `main`, crée la branche `ajoute-contact`, ajoute `contact.html` avec un lien `mailto:`, fais un commit qui commence par un verbe, envoie **la branche** vers `origin`, reviens sur `main`, fusionne, envoie `main`, puis pose l'étiquette `v1.0`.
@avant
{"index.html":"<h1>Portfolio</h1>\n","README.md":"# Portfolio\n","$":"git init\ngit add .\ngit commit -m \"Crée le portfolio\"\ngit remote add origin https://github.com/toi/portfolio.git\ngit push -u origin main"}
@solution
git switch -c ajoute-contact
echo '<a href="mailto:toi@exemple.cg">Écris-moi</a>' > contact.html
git add contact.html
git commit -m "Ajoute la page de contact"
git push -u origin ajoute-contact
git switch main
git merge ajoute-contact
git push
git tag v1.0
@tests
contact.html a un lien e-mail :: contient contact.html mailto:
Le message commence par un verbe :: message ^(Ajoute|Crée|Écris|Met|Propose)
La branche a été envoyée :: pousse origin/ajoute-contact
Elle est fusionnée dans main :: fusionne ajoute-contact
Tu es revenu sur main :: sur main
main est en ligne :: pousse origin/main
La version est étiquetée :: etiquette v1.0

# 23 | JavaScript : intro et variables
@exercice js
Déclare `prenom` (un texte) et `anneeNaissance` (un nombre) avec `const`, puis `age`, calculé pour 2026. Avec `let`, crée `compteur` à 0 et ajoute-lui 5, **trois fois**. Affiche une seule ligne avec un gabarit (`` ` ``) : `Awa a 20 ans et 15 points`, avec tes valeurs. Pas de `var`.
@depart
var prenom = "Awa";
var compteur = 0;
console.log(prenom + " a " + 20 + " ans");
@solution
const prenom = "Awa";
const anneeNaissance = 2006;
const age = 2026 - anneeNaissance;
let compteur = 0;
compteur += 5;
compteur += 5;
compteur += 5;
console.log(`${prenom} a ${age} ans et ${compteur} points`);
@tests
test("Les bonnes sortes de valeurs", () => egal([typeof prenom, typeof anneeNaissance], ["string", "number"]));
test("L’âge est calculé", () => { egal(age, 2026 - anneeNaissance); ok(/age\s*=\s*2026\s*-/.test(source), "calcule-le, ne l’écris pas"); });
test("Le compteur a bougé trois fois", () => { egal(compteur, 15); ok((source.match(/compteur\s*(\+=\s*5|=\s*compteur\s*\+\s*5)/g) ?? []).length === 3, "ajoute 5 trois fois"); });
test("La phrase", () => ok(dit().includes(`${prenom} a ${age} ans et 15 points`), dit() || "rien d’affiché"));
test("Un gabarit, et pas de var", () => ok(/`[^`]*\$\{/.test(source) && !/\bvar\b/.test(source), "utilise `${…}`, const et let"));

# 24 | Types de données et opérateurs
@exercice js
Écris quatre fonctions. `estPair(n)` → `true` ou `false`. `genre(v)` → le `typeof`, mais `"null"` pour `null` et `"tableau"` pour un tableau. `ageOuDefaut(age)` → l'âge, ou 18 s'il est `null` ou `undefined` (**0 est un âge valable**). `memeValeur(a, b)` : égalité stricte, mais `NaN` égale `NaN`.
@depart
function estPair(n) {
  return n / 2;
}

function genre(v) {
  return typeof v;
}

function ageOuDefaut(age) {
  return age || 18;
}

function memeValeur(a, b) {
  return a == b;
}
@solution
function estPair(n) {
  return n % 2 === 0;
}

function genre(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "tableau";
  return typeof v;
}

function ageOuDefaut(age) {
  return age ?? 18;
}

function memeValeur(a, b) {
  return a === b || (Number.isNaN(a) && Number.isNaN(b));
}
@tests
test("Pair ou impair", () => egal([4, 7, 0, -3, -2].map(estPair), [true, false, true, false, true]));
test("Le genre, sans les pièges", () => egal([null, [1], {}, "a", 3, undefined, true].map(genre), ["null", "tableau", "object", "string", "number", "undefined", "boolean"]));
test("Zéro n’est pas une absence", () => egal([ageOuDefaut(0), ageOuDefaut(null), ageOuDefaut(undefined), ageOuDefaut(30)], [0, 18, 18, 30]));
test("Une égalité stricte", () => egal([memeValeur(1, "1"), memeValeur(0, ""), memeValeur(null, undefined), memeValeur(3, 3), memeValeur(NaN, NaN)], [false, false, false, true, true]));

# 25 | Conditions
@exercice js
Écris `mention(note)` : « Très bien » dès 16, « Bien » dès 14, « Assez bien » dès 12, « Passable » dès 10, sinon « À revoir » ; et « Note impossible » hors de 0 à 20. Écris `jour(nom)` avec un `switch` : « week-end » pour samedi et dimanche, « semaine » pour les autres jours, « inconnu » sinon, sans tenir compte des majuscules. Écris `fizzbuzz(n)` : « FizzBuzz » si divisible par 3 et 5, « Fizz » par 3, « Buzz » par 5, sinon le nombre en texte.
@depart
function mention(note) {
  if (note >= 10) return "Passable";
  if (note >= 16) return "Très bien";
  return "À revoir";
}

function jour(nom) {
  return "semaine";
}

function fizzbuzz(n) {
  if (n % 3 === 0) return "Fizz";
  if (n % 5 === 0) return "Buzz";
  if (n % 15 === 0) return "FizzBuzz";
}
@solution
function mention(note) {
  if (note < 0 || note > 20) return "Note impossible";
  if (note >= 16) return "Très bien";
  if (note >= 14) return "Bien";
  if (note >= 12) return "Assez bien";
  if (note >= 10) return "Passable";
  return "À revoir";
}

function jour(nom) {
  switch (nom.toLowerCase()) {
    case "samedi":
    case "dimanche":
      return "week-end";
    case "lundi":
    case "mardi":
    case "mercredi":
    case "jeudi":
    case "vendredi":
      return "semaine";
    default:
      return "inconnu";
  }
}

function fizzbuzz(n) {
  if (n % 15 === 0) return "FizzBuzz";
  if (n % 3 === 0) return "Fizz";
  if (n % 5 === 0) return "Buzz";
  return String(n);
}
@tests
test("Chaque mention, aux bords", () => egal([20, 16, 15.9, 14, 12, 10, 9.99, 0].map(mention), ["Très bien", "Très bien", "Bien", "Bien", "Assez bien", "Passable", "À revoir", "À revoir"]));
test("Les notes impossibles", () => egal([mention(-1), mention(21)], ["Note impossible", "Note impossible"]));
test("Les jours", () => { egal(["Samedi", "dimanche", "LUNDI", "vendredi", "fête"].map(jour), ["week-end", "week-end", "semaine", "semaine", "inconnu"]); ok(/switch\s*\(/.test(source), "utilise switch"); });
test("FizzBuzz, dans le bon ordre", () => egal([1, 3, 5, 15, 30, 7].map(fizzbuzz), ["1", "Fizz", "Buzz", "FizzBuzz", "FizzBuzz", "7"]));

# 26 | Boucles
@exercice js
Avec des boucles (sans `reduce`, `map` ni `filter`), écris : `somme(n)` de 1 à `n` avec `while` ; `table(n)` → un tableau de 10 lignes `"7 x 1 = 7"` ; `premierLong(mots, longueur)` → le premier mot plus long que `longueur`, en s'arrêtant dès qu'il est trouvé (`break` ou `return`), ou `null` ; et `pyramide(n)` → un texte de `n` lignes, `*`, `**`, `***`…
@depart
function somme(n) {
  let total = 0;
  while (total < n) {
    total += 1;
  }
  return total;
}

function table(n) {
  return [];
}

function premierLong(mots, longueur) {
  return null;
}

function pyramide(n) {
  return "*";
}
@solution
function somme(n) {
  let total = 0;
  let i = 1;
  while (i <= n) {
    total += i;
    i += 1;
  }
  return total;
}

function table(n) {
  const lignes = [];
  for (let i = 1; i <= 10; i += 1) {
    lignes.push(`${n} x ${i} = ${n * i}`);
  }
  return lignes;
}

function premierLong(mots, longueur) {
  for (const mot of mots) {
    if (mot.length > longueur) return mot;
  }
  return null;
}

function pyramide(n) {
  let texte = "";
  for (let i = 1; i <= n; i += 1) {
    if (i > 1) texte += "\n";
    texte += "*".repeat(i);
  }
  return texte;
}
@tests
test("La somme, comme Gauss", () => { egal([somme(100), somme(1), somme(0)], [5050, 1, 0]); ok(/while\s*\(/.test(source), "utilise while"); });
test("La table de 7", () => { const t = table(7); egal([t.length, t[0], t[9]], [10, "7 x 1 = 7", "7 x 10 = 70"]); });
test("Le premier mot long", () => egal([premierLong(["le", "riz", "mangue", "ananas"], 4), premierLong(["a"], 3), premierLong([], 0)], ["mangue", null, null]));
test("Elle s’arrête dès que c’est trouvé", () => { let lus = 0; const mots = { *[Symbol.iterator]() { for (const m of ["a", "mangue", "x", "y"]) { lus += 1; yield m; } } }; try { premierLong(mots, 3); } catch { return; } if (lus) ok(lus === 2, `${lus} mots lus`); });
test("La pyramide", () => egal(pyramide(3), "*\n**\n***"));
test("À la main", () => ok(!/\.(reduce|map|filter)\(/.test(source), "sans reduce, map ni filter"));

# 27 | Fonctions
@exercice js
Écris `max2(a, b)`, puis `max3(a, b, c)` qui **appelle `max2` deux fois**. Écris `salue(prenom)`, qui rend `Bonjour toi !` si on ne donne rien. Puis découpe `facture(lignes)` : elle rend `{ total, tva, ttc }` pour des lignes `{ prix, quantite }`, à l'aide de deux petites fonctions `sousTotal(ligne)` et `arrondir(n)` (2 décimales). La TVA est de 18 %.
@depart
function max2(a, b) {
  return a;
}

function max3(a, b, c) {
  return a;
}

function salue(prenom) {
  return "Bonjour " + prenom + " !";
}

function facture(lignes) {
  return { total: 0, tva: 0, ttc: 0 };
}
@solution
function max2(a, b) {
  return a > b ? a : b;
}

function max3(a, b, c) {
  return max2(max2(a, b), c);
}

function salue(prenom = "toi") {
  return `Bonjour ${prenom} !`;
}

function sousTotal(ligne) {
  return ligne.prix * ligne.quantite;
}

function arrondir(n) {
  return Math.round(n * 100) / 100;
}

function facture(lignes) {
  let total = 0;
  for (const ligne of lignes) total += sousTotal(ligne);
  const tva = total * 0.18;
  return { total: arrondir(total), tva: arrondir(tva), ttc: arrondir(total + tva) };
}
@tests
test("Le plus grand de deux, puis de trois", () => egal([max2(3, 8), max2(-1, -5), max3(1, 9, 4), max3(7, 2, 3), max3(1, 2, 3)], [8, -1, 9, 7, 3]));
test("max3 se sert de max2", () => egal((max3.toString().match(/max2\(/g) ?? []).length, 2));
test("Une valeur par défaut", () => egal([salue("Awa"), salue()], ["Bonjour Awa !", "Bonjour toi !"]));
test("La facture", () => { egal(facture([{ prix: 500, quantite: 3 }, { prix: 99.99, quantite: 1 }]), { total: 1599.99, tva: 288, ttc: 1887.99 }); egal(facture([]), { total: 0, tva: 0, ttc: 0 }); });
test("Deux petites fonctions", () => egal([sousTotal({ prix: 20, quantite: 4 }), arrondir(1.23456)], [80, 1.23]));

# 28 | Tableaux
@exercice js
Écris : `dernier(liste)` (ou `undefined` si vide) ; `creerPile()` → `{ empiler, depiler, taille }`, où `depiler` rend le dernier empilé ; `sansDoublon(liste)`, dans l'ordre, sans modifier l'original ; `inserer(liste, place, valeur)` → un **nouveau** tableau ; et `position(liste, valeur)` → l'indice à partir de **1**, ou 0 si absent.
@depart
function dernier(liste) {
  return liste[liste.length];
}

function creerPile() {
  return {};
}

function sansDoublon(liste) {
  return liste;
}

function inserer(liste, place, valeur) {
  liste[place] = valeur;
  return liste;
}

function position(liste, valeur) {
  return liste.indexOf(valeur);
}
@solution
function dernier(liste) {
  return liste[liste.length - 1];
}

function creerPile() {
  const elements = [];
  return {
    empiler: (x) => elements.push(x),
    depiler: () => elements.pop(),
    taille: () => elements.length,
  };
}

function sansDoublon(liste) {
  const vus = [];
  for (const x of liste) {
    if (!vus.includes(x)) vus.push(x);
  }
  return vus;
}

function inserer(liste, place, valeur) {
  const copie = [...liste];
  copie.splice(place, 0, valeur);
  return copie;
}

function position(liste, valeur) {
  return liste.indexOf(valeur) + 1;
}
@tests
test("Le dernier", () => egal([dernier([1, 2, 3]), dernier(["seul"]), dernier([]) === undefined], [3, "seul", true]));
test("La pile", () => { const p = creerPile(); p.empiler("a"); p.empiler("b"); p.empiler("c"); egal([p.depiler(), p.taille(), p.depiler()], ["c", 2, "b"]); egal(creerPile().taille(), 0, "deux piles se mélangent"); });
test("Sans doublon", () => { const l = Object.freeze([3, 1, 3, 2, 1]); egal(sansDoublon(l), [3, 1, 2]); });
test("Insérer sans abîmer", () => { const l = Object.freeze(["a", "c"]); egal([inserer(l, 1, "b"), inserer(l, 0, "z"), l], [["a", "b", "c"], ["z", "a", "c"], ["a", "c"]]); });
test("La position, à partir de 1", () => egal([position(["x", "y"], "x"), position(["x", "y"], "y"), position(["x"], "z")], [1, 2, 0]));

# 29 | Objets
@exercice js
Écris `creerCompte(titulaire)` → un objet `{ titulaire, solde: 0, deposer(montant), retirer(montant) }`, où les méthodes utilisent `this`, rendent le nouveau solde, et où un retrait trop grand ne change rien. Écris `copie(objet)` avec `JSON` : modifier la copie ne change pas l'original, même en profondeur. Écris `lireVille(membre)` → `membre.adresse.ville`, ou `"inconnue"` s'il manque quelque chose.
@depart
function creerCompte(titulaire) {
  return { titulaire, solde: 0 };
}

function copie(objet) {
  return objet;
}

function lireVille(membre) {
  return membre.adresse.ville;
}
@solution
function creerCompte(titulaire) {
  return {
    titulaire,
    solde: 0,
    deposer(montant) {
      this.solde += montant;
      return this.solde;
    },
    retirer(montant) {
      if (montant <= this.solde) this.solde -= montant;
      return this.solde;
    },
  };
}

function copie(objet) {
  return JSON.parse(JSON.stringify(objet));
}

function lireVille(membre) {
  return membre?.adresse?.ville ?? "inconnue";
}
@tests
test("Déposer et retirer", () => { const c = creerCompte("Awa"); egal([c.titulaire, c.deposer(100), c.retirer(30), c.solde], ["Awa", 100, 70, 70]); });
test("Un retrait trop grand ne passe pas", () => { const c = creerCompte("Awa"); c.deposer(50); egal([c.retirer(80), c.solde], [50, 50]); });
test("Deux comptes ne se mélangent pas", () => { const [a, b] = [creerCompte("A"), creerCompte("B")]; a.deposer(10); egal(b.solde, 0); });
test("Une copie indépendante", () => { const o = { nom: "Awa", notes: [1, 2], ville: { nom: "Oyo" } }; const c = copie(o); egal(c, o); c.notes.push(3); c.ville.nom = "Dolisie"; egal([o.notes, o.ville.nom], [[1, 2], "Oyo"]); });
test("Une information absente ne fait pas planter", () => egal([lireVille({ adresse: { ville: "Oyo" } }), lireVille({ adresse: {} }), lireVille({}), lireVille(null)], ["Oyo", "inconnue", "inconnue", "inconnue"]));

# 30 | Exercices pratiques JS
@exercice js
Le bilan du premier mois. `stats(nombres)` → `{ min, max, moyenne }` (`null` si vide). `grille(n)` → un tableau de `n` lignes de texte : `■` si ligne + colonne est pair, `·` sinon (les deux partent de 0). `compteMots(texte)` → le nombre de mots, malgré les espaces en trop. `capitalise(texte)` → chaque mot avec une majuscule au début.
@depart
function stats(nombres) {
  return { min: 0, max: 0, moyenne: 0 };
}

function grille(n) {
  return [];
}

function compteMots(texte) {
  return texte.split(" ").length;
}

function capitalise(texte) {
  return texte.toUpperCase();
}
@solution
function stats(nombres) {
  if (nombres.length === 0) return null;
  let min = nombres[0];
  let max = nombres[0];
  let somme = 0;
  for (const n of nombres) {
    if (n < min) min = n;
    if (n > max) max = n;
    somme += n;
  }
  return { min, max, moyenne: somme / nombres.length };
}

function grille(n) {
  const lignes = [];
  for (let y = 0; y < n; y += 1) {
    let ligne = "";
    for (let x = 0; x < n; x += 1) ligne += (x + y) % 2 === 0 ? "■" : "·";
    lignes.push(ligne);
  }
  return lignes;
}

function compteMots(texte) {
  const propre = texte.trim();
  return propre === "" ? 0 : propre.split(/\s+/).length;
}

function capitalise(texte) {
  return texte
    .split(" ")
    .map((mot) => mot.charAt(0).toUpperCase() + mot.slice(1))
    .join(" ");
}
@tests
test("Les statistiques, même négatives", () => egal([stats([4, 8, 15, 16, 23, 42]), stats([-5, -2])], [{ min: 4, max: 42, moyenne: 18 }, { min: -5, max: -2, moyenne: -3.5 }]));
test("Rien à mesurer", () => egal(stats([]), null));
test("La grille", () => egal([grille(3), grille(1), grille(0)], [["■·■", "·■·", "■·■"], ["■"], []]));
test("Compter les mots", () => egal([compteMots("le web  est   à toi"), compteMots("  un "), compteMots(""), compteMots("   ")], [5, 1, 0, 0]));
test("Les majuscules", () => egal([capitalise("awa apprend le web"), capitalise("élodie"), capitalise("")], ["Awa Apprend Le Web", "Élodie", ""]));
