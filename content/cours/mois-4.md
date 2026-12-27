# 91 | Bases de Node.js
Node.js exécute du JavaScript **hors du navigateur** : sur ton ordinateur, sur un serveur. Plus de `document` ni de `window`, mais des fichiers, le réseau, des processus.
```
// bonjour.js
const nom = process.argv[2] ?? "le monde";
console.log(`Bonjour ${nom}`);
```
```
$ node bonjour.js Awa
Bonjour Awa
```
- `process.argv` : les mots tapés dans la commande.
- `process.env` : les réglages donnés de l'extérieur (`PORT`, clés secrètes).
- `process.exitCode = 1` : dire que quelque chose a échoué.
## Un seul fil, jamais bloqué
Node a un seul fil d'exécution. Quand il lit un fichier, il n'attend pas : il s'occupe des autres demandes et revient quand le disque a répondu. C'est la **boucle d'événements**.
Conséquence : un calcul de 3 secondes bloque **tout le monde** pendant 3 secondes.
## npm
`npm init -y` crée `package.json`, la carte d'identité du projet. `npm install express` télécharge une bibliothèque dans `node_modules` et la note dans `dependencies`. On ne met jamais `node_modules` dans Git : `npm install` le refait.
> `package-lock.json`, lui, va dans Git : il fige les versions exactes, pour que tout le monde ait les mêmes.
@points
- Lancer un fichier avec `node`
- Lire un argument et une variable d'environnement
- Expliquer ce que bloque un long calcul
- Réussir l'exercice du premier programme
@exercice terminal
Dans le terminal : crée un `package.json` avec `npm init -y`, installe `express`, puis complète `bonjour.js` (ouvre-le avec `code bonjour.js`) pour afficher `Bonjour ` suivi de la variable d'environnement `NOM`, ou `Bonjour le monde` si elle est absente. Lance-le avec `NOM=Awa node bonjour.js`, et garde la sortie dans `sortie.txt` avec `>`.
@avant
{"bonjour.js":"console.log(\"Bonjour\");"}
@solution
npm init -y
npm install express
echo 'console.log("Bonjour " + (process.env.NOM ?? "le monde"));' > bonjour.js
node bonjour.js
NOM=Awa node bonjour.js > sortie.txt
@tests
package.json existe :: fichier package.json
express est installé :: contient package.json "express"
bonjour.js lit process.env.NOM :: contient bonjour.js process\.env\.NOM
Le programme a été lancé avec NOM :: commande NOM=\S+ node bonjour\.js
La sortie dit Bonjour Awa :: contient sortie.txt Bonjour Awa

# 92 | Modules
Un programme de 2 000 lignes dans un fichier est illisible. Un **module** est un fichier qui ne montre que ce qu'il décide d'exporter.
| | CommonJS | ES modules |
|---|---|---|
| Exporter | `module.exports = { somme }` | `export function somme() {}` |
| Importer | `const { somme } = require("./calcul")` | `import { somme } from "./calcul.js"` |
| Activé par | défaut historique | `"type": "module"` dans `package.json` |
Les nouveaux projets utilisent les ES modules, comme le navigateur. Tu croiseras encore `require` partout : sache lire les deux.
## Trois origines
```
import { readFile } from "node:fs/promises"; // fourni par Node
import express from "express";               // installé par npm
import { somme } from "./calcul.js";         // ton fichier : commence par ./
```
## Un module n'est lu qu'une fois
Importé dix fois, il s'exécute une fois et tout le monde partage le même résultat. C'est pratique pour une connexion à la base de données.
## Couper au bon endroit
Un fichier par **raison de changer** : les règles de prix d'un côté, l'affichage de l'autre. Si tu ne trouves pas de nom sans « utils », la coupe est mauvaise.
> Deux modules qui s'importent l'un l'autre finissent par recevoir `undefined`. Sors ce qu'ils partagent dans un troisième.
@points
- Lire `require` et `import`
- Reconnaître l'origine d'un import à son écriture
- Couper un programme en modules qui ont un nom clair
- Réussir l'exercice des deux fichiers
@exercice terminal
`facture.js` fait tout. Sépare le calcul : crée `prix.js` qui exporte `total` avec `module.exports`, importe-le dans `facture.js` avec `require`, et supprime la fonction de `facture.js`. Lance `node facture.js > sortie.txt` : le total doit rester 3500.
@avant
{"facture.js":"function total(lignes) {\n  return lignes.reduce((s, l) => s + l.prix * l.quantite, 0);\n}\n\nconst lignes = [{ prix: 500, quantite: 3 }, { prix: 2000, quantite: 1 }];\nconsole.log(\"Total : \" + total(lignes));\n"}
@solution
echo 'const total = (lignes) => lignes.reduce((s, l) => s + l.prix * l.quantite, 0); module.exports = { total };' > prix.js
echo 'const { total } = require("./prix"); const lignes = [{ prix: 500, quantite: 3 }, { prix: 2000, quantite: 1 }]; console.log("Total : " + total(lignes));' > facture.js
node facture.js > sortie.txt
@tests
prix.js exporte total :: contient prix.js module\.exports|exports\.
facture.js l’importe :: contient facture.js require\(["']\./prix(\.js)?["']\)
La fonction n’est plus dans facture.js :: sans facture.js reduce
Le total est toujours 3500 :: contient sortie.txt Total : 3500

# 93 | Introduction à Express
Un serveur web attend des **requêtes** et renvoie des **réponses**. Express rend cela court.
```
import express from "express";
const app = express();

app.get("/", (req, res) => {
  res.send("Bonjour");
});

app.listen(3000, () => console.log("http://localhost:3000"));
```
## Ce que contient une requête
| | Exemple | Où le lire |
|---|---|---|
| méthode | `GET`, `POST` | `req.method` |
| chemin variable | `/membres/7` | `req.params.id` |
| paramètres | `?page=2` | `req.query.page` |
| en-têtes | `Authorization` | `req.get("authorization")` |
| corps | JSON envoyé | `req.body` |
## Ce que tu renvoies
```
res.json({ nom: "Awa" });             // 200 et du JSON
res.status(404).json({ erreur: "Membre introuvable" });
```
Le **code** compte : 200 ça va, 201 créé, 400 demande mal écrite, 401 pas connecté, 403 interdit, 404 introuvable, 500 panne du serveur. Un `200` avec `{ erreur }` trompe tous ceux qui utilisent ton API.
> Une requête reçoit **une** réponse. Après `res.json()`, écris `return`, sinon tu verras « Cannot set headers after they are sent ».
@points
- Démarrer un serveur et l'ouvrir dans le navigateur
- Lire chemin, paramètres et en-têtes
- Choisir le bon code de réponse
- Réussir l'exercice du premier serveur
@exercice node
Dans cet atelier, `requete(app, …)` joue le rôle du navigateur. Crée `app` avec : `GET /` qui répond le texte « Bonjour », `GET /salut/:nom` qui répond `{ message: "Salut Awa" }`, et `GET /double?n=4` qui répond `{ resultat: 8 }`, ou **400** avec `{ erreur }` si `n` n'est pas un nombre.
@depart
import express from "express";

const app = express();

app.get("/", (req, res) => {
  res.send("");
});
@solution
import express from "express";

const app = express();

app.get("/", (req, res) => {
  res.send("Bonjour");
});

app.get("/salut/:nom", (req, res) => {
  res.json({ message: `Salut ${req.params.nom}` });
});

app.get("/double", (req, res) => {
  const n = Number(req.query.n);
  if (!req.query.n || Number.isNaN(n)) return res.status(400).json({ erreur: "n doit être un nombre" });
  res.json({ resultat: n * 2 });
});
@tests
test("L’accueil dit Bonjour", async () => egal((await requete(app, "GET", "/")).corps, "Bonjour"));
test("Le nom vient du chemin", async () => egal((await requete(app, "GET", "/salut/Awa")).corps, { message: "Salut Awa" }));
test("Le double", async () => { const r = await requete(app, "GET", "/double?n=4"); egal([r.statut, r.corps], [200, { resultat: 8 }]); });
test("Une mauvaise demande reçoit 400", async () => { for (const u of ["/double", "/double?n=abc"]) { const r = await requete(app, "GET", u); egal(r.statut, 400); ok(r.corps.erreur, "le message manque"); } });
test("Un chemin inconnu reçoit 404", async () => egal((await requete(app, "GET", "/rien")).statut, 404));

# 94 | Routing
Vingt routes dans un fichier, et on s'y perd. Un **routeur** regroupe celles d'un même sujet.
```
// routes/membres.js
const membres = express.Router();
membres.get("/", liste);
membres.get("/:id", detail);
export default membres;

// app.js
app.use("/api/membres", membres);
```
Dans le routeur, `/` veut dire `/api/membres`. Tu peux déplacer tout le groupe en changeant une ligne.
## L'ordre décide
Express essaie les routes **de haut en bas** et s'arrête à la première qui répond. Ici, `/moi` n'est jamais atteinte : `:id` accepte aussi le mot « moi ».
```
membres.get("/:id", detail);
membres.get("/moi", moi);     // trop tard
```
Place les chemins précis avant les chemins variables.
## Tout est du texte
`req.params.id` vaut `"7"`, pas `7`. `membres.find((m) => m.id === req.params.id)` ne trouve rien : convertis d'abord.
> La page 404 est la **dernière** ligne : `app.use((req, res) => res.status(404)…)`. Elle reçoit tout ce que personne n'a pris.
@points
- Regrouper des routes dans un `Router`
- Placer les chemins précis avant les variables
- Convertir un paramètre de chemin
- Réussir l'exercice du routeur
@exercice node
Crée le routeur `livres` monté sur `/api/livres` : `GET /` rend tous les livres, `GET /recent` rend le livre à l'année la plus grande, `GET /:id` rend le livre ou **404**. Toute autre adresse de l'application rend 404 avec `{ erreur: "Adresse inconnue" }`.
@depart
import express from "express";

const LIVRES = [
  { id: 1, titre: "Verre cassé", annee: 2005 },
  { id: 2, titre: "Petit Piment", annee: 2015 },
  { id: 3, titre: "La vie et demie", annee: 1979 },
];

const app = express();
const livres = express.Router();

livres.get("/:id", (req, res) => {
  res.json(LIVRES.find((l) => l.id === req.params.id));
});

app.use("/api/livres", livres);
@solution
import express from "express";

const LIVRES = [
  { id: 1, titre: "Verre cassé", annee: 2005 },
  { id: 2, titre: "Petit Piment", annee: 2015 },
  { id: 3, titre: "La vie et demie", annee: 1979 },
];

const app = express();
const livres = express.Router();

livres.get("/", (req, res) => res.json(LIVRES));

livres.get("/recent", (req, res) => {
  res.json(LIVRES.toSorted((a, b) => b.annee - a.annee)[0]);
});

livres.get("/:id", (req, res) => {
  const livre = LIVRES.find((l) => l.id === Number(req.params.id));
  if (!livre) return res.status(404).json({ erreur: "Livre introuvable" });
  res.json(livre);
});

app.use("/api/livres", livres);
app.use((req, res) => res.status(404).json({ erreur: "Adresse inconnue" }));
@tests
const va = (u) => requete(app, "GET", u);
test("La liste complète", async () => egal((await va("/api/livres")).corps.length, 3));
test("Un livre par son numéro", async () => egal((await va("/api/livres/3")).corps.titre, "La vie et demie"));
test("/recent n’est pas pris pour un numéro", async () => egal((await va("/api/livres/recent")).corps.id, 2));
test("Un numéro inconnu", async () => egal((await va("/api/livres/99")).statut, 404));
test("Une adresse inconnue", async () => { const r = await va("/nulle-part"); egal([r.statut, r.corps], [404, { erreur: "Adresse inconnue" }]); });

# 95 | Middleware
Un **middleware** est une étape entre la requête et la réponse. Il lit, complète, refuse, ou laisse passer avec `next()`.
```
function journal(req, res, next) {
  console.log(req.method, req.path);
  next();                       // sans lui, la requête reste bloquée
}
app.use(journal);
```
Pense à une suite de portiques : `express.json()` lit le corps, `journal` note le passage, `connecte` vérifie le badge, puis ta route répond.
## Sur une seule route
```
app.delete("/membres/:id", connecte, admin, supprimer);
```
On lit la ligne et on sait exactement qui peut supprimer.
## Transmettre une information
Range-la sur `req` : `req.membre = membre`. Les étapes suivantes la lisent.
## L'ordre, encore
`app.use(express.json())` doit venir **avant** les routes qui lisent `req.body`. Après, `req.body` vaut `undefined`.
> Mesure la durée avec `res.on("finish", …)` : l'événement arrive quand la réponse est partie, quelle que soit la route.
@points
- Écrire un middleware qui laisse passer
- Écrire un middleware qui refuse
- Expliquer pourquoi l'ordre compte
- Réussir l'exercice des trois portiques
@exercice node
Écris trois middlewares. `journal` ajoute `"GET /chemin"` au tableau `notes` pour chaque requête. `connecte` lit l'en-tête `x-membre` : absent → **401**, sinon `req.membre` prend sa valeur. `limite(n)` rend un middleware qui répond **429** à partir de la requête *n + 1* du même `req.ip`. Applique `journal` partout, `connecte` à `/moi` et `limite(2)` à `/devine`.
@depart
import express from "express";

const notes = [];
const app = express();

app.get("/moi", (req, res) => res.json({ membre: req.membre }));
app.get("/devine", (req, res) => res.json({ essai: true }));
@solution
import express from "express";

const notes = [];
const app = express();

function journal(req, res, next) {
  notes.push(`${req.method} ${req.path}`);
  next();
}

function connecte(req, res, next) {
  const membre = req.get("x-membre");
  if (!membre) return res.status(401).json({ erreur: "Connecte-toi" });
  req.membre = membre;
  next();
}

function limite(n) {
  const passages = new Map();
  return (req, res, next) => {
    const vus = (passages.get(req.ip) ?? 0) + 1;
    passages.set(req.ip, vus);
    if (vus > n) return res.status(429).json({ erreur: "Trop d'essais" });
    next();
  };
}

app.use(journal);
app.get("/moi", connecte, (req, res) => res.json({ membre: req.membre }));
app.get("/devine", limite(2), (req, res) => res.json({ essai: true }));
@tests
test("Sans badge : 401", async () => egal((await requete(app, "GET", "/moi")).statut, 401));
test("Avec badge : la route le reçoit", async () => egal((await requete(app, "GET", "/moi", { entetes: { "X-Membre": "awa" } })).corps, { membre: "awa" }));
test("La troisième demande est refusée", async () => { const s = []; for (let i = 0; i < 3; i += 1) s.push((await requete(app, "GET", "/devine")).statut); egal(s, [200, 200, 429]); });
test("/moi n’est pas limitée", async () => { for (let i = 0; i < 4; i += 1) await requete(app, "GET", "/moi"); egal((await requete(app, "GET", "/moi", { entetes: { "x-membre": "a" } })).statut, 200); });
test("Le journal a tout noté", () => { egal(notes[0], "GET /moi"); egal(notes.filter((n) => n === "GET /devine").length, 3); });

# 96 | API REST
REST est une manière commune d'organiser une API : des **noms** dans l'adresse, l'**action** dans la méthode.
| Action | Méthode et adresse | Réponse |
|---|---|---|
| lister | `GET /taches` | 200 |
| lire une | `GET /taches/7` | 200 ou 404 |
| créer | `POST /taches` | 201 et l'objet créé |
| modifier | `PATCH /taches/7` | 200 |
| remplacer | `PUT /taches/7` | 200 |
| supprimer | `DELETE /taches/7` | 204, sans corps |
`POST /creerTache` ou `GET /supprimer?id=7` sont de mauvais signes. Un `GET` ne modifie **jamais** rien : le navigateur ou un moteur de recherche peut le rejouer tout seul.
## Idempotence
Répéter un `PUT` ou un `DELETE` donne le même état final. Répéter un `POST` crée deux tâches. C'est pourquoi un client peut réessayer sans crainte un `PUT`, pas un `POST`.
## N'accepter que le prévu
```
const { titre, faite } = req.body;           // bien
Object.assign(tache, req.body);              // dangereux : { "admin": true }
```
> Rends toujours des erreurs de la même forme, par exemple `{ erreur: "…" }`. L'interface saura quoi afficher sans deviner.
@points
- Nommer des adresses avec des noms, pas des verbes
- Rendre 201 et 204 au bon moment
- Expliquer ce qu'est une méthode idempotente
- Réussir l'exercice des tâches
@exercice node
Écris l'API complète des tâches sur `/taches` : lister, créer (`titre` obligatoire, sinon 400 ; `faite` vaut `false`), modifier avec `PATCH` (seulement `titre` et `faite`), supprimer (204). Un numéro inconnu rend 404. Les numéros commencent à 1.
@depart
import express from "express";

const app = express();
app.use(express.json());

const taches = [];

app.post("/taches", (req, res) => {
  taches.push(req.body);
  res.json(req.body);
});
@solution
import express from "express";

const app = express();
app.use(express.json());

const taches = [];
let suivant = 1;

function trouver(req, res, next) {
  req.tache = taches.find((t) => t.id === Number(req.params.id));
  if (!req.tache) return res.status(404).json({ erreur: "Tâche introuvable" });
  next();
}

app.get("/taches", (req, res) => res.json(taches));

app.post("/taches", (req, res) => {
  const titre = req.body?.titre?.trim();
  if (!titre) return res.status(400).json({ erreur: "Le titre manque" });
  const tache = { id: suivant++, titre, faite: false };
  taches.push(tache);
  res.status(201).json(tache);
});

app.patch("/taches/:id", trouver, (req, res) => {
  const { titre, faite } = req.body;
  if (titre !== undefined) req.tache.titre = titre;
  if (faite !== undefined) req.tache.faite = faite;
  res.json(req.tache);
});

app.delete("/taches/:id", trouver, (req, res) => {
  taches.splice(taches.indexOf(req.tache), 1);
  res.status(204).end();
});
@tests
const va = (m, u, corps) => requete(app, m, u, { corps });
test("Créer rend 201 et l’objet complet", async () => { const r = await va("POST", "/taches", { titre: "Réviser", admin: true }); egal([r.statut, r.corps], [201, { id: 1, titre: "Réviser", faite: false }]); });
test("Sans titre : 400", async () => { egal((await va("POST", "/taches", {})).statut, 400); egal((await va("GET", "/taches")).corps.length, 1); });
test("PATCH change seulement ce qui est donné", async () => egal((await va("PATCH", "/taches/1", { faite: true })).corps, { id: 1, titre: "Réviser", faite: true }));
test("PATCH ignore les champs imprévus", async () => egal((await va("PATCH", "/taches/1", { id: 99, admin: true })).corps, { id: 1, titre: "Réviser", faite: true }));
test("Un numéro inconnu : 404", async () => { egal((await va("PATCH", "/taches/9", {})).statut, 404); egal((await va("DELETE", "/taches/9")).statut, 404); });
test("Supprimer rend 204 et vide la liste", async () => { egal((await va("DELETE", "/taches/1")).statut, 204); egal((await va("GET", "/taches")).corps, []); });

# 97 | Postman et les essais d'API
Le navigateur ne sait taper que des `GET`. Postman, Bruno, l'extension REST Client ou `curl` envoient n'importe quelle requête : c'est ton banc d'essai.
```
curl -i -X POST http://localhost:3000/taches \
  -H "Content-Type: application/json" \
  -d '{"titre":"Réviser"}'
```
`-i` montre les en-têtes de la réponse. Sans `Content-Type`, `express.json()` ne lit pas le corps : c'est l'oubli le plus courant.
## Ranger ses requêtes
Une **collection** garde les requêtes, un **environnement** garde les variables (`{{adresse}}`, `{{jeton}}`) : la même collection marche en local et en ligne. Enregistre-la dans le dépôt, sans les secrets.
## Vérifier, pas regarder
Dans l'onglet *Scripts*, chaque requête peut contrôler sa réponse. Lancer la collection devient un test complet.
```
pm.test("la tâche est créée", () => {
  pm.response.to.have.status(201);
  pm.expect(pm.response.json().id).to.be.a("number");
});
```
## Les quatre questions
Pour chaque route : la demande correcte, la demande incomplète, sans être connecté, et avec un identifiant qui n'existe pas.
> Dans l'onglet Réseau du navigateur, « Copier comme cURL » rejoue exactement une requête qui pose problème.
@points
- Envoyer un `POST` avec le bon en-tête
- Ranger des variables dans un environnement
- Écrire un contrôle automatique sur une réponse
- Réussir l'exercice du client d'essai
@exercice js
Écris un petit Postman. `remplir(texte, variables)` remplace chaque `{{nom}}` et lève une erreur nommant la variable absente. `essayer(requete, variables)` envoie `{ methode, url, corps }` avec `fetch` (JSON et son en-tête s'il y a un corps) et rend `{ statut, corps }`, sans échouer si la réponse est vide.
@avant
window.__appels = serveur({
  "POST http://localhost:3000/taches": ({ body, headers }) => (headers["content-type"]?.includes("application/json") ? new Response(JSON.stringify({ id: 1, ...body }), { status: 201 }) : new Response("{}", { status: 400 })),
  "DELETE http://localhost:3000/taches/1": () => new Response(null, { status: 204 }),
});
@depart
function remplir(texte, variables) {
  return texte;
}

async function essayer({ methode, url, corps }, variables = {}) {
  const r = await fetch(url);
  return { statut: r.status, corps: await r.json() };
}
@solution
function remplir(texte, variables) {
  return texte.replace(/\{\{(\w+)\}\}/g, (_, nom) => {
    if (!(nom in variables)) throw new Error(`Variable absente : ${nom}`);
    return variables[nom];
  });
}

async function essayer({ methode, url, corps }, variables = {}) {
  const options = { method: methode };
  if (corps !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = remplir(JSON.stringify(corps), variables);
  }
  const r = await fetch(remplir(url, variables), options);
  const texte = await r.text();
  return { statut: r.status, corps: texte ? JSON.parse(texte) : null };
}
@tests
const env = { adresse: "http://localhost:3000", titre: "Réviser" };
test("Les variables sont remplacées", () => egal(remplir("{{adresse}}/x/{{titre}}", env), "http://localhost:3000/x/Réviser"));
test("Une variable absente est nommée", async () => { const e = await leve(() => remplir("{{jeton}}", env)); ok(e.message.includes("jeton"), e.message); });
test("Un POST part avec son corps et son en-tête", async () => egal(await essayer({ methode: "POST", url: "{{adresse}}/taches", corps: { titre: "{{titre}}" } }, env), { statut: 201, corps: { id: 1, titre: "Réviser" } }));
test("Une réponse vide ne casse rien", async () => egal(await essayer({ methode: "DELETE", url: "{{adresse}}/taches/1" }, env), { statut: 204, corps: null }));

# 98 | Architecture MVC
Une route qui lit la demande, vérifie, calcule, écrit en base et prépare la réponse ne se teste pas et ne se relit pas. On sépare les rôles.
| Couche | Son rôle | Connaît `req` et `res` ? |
|---|---|---|
| **Routes** | relier une adresse à un contrôleur | oui |
| **Contrôleur** | lire la demande, choisir le code de réponse | oui |
| **Service** | les règles du métier | non |
| **Modèle** (dépôt) | lire et écrire les données | non |
```
src/
  routes/commandes.js
  controleurs/commandes.js
  services/commandes.js
  modeles/commandes.js
```
« MVC » vient des sites où la **Vue** est une page HTML. Pour une API, la vue, c'est le JSON.
## Pourquoi c'est rentable
Le service se teste sans serveur ni base : une fonction, une entrée, une sortie. Et si tu changes de base de données, seul le modèle bouge.
## Donner les dépendances
```
export const creerService = (modele) => ({
  async commander(produitId, quantite) { … },
});
```
Le service **reçoit** son modèle. En test, tu lui donnes un faux.
> N'invente pas ces couches pour trois routes. Commence simple, sépare quand un fichier fait mal.
@points
- Dire quelle couche connaît `req` et `res`
- Déplacer une règle métier dans un service
- Donner un faux modèle à un service
- Réussir l'exercice des couches
@exercice node
Sépare les rôles. `creerService(modele)` a `commander(produitId, quantite)` : lève une erreur avec `statut` 404 si le produit n'existe pas, 409 si le stock manque, sinon diminue le stock avec `modele.changerStock(id, stock)` et rend `{ produit, quantite, total }`. `creerControleur(service)` rend `(req, res)` : 201 avec la commande, ou le `statut` de l'erreur avec `{ erreur }`. Le service ne touche ni `req` ni `res`.
@depart
export const creerService = (modele) => ({
  async commander(produitId, quantite) {
    return null;
  },
});

export const creerControleur = (service) => async (req, res) => {
  res.json(await service.commander(req.body.produit, req.body.quantite));
};
@solution
const refus = (statut, message) => Object.assign(new Error(message), { statut });

export const creerService = (modele) => ({
  async commander(produitId, quantite) {
    const produit = await modele.trouver(produitId);
    if (!produit) throw refus(404, "Produit introuvable");
    if (produit.stock < quantite) throw refus(409, `Il en reste ${produit.stock}`);
    await modele.changerStock(produitId, produit.stock - quantite);
    return { produit: produit.nom, quantite, total: produit.prix * quantite };
  },
});

export const creerControleur = (service) => async (req, res) => {
  try {
    res.status(201).json(await service.commander(req.body.produit, req.body.quantite));
  } catch (erreur) {
    if (!erreur.statut) throw erreur;
    res.status(erreur.statut).json({ erreur: erreur.message });
  }
};
@tests
const express = require("express");
const rayon = { 1: { nom: "Café", prix: 500, stock: 3 } };
const modele = { trouver: async (id) => rayon[id] && { ...rayon[id] }, changerStock: async (id, stock) => { rayon[id].stock = stock; } };
const service = creerService(modele);
const app = express(); app.use(express.json()); app.post("/commandes", creerControleur(service));
test("Le service commande, sans serveur", async () => { egal(await service.commander(1, 2), { produit: "Café", quantite: 2, total: 1000 }); egal(rayon[1].stock, 1); });
test("Stock insuffisant : 409, et rien ne bouge", async () => { const e = await leve(() => service.commander(1, 5)); egal(e.statut, 409); egal(rayon[1].stock, 1); });
test("Le contrôleur répond 201", async () => { const r = await requete(app, "POST", "/commandes", { corps: { produit: 1, quantite: 1 } }); egal([r.statut, r.corps.total], [201, 500]); });
test("Le contrôleur traduit les refus", async () => { const s = []; for (const produit of [9, 1]) { const r = await requete(app, "POST", "/commandes", { corps: { produit, quantite: 1 } }); s.push(r.statut); ok(r.corps.erreur, "message absent"); } egal(s, [404, 409]); });

# 99 | Gestion d'erreurs Express
Il y a deux sortes d'erreurs. **Prévues** : membre introuvable, stock vide. On répond clairement. **Imprévues** : un bug, la base tombée. On note tout de notre côté et on dit peu à la personne.
## Un seul endroit pour répondre
Un middleware à **quatre** paramètres reçoit toutes les erreurs. Il se place après les routes.
```
app.use((erreur, req, res, next) => {
  const statut = erreur.statut ?? 500;
  if (statut === 500) console.error(erreur);
  res.status(statut).json({ erreur: statut === 500 ? "Panne de notre côté" : erreur.message });
});
```
Oublie `next` dans la liste et Express le prend pour un middleware ordinaire : il compte les paramètres.
## Une classe pour les erreurs prévues
```
class ErreurHttp extends Error {
  constructor(statut, message) {
    super(message);
    this.statut = statut;
  }
}
throw new ErreurHttp(404, "Membre introuvable");
```
## Et les fonctions asynchrones ?
Express 5 transmet tout seul une promesse rejetée. Avec Express 4, il faut `try/catch` et `next(erreur)`, ou la requête reste suspendue.
> N'envoie jamais `erreur.stack` ni le message d'une erreur 500 : il peut contenir un chemin, une requête SQL, une adresse interne.
@points
- Distinguer erreurs prévues et imprévues
- Écrire le middleware à quatre paramètres
- Dire ce qu'on ne montre jamais
- Réussir l'exercice des erreurs
@exercice node
Écris `ErreurHttp` et le middleware `erreurs`, placé au bon endroit. Prévue : son statut et son message. Imprévue : 500, « Panne de notre côté », et l'erreur ajoutée au tableau `journal`. Un corps JSON illisible (`erreur.type === "entity.parse.failed"`) rend 400 « JSON illisible ».
@depart
import express from "express";

const journal = [];

class ErreurHttp extends Error {}

const app = express();
app.use(express.json());

app.get("/membres/:id", async (req, res) => {
  if (req.params.id !== "1") throw new ErreurHttp(404, "Membre introuvable");
  res.json({ id: 1 });
});
app.get("/panne", async () => {
  throw new Error("connexion refusée à 10.0.0.4");
});
app.post("/echo", (req, res) => res.json(req.body));
@solution
import express from "express";

const journal = [];

class ErreurHttp extends Error {
  constructor(statut, message) {
    super(message);
    this.statut = statut;
  }
}

const app = express();
app.use(express.json());

app.get("/membres/:id", async (req, res) => {
  if (req.params.id !== "1") throw new ErreurHttp(404, "Membre introuvable");
  res.json({ id: 1 });
});
app.get("/panne", async () => {
  throw new Error("connexion refusée à 10.0.0.4");
});
app.post("/echo", (req, res) => res.json(req.body));

function erreurs(erreur, req, res, next) {
  if (erreur.type === "entity.parse.failed") return res.status(400).json({ erreur: "JSON illisible" });
  if (erreur instanceof ErreurHttp) return res.status(erreur.statut).json({ erreur: erreur.message });
  journal.push(erreur);
  res.status(500).json({ erreur: "Panne de notre côté" });
}
app.use(erreurs);
@tests
test("Sans erreur, rien ne change", async () => egal((await requete(app, "GET", "/membres/1")).statut, 200));
test("Une erreur prévue garde son message", async () => { const r = await requete(app, "GET", "/membres/8"); egal([r.statut, r.corps], [404, { erreur: "Membre introuvable" }]); egal(journal.length, 0, "journal"); });
test("Une panne ne révèle rien", async () => { const r = await requete(app, "GET", "/panne"); egal([r.statut, r.corps], [500, { erreur: "Panne de notre côté" }]); });
test("Mais elle est notée", () => ok(journal[0]?.message.includes("10.0.0.4"), "le journal est vide"));
test("Un JSON abîmé rend 400", async () => { const r = await requete(app, "POST", "/echo", { brut: "{abîmé" }); egal([r.statut, r.corps], [400, { erreur: "JSON illisible" }]); });

# 100 | Validation
Tout ce qui arrive de l'extérieur est suspect : corps, paramètres, en-têtes. Le formulaire vérifie déjà ? N'importe qui peut envoyer une requête sans passer par lui.
## Décrire plutôt que tester
Une série de `if` s'oublie. Un **schéma** décrit la forme attendue ; une bibliothèque comme Zod le vérifie et rend des données propres.
```
const Membre = z.object({
  nom: z.string().trim().min(2).max(60),
  age: z.number().int().min(13),
  site: z.url().optional(),
});
const resultat = Membre.safeParse(req.body);
if (!resultat.success) return res.status(400).json({ champs: … });
```
## Trois principes
1. **Liste autorisée** : on garde les champs connus, on jette le reste. `{ "role": "admin" }` ne passe pas.
2. **Toutes les erreurs d'un coup**, par champ : la personne corrige une seule fois.
3. **Des limites partout** : longueur d'un texte, taille d'une liste, taille du corps. Sinon quelqu'un enverra 50 Mo.
## Au bon endroit
Vérifie à l'entrée, une fois. Derrière, le code peut faire confiance.
> Vérifier n'est pas nettoyer. Refuse un e-mail faux ; ne le « répare » pas en devinant.
@points
- Expliquer pourquoi le serveur revérifie
- Rendre toutes les erreurs, par champ
- Jeter les champs inconnus
- Réussir l'exercice du validateur
@exercice js
Construis un mini-Zod. Un schéma associe chaque champ à une règle `{ type, min, max, facultatif }`. `valider(schema, donnees)` rend `{ ok: true, valeur }` avec les **seuls champs connus** (textes sans espaces autour), ou `{ ok: false, erreurs: { champ: message } }`. Messages : « manque », « doit être du type string », « trop court », « trop long », « trop petit », « trop grand ». `min` et `max` portent sur la longueur d'un texte ou la valeur d'un nombre. `donnees` peut être n'importe quoi.
@depart
function valider(schema, donnees) {
  return { ok: true, valeur: donnees };
}
@solution
function verifierChamp(regle, valeur) {
  if (valeur === undefined || valeur === null || valeur === "") return regle.facultatif ? null : "manque";
  if (typeof valeur !== regle.type || Number.isNaN(valeur)) return `doit être du type ${regle.type}`;
  const texte = regle.type === "string";
  const mesure = texte ? valeur.length : valeur;
  if (regle.min !== undefined && mesure < regle.min) return texte ? "trop court" : "trop petit";
  if (regle.max !== undefined && mesure > regle.max) return texte ? "trop long" : "trop grand";
  return null;
}

function valider(schema, donnees) {
  const source = typeof donnees === "object" && donnees !== null ? donnees : {};
  const valeur = {};
  const erreurs = {};
  for (const [champ, regle] of Object.entries(schema)) {
    const brut = Object.hasOwn(source, champ) ? source[champ] : undefined;
    const propre = typeof brut === "string" ? brut.trim() : brut;
    const erreur = verifierChamp(regle, propre);
    if (erreur) erreurs[champ] = erreur;
    else if (propre !== undefined && propre !== null && propre !== "") valeur[champ] = propre;
  }
  return Object.keys(erreurs).length ? { ok: false, erreurs } : { ok: true, valeur };
}
@tests
const S = { nom: { type: "string", min: 2, max: 10 }, age: { type: "number", min: 13, max: 120 }, site: { type: "string", facultatif: true } };
test("Des données correctes, nettoyées", () => egal(valider(S, { nom: " Awa ", age: 20 }), { ok: true, valeur: { nom: "Awa", age: 20 } }));
test("Les champs inconnus tombent", () => egal(valider(S, { nom: "Awa", age: 20, role: "admin" }).valeur, { nom: "Awa", age: 20 }));
test("Toutes les erreurs d’un coup", () => egal(valider(S, { nom: "A", age: 5 }).erreurs, { nom: "trop court", age: "trop petit" }));
test("Absent ou d’un autre type", () => egal(valider(S, { age: "20" }).erreurs, { nom: "manque", age: "doit être du type number" }));
test("Trop long, trop grand", () => egal(valider(S, { nom: "Constantinople", age: 300 }).erreurs, { nom: "trop long", age: "trop grand" }));
test("N’importe quoi ne casse rien", () => { for (const d of [null, undefined, "x", 3, []]) egal(valider(S, d).ok, false); });

# 101 | JWT
HTTP oublie tout entre deux requêtes. Pour reconnaître une personne, on lui donne une preuve qu'elle présente à chaque fois. Un **JWT** est une preuve signée.
```
eyJhbGciOi…   .   eyJpZCI6N…   .   3hK9sPq…
  en-tête          contenu          signature
```
```
const jeton = jwt.sign({ id: 7 }, process.env.JWT_SECRET, { expiresIn: "15m" });
const { id } = jwt.verify(jeton, process.env.JWT_SECRET); // lève si faux ou périmé
```
## Signé ne veut pas dire caché
Le contenu est lisible par tous : c'est du base64. N'y mets ni mot de passe ni donnée privée. La signature garantit seulement que **personne ne l'a modifié**.
## Où le garder côté navigateur
Dans un cookie `HttpOnly`, `Secure`, `SameSite=Lax` : aucun script ne peut le lire. Dans `localStorage`, un seul script malveillant suffit à le voler.
## Sa limite
Un JWT reste valable jusqu'à son expiration, même après une déconnexion. D'où une durée courte, avec un jeton de renouvellement qu'on peut annuler en base.
> Pour un site classique, une **session** (un identifiant au hasard, vérifié en base) est plus simple et se coupe tout de suite. Le JWT brille quand plusieurs services doivent vérifier sans se parler.
@points
- Décoder un JWT et constater que tout se lit
- Dire où le garder, et pourquoi
- Expliquer sa limite à la déconnexion
- Réussir l'exercice de la signature
@exercice node
Fabrique et vérifie un JWT à la main avec `crypto`, sans la bibliothèque. `signer(contenu, secret)` rend `entete.contenu.signature` (JSON en base64url, HMAC SHA-256). `lire(jeton, secret)` rend le contenu, ou `null` si la signature est fausse, si `exp` (en secondes) est passé, ou si le jeton est mal formé. Compare les signatures avec `timingSafeEqual`.
@depart
import crypto from "node:crypto";

const coder = (objet) => Buffer.from(JSON.stringify(objet)).toString("base64url");

export function signer(contenu, secret) {
  return `${coder({ alg: "HS256", typ: "JWT" })}.${coder(contenu)}.signature`;
}

export function lire(jeton, secret) {
  return JSON.parse(Buffer.from(jeton.split(".")[1], "base64url").toString());
}
@solution
import crypto from "node:crypto";

const coder = (objet) => Buffer.from(JSON.stringify(objet)).toString("base64url");
const sceau = (texte, secret) => crypto.createHmac("sha256", secret).update(texte).digest();

export function signer(contenu, secret) {
  const texte = `${coder({ alg: "HS256", typ: "JWT" })}.${coder(contenu)}`;
  return `${texte}.${sceau(texte, secret).toString("base64url")}`;
}

export function lire(jeton, secret) {
  const parties = String(jeton).split(".");
  if (parties.length !== 3) return null;
  try {
    const attendue = sceau(`${parties[0]}.${parties[1]}`, secret);
    const recue = Buffer.from(parties[2], "base64url");
    if (recue.length !== attendue.length || !crypto.timingSafeEqual(recue, attendue)) return null;
    const contenu = JSON.parse(Buffer.from(parties[1], "base64url").toString());
    return contenu.exp !== undefined && contenu.exp <= Date.now() / 1000 ? null : contenu;
  } catch {
    return null;
  }
}
@tests
const jwt = require("jsonwebtoken");
const demain = Math.floor(Date.now() / 1000) + 86400;
test("Un jeton signé se relit", () => egal(lire(signer({ id: 7 }, "s1"), "s1"), { id: 7 }));
test("La bibliothèque officielle l’accepte", () => egal(jwt.verify(signer({ id: 7, exp: demain }, "s1"), "s1").id, 7));
test("Un autre secret est refusé", () => egal(lire(signer({ id: 7 }, "s1"), "s2"), null));
test("Un contenu modifié est refusé", () => { const [a, , c] = signer({ id: 7 }, "s1").split("."); egal(lire(`${a}.${coder({ id: 1 })}.${c}`, "s1"), null); });
test("Un jeton périmé est refusé", () => egal(lire(signer({ id: 7, exp: 1000 }, "s1"), "s1"), null));
test("N’importe quoi est refusé sans planter", () => { for (const x of ["", "a.b", "a.b.c", null, undefined]) egal(lire(x, "s1"), null); });

# 102 | API de connexion
La route la plus attaquée d'un site. Elle fait peu de choses, et chacune compte.
```
app.post("/connexion", limite(5), async (req, res) => {
  const { email, mdp } = req.body;
  const membre = await trouverParEmail(email);
  const bon = await verifier(mdp, membre?.empreinte ?? EMPREINTE_BIDON);
  if (!membre || !bon) return res.status(401).json({ erreur: "E-mail ou mot de passe incorrect" });
  ouvrirSession(res, membre);
  res.json({ id: membre.id, nom: membre.nom });
});
```
## Pourquoi vérifier une empreinte bidon
Sans elle, un e-mail inconnu répond en 1 ms, un e-mail connu en 100 ms. En mesurant le temps, on devine qui est inscrit. On fait donc le même travail dans les deux cas.
## Ne renvoyer que le nécessaire
`res.json(membre)` enverrait aussi l'empreinte du mot de passe. Choisis les champs un par un.
## Limiter les essais
Cinq essais par quart d'heure, comptés par adresse e-mail **et** par IP. Au-delà : 429, avec `Retry-After`.
> Utilise `email.trim().toLowerCase()` à l'inscription comme à la connexion. Sinon « Awa@… » ne pourra jamais entrer.
@points
- Répondre la même chose quel que soit le problème
- Choisir les champs renvoyés
- Limiter les essais
- Réussir l'exercice de connexion
@exercice node
Complète `POST /connexion`. `verifier(mdp, empreinte)` (fourni) dit si le mot de passe correspond. Bon : 200, `{ id, nom }` seulement, et un cookie `session` avec `HttpOnly`, `Secure` et `SameSite=Lax`. Sinon : 401 et le même message, en appelant `verifier` **dans tous les cas**. L'e-mail ignore majuscules et espaces. Après 5 échecs sur un e-mail : 429.
@avant
window.__verifs = 0;
window.verifier = async (mdp, empreinte) => { window.__verifs += 1; return empreinte === `h(${mdp})`; };
@depart
import express from "express";
import crypto from "node:crypto";

const MEMBRES = [{ id: 1, nom: "Awa", email: "awa@exemple.cg", empreinte: "h(mangue bleue)" }];

const app = express();
app.use(express.json());

app.post("/connexion", async (req, res) => {
  const membre = MEMBRES.find((m) => m.email === req.body.email);
  if (!membre) return res.status(404).json({ erreur: "Compte inconnu" });
  res.json(membre);
});
@solution
import express from "express";
import crypto from "node:crypto";

const MEMBRES = [{ id: 1, nom: "Awa", email: "awa@exemple.cg", empreinte: "h(mangue bleue)" }];
const echecs = new Map();

const app = express();
app.use(express.json());

app.post("/connexion", async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  if ((echecs.get(email) ?? 0) >= 5) return res.status(429).json({ erreur: "Trop d'essais, attends un peu" });

  const membre = MEMBRES.find((m) => m.email === email);
  const bon = await verifier(String(req.body?.mdp ?? ""), membre?.empreinte ?? "h(personne)-bidon");
  if (!membre || !bon) {
    echecs.set(email, (echecs.get(email) ?? 0) + 1);
    return res.status(401).json({ erreur: "E-mail ou mot de passe incorrect" });
  }
  echecs.delete(email);
  res.cookie("session", crypto.randomBytes(32).toString("hex"), { httpOnly: true, secure: true, sameSite: "Lax" });
  res.json({ id: membre.id, nom: membre.nom });
});
@tests
const entre = (email, mdp) => requete(app, "POST", "/connexion", { corps: { email, mdp } });
test("Le bon mot de passe ouvre", async () => { const r = await entre(" AWA@exemple.cg ", "mangue bleue"); egal([r.statut, r.corps], [200, { id: 1, nom: "Awa" }]); });
test("Le cookie est protégé", async () => { const c = (await entre("awa@exemple.cg", "mangue bleue")).entetes["set-cookie"] ?? ""; for (const mot of ["session=", "HttpOnly", "Secure", "SameSite=Lax"]) ok(c.includes(mot), `${mot} manque`); });
test("Inconnu ou faux : même réponse", async () => { const a = await entre("qui@exemple.cg", "x"); const b = await entre("awa@exemple.cg", "x"); egal([a.statut, a.corps], [b.statut, b.corps]); egal(a.statut, 401); });
test("Le même travail pour un inconnu", async () => { __verifs = 0; await entre("autre@exemple.cg", "x"); egal(__verifs, 1, "appels à verifier"); });
test("Le sixième essai est refusé", async () => { const s = []; for (let i = 0; i < 6; i += 1) s.push((await entre("cible@exemple.cg", "x")).statut); egal(s, [401, 401, 401, 401, 401, 429]); });
test("Un corps vide ne casse rien", async () => egal((await requete(app, "POST", "/connexion")).statut, 401));

# 103 | API d'inscription
Créer un compte, c'est valider, vérifier que l'e-mail est libre, hacher le mot de passe, enregistrer, et ne rien dire de trop.
```
app.post("/inscription", async (req, res) => {
  const { ok, valeur, erreurs } = valider(Compte, req.body);
  if (!ok) return res.status(400).json({ erreurs });
  try {
    const membre = await creer({ ...valeur, empreinte: await hacher(valeur.mdp) });
    res.status(201).json({ id: membre.id, nom: membre.nom });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ erreurs: { email: "déjà utilisé" } });
    throw e;
  }
});
```
## La course entre deux inscriptions
« Je cherche l'e-mail, il est libre, je crée » : deux requêtes au même instant passent toutes les deux. Seule la **base** peut trancher, avec un index unique. Laisse-la refuser et attrape l'erreur.
## Jamais le rôle dans le corps
Le serveur décide du rôle. Si `role` vient de la requête, tout le monde devient administrateur.
## Confirmer l'adresse
Envoie un lien avec un jeton au hasard, valable 24 heures, à usage unique. Garde son **empreinte** en base, pas le jeton lui-même.
> « Cet e-mail est déjà utilisé » révèle qui est inscrit. Sur un site sensible, réponds toujours « Regarde tes messages », et écris à la personne si elle avait déjà un compte.
@points
- Laisser la base garantir l'unicité
- Fixer le rôle côté serveur
- Rendre 201 sans le mot de passe
- Réussir l'exercice d'inscription
@exercice node
Écris `POST /inscription`. 400 et `erreurs` par champ : `nom` (2 lettres au moins), `email` (contient `@`), `mdp` (12 caractères au moins). E-mail déjà pris : 409. Réussi : 201, `{ id, nom }`. Enregistre avec `base.creer(…)` (fournie : elle lève une erreur de `code` 11000 en cas de doublon) : e-mail en minuscules, `empreinte: hacher(mdp)`, `role: "membre"`, **jamais** le mot de passe en clair.
@avant
window.hacher = (mdp) => `h(${mdp.length})`;
window.base = { lignes: [], async creer(m) { await new Promise((r) => setTimeout(r, 10)); if (this.lignes.some((x) => x.email === m.email)) throw Object.assign(new Error("E11000"), { code: 11000 }); const x = { id: this.lignes.length + 1, ...m }; this.lignes.push(x); return x; } };
@depart
import express from "express";

const app = express();
app.use(express.json());

app.post("/inscription", async (req, res) => {
  const membre = await base.creer(req.body);
  res.json(membre);
});
@solution
import express from "express";

const app = express();
app.use(express.json());

app.post("/inscription", async (req, res) => {
  const { nom, email, mdp } = req.body ?? {};
  const propre = { nom: String(nom ?? "").trim(), email: String(email ?? "").trim().toLowerCase(), mdp: String(mdp ?? "") };

  const erreurs = {};
  if (propre.nom.length < 2) erreurs.nom = "2 lettres au moins";
  if (!/^[^@\s]+@[^@\s]+$/.test(propre.email)) erreurs.email = "adresse incomplète";
  if (propre.mdp.length < 12) erreurs.mdp = "12 caractères au moins";
  if (Object.keys(erreurs).length) return res.status(400).json({ erreurs });

  try {
    const membre = await base.creer({ nom: propre.nom, email: propre.email, empreinte: hacher(propre.mdp), role: "membre" });
    res.status(201).json({ id: membre.id, nom: membre.nom });
  } catch (erreur) {
    if (erreur.code !== 11000) throw erreur;
    res.status(409).json({ erreurs: { email: "déjà utilisé" } });
  }
});
@tests
const inscrit = (corps) => requete(app, "POST", "/inscription", { corps });
const bon = { nom: "Awa", email: "Awa@Exemple.cg", mdp: "mangue bleue du toit" };
test("Trois champs faux, trois erreurs", async () => { const r = await inscrit({ nom: "A", email: "awa", mdp: "court" }); egal([r.statut, Object.keys(r.corps.erreurs)], [400, ["nom", "email", "mdp"]]); });
test("Un corps vide est refusé proprement", async () => egal((await requete(app, "POST", "/inscription")).statut, 400));
test("Réussi : 201 sans rien de trop", async () => { const r = await inscrit({ ...bon, role: "admin" }); egal([r.statut, r.corps], [201, { id: 1, nom: "Awa" }]); });
test("Le mot de passe n’est pas enregistré", () => { ok(!JSON.stringify(base.lignes).includes("mangue"), "le mot de passe est en clair"); egal(base.lignes[0].empreinte, "h(20)"); });
test("Personne ne choisit son rôle", () => egal(base.lignes[0].role, "membre"));
test("Deux inscriptions au même instant : une seule passe", async () => { const s = (await Promise.all([inscrit({ ...bon, email: "b@x.cg" }), inscrit({ ...bon, email: "B@x.cg" })])).map((r) => r.statut).sort(); egal(s, [201, 409]); });

# 104 | Hachage de mots de passe
On ne garde **jamais** un mot de passe. On garde son **empreinte** : un calcul qui ne se fait que dans un sens. À la connexion, on refait le calcul et on compare.
## Hacher ou chiffrer ?
Chiffrer se défait avec une clé. Hacher ne se défait pas. Si ta base est volée, une empreinte bien faite ne donne pas le mot de passe.
## Pourquoi SHA-256 ne suffit pas
Il est **trop rapide** : une carte graphique en calcule des milliards par seconde et essaie toute une liste de mots de passe volés. Il faut un calcul lent exprès : **Argon2id** de préférence, sinon scrypt, bcrypt ou PBKDF2.
```
import { hash, verify } from "@node-rs/argon2";
const empreinte = await hash(mdp);
const bon = await verify(empreinte, mdp);
```
## Le sel
Deux personnes ont choisi `azerty`. Sans sel, elles ont la même empreinte. Un **sel**, au hasard et différent pour chacune, rend les empreintes différentes et les listes préparées inutiles. Il n'est pas secret : on le range à côté.
## Garder les réglages avec l'empreinte
```
pbkdf2$1000$3f9a…$b81c…
```
Dans trois ans, tu augmenteras le nombre de tours. Les anciennes empreintes se lisent encore, et se refont à la prochaine connexion.
> Dans l'atelier, 1 000 tours suffisent pour apprendre. En vrai, avec PBKDF2-SHA256, compte au moins 600 000 tours.
@points
- Expliquer la différence entre hacher et chiffrer
- Dire à quoi sert le sel
- Dire pourquoi un hachage lent protège
- Réussir l'exercice du hachage
@exercice node
Écris `hacher(mdp)` qui rend `pbkdf2$TOURS$SEL$EMPREINTE` (sel de 16 octets et empreinte de 32 octets, en hexadécimal) et `verifier(mdp, garde)`. La comparaison utilise `timingSafeEqual`. `verifier` lit le nombre de tours **dans la valeur gardée**, et rend `false` si elle est illisible.
@depart
import crypto from "node:crypto";

const TOURS = 1000;

export function hacher(mdp) {
  return crypto.createHash("sha256").update(mdp).digest("hex");
}

export function verifier(mdp, garde) {
  return hacher(mdp) === garde;
}
@solution
import crypto from "node:crypto";

const TOURS = 1000;

const calculer = (mdp, sel, tours) => crypto.pbkdf2Sync(mdp, sel, tours, 32, "sha256");

export function hacher(mdp) {
  const sel = crypto.randomBytes(16);
  return `pbkdf2$${TOURS}$${sel.toString("hex")}$${calculer(mdp, sel, TOURS).toString("hex")}`;
}

export function verifier(mdp, garde) {
  const [nom, tours, sel, empreinte] = String(garde).split("$");
  if (nom !== "pbkdf2" || !Number(tours) || !sel || !empreinte) return false;
  const attendue = Buffer.from(empreinte, "hex");
  const recue = calculer(mdp, Buffer.from(sel, "hex"), Number(tours));
  return attendue.length === recue.length && crypto.timingSafeEqual(recue, attendue);
}
@tests
const a = hacher("mangue bleue");
test("La forme annoncée", () => ok(/^pbkdf2\$1000\$[0-9a-f]{32}\$[0-9a-f]{64}$/.test(a), a));
test("Le bon mot de passe est reconnu", () => egal(verifier("mangue bleue", a), true));
test("Un autre est refusé", () => egal(verifier("mangue verte", a), false));
test("Même mot de passe, empreintes différentes", () => ok(hacher("mangue bleue") !== a, "le sel ne change pas"));
test("D’anciens réglages se lisent encore", () => { const sel = Buffer.from("00112233445566778899aabbccddeeff", "hex"); const vieux = crypto.pbkdf2Sync("oyo", sel, 50, 32, "sha256").toString("hex"); egal(verifier("oyo", `pbkdf2$50$${sel.toString("hex")}$${vieux}`), true); });
test("Une valeur illisible rend false", () => { for (const x of ["", "abc", null, "pbkdf2$1000$aa$"]) egal(verifier("x", x), false); });

# 105 | Authentification par rôles
**Authentifier** : qui es-tu ? **Autoriser** : as-tu le droit ? Deux questions, deux codes : 401 si on ne sait pas qui tu es, 403 si on le sait et que c'est non.
## Des permissions plutôt que des rôles
`if (role === "admin" || role === "moderateur")` se répète partout et s'oublie. Décris ce que chaque rôle **peut faire**.
```
const DROITS = {
  membre: ["publier"],
  moderateur: ["publier", "masquer"],
  admin: ["publier", "masquer", "bannir"],
};
const peut = (droit) => (req, res, next) =>
  DROITS[req.membre.role]?.includes(droit) ? next() : res.status(403).json({ erreur: "Action réservée" });

app.delete("/posts/:id", connecte, peut("masquer"), masquer);
```
## Le rôle ne suffit pas : à qui est l'objet ?
La faille la plus répandue du web : `GET /factures/124` affiche la facture d'un autre. Être connecté ne suffit pas ; il faut vérifier que **cette** facture est à toi. Fais-le dans la requête : `find({ id, proprietaire: req.membre.id })`.
## Refuser par défaut
Un rôle inconnu n'a aucun droit. Une nouvelle route est fermée tant qu'on ne l'a pas ouverte.
> Pour l'objet d'un autre, répondre 404 est souvent mieux que 403 : on ne révèle même pas qu'il existe.
@points
- Distinguer 401 et 403
- Décrire des droits au lieu de tester des rôles
- Vérifier le propriétaire d'un objet
- Réussir l'exercice des droits
@exercice node
`connecte` est fourni. Écris `peut(droit)`, puis les routes : `GET /notes/:id` (le propriétaire, ou un droit `tout-lire` ; sinon **404**, comme si la note n'existait pas) et `DELETE /membres/:id` (droit `bannir`, sinon 403 ; réussi : 204). Un rôle inconnu n'a aucun droit.
@avant
window.connecte = (req, res, next) => { const [id, role] = (req.get("x-membre") ?? "").split(":"); if (!id) return res.status(401).json({ erreur: "Connecte-toi" }); req.membre = { id: Number(id), role }; next(); };
@depart
import express from "express";

const DROITS = { membre: [], admin: ["tout-lire", "bannir"] };
const NOTES = [{ id: 1, proprietaire: 10, texte: "privé" }];

const app = express();

app.get("/notes/:id", connecte, (req, res) => {
  res.json(NOTES.find((n) => n.id === Number(req.params.id)));
});
app.delete("/membres/:id", connecte, (req, res) => {
  res.status(204).end();
});
@solution
import express from "express";

const DROITS = { membre: [], admin: ["tout-lire", "bannir"] };
const NOTES = [{ id: 1, proprietaire: 10, texte: "privé" }];

const aLeDroit = (membre, droit) => Object.hasOwn(DROITS, membre.role) && DROITS[membre.role].includes(droit);
const peut = (droit) => (req, res, next) =>
  aLeDroit(req.membre, droit) ? next() : res.status(403).json({ erreur: "Action réservée" });

const app = express();

app.get("/notes/:id", connecte, (req, res) => {
  const note = NOTES.find((n) => n.id === Number(req.params.id));
  const visible = note && (note.proprietaire === req.membre.id || aLeDroit(req.membre, "tout-lire"));
  if (!visible) return res.status(404).json({ erreur: "Note introuvable" });
  res.json(note);
});
app.delete("/membres/:id", connecte, peut("bannir"), (req, res) => {
  res.status(204).end();
});
@tests
const va = (m, u, qui) => requete(app, m, u, { entetes: qui ? { "x-membre": qui } : {} });
test("Sans connexion : 401", async () => egal([(await va("GET", "/notes/1")).statut, (await va("DELETE", "/membres/3")).statut], [401, 401]));
test("Le propriétaire lit sa note", async () => egal((await va("GET", "/notes/1", "10:membre")).corps.texte, "privé"));
test("Un autre membre ne sait même pas qu’elle existe", async () => { const a = await va("GET", "/notes/1", "11:membre"); const b = await va("GET", "/notes/99", "11:membre"); egal([a.statut, a.corps], [404, b.corps]); });
test("Un admin peut tout lire", async () => egal((await va("GET", "/notes/1", "1:admin")).statut, 200));
test("Bannir est réservé", async () => egal([(await va("DELETE", "/membres/3", "10:membre")).statut, (await va("DELETE", "/membres/3", "1:admin")).statut], [403, 204]));
test("Un rôle inconnu n’a aucun droit", async () => egal((await va("DELETE", "/membres/3", "5:constructor")).statut, 403));

# 106 | Projet comptes : poser les fondations
Cinq jours pour un vrai service de comptes : inscription, connexion, sessions, mot de passe oublié. Aujourd'hui, la structure et les réglages.
## Les réglages viennent de l'extérieur
Une clé secrète dans le code finit dans Git, puis chez tout le monde. On la lit dans `process.env`, remplie par un fichier `.env` en local (ignoré par Git) et par l'hébergeur en ligne.
```
# .env.exemple : dans Git, sans valeur
PORT=3000
SESSION_SECRET=
DATABASE_URL=
```
## Échouer tout de suite
Un réglage oublié doit arrêter le serveur **au démarrage**, avec son nom. Sinon, la panne arrive trois jours plus tard, au premier paiement.
```
export const config = lireConfig(process.env);   // lève si quelque chose manque
```
## L'arborescence
```
src/
  config.js        réglages vérifiés
  app.js           crée l'application, sans l'ouvrir
  serveur.js       ouvre le port
  comptes/         routes, service, modèle du même sujet
```
`app.js` séparé de `serveur.js` : les tests utilisent l'application sans ouvrir de port.
> Une clé poussée par erreur dans Git est perdue, même effacée ensuite : elle reste dans l'historique. Change-la immédiatement.
@points
- Créer `.env`, `.env.exemple` et l'ajouter à `.gitignore`
- Arrêter le serveur si un réglage manque
- Séparer création et ouverture de l'application
- Réussir l'exercice de la configuration
@exercice js
Écris `lireConfig(env)`, qui rend `{ port, secret, production }`. `PORT` : entier de 1 à 65535, 3000 par défaut. `SESSION_SECRET` : obligatoire, 32 caractères au moins. `production` est vrai si `NODE_ENV` vaut `"production"`. S'il y a des problèmes, lève **une seule** erreur qui nomme **tous** les réglages fautifs, sans jamais afficher leur valeur. L'objet rendu ne peut pas être modifié.
@depart
function lireConfig(env) {
  return { port: env.PORT, secret: env.SESSION_SECRET, production: false };
}
@solution
function lireConfig(env) {
  const problemes = [];
  const port = env.PORT === undefined ? 3000 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) problemes.push("PORT doit être un entier de 1 à 65535");
  const secret = env.SESSION_SECRET ?? "";
  if (secret.length < 32) problemes.push("SESSION_SECRET doit avoir 32 caractères au moins");
  if (problemes.length) throw new Error(`Réglages incorrects :\n- ${problemes.join("\n- ")}`);
  return Object.freeze({ port, secret, production: env.NODE_ENV === "production" });
}
@tests
const secret = "0123456789abcdef0123456789abcdef";
test("Les valeurs par défaut", () => egal(lireConfig({ SESSION_SECRET: secret }), { port: 3000, secret, production: false }));
test("Le port devient un nombre", () => egal(lireConfig({ SESSION_SECRET: secret, PORT: "8080", NODE_ENV: "production" }), { port: 8080, secret, production: true }));
test("Tous les réglages fautifs sont nommés", async () => { const e = await leve(() => lireConfig({ PORT: "abc" })); ok(e.message.includes("PORT") && e.message.includes("SESSION_SECRET"), e.message); });
test("La valeur du secret n’apparaît pas", async () => { const e = await leve(() => lireConfig({ SESSION_SECRET: "petit-secret" })); ok(!e.message.includes("petit-secret"), "le secret est affiché"); });
test("Un port impossible est refusé", async () => { for (const PORT of ["0", "70000", "3.5"]) await leve(() => lireConfig({ SESSION_SECRET: secret, PORT }), `PORT=${PORT} accepté`); });
test("La configuration est figée", () => ok(Object.isFrozen(lireConfig({ SESSION_SECRET: secret })), "elle se modifie encore"));

# 107 | Projet comptes : les sessions
Après la connexion, le serveur doit reconnaître la personne. On crée une **session** : un identifiant au hasard, donné dans un cookie, et rangé en base.
```
sessions : { empreinte, membre, cree, expire, appareil }
```
## On range l'empreinte, pas le jeton
Si la base est volée, des jetons en clair ouvriraient tous les comptes. On garde `sha256(jeton)`. Ici un hachage rapide suffit : 32 octets au hasard ne se devinent pas.
```
const jeton = crypto.randomBytes(32).toString("base64url");
await sessions.creer({ empreinte: sha256(jeton), membre: membre.id, expire });
res.cookie("session", jeton, { httpOnly: true, secure: true, sameSite: "Lax" });
```
## Expirer
Deux durées : 30 jours sans activité, et 90 jours au maximum. Vérifie la date **à la lecture** : ne compte pas sur un nettoyage de nuit.
## Changer d'identifiant à la connexion
Crée toujours une nouvelle session à la connexion. Réutiliser celle d'avant permet la « fixation de session » : quelqu'un te donne la sienne, puis attend que tu te connectes.
> L'avantage sur le JWT : pour déconnecter quelqu'un, on supprime une ligne. C'est immédiat.
@points
- Créer un jeton de 32 octets au hasard
- Ranger seulement son empreinte
- Vérifier l'expiration à la lecture
- Réussir l'exercice des sessions
@exercice node
Écris `creerSessions(maintenant)` (une fonction qui rend l'heure en ms). Elle rend : `ouvrir(membre)` → un jeton d'au moins 32 octets ; `lire(jeton)` → l'identifiant du membre ou `null` ; `fermer(jeton)` ; et `lignes`, la `Map` des sessions rangées **par empreinte SHA-256**. Une session expire après 30 jours **sans lecture** ; chaque lecture la prolonge, mais jamais au-delà de 90 jours après l'ouverture. Une session périmée est supprimée à la lecture.
@depart
import crypto from "node:crypto";

const JOUR = 86_400_000;

export function creerSessions(maintenant) {
  const lignes = new Map();
  return {
    lignes,
    ouvrir(membre) {
      const jeton = String(lignes.size + 1);
      lignes.set(jeton, { membre });
      return jeton;
    },
    lire: (jeton) => lignes.get(jeton)?.membre ?? null,
    fermer: (jeton) => lignes.delete(jeton),
  };
}
@solution
import crypto from "node:crypto";

const JOUR = 86_400_000;
const empreinte = (jeton) => crypto.createHash("sha256").update(String(jeton)).digest("hex");

export function creerSessions(maintenant) {
  const lignes = new Map();
  return {
    lignes,
    ouvrir(membre) {
      const jeton = crypto.randomBytes(32).toString("base64url");
      lignes.set(empreinte(jeton), { membre, cree: maintenant(), vu: maintenant() });
      return jeton;
    },
    lire(jeton) {
      const cle = empreinte(jeton);
      const ligne = lignes.get(cle);
      if (!ligne) return null;
      const t = maintenant();
      if (t - ligne.vu >= 30 * JOUR || t - ligne.cree >= 90 * JOUR) {
        lignes.delete(cle);
        return null;
      }
      ligne.vu = t;
      return ligne.membre;
    },
    fermer(jeton) {
      lignes.delete(empreinte(jeton));
    },
  };
}
@tests
let t = 0; const J = 86400000; const s = creerSessions(() => t); const a = s.ouvrir(7);
test("Le jeton retrouve son membre", () => egal(s.lire(a), 7));
test("Il est long et imprévisible", () => { ok(a.length >= 43, `${a.length} caractères`); ok(s.ouvrir(7) !== a, "deux jetons identiques"); });
test("La base ne contient pas le jeton", () => { ok(!s.lignes.has(a), "jeton en clair"); ok(s.lignes.has(crypto.createHash("sha256").update(a).digest("hex")), "empreinte introuvable"); });
test("La lecture prolonge", () => { t = 20 * J; egal(s.lire(a), 7); t = 45 * J; egal(s.lire(a), 7); });
test("Mais jamais au-delà de 90 jours", () => { t = 70 * J; egal(s.lire(a), 7); t = 91 * J; egal(s.lire(a), null); });
test("Trente jours sans visite, et c’est fini", () => { const b = s.ouvrir(8); const n = s.lignes.size; t += 31 * J; egal(s.lire(b), null); ok(s.lignes.size < n, "la ligne périmée reste"); });
test("Fermer agit tout de suite", () => { const c = s.ouvrir(9); s.fermer(c); egal(s.lire(c), null); });
test("Un jeton inconnu rend null", () => egal([s.lire("x"), s.lire(undefined)], [null, null]));

# 108 | Projet comptes : déconnexion et appareils
Un membre veut voir où il est connecté, et couper un appareil perdu. Avec les sessions en base, c'est une liste et une suppression.
## Quatre actions
| Action | Effet |
|---|---|
| se déconnecter | ferme cette session |
| fermer un appareil | ferme une session **à moi** |
| tout fermer sauf ici | ferme les autres |
| changer de mot de passe | ferme les autres, automatiquement |
La dernière est capitale : si on change de mot de passe parce qu'on a été piraté, l'intrus doit sortir.
## Redemander le mot de passe
Pour une action grave (changer l'e-mail, supprimer le compte), une session ouverte ne suffit pas : quelqu'un a pu prendre le téléphone. On redemande le mot de passe.
## Décrire un appareil sans espionner
L'en-tête `User-Agent` donne « Chrome sur Android ». La ville approximative suffit. N'affiche pas l'adresse IP complète, et n'en garde pas l'historique sans raison.
> Vérifie toujours que la session à fermer appartient au membre connecté. C'est encore la question du jour 105 : à qui est l'objet ?
@points
- Lister ses appareils sans exposer de jeton
- Fermer seulement ses propres sessions
- Couper les autres sessions quand le mot de passe change
- Réussir l'exercice des appareils
@exercice node
Les sessions sont dans `SESSIONS` (`{ id, membre, appareil }`) et `req.session` est la session courante. Écris : `GET /appareils` (les siens, `{ id, appareil, ici }`), `DELETE /appareils/:id` (204 si à soi, 404 sinon), `POST /appareils/fermer-les-autres` (rend `{ fermees }`) et `POST /mot-de-passe` (corps `{ ancien, nouveau }` : 403 si `verifierMdp(membre, ancien)` est faux ; sinon `changerMdp(membre, nouveau)`, fermeture des autres sessions, 204).
@avant
window.SESSIONS = [{ id: "a", membre: 1, appareil: "Chrome sur Android" }, { id: "b", membre: 1, appareil: "Firefox sur Linux" }, { id: "c", membre: 2, appareil: "Safari sur iPhone" }, { id: "d", membre: 1, appareil: "Opera" }];
window.MDP = { 1: "mangue" };
window.verifierMdp = async (m, mdp) => MDP[m] === mdp;
window.changerMdp = async (m, mdp) => { MDP[m] = mdp; };
@depart
import express from "express";

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.session = SESSIONS.find((s) => s.id === req.get("x-session"));
  if (!req.session) return res.status(401).json({ erreur: "Connecte-toi" });
  next();
});

app.get("/appareils", (req, res) => res.json(SESSIONS));
@solution
import express from "express";

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.session = SESSIONS.find((s) => s.id === req.get("x-session"));
  if (!req.session) return res.status(401).json({ erreur: "Connecte-toi" });
  next();
});

const retirer = (test) => {
  const avant = SESSIONS.length;
  const gardees = SESSIONS.filter((s) => !test(s));
  SESSIONS.splice(0, SESSIONS.length, ...gardees);
  return avant - gardees.length;
};
const fermerLesAutres = ({ id, membre }) => retirer((s) => s.membre === membre && s.id !== id);

app.get("/appareils", (req, res) => {
  const miennes = SESSIONS.filter((s) => s.membre === req.session.membre);
  res.json(miennes.map((s) => ({ id: s.id, appareil: s.appareil, ici: s.id === req.session.id })));
});

app.delete("/appareils/:id", (req, res) => {
  const fermees = retirer((s) => s.id === req.params.id && s.membre === req.session.membre);
  if (!fermees) return res.status(404).json({ erreur: "Appareil introuvable" });
  res.status(204).end();
});

app.post("/appareils/fermer-les-autres", (req, res) => {
  res.json({ fermees: fermerLesAutres(req.session) });
});

app.post("/mot-de-passe", async (req, res) => {
  const { membre } = req.session;
  if (!(await verifierMdp(membre, req.body.ancien))) return res.status(403).json({ erreur: "Mot de passe actuel incorrect" });
  await changerMdp(membre, req.body.nouveau);
  fermerLesAutres(req.session);
  res.status(204).end();
});
@tests
const va = (m, u, corps, s = "a") => requete(app, m, u, { corps, entetes: { "x-session": s } });
test("Je vois mes appareils seulement", async () => egal((await va("GET", "/appareils")).corps, [{ id: "a", appareil: "Chrome sur Android", ici: true }, { id: "b", appareil: "Firefox sur Linux", ici: false }, { id: "d", appareil: "Opera", ici: false }]));
test("Impossible de fermer celui d’un autre", async () => { egal((await va("DELETE", "/appareils/c")).statut, 404); ok(SESSIONS.some((s) => s.id === "c"), "la session de l’autre a disparu"); });
test("Je ferme le mien", async () => egal((await va("DELETE", "/appareils/d")).statut, 204));
test("Un mauvais mot de passe ne change rien", async () => { egal((await va("POST", "/mot-de-passe", { ancien: "x", nouveau: "y" })).statut, 403); egal([MDP[1], SESSIONS.length], ["mangue", 3]); });
test("Changer de mot de passe ferme les autres", async () => { egal((await va("POST", "/mot-de-passe", { ancien: "mangue", nouveau: "goyave" })).statut, 204); egal([MDP[1], SESSIONS.map((s) => s.id)], ["goyave", ["a", "c"]]); });
test("Fermer les autres compte juste", async () => { SESSIONS.push({ id: "e", membre: 1, appareil: "x" }, { id: "f", membre: 1, appareil: "y" }); egal((await va("POST", "/appareils/fermer-les-autres")).corps, { fermees: 2 }); });

# 109 | Projet comptes : mot de passe oublié
La fonction la plus utile après la connexion, et une porte dérobée si elle est mal faite : elle permet d'entrer **sans** mot de passe.
## Le déroulé
1. La personne donne son e-mail. On répond **toujours** : « Si un compte existe, un message part. »
2. S'il existe, on crée un jeton au hasard, on garde son empreinte, on envoie le lien.
3. Elle clique, choisit un nouveau mot de passe.
4. On vérifie le jeton, on change le mot de passe, on **détruit** le jeton et on ferme toutes les sessions.
## Les quatre règles du jeton
- imprévisible : 32 octets au hasard ;
- court : 30 minutes ;
- à usage unique ;
- un seul valable : en demander un nouveau annule l'ancien.
## Le message
Dis qui l'envoie, pourquoi, et quoi faire si ce n'est pas elle : « Tu n'as rien demandé ? Ignore ce message, ton mot de passe ne change pas. »
> Construis le lien avec l'adresse de ton site écrite dans les réglages, jamais avec l'en-tête `Host` de la requête : un attaquant peut le changer et recevoir le jeton chez lui.
@points
- Répondre la même chose que le compte existe ou non
- Créer un jeton court et à usage unique
- Fermer les sessions après le changement
- Réussir l'exercice de récupération
@exercice node
Écris `creerRecuperation({ membres, envoyer, maintenant, fermerSessions })` avec `demander(email)` (rend toujours `{ message: "Si un compte existe, un message part." }`, et appelle `envoyer(email, jeton)` s'il existe) et `changer(jeton, mdp)` (rend `true` ou `false`). Le jeton dure 30 minutes, sert une fois, et le dernier demandé annule les précédents. Réussi : `membre.mdp = mdp` et `fermerSessions(membre.id)`. Aucun jeton en clair dans `membres`.
@depart
import crypto from "node:crypto";

export function creerRecuperation({ membres, envoyer, maintenant, fermerSessions }) {
  return {
    async demander(email) {
      const membre = membres.find((m) => m.email === email);
      if (!membre) throw new Error("Compte inconnu");
      membre.jeton = "1234";
      envoyer(email, membre.jeton);
    },
    async changer(jeton, mdp) {
      const membre = membres.find((m) => m.jeton === jeton);
      membre.mdp = mdp;
      return true;
    },
  };
}
@solution
import crypto from "node:crypto";

const DUREE = 30 * 60_000;
const empreinte = (jeton) => crypto.createHash("sha256").update(String(jeton)).digest("hex");

export function creerRecuperation({ membres, envoyer, maintenant, fermerSessions }) {
  return {
    async demander(email) {
      const membre = membres.find((m) => m.email === email.trim().toLowerCase());
      if (membre) {
        const jeton = crypto.randomBytes(32).toString("base64url");
        membre.recuperation = { empreinte: empreinte(jeton), expire: maintenant() + DUREE };
        await envoyer(membre.email, jeton);
      }
      return { message: "Si un compte existe, un message part." };
    },
    async changer(jeton, mdp) {
      const cle = empreinte(jeton);
      const membre = membres.find((m) => m.recuperation?.empreinte === cle);
      if (!membre) return false;
      const valable = membre.recuperation.expire > maintenant();
      membre.recuperation = null;
      if (!valable) return false;
      membre.mdp = mdp;
      fermerSessions(membre.id);
      return true;
    },
  };
}
@tests
let t = 0; const lettres = []; const fermes = [];
const membres = [{ id: 1, email: "awa@exemple.cg", mdp: "ancien" }];
const r = creerRecuperation({ membres, envoyer: async (e, j) => lettres.push(j), maintenant: () => t, fermerSessions: (id) => fermes.push(id) });
test("Même réponse pour un inconnu, sans message envoyé", async () => { const a = await r.demander("qui@exemple.cg"); egal(lettres.length, 0); egal(await r.demander("awa@exemple.cg"), a); egal(lettres.length, 1); });
test("Le jeton est long et n’est pas gardé en clair", () => { ok(lettres[0].length >= 43, "jeton trop court"); ok(!JSON.stringify(membres).includes(lettres[0]), "jeton en clair"); });
test("Un nouveau jeton annule l’ancien", async () => { await r.demander("awa@exemple.cg"); egal(await r.changer(lettres[0], "pirate"), false); egal(membres[0].mdp, "ancien"); });
test("Le bon jeton change le mot de passe", async () => { egal(await r.changer(lettres[1], "nouveau"), true); egal(membres[0].mdp, "nouveau"); egal(fermes, [1], "sessions fermées"); });
test("Il ne sert qu’une fois", async () => egal(await r.changer(lettres[1], "encore"), false));
test("Après 30 minutes, trop tard", async () => { await r.demander("awa@exemple.cg"); t += 31 * 60000; egal(await r.changer(lettres.at(-1), "tard"), false); egal(membres[0].mdp, "nouveau"); });
test("N’importe quoi est refusé", async () => { for (const x of ["", undefined, null]) egal(await r.changer(x, "z"), false); });

# 110 | Projet comptes : relire en attaquant
Ton service marche. Relis-le maintenant en cherchant à entrer sans autorisation. C'est la meilleure façon d'apprendre la sécurité, **sur ton propre projet**.
## La liste des attaques simples
1. Envoyer un corps vide, un tableau, un texte de 1 Mo.
2. Changer l'identifiant dans l'adresse pour lire l'objet d'un autre.
3. Ajouter `"role": "admin"` à l'inscription.
4. Rejouer un jeton déjà utilisé.
5. Essayer 100 mots de passe à la suite.
6. Comparer le temps de réponse d'un e-mail connu et d'un inconnu.
## Les requêtes venues d'ailleurs (CSRF)
Un autre site peut faire partir un formulaire vers le tien, et le navigateur joint tes cookies. `SameSite=Lax` bloque l'essentiel. Vérifie en plus l'en-tête `Origin` pour toute requête qui modifie.
```
const LECTURE = ["GET", "HEAD", "OPTIONS"];
if (!LECTURE.includes(req.method) && req.get("origin") !== config.site) return res.sendStatus(403);
```
## Noter sans trahir
Un journal de sécurité garde qui, quoi, quand. Jamais un mot de passe, un jeton ou un en-tête `Authorization`.
> N'essaie ces attaques que sur ce qui t'appartient ou avec un accord écrit. Ailleurs, c'est un délit, même « pour voir ».
@points
- Essayer les six attaques sur ton projet
- Refuser les requêtes venues d'un autre site
- Retirer les secrets du journal
- Réussir l'exercice des protections
@exercice node
Écris deux middlewares. `memeOrigine(site)` laisse passer les lectures, et refuse en 403 toute autre méthode si `Origin` est absent ou différent de `site`. `journal(ecrire)` appelle `ecrire({ methode, chemin, statut, corps })` quand la réponse est partie (`res.on("finish", …)`) : dans `corps`, toute clé qui contient `mdp`, `password`, `jeton`, `token` ou `secret` (majuscules comprises, même imbriquée) vaut `"•••"`. Le vrai `req.body` ne change pas.
@depart
import express from "express";

export const memeOrigine = (site) => (req, res, next) => next();

export const journal = (ecrire) => (req, res, next) => {
  ecrire({ methode: req.method, chemin: req.path, corps: req.body });
  next();
};
@solution
import express from "express";

const LECTURE = ["GET", "HEAD", "OPTIONS"];

export const memeOrigine = (site) => (req, res, next) => {
  if (LECTURE.includes(req.method) || req.get("origin") === site) return next();
  res.status(403).json({ erreur: "Requête venue d'un autre site" });
};

const SECRET = /mdp|password|jeton|token|secret/i;

function masquer(valeur) {
  if (Array.isArray(valeur)) return valeur.map(masquer);
  if (typeof valeur !== "object" || valeur === null) return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([cle, v]) => [cle, SECRET.test(cle) ? "•••" : masquer(v)]));
}

export const journal = (ecrire) => (req, res, next) => {
  res.on("finish", () => ecrire({ methode: req.method, chemin: req.path, statut: res.statusCode, corps: masquer(req.body) }));
  next();
};
@tests
const lignes = []; let recu;
const app = express(); app.use(express.json()); app.use(journal((l) => lignes.push(l))); app.use(memeOrigine("https://devnet.test"));
app.get("/a", (q, s) => s.json(1)); app.post("/b", (q, s) => { recu = q.body; s.status(201).json(1); });
const poste = (origin, corps) => requete(app, "POST", "/b", { corps, entetes: origin ? { Origin: origin } : {} });
test("Lire est toujours possible", async () => egal((await requete(app, "GET", "/a")).statut, 200));
test("Écrire depuis le site passe", async () => egal((await poste("https://devnet.test", { a: 1 })).statut, 201));
test("D’ailleurs ou sans origine : 403", async () => egal([(await poste("https://piege.test", {})).statut, (await poste("https://devnet.test.piege.test", {})).statut, (await poste(null, {})).statut], [403, 403, 403]));
test("Le journal connaît le statut final", () => egal(lignes.slice(0, 3).map((l) => l.statut), [200, 201, 403]));
test("Les secrets sont masqués, même imbriqués", async () => { await poste("https://devnet.test", { email: "a@b.cg", motDePasse: 1, nouveauMdp: "x", api: { accessToken: "y", nom: "z" }, liste: [{ SECRET: "k" }] }); egal(lignes.at(-1).corps, { email: "a@b.cg", motDePasse: 1, nouveauMdp: "•••", api: { accessToken: "•••", nom: "z" }, liste: [{ SECRET: "•••" }] }); });
test("La route reçoit le vrai corps", () => egal(recu.nouveauMdp, "x"));

# 111 | API CRUD : créer et lire
CRUD : créer, lire, modifier, supprimer. Quatre verbes qui couvrent la plupart des applications. Pendant trois jours, on les fait **bien**.
## Un dépôt entre la route et les données
Le dépôt parle le langage du métier et cache la façon de ranger. Aujourd'hui une `Map` en mémoire, demain MongoDB, sans toucher aux routes.
```
const depot = creerDepot();
await depot.creer({ titre: "Réviser" });
await depot.trouver(id);
await depot.lister({ faite: false });
```
## Rendre une copie
Si `trouver` rend l'objet rangé, l'appelant peut le modifier sans passer par le dépôt : plus de vérification, plus de date. Rends une copie avec `structuredClone`.
## Ce que le serveur ajoute
`id`, `creeLe`, `modifieLe` viennent du serveur, jamais du client. Une date se range au format ISO, en UTC : `new Date().toISOString()`. On la convertit seulement à l'affichage.
## Après une création
`201 Created` et l'en-tête `Location: /taches/7` : le client sait où trouver l'objet.
> Un identifiant qui se suit (1, 2, 3) dit combien de commandes tu as et se devine. Pour des objets publics, préfère un UUID.
@points
- Cacher le rangement derrière un dépôt
- Rendre des copies
- Laisser le serveur poser identifiants et dates
- Réussir l'exercice du dépôt
@exercice js
Écris `creerDepot(maintenant)` avec `creer(champs)`, `trouver(id)` (ou `null`) et `lister(filtre)`. `creer` ajoute `id` (UUID), `creeLe` et `modifieLe` (ISO), même si les champs reçus en contiennent déjà. `lister({ faite: true })` garde les objets dont tous les champs du filtre sont égaux, du plus récent au plus ancien. Modifier un objet rendu ne change pas le dépôt.
@depart
function creerDepot(maintenant = () => new Date()) {
  const objets = [];
  return {
    async creer(champs) { objets.push(champs); return champs; },
    async trouver(id) { return objets.find((o) => o.id === id); },
    async lister() { return objets; },
  };
}
@solution
function creerDepot(maintenant = () => new Date()) {
  const objets = new Map();
  return {
    async creer(champs) {
      const date = maintenant().toISOString();
      const objet = { ...structuredClone(champs), id: crypto.randomUUID(), creeLe: date, modifieLe: date };
      objets.set(objet.id, objet);
      return structuredClone(objet);
    },
    async trouver(id) {
      return structuredClone(objets.get(id) ?? null);
    },
    async lister(filtre = {}) {
      return [...objets.values()]
        .filter((o) => Object.entries(filtre).every(([cle, v]) => o[cle] === v))
        .reverse()
        .map((o) => structuredClone(o));
    },
  };
}
@tests
let h = 0; const d = creerDepot(() => new Date(Date.UTC(2026, 11, 1, h++)));
let a;
test("Créer pose l’identifiant et les dates", async () => { a = await d.creer({ titre: "A", faite: false, id: "moi", creeLe: "hier" }); ok(/^[0-9a-f-]{36}$/.test(a.id), a.id); egal([a.creeLe, a.modifieLe], ["2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z"]); });
test("Retrouver, ou null", async () => { egal((await d.trouver(a.id)).titre, "A"); egal(await d.trouver("rien"), null); });
test("Du plus récent au plus ancien", async () => { await d.creer({ titre: "B", faite: true }); await d.creer({ titre: "C", faite: false }); egal((await d.lister()).map((o) => o.titre), ["C", "B", "A"]); });
test("Le filtre", async () => egal((await d.lister({ faite: false })).map((o) => o.titre), ["C", "A"]));
test("Ce qu’on rend est une copie", async () => { (await d.trouver(a.id)).titre = "piraté"; (await d.lister())[0].titre = "piraté"; a.titre = "piraté"; egal((await d.lister()).map((o) => o.titre), ["C", "B", "A"]); });

# 112 | API CRUD : modifier sans écraser
Awa et Brice ouvrent la même fiche. Awa corrige le titre, Brice le prix. Brice enregistre en dernier avec ses anciennes données : la correction d'Awa disparaît, sans un mot.
## Le verrou optimiste
Chaque objet a un numéro de `version`. Pour modifier, on annonce celle qu'on a lue. Si elle a changé entre-temps, on refuse.
```
PATCH /articles/7
If-Match: "3"

412 Precondition Failed     // quelqu'un est passé avant toi
```
« Optimiste », parce qu'on parie que le conflit est rare : personne n'attend, on vérifie à la fin.
## PATCH ou PUT ?
`PATCH` change ce qu'on donne. `PUT` remplace tout : un champ oublié est effacé. Pour un formulaire partiel, `PATCH`.
Attention à la différence entre **absent** (ne touche pas) et **`null`** (efface).
## Modifier en une fois
En base, vérifie et écris dans la **même** instruction. Lire puis écrire laisse passer une autre requête entre les deux.
```
updateOne({ _id, version: 3 }, { $set: champs, $inc: { version: 1 } })
// modifiedCount === 0 → conflit
```
> Devant un conflit, ne dis pas « erreur ». Montre ce qui a changé et laisse la personne choisir.
@points
- Expliquer comment une modification se perd
- Refuser une version dépassée
- Distinguer un champ absent d'un champ à `null`
- Réussir l'exercice des versions
@exercice node
Écris `PATCH /articles/:id`. L'en-tête `If-Match` doit porter la version lue, entre guillemets : absent → **428**, différente → **412** avec `{ erreur, actuel }`. Seuls `titre`, `prix` et `promo` se modifient ; `promo: null` efface la promo, un champ absent ne change pas. Réussi : 200, l'article avec `version` + 1 et l'en-tête `ETag` de la nouvelle version, entre guillemets.
@depart
import express from "express";

const ARTICLES = new Map([[7, { id: 7, titre: "Café", prix: 500, promo: 10, version: 3 }]]);

const app = express();
app.use(express.json());

app.patch("/articles/:id", (req, res) => {
  const article = { ...ARTICLES.get(Number(req.params.id)), ...req.body };
  ARTICLES.set(article.id, article);
  res.json(article);
});
@solution
import express from "express";

const ARTICLES = new Map([[7, { id: 7, titre: "Café", prix: 500, promo: 10, version: 3 }]]);
const MODIFIABLES = ["titre", "prix", "promo"];

const app = express();
app.use(express.json());

app.patch("/articles/:id", (req, res) => {
  const article = ARTICLES.get(Number(req.params.id));
  if (!article) return res.status(404).json({ erreur: "Article introuvable" });

  const lue = req.get("if-match");
  if (!lue) return res.status(428).json({ erreur: "Indique la version lue avec If-Match" });
  if (lue !== `"${article.version}"`) return res.status(412).json({ erreur: "Quelqu'un a modifié cet article", actuel: article });

  const changements = Object.fromEntries(MODIFIABLES.filter((cle) => cle in req.body).map((cle) => [cle, req.body[cle]]));
  const suite = { ...article, ...changements, version: article.version + 1 };
  ARTICLES.set(suite.id, suite);
  res.set("ETag", `"${suite.version}"`);
  res.json(suite);
});
@tests
const patch = (corps, version, id = 7) => requete(app, "PATCH", `/articles/${id}`, { corps, entetes: version ? { "If-Match": `"${version}"` } : {} });
test("Sans version : 428", async () => egal((await patch({ prix: 1 })).statut, 428));
test("Awa modifie", async () => { const r = await patch({ titre: "Café noir" }, 3); egal([r.statut, r.corps.titre, r.corps.version, r.entetes.etag], [200, "Café noir", 4, '"4"']); });
test("Brice, en retard, est refusé", async () => { const r = await patch({ prix: 600, titre: "Café" }, 3); egal([r.statut, r.corps.actuel.titre], [412, "Café noir"]); egal(ARTICLES.get(7).prix, 500); });
test("null efface, absent ne touche pas", async () => { const r = await patch({ promo: null }, 4); egal([r.corps.promo, r.corps.prix], [null, 500]); });
test("Les autres champs sont ignorés", async () => { const r = await patch({ id: 1, version: 99, prix: 550 }, 5); egal([r.corps.id, r.corps.version, r.corps.prix], [7, 6, 550]); });
test("Article inconnu : 404", async () => egal((await patch({ prix: 1 }, 1, 9)).statut, 404));

# 113 | API CRUD : supprimer avec prudence
Supprimer est la seule action qu'on ne rattrape pas. Trois façons de faire.
| Façon | Quand |
|---|---|
| suppression réelle | données personnelles à la demande, brouillons |
| **corbeille** (`supprimeLe`) | tout ce que la personne pourrait regretter |
| archivage | ce que la loi oblige à garder : factures |
## La corbeille
On ne retire pas la ligne : on note la date. Toutes les lectures doivent alors l'écarter. Un seul oubli, et l'objet supprimé réapparaît. Mets ce filtre **dans le dépôt**, une fois pour toutes.
```
const vivants = [...objets.values()].filter((o) => o.supprimeLe === null);
```
Une tâche de nuit supprime vraiment ce qui a plus de 30 jours.
## Que deviennent les enfants ?
Supprimer un projet : et ses tâches ? Trois réponses, à choisir **exprès** : les supprimer aussi, refuser tant qu'il en reste, ou les détacher.
## Répondre deux fois pareil
`DELETE` est idempotent : le refaire ne doit pas casser. 204 la première fois, puis 404 ou 204. Choisis, et tiens-t'y.
> Une corbeille ne remplace pas une sauvegarde. Et une sauvegarde qu'on n'a jamais restaurée n'en est pas une.
@points
- Choisir entre suppression, corbeille et archivage
- Écarter les objets supprimés à un seul endroit
- Décider du sort des enfants
- Réussir l'exercice de la corbeille
@exercice js
Écris `creerProjets(maintenant)` (heure en ms) avec `creer(nom)`, `lister()`, `supprimer(id)`, `corbeille()`, `restaurer(id)` et `vider()`. `supprimer` et `restaurer` rendent `true` ou `false` selon que l'action était possible. Un projet dont `taches` n'est pas vide lève une erreur à la suppression. `vider` supprime vraiment ce qui est en corbeille depuis plus de 30 jours et rend le nombre supprimé.
@depart
function creerProjets(maintenant) {
  let projets = [];
  return {
    creer(nom) { const p = { id: projets.length + 1, nom, taches: [] }; projets.push(p); return p; },
    lister: () => projets,
    supprimer(id) { projets = projets.filter((p) => p.id !== id); return true; },
    corbeille: () => [],
    restaurer: () => false,
    vider: () => 0,
  };
}
@solution
const TRENTE_JOURS = 30 * 86_400_000;

function creerProjets(maintenant) {
  const projets = new Map();
  let suivant = 1;
  const garder = (test) => [...projets.values()].filter(test);
  return {
    creer(nom) {
      const projet = { id: suivant++, nom, taches: [], supprimeLe: null };
      projets.set(projet.id, projet);
      return projet;
    },
    lister: () => garder((p) => p.supprimeLe === null),
    corbeille: () => garder((p) => p.supprimeLe !== null),
    supprimer(id) {
      const projet = projets.get(id);
      if (!projet || projet.supprimeLe !== null) return false;
      if (projet.taches.length) throw new Error(`Il reste ${projet.taches.length} tâche(s)`);
      projet.supprimeLe = maintenant();
      return true;
    },
    restaurer(id) {
      const projet = projets.get(id);
      if (!projet || projet.supprimeLe === null) return false;
      projet.supprimeLe = null;
      return true;
    },
    vider() {
      const vieux = garder((p) => p.supprimeLe !== null && maintenant() - p.supprimeLe > TRENTE_JOURS);
      for (const p of vieux) projets.delete(p.id);
      return vieux.length;
    },
  };
}
@tests
let t = 0; const J = 86400000; const d = creerProjets(() => t); const a = d.creer("Météo"); const b = d.creer("Blog"); const c = d.creer("Dettes"); c.taches.push("finir");
const noms = (l) => l.map((p) => p.nom);
test("Supprimer déplace vers la corbeille", () => { egal(d.supprimer(a.id), true); egal(noms(d.lister()), ["Blog", "Dettes"]); egal(noms(d.corbeille()), ["Météo"]); });
test("Supprimer deux fois rend false", () => egal([d.supprimer(a.id), d.supprimer(99)], [false, false]));
test("Restaurer", () => { egal(d.restaurer(a.id), true); egal(d.lister().length, 3); egal(d.restaurer(a.id), false); });
test("Un projet avec des tâches est protégé", async () => { await leve(() => d.supprimer(c.id)); ok(noms(d.lister()).includes("Dettes"), "il a disparu"); });
test("Vider respecte les 30 jours", () => { d.supprimer(a.id); t = 20 * J; d.supprimer(b.id); egal(d.vider(), 0); t = 31 * J; egal(d.vider(), 1); egal(noms(d.corbeille()), ["Blog"]); });
test("Les numéros ne sont jamais réutilisés", () => { const n = d.creer("Neuf"); ok(![a.id, b.id, c.id].includes(n.id), "numéro déjà pris"); });

# 114 | Pagination : page par page
Renvoyer 50 000 lignes fait attendre tout le monde et vide le forfait de ceux qui paient leurs données. On envoie par morceaux.
```
GET /articles?page=2&taille=20

{
  "donnees": [ … 20 articles … ],
  "page": 2,
  "pages": 7,
  "total": 134
}
```
Le calcul : `debut = (page - 1) * taille`. Le nombre de pages : `Math.ceil(total / taille)`.
## Borner la taille
`?taille=1000000` ferait tomber le serveur. Fixe un maximum (100) et ramène-y toute demande plus grande.
## Un ordre stable
Sans tri, la base rend les lignes dans l'ordre qu'elle veut : un article peut apparaître sur deux pages. Trie toujours, et ajoute l'identifiant en second critère pour départager les égalités.
```
sort({ creeLe: -1, _id: -1 })
```
## Ses limites
Pour la page 5 000, la base lit et jette 100 000 lignes. Et si un article s'ajoute pendant la lecture, tout se décale d'une place. Demain : la pagination par curseur.
> Une page au-delà de la dernière rend une liste vide avec 200, pas une erreur.
@points
- Calculer début et nombre de pages
- Fixer une taille maximale
- Donner un ordre stable
- Réussir l'exercice des pages
@exercice js
Écris `paginer(liste, params)`, où `params` vient de l'adresse (des textes, parfois absents ou faux). Page par défaut : 1. Taille par défaut : 20, maximum 100. Une valeur invalide reprend le défaut. Trie par `date` décroissante puis `id` décroissant, sans modifier la liste. Rends `{ donnees, page, pages, total }` ; `pages` vaut au moins 1.
@depart
function paginer(liste, { page, taille }) {
  return { donnees: liste.slice(page * taille, taille), page, pages: 1, total: liste.length };
}
@solution
const entier = (texte, defaut) => {
  const n = Number(texte);
  return Number.isInteger(n) && n > 0 ? n : defaut;
};

function paginer(liste, params) {
  const page = entier(params.page, 1);
  const taille = Math.min(entier(params.taille, 20), 100);
  const debut = (page - 1) * taille;
  const triee = liste.toSorted((a, b) => b.date - a.date || b.id - a.id);
  return {
    donnees: triee.slice(debut, debut + taille),
    page,
    pages: Math.max(1, Math.ceil(liste.length / taille)),
    total: liste.length,
  };
}
@tests
const liste = Array.from({ length: 134 }, (_, i) => ({ id: i + 1, date: Math.floor(i / 10) }));
const ids = (r) => r.donnees.map((x) => x.id);
test("La première page, la plus récente d’abord", () => { const r = paginer(liste, {}); egal(ids(r).slice(0, 3), [134, 133, 132]); egal([r.donnees.length, r.page, r.pages, r.total], [20, 1, 7, 134]); });
test("La dernière page est incomplète", () => egal(paginer(liste, { page: "7" }).donnees.length, 14));
test("Les pages se suivent sans trou ni doublon", () => { const tout = [1, 2, 3, 4, 5, 6, 7].flatMap((p) => ids(paginer(liste, { page: String(p) }))); egal(new Set(tout).size, 134); });
test("La taille est plafonnée", () => egal(paginer(liste, { taille: "9999" }).donnees.length, 100));
test("Des valeurs folles reprennent le défaut", () => { for (const v of ["-1", "0", "abc", "1.5", ""]) egal(paginer(liste, { page: v, taille: v }).donnees.length, 20); });
test("Au-delà de la fin : vide. Rien du tout : une page", () => { egal(paginer(liste, { page: "99" }).donnees, []); egal(paginer([], {}).pages, 1); });

# 115 | Pagination : par curseur
Un fil d'actualité bouge sans arrêt. Avec des numéros de page, trois nouvelles publications décalent tout et tu revois les mêmes. Le **curseur** dit plutôt : « donne-moi la suite **après** celle-ci ».
```
GET /fil?limite=20
{ "donnees": […], "suite": "MjAyNi0xMi0yN3w4MQ" }

GET /fil?limite=20&apres=MjAyNi0xMi0yN3w4MQ
```
## Ce que contient le curseur
La date et l'identifiant de la dernière ligne reçue. Il faut les **deux** : plusieurs publications peuvent avoir la même date.
```
{ $or: [
  { date: { $lt: d } },
  { date: d, _id: { $lt: id } },
] }
```
Avec un index sur ces deux champs, la dernière page coûte autant que la première.
## Savoir s'il y a une suite
Demande **une ligne de plus** que la limite. Si elle arrive, il y a une suite ; tu ne la renvoies pas.
## Un texte opaque
Code le curseur en base64url. Le client le renvoie sans le comprendre, et tu restes libre d'en changer le contenu.
| | Pages | Curseur |
|---|---|---|
| aller à la page 12 | oui | non |
| rapide au loin | non | oui |
| stable si ça bouge | non | oui |
> Le curseur vient du client : décode-le avec prudence et réponds 400 s'il est illisible.
@points
- Expliquer pourquoi les pages se décalent
- Placer date et identifiant dans le curseur
- Demander une ligne de plus pour connaître la suite
- Réussir l'exercice du curseur
@exercice js
Écris `suivre(liste, { limite, apres })`, avec une liste **non triée** d'objets `{ id, date }`. Ordre : `date` puis `id`, décroissants. Rends `{ donnees, suite }` : `suite` est un texte à repasser dans `apres`, ou `null` à la fin. Un curseur illisible lève une erreur.
@depart
function suivre(liste, { limite = 20, apres } = {}) {
  const debut = Number(apres ?? 0);
  return { donnees: liste.slice(debut, debut + limite), suite: String(debut + limite) };
}
@solution
const coder = ({ date, id }) => btoa(`${date}|${id}`);

function decoder(curseur) {
  let texte = "";
  try {
    texte = atob(curseur);
  } catch {
    texte = "";
  }
  const trouve = texte.match(/^(\d+)\|(\d+)$/);
  if (!trouve) throw new Error("Curseur illisible");
  return { date: Number(trouve[1]), id: Number(trouve[2]) };
}

function suivre(liste, { limite = 20, apres } = {}) {
  const c = apres ? decoder(apres) : null;
  const lignes = liste
    .filter((x) => !c || x.date < c.date || (x.date === c.date && x.id < c.id))
    .sort((a, b) => b.date - a.date || b.id - a.id)
    .slice(0, limite + 1);
  const donnees = lignes.slice(0, limite);
  return { donnees, suite: lignes.length > limite ? coder(donnees.at(-1)) : null };
}
@tests
const fil = [3, 1, 5, 2, 4, 7, 6].map((id) => ({ id, date: Math.ceil(id / 3) * 100 }));
const ids = (r) => r.donnees.map((x) => x.id);
test("La première tranche", () => egal(ids(suivre(fil, { limite: 3 })), [7, 6, 5]));
test("La suite, sans doublon malgré les mêmes dates", () => { const a = suivre(fil, { limite: 3 }); const b = suivre(fil, { limite: 3, apres: a.suite }); egal(ids(b), [4, 3, 2]); egal(ids(suivre(fil, { limite: 3, apres: b.suite })), [1]); });
test("À la fin, suite vaut null", () => { egal(suivre(fil, { limite: 7 }).suite, null); egal(suivre([], {}).suite, null); });
test("Une nouvelle publication ne décale rien", () => { const a = suivre(fil, { limite: 3 }); const plus = [...fil, { id: 8, date: 900 }]; egal(ids(suivre(plus, { limite: 3, apres: a.suite })), [4, 3, 2]); });
test("Un curseur abîmé est refusé", async () => { for (const x of ["???", "abc", btoa("x|y")]) await leve(() => suivre(fil, { apres: x })); });

# 116 | Recherche : trouver ce que la personne a tapé
Quelqu'un tape « elodie », la fiche dit « Élodie ». Il écrit « pointe  noire », elle s'appelle « Pointe-Noire ». Une bonne recherche pardonne.
## Rendre les textes comparables
On transforme la recherche **et** la fiche de la même façon.
```
const simple = (t) =>
  t.normalize("NFD").replace(/\p{M}/gu, "")   // é → e
   .toLowerCase()
   .replace(/[^\p{L}\p{N}]+/gu, " ").trim();   // tirets, points → espace
```
`normalize("NFD")` sépare la lettre de son accent, puis on retire l'accent.
## Plusieurs mots
« awa react » doit trouver une fiche où les deux mots apparaissent, dans n'importe quel ordre. Coupe en mots et exige **chacun**.
## Le piège de l'expression régulière
`new RegExp(recherche)` avec `c++` plante, et avec `(a+)+$` peut bloquer ton serveur. N'utilise jamais un texte de la personne comme motif sans l'échapper. `includes` suffit souvent.
## En base
Range le texte simplifié dans un champ à part, calculé à l'écriture. On ne nettoie pas 100 000 fiches à chaque lettre.
> Zéro résultat est un moment important : propose d'enlever un mot, ou montre ce qui s'en approche.
@points
- Comparer sans accents ni majuscules
- Exiger tous les mots, dans n'importe quel ordre
- Ne jamais faire un motif d'un texte reçu
- Réussir l'exercice de recherche
@exercice js
Écris `chercher(fiches, texte)` qui rend les fiches `{ nom, ville, langages: [] }` où **chaque mot** apparaît quelque part (nom, ville ou un langage), sans tenir compte des accents, majuscules, tirets ni espaces en trop. `c++` et `c#` doivent se distinguer de `c` : garde `+` et `#`. Une recherche vide rend toutes les fiches.
@depart
function chercher(fiches, texte) {
  return fiches.filter((f) => new RegExp(texte).test(f.nom));
}
@solution
const simple = (texte) =>
  texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .trim();

function chercher(fiches, texte) {
  const mots = simple(texte).split(" ").filter(Boolean);
  return fiches.filter((f) => {
    const tout = simple([f.nom, f.ville, ...f.langages].join(" "));
    return mots.every((mot) => tout.includes(mot));
  });
}
@tests
const F = [{ nom: "Élodie Mbou", ville: "Pointe-Noire", langages: ["React"] }, { nom: "Awa", ville: "Brazzaville", langages: ["C++", "React"] }, { nom: "Brice", ville: "Pointe-Noire", langages: ["C#"] }];
const noms = (t) => chercher(F, t).map((f) => f.nom);
test("Sans accent ni majuscule", () => egal(noms("elodie"), ["Élodie Mbou"]));
test("Tirets et espaces", () => egal(noms("  POINTE   noire "), ["Élodie Mbou", "Brice"]));
test("Tous les mots, dans n’importe quel ordre", () => { egal(noms("react awa"), ["Awa"]); egal(noms("react pointe"), ["Élodie Mbou"]); });
test("c++ et c# ne se confondent pas", () => { egal(noms("c++"), ["Awa"]); egal(noms("C#"), ["Brice"]); });
test("Des signes spéciaux ne cassent rien", () => { for (const t of ["(", "[a", "\\", "(a+)+$"]) chercher(F, t); });
test("Vide : tout le monde", () => { egal(noms("").length, 3); egal(noms(" - ").length, 3); });

# 117 | Recherche : classer et mettre en valeur
Trouver ne suffit pas : la bonne réponse doit être **en premier**. Personne ne lit la deuxième page.
## Donner des points
| Où est le mot | Points |
|---|---|
| le nom est exactement le mot | 100 |
| le nom commence par le mot | 60 |
| un mot du nom commence par lui | 40 |
| quelque part dans le nom | 20 |
| ailleurs (ville, langage) | 5 |
Additionne, trie du plus grand au plus petit, et départage les égalités par le nom : sans cela, l'ordre change d'une recherche à l'autre.
## Pardonner une faute
La **distance de Levenshtein** compte les lettres à changer, ajouter ou retirer. « brazaville » est à 1 de « brazzaville ». Accepte 1 faute à partir de 5 lettres, sinon tout ressemble à tout.
## Surligner sans danger
Coupe le texte en morceaux et rends `<mark>` en JSX. Ne fabrique pas du HTML avec le texte de la personne : ce serait une porte ouverte (jour 152).
> PostgreSQL et MongoDB ont une recherche en texte intégral. Commence par elle avant d'ajouter un moteur séparé comme Meilisearch.
@points
- Classer par pertinence avec des règles lisibles
- Départager les égalités
- Accepter une faute sur les mots longs
- Réussir l'exercice du classement
@exercice js
Écris `distance(a, b)` (Levenshtein) et `classer(noms, mot)`. Les textes sont comparés en minuscules. `classer` rend les noms dans cet ordre : égal au mot, commence par le mot, un mot du nom commence par lui, le contient, puis — si `mot` a 5 lettres ou plus — un mot du nom est à distance 1. Les autres sont absents. À égalité, ordre alphabétique.
@depart
function distance(a, b) {
  return a === b ? 0 : 1;
}

function classer(noms, mot) {
  return noms.filter((n) => n.includes(mot));
}
@solution
function distance(a, b) {
  let ligne = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const suite = [i];
    for (let j = 1; j <= b.length; j += 1) {
      suite[j] = Math.min(ligne[j] + 1, suite[j - 1] + 1, ligne[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    ligne = suite;
  }
  return ligne[b.length];
}

function points(nom, mot) {
  const mots = nom.split(/\s+/);
  if (nom === mot) return 5;
  if (nom.startsWith(mot)) return 4;
  if (mots.some((m) => m.startsWith(mot))) return 3;
  if (nom.includes(mot)) return 2;
  return mot.length >= 5 && mots.some((m) => distance(m, mot) === 1) ? 1 : 0;
}

function classer(noms, mot) {
  const cible = mot.trim().toLowerCase();
  return noms
    .map((nom) => ({ nom, score: points(nom.toLowerCase(), cible) }))
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score || x.nom.localeCompare(y.nom, "fr"))
    .map((x) => x.nom);
}
@tests
test("La distance compte les retouches", () => egal([distance("chat", "chat"), distance("chat", "chats"), distance("chat", "char"), distance("", "abc"), distance("niche", "chiens")], [0, 1, 1, 3, 5]));
test("Du plus proche au plus lointain", () => egal(classer(["Marianne", "Anne", "Jeanne Anne", "Annette", "Paul"], "anne"), ["Anne", "Annette", "Jeanne Anne", "Marianne"]));
test("À égalité, l’ordre alphabétique", () => egal(classer(["Zoé Awa", "Brice Awa"], "AWA"), ["Brice Awa", "Zoé Awa"]));
test("Une faute est pardonnée sur un mot long", () => egal(classer(["Brazzaville", "Dolisie"], "brazaville"), ["Brazzaville"]));
test("Mais pas sur un mot court", () => egal(classer(["Paul", "Pail"], "pall"), []));

# 118 | Mini-projet backend : un raccourcisseur de liens
Trois jours pour un service complet : `devnet.link/x7Kq2` mène à une longue adresse. Petit, mais il touche à tout : validation, codes uniques, redirections, statistiques.
## Le contrat d'abord
| Requête | Réponse |
|---|---|
| `POST /liens` `{ url }` | 201 `{ code, url }` |
| `GET /:code` | 302 vers l'adresse, ou 404 |
| `GET /liens/:code` | 200 `{ code, url, visites }` |
Écrire ce tableau avant le code évite de changer d'avis au milieu.
## Fabriquer un code
Cinq signes parmi 31 donnent 28 millions de codes. Retire ceux qu'on confond : `0 o 1 l i`. Prends un hasard sûr, et recommence si le code existe déjà.
## Quelles adresses accepter ?
`javascript:alert(1)` est une adresse valide ! Avec `new URL(texte)`, vérifie le protocole : seulement `http:` et `https:`. Sinon ton service sert à piéger des gens.
## 301 ou 302 ?
301 veut dire « pour toujours » : le navigateur le retient et ne repasse plus chez toi, donc plus de statistiques. Ici, **302**.
> Les raccourcisseurs servent aussi à cacher de mauvais liens. Un vrai service vérifie les adresses signalées et propose un aperçu.
@points
- Écrire le contrat avant le code
- N'accepter que `http` et `https`
- Choisir entre 301 et 302
- Réussir l'exercice du service
@exercice node
Écris l'application du tableau. Le code : 5 signes de l'`ALPHABET`, tiré avec `hasard()` (fournie : elle rend un entier de 0 à 30) ; en cas de doublon, on retire un code entier. Une adresse invalide ou d'un autre protocole rend 400. Raccourcir deux fois la même adresse rend le même code avec **200**. Chaque redirection ajoute une visite.
@avant
window.__tirages = [0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]; let __i = 0;
window.hasard = () => window.__tirages[__i++ % 15];
@depart
import express from "express";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

const app = express();
app.use(express.json());

app.post("/liens", (req, res) => {
  res.status(201).json({ code: "abcde", url: req.body.url });
});
@solution
import express from "express";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const liens = new Map();

const app = express();
app.use(express.json());

function lireUrl(texte) {
  try {
    const url = new URL(texte);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function nouveauCode() {
  let code;
  do code = Array.from({ length: 5 }, () => ALPHABET[hasard()]).join("");
  while (liens.has(code));
  return code;
}

app.post("/liens", (req, res) => {
  const url = lireUrl(req.body?.url);
  if (!url) return res.status(400).json({ erreur: "Donne une adresse http ou https" });
  const deja = [...liens.values()].find((l) => l.url === url);
  if (deja) return res.json({ code: deja.code, url });
  const lien = { code: nouveauCode(), url, visites: 0 };
  liens.set(lien.code, lien);
  res.status(201).json({ code: lien.code, url });
});

app.get("/liens/:code", (req, res) => {
  const lien = liens.get(req.params.code);
  if (!lien) return res.status(404).json({ erreur: "Lien inconnu" });
  res.json(lien);
});

app.get("/:code", (req, res) => {
  const lien = liens.get(req.params.code);
  if (!lien) return res.status(404).json({ erreur: "Lien inconnu" });
  lien.visites += 1;
  res.redirect(302, lien.url);
});
@tests
const poste = (url) => requete(app, "POST", "/liens", { corps: { url } });
test("Un lien est créé", async () => { const r = await poste("https://exemple.cg/long"); egal([r.statut, r.corps], [201, { code: "abcde", url: "https://exemple.cg/long" }]); });
test("La même adresse garde son code", async () => { const r = await poste("https://exemple.cg/long"); egal([r.statut, r.corps.code], [200, "abcde"]); });
test("Un code déjà pris est retiré", async () => egal((await poste("https://autre.cg/")).corps.code, "fghjk"));
test("Les adresses dangereuses sont refusées", async () => { for (const u of ["javascript:alert(1)", "ftp://x.cg", "pas une adresse", undefined]) egal((await poste(u)).statut, 400); });
test("Le code redirige en 302", async () => { const r = await requete(app, "GET", "/abcde"); egal([r.statut, r.entetes.location], [302, "https://exemple.cg/long"]); });
test("Les visites se comptent", async () => { await requete(app, "GET", "/abcde"); egal((await requete(app, "GET", "/liens/abcde")).corps.visites, 2); });
test("Un code inconnu rend 404", async () => egal((await requete(app, "GET", "/zzzzz")).statut, 404));

# 119 | Mini-projet backend : protéger et mettre en cache
Ton raccourcisseur est en ligne. Quelqu'un crée 10 000 liens par minute, et un lien populaire est ouvert 500 fois par seconde. Deux réponses : limiter, et se souvenir.
## Le seau à jetons
Chaque visiteur a un seau de 5 jetons. Une requête en coûte un. Le seau se remplit d'un jeton toutes les 10 secondes. On autorise ainsi une petite rafale, mais pas un déluge.
```
const gagnes = (maintenant - seau.vu) / 10_000;
seau.jetons = Math.min(5, seau.jetons + gagnes);
```
Pas de minuteur : on calcule ce qui a été gagné depuis la dernière visite.
## Le cache
Garder en mémoire les réponses souvent demandées évite un aller-retour vers la base. Deux questions, toujours les mêmes :
1. **Combien de temps ?** Une durée de vie, par exemple 60 secondes.
2. **Combien de choses ?** Une limite. Sans elle, la mémoire se remplit jusqu'à la panne.
Quand il est plein, on jette l'élément le moins récemment utilisé : c'est un cache **LRU**. Une `Map` garde l'ordre d'insertion ; retirer puis remettre une clé la place à la fin.
> « Il n'y a que deux choses difficiles en informatique : invalider un cache et nommer les choses. » Quand la donnée change, supprime-la du cache au même endroit.
@points
- Expliquer le seau à jetons
- Donner une durée et une taille à un cache
- Vider le cache quand la donnée change
- Réussir l'exercice du seau et du cache
@exercice js
Écris `creerSeau({ taille, recharge, maintenant })`, qui rend une fonction `passer(cle)` → `true` ou `false` (`recharge` : ms pour regagner un jeton). Puis `creerCache({ max, duree, maintenant })` avec `lire(cle)` (`undefined` si absent ou périmé), `ecrire(cle, valeur)` et `oublier(cle)`. Plein, il jette la clé la moins récemment **lue ou écrite**.
@depart
function creerSeau({ taille, recharge, maintenant }) {
  return () => true;
}

function creerCache({ max, duree, maintenant }) {
  const cache = new Map();
  return { lire: (cle) => cache.get(cle), ecrire: (cle, v) => cache.set(cle, v), oublier: (cle) => cache.delete(cle) };
}
@solution
function creerSeau({ taille, recharge, maintenant }) {
  const seaux = new Map();
  return (cle) => {
    const t = maintenant();
    const seau = seaux.get(cle) ?? { jetons: taille, vu: t };
    seau.jetons = Math.min(taille, seau.jetons + (t - seau.vu) / recharge);
    seau.vu = t;
    seaux.set(cle, seau);
    if (seau.jetons < 1) return false;
    seau.jetons -= 1;
    return true;
  };
}

function creerCache({ max, duree, maintenant }) {
  const cache = new Map();
  const placer = (cle, ligne) => {
    cache.delete(cle);
    cache.set(cle, ligne);
  };
  return {
    lire(cle) {
      const ligne = cache.get(cle);
      if (!ligne) return undefined;
      if (maintenant() >= ligne.expire) {
        cache.delete(cle);
        return undefined;
      }
      placer(cle, ligne);
      return ligne.valeur;
    },
    ecrire(cle, valeur) {
      placer(cle, { valeur, expire: maintenant() + duree });
      if (cache.size > max) cache.delete(cache.keys().next().value);
    },
    oublier: (cle) => cache.delete(cle),
  };
}
@tests
let t = 0; const maintenant = () => t;
test("Une rafale passe, puis le seau est vide", () => { const p = creerSeau({ taille: 3, recharge: 10, maintenant }); egal([p("a"), p("a"), p("a"), p("a")], [true, true, true, false]); egal(p("b"), true, "autre visiteur"); });
test("Il se remplit avec le temps, sans déborder", () => { t = 0; const p = creerSeau({ taille: 2, recharge: 10, maintenant }); p("a"); p("a"); t = 5; egal(p("a"), false); t = 10; egal(p("a"), true); t = 9999; egal([p("a"), p("a"), p("a")], [true, true, false]); });
test("Le cache rend, puis oublie", () => { t = 0; const c = creerCache({ max: 2, duree: 60, maintenant }); c.ecrire("x", 1); egal(c.lire("x"), 1); t = 60; egal(c.lire("x"), undefined); });
test("Plein, il jette le moins récent", () => { t = 0; const c = creerCache({ max: 2, duree: 60, maintenant }); c.ecrire("a", 1); c.ecrire("b", 2); c.lire("a"); c.ecrire("c", 3); egal([c.lire("a"), c.lire("b"), c.lire("c")], [1, undefined, 3]); });
test("Oublier agit tout de suite", () => { const c = creerCache({ max: 2, duree: 60, maintenant }); c.ecrire("a", 0); egal(c.lire("a"), 0); c.oublier("a"); egal(c.lire("a"), undefined); });

# 120 | Mini-projet backend : prêt pour la production
Un service en ligne redémarre, tombe, se met à jour. Dernier jour du mois 4 : le rendre solide et compréhensible par d'autres.
## La route de santé
```
GET /sante → 200 { "statut": "ok", "base": "ok" }
           → 503 { "statut": "panne", "base": "panne" }
```
L'hébergeur l'appelle toutes les quelques secondes et n'envoie de visiteurs que si elle répond 200. Vérifie vraiment la base, avec un délai court : une vérification qui attend 30 secondes ne sert à rien.
## S'arrêter proprement
À chaque mise à jour, le serveur reçoit `SIGTERM`. Cesse d'accepter, finis ce qui est en cours, ferme la base, puis quitte.
```
process.on("SIGTERM", () => serveur.close(() => base.close()));
```
## Des journaux utiles
Une ligne JSON par requête : date, méthode, chemin, statut, durée, identifiant de requête. On pourra chercher et compter.
## Documenter
Un fichier **OpenAPI** décrit chaque route ; des outils en tirent une page d'essai et du code client. Au minimum, un README avec un exemple `curl` par route.
> Quatre mois ! Tu sais construire un service, le protéger et le livrer. Le mois 5 lui donne une mémoire durable : la base de données.
@points
- Écrire une route de santé qui vérifie la base
- Arrêter le serveur sans couper les requêtes
- Documenter chaque route avec un exemple
- Réussir l'exercice de santé
@exercice node
Écris `avecDelai(promesse, ms)`, qui rend le résultat ou lève une erreur « délai dépassé », et la route `GET /sante`. Elle appelle en même temps toutes les fonctions de `verifications` (chacune a 100 ms). Réponse : `{ statut, details: { nom: "ok" | "panne" } }`, 200 si tout va bien, sinon 503. Le détail de l'erreur ne sort pas.
@avant
window.verifications = { base: async () => true, courrier: async () => true };
@depart
import express from "express";

export function avecDelai(promesse, ms) {
  return promesse;
}

const app = express();

app.get("/sante", (req, res) => {
  res.json({ statut: "ok" });
});
@solution
import express from "express";

export function avecDelai(promesse, ms) {
  let minuteur;
  const limite = new Promise((_, refuser) => {
    minuteur = setTimeout(() => refuser(new Error("délai dépassé")), ms);
  });
  return Promise.race([promesse, limite]).finally(() => clearTimeout(minuteur));
}

const app = express();

app.get("/sante", async (req, res) => {
  const paires = await Promise.all(
    Object.entries(verifications).map(async ([nom, verifier]) => {
      try {
        await avecDelai(verifier(), 100);
        return [nom, "ok"];
      } catch {
        return [nom, "panne"];
      }
    }),
  );
  const sain = paires.every(([, etat]) => etat === "ok");
  res.status(sain ? 200 : 503).json({ statut: sain ? "ok" : "panne", details: Object.fromEntries(paires) });
});
@tests
const sante = () => requete(app, "GET", "/sante");
test("Tout va bien", async () => { const r = await sante(); egal([r.statut, r.corps], [200, { statut: "ok", details: { base: "ok", courrier: "ok" } }]); });
test("Une panne se voit, sans détail", async () => { verifications.base = async () => { throw new Error("mot de passe refusé pour admin@10.0.0.4"); }; const r = await sante(); egal([r.statut, r.corps], [503, { statut: "panne", details: { base: "panne", courrier: "ok" } }]); });
test("Une base muette ne bloque pas", async () => { verifications.base = () => new Promise(() => {}); const t = performance.now(); egal((await sante()).statut, 503); ok(performance.now() - t < 600, "réponse trop lente"); });
test("Les vérifications partent ensemble", async () => { const lente = () => new Promise((r) => setTimeout(r, 70)); for (const n of ["base", "courrier", "a", "b", "c", "d"]) verifications[n] = lente; const t = performance.now(); egal((await sante()).statut, 200); ok(performance.now() - t < 350, "elles s’attendent les unes les autres"); });
test("avecDelai rend le résultat", async () => egal(await avecDelai(Promise.resolve(5), 50), 5));
