# 121 | MongoDB : des documents
Jusqu'ici, tout disparaissait au redémarrage. Une base de données garde, retrouve et protège. MongoDB range des **documents**, proches des objets JavaScript, dans des **collections**.
```
import { MongoClient } from "mongodb";

const client = new MongoClient(process.env.MONGODB_URI);
const membres = client.db("devnet").collection("membres");

const { insertedId } = await membres.insertOne({ nom: "Awa", ville: "Oyo", langages: ["JS"] });
const awa = await membres.findOne({ nom: "Awa" });
```
## `_id`
Chaque document en a un, unique. Si tu n'en donnes pas, MongoDB crée un `ObjectId`. Ce n'est **pas** du texte : pour chercher par un identifiant venu de l'adresse, convertis-le.
```
await membres.findOne({ _id: new ObjectId(req.params.id) });
```
`new ObjectId("abc")` lève une erreur : vérifie avec `ObjectId.isValid(id)` et réponds 404.
## `find` rend un curseur
`find()` ne rend pas un tableau, mais de quoi le parcourir. `toArray()` lit tout ; pour beaucoup de lignes, avance avec `for await`.
> Ouvre **un seul** `MongoClient` pour toute l'application. En ouvrir un par requête épuise la base en quelques minutes.
@points
- Créer un compte gratuit MongoDB Atlas, ou installer MongoDB
- Insérer et relire un document
- Convertir un identifiant reçu en `ObjectId`
- Réussir l'exercice des membres
@exercice node
Dans l'atelier, la base est en mémoire et répond comme le pilote officiel. Écris `ajouter(membre)`, qui rend l'identifiant en **texte**, `parId(id)`, qui rend le document ou `null` (même si `id` est n'importe quoi), et `deLaVille(ville)`, qui rend un tableau.
@depart
import { MongoClient, ObjectId } from "mongodb";

const membres = new MongoClient(process.env.MONGODB_URI).db("j121").collection("membres");

export async function ajouter(membre) {
  await membres.insertOne(membre);
}

export async function parId(id) {
  return membres.findOne({ _id: id });
}

export async function deLaVille(ville) {
  return membres.find({ ville });
}
@solution
import { MongoClient, ObjectId } from "mongodb";

const membres = new MongoClient(process.env.MONGODB_URI).db("j121").collection("membres");

export async function ajouter(membre) {
  const { insertedId } = await membres.insertOne(membre);
  return insertedId.toString();
}

export async function parId(id) {
  if (!ObjectId.isValid(id)) return null;
  return membres.findOne({ _id: new ObjectId(id) });
}

export async function deLaVille(ville) {
  return membres.find({ ville }).toArray();
}
@tests
let id;
test("Ajouter rend un identifiant en texte", async () => { id = await ajouter({ nom: "Awa", ville: "Oyo" }); ok(/^[0-9a-f]{24}$/.test(id) && typeof id === "string", String(id)); });
test("Le membre se retrouve par ce texte", async () => egal((await parId(id))?.nom, "Awa"));
test("Un identifiant faux rend null", async () => { for (const x of ["abc", "", undefined, "000000000000000000000000"]) egal(await parId(x), null); });
test("La ville rend un tableau", async () => { await ajouter({ nom: "Brice", ville: "Dolisie" }); await ajouter({ nom: "Chris", ville: "Oyo" }); const l = await deLaVille("Oyo"); ok(Array.isArray(l), "ce n’est pas un tableau"); egal(l.map((m) => m.nom), ["Awa", "Chris"]); });

# 122 | MongoDB : poser la bonne question
Un filtre est un objet. Une valeur simple veut dire « égal » ; un opérateur commence par `$`.
| Besoin | Filtre |
|---|---|
| au moins 18 ans | `{ age: { $gte: 18 } }` |
| Oyo ou Dolisie | `{ ville: { $in: ["Oyo", "Dolisie"] } }` |
| sans photo | `{ photo: { $exists: false } }` |
| connaît React | `{ langages: "React" }` |
| l'un ou l'autre | `{ $or: [{ … }, { … }] }` |
| champ imbriqué | `{ "adresse.ville": "Oyo" }` |
Plusieurs champs dans le même objet veulent dire **et**. Pour un tableau, une valeur simple veut dire « contient ».
## Choisir, trier, limiter
```
membres.find({ age: { $gte: 18 } })
  .project({ nom: 1, ville: 1, _id: 0 })
  .sort({ nom: 1 })
  .limit(20)
```
La **projection** évite de sortir l'empreinte du mot de passe et allège la réponse.
## L'injection
Si le corps reçu est `{ "mdp": { "$ne": null } }`, alors `findOne({ email, mdp: req.body.mdp })` trouve le premier compte venu. Exige du texte : `String(…)`, ou un schéma (jour 100).
> Compte avec `countDocuments(filtre)`. Charger 10 000 documents pour lire `.length` est une erreur fréquente.
@points
- Combiner plusieurs conditions
- Ne sortir que les champs utiles
- Empêcher un opérateur venu de la requête
- Réussir l'exercice des filtres
@exercice node
Écris trois fonctions sur `offres` (`{ titre, ville, salaire, langages, ouverte }`). `chercher({ villes, minimum, langage })` : offres **ouvertes**, chaque critère étant facultatif, triées par salaire décroissant, 10 au plus, avec seulement `titre` et `salaire`. `aNegocier()` : le nombre d'offres sans `salaire`. `parTitre(titre)` : une offre, en se protégeant contre un objet comme `{ $ne: null }` (rendre `null`).
@avant
bdd("j122").collection("offres").insertMany([
  { titre: "Front", ville: "Oyo", salaire: 400, langages: ["React", "CSS"], ouverte: true },
  { titre: "Back", ville: "Brazzaville", salaire: 600, langages: ["Node"], ouverte: true },
  { titre: "Mobile", ville: "Brazzaville", salaire: 550, langages: ["React"], ouverte: false },
  { titre: "Stage", ville: "Dolisie", langages: ["React"], ouverte: true },
  { titre: "Full stack", ville: "Brazzaville", salaire: 700, langages: ["React", "Node"], ouverte: true },
]);
@depart
import { MongoClient } from "mongodb";

const offres = new MongoClient(process.env.MONGODB_URI).db("j122").collection("offres");

export async function chercher({ villes, minimum, langage } = {}) {
  return offres.find({ villes, minimum, langage }).toArray();
}

export async function aNegocier() {
  return 0;
}

export async function parTitre(titre) {
  return offres.findOne({ titre });
}
@solution
import { MongoClient } from "mongodb";

const offres = new MongoClient(process.env.MONGODB_URI).db("j122").collection("offres");

export async function chercher({ villes, minimum, langage } = {}) {
  const filtre = { ouverte: true };
  if (villes?.length) filtre.ville = { $in: villes };
  if (minimum) filtre.salaire = { $gte: minimum };
  if (langage) filtre.langages = langage;
  return offres.find(filtre).project({ titre: 1, salaire: 1, _id: 0 }).sort({ salaire: -1 }).limit(10).toArray();
}

export async function aNegocier() {
  return offres.countDocuments({ salaire: { $exists: false } });
}

export async function parTitre(titre) {
  if (typeof titre !== "string") return null;
  return offres.findOne({ titre });
}
@tests
const titres = async (f) => (await chercher(f)).map((o) => o.titre);
test("Sans critère : les offres ouvertes, les mieux payées d’abord", async () => egal(await titres(), ["Full stack", "Back", "Front", "Stage"]));
test("Seulement titre et salaire", async () => egal((await chercher({ minimum: 700 })), [{ titre: "Full stack", salaire: 700 }]));
test("Les critères se cumulent", async () => { egal(await titres({ villes: ["Oyo", "Brazzaville"], langage: "React" }), ["Full stack", "Front"]); egal(await titres({ minimum: 500, langage: "Node" }), ["Full stack", "Back"]); });
test("Compter les offres sans salaire", async () => egal(await aNegocier(), 1));
test("Par titre, sans injection", async () => { egal((await parTitre("Back")).ville, "Brazzaville"); egal(await parTitre({ $ne: null }), null); });

# 123 | MongoDB : modifier au bon endroit
On ne lit pas un document pour le modifier puis le réécrire : deux requêtes en même temps s'écraseraient. On envoie le **changement**, et la base l'applique d'un seul geste.
| Opérateur | Effet |
|---|---|
| `$set` / `$unset` | donner, retirer un champ |
| `$inc` | ajouter à un nombre |
| `$push` / `$pull` | ajouter, retirer dans un tableau |
| `$addToSet` | ajouter **s'il n'y est pas déjà** |
```
await posts.updateOne({ _id }, { $inc: { vues: 1 } });
await posts.updateOne({ _id }, { $addToSet: { aimePar: membreId } });
```
Mille visiteurs au même instant : `$inc` compte 1 000. Lire puis écrire en perdrait la plupart.
## Lire le résultat
`matchedCount` : combien correspondaient. `modifiedCount` : combien ont changé. Aucun trouvé : 404. Trouvé mais non modifié : la valeur était déjà la bonne.
## Une condition dans le filtre
Vendre seulement s'il en reste : la vérification et l'action ne font qu'un.
```
updateOne({ _id, stock: { $gte: 2 } }, { $inc: { stock: -2 } })
```
## Créer ou modifier
`{ upsert: true }` crée le document s'il n'existe pas. Pratique pour un compteur par jour.
> `updateOne({ _id }, { nom: "Awa" })` sans `$set` est refusé. Heureusement : cela remplacerait tout le document.
@points
- Compter sans perdre de visites
- Lire `matchedCount` et `modifiedCount`
- Mettre la condition dans le filtre
- Réussir l'exercice des compteurs
@exercice node
Écris : `aimer(postId, membre)` (rend `true` si c'est un nouveau « j'aime », une seule fois par membre), `retirer(postId, membre)`, `acheter(produitId, quantite)` (rend `true` seulement s'il y avait assez de stock ; le stock ne passe jamais sous 0, même avec des achats simultanés) et `visite(jour)`, qui compte les visites dans `compteurs` (document créé au besoin) et rend le total.
@avant
bdd("j123").collection("posts").insertOne({ _id: 1, aimePar: [] });
bdd("j123").collection("produits").insertOne({ _id: 1, stock: 5 });
@depart
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j123");
const posts = base.collection("posts");
const produits = base.collection("produits");
const compteurs = base.collection("compteurs");

export async function aimer(postId, membre) {
  await posts.updateOne({ _id: postId }, { $push: { aimePar: membre } });
  return true;
}
export async function retirer(postId, membre) {}

export async function acheter(produitId, quantite) {
  const produit = await produits.findOne({ _id: produitId });
  await produits.updateOne({ _id: produitId }, { $set: { stock: produit.stock - quantite } });
  return true;
}
export async function visite(jour) {
  return 1;
}
@solution
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j123");
const posts = base.collection("posts");
const produits = base.collection("produits");
const compteurs = base.collection("compteurs");

export async function aimer(postId, membre) {
  const { modifiedCount } = await posts.updateOne({ _id: postId }, { $addToSet: { aimePar: membre } });
  return modifiedCount === 1;
}
export async function retirer(postId, membre) {
  await posts.updateOne({ _id: postId }, { $pull: { aimePar: membre } });
}

export async function acheter(produitId, quantite) {
  const { modifiedCount } = await produits.updateOne(
    { _id: produitId, stock: { $gte: quantite } },
    { $inc: { stock: -quantite } },
  );
  return modifiedCount === 1;
}
export async function visite(jour) {
  const compteur = await compteurs.findOneAndUpdate({ jour }, { $inc: { total: 1 } }, { upsert: true, returnDocument: "after" });
  return compteur.total;
}
@tests
const post = () => bdd("j123").collection("posts").findOne({ _id: 1 });
const stock = async () => (await bdd("j123").collection("produits").findOne({ _id: 1 })).stock;
test("Aimer une seule fois", async () => { egal([await aimer(1, "awa"), await aimer(1, "awa"), await aimer(1, "brice")], [true, false, true]); egal((await post()).aimePar, ["awa", "brice"]); });
test("Retirer son « j’aime »", async () => { await retirer(1, "awa"); egal((await post()).aimePar, ["brice"]); });
test("Cinq en stock, quatre achats de 2 au même instant", async () => { const r = await Promise.all([1, 2, 3, 4].map(() => acheter(1, 2))); egal(r.filter(Boolean).length, 2, "achats acceptés"); egal(await stock(), 1); });
test("Les visites se comptent, même simultanées", async () => { await Promise.all([1, 2, 3].map(() => visite("2026-12-27"))); egal(await visite("2026-12-27"), 4); egal(await visite("2026-12-28"), 1); });

# 124 | MongoDB : calculer avec l'agrégation
« Quel est le chiffre d'affaires par ville ? » Charger toutes les commandes dans Node pour additionner serait lent. L'**agrégation** fait le calcul dans la base, étape par étape, comme une chaîne d'atelier.
```
commandes.aggregate([
  { $match: { statut: "payee" } },
  { $group: { _id: "$ville", total: { $sum: "$montant" }, nombre: { $sum: 1 } } },
  { $sort: { total: -1 } },
  { $limit: 5 },
]);
```
`"$ville"` avec un dollar veut dire « la valeur du champ ville ». `{ $sum: 1 }` ajoute 1 par document : c'est un compteur.
## Les étapes à connaître
| Étape | Rôle |
|---|---|
| `$match` | garder certaines lignes, à mettre **en premier** |
| `$unwind` | une ligne par élément d'un tableau |
| `$group` | regrouper et calculer |
| `$project` | choisir et renommer les champs |
| `$lookup` | joindre une autre collection (demain) |
## Déplier un tableau
Une commande contient `articles: [{ nom, prix, quantite }]`. Pour les meilleures ventes, déplie d'abord, puis regroupe par article.
```
{ $unwind: "$articles" },
{ $group: { _id: "$articles.nom", vendus: { $sum: "$articles.quantite" } } }
```
> Construis la chaîne étape par étape, en regardant le résultat à chaque ajout. MongoDB Compass le montre à l'écran.
@points
- Filtrer avant de regrouper
- Compter avec `$sum: 1`
- Déplier un tableau avant de regrouper
- Réussir l'exercice des ventes
@exercice node
Écris `parVille()`, qui rend pour les commandes **payées** `{ ville, total, nombre }`, du plus gros total au plus petit, et `meilleures(n)`, qui rend les `n` articles les plus vendus (payés), `{ nom, vendus, recette }`, avec recette = prix × quantité. À égalité de ventes, la plus grosse recette d'abord.
@avant
bdd("j124").collection("commandes").insertMany([
  { ville: "Oyo", statut: "payee", montant: 3000, articles: [{ nom: "Café", prix: 500, quantite: 4 }, { nom: "Pain", prix: 200, quantite: 5 }] },
  { ville: "Brazzaville", statut: "payee", montant: 5000, articles: [{ nom: "Riz", prix: 1000, quantite: 5 }] },
  { ville: "Oyo", statut: "annulee", montant: 9000, articles: [{ nom: "Café", prix: 500, quantite: 18 }] },
  { ville: "Oyo", statut: "payee", montant: 4000, articles: [{ nom: "Café", prix: 500, quantite: 8 }] },
]);
@depart
import { MongoClient } from "mongodb";

const commandes = new MongoClient(process.env.MONGODB_URI).db("j124").collection("commandes");

export async function parVille() {
  return commandes.aggregate([{ $group: { _id: "$ville", total: { $sum: 1 } } }]).toArray();
}

export async function meilleures(n) {
  return [];
}
@solution
import { MongoClient } from "mongodb";

const commandes = new MongoClient(process.env.MONGODB_URI).db("j124").collection("commandes");

export async function parVille() {
  return commandes
    .aggregate([
      { $match: { statut: "payee" } },
      { $group: { _id: "$ville", total: { $sum: "$montant" }, nombre: { $sum: 1 } } },
      { $sort: { total: -1 } },
      { $project: { _id: 0, ville: "$_id", total: 1, nombre: 1 } },
    ])
    .toArray();
}

export async function meilleures(n) {
  return commandes
    .aggregate([
      { $match: { statut: "payee" } },
      { $unwind: "$articles" },
      {
        $group: {
          _id: "$articles.nom",
          vendus: { $sum: "$articles.quantite" },
          recette: { $sum: { $multiply: ["$articles.prix", "$articles.quantite"] } },
        },
      },
      { $sort: { vendus: -1, recette: -1 } },
      { $limit: n },
      { $project: { _id: 0, nom: "$_id", vendus: 1, recette: 1 } },
    ])
    .toArray();
}
@tests
test("Le total par ville, sans les annulées", async () => { const r = await parVille(); egal(r.map((v) => [v.ville, v.total, v.nombre]), [["Oyo", 7000, 2], ["Brazzaville", 5000, 1]]); });
test("Le champ s’appelle ville, pas _id", async () => ok(!("_id" in (await parVille())[0]), "_id est encore là"));
test("Les meilleures ventes", async () => egal((await meilleures(3)).map((a) => [a.nom, a.vendus, a.recette]), [["Café", 12, 6000], ["Riz", 5, 5000], ["Pain", 5, 1000]]));
test("La limite est respectée", async () => egal((await meilleures(1)).length, 1));

# 125 | MongoDB : relier des collections
Un post a un auteur. Recopier son nom et sa photo dans chaque post, ou garder seulement son identifiant et le rechercher ? Aujourd'hui, la deuxième façon.
```
{ _id: 9, texte: "Bonjour", auteur: 7 }      // posts
{ _id: 7, nom: "Awa", photo: "…" }           // membres
```
## Le problème des N + 1 requêtes
Lire 20 posts, puis l'auteur de chacun dans une boucle : 21 allers-retours. À 40 ms chacun, presque une seconde. Fais-en deux :
```
const posts = await base.posts.find().limit(20).toArray();
const ids = [...new Set(posts.map((p) => p.auteur))];
const auteurs = await base.membres.find({ _id: { $in: ids } }).toArray();
const parId = new Map(auteurs.map((a) => [String(a._id), a]));
```
La `Map` retrouve chaque auteur immédiatement, sans reparcourir la liste.
## Ou une jointure
```
{ $lookup: { from: "membres", localField: "auteur", foreignField: "_id", as: "auteur" } },
{ $unwind: "$auteur" }
```
`$lookup` rend un **tableau** ; `$unwind` en fait un objet, mais **écarte** les posts dont l'auteur a disparu.
## Quand l'autre n'existe plus
MongoDB ne vérifie pas les liens. Un membre supprimé laisse des posts sans auteur : prévois « Membre parti » à l'écran.
> Le signe d'un N + 1 : un `await` dans une boucle qui parle à la base.
@points
- Repérer un N + 1
- Lire les auteurs en une seule requête
- Prévoir un auteur disparu
- Réussir l'exercice du fil
@exercice node
Écris `fil(limite)` : les posts du plus récent au plus ancien, chacun `{ texte, auteur: { nom }, reponses }`, où `reponses` est le **nombre** de documents de `reponses` liés (`post`). Un auteur disparu donne `{ nom: "Membre parti" }`. Au plus **3 appels** à la base, quelle que soit la limite.
@avant
window.__lectures = 0;
(() => { const b = bdd("j125");
b.collection("membres").insertMany([{ _id: 1, nom: "Awa", mdp: "x" }, { _id: 2, nom: "Brice", mdp: "y" }]);
b.collection("posts").insertMany([{ _id: 10, texte: "Premier", auteur: 1, date: 1 }, { _id: 11, texte: "Deuxième", auteur: 2, date: 2 }, { _id: 12, texte: "Troisième", auteur: 99, date: 3 }, { _id: 13, texte: "Quatrième", auteur: 1, date: 4 }]);
b.collection("reponses").insertMany([{ post: 13, texte: "a" }, { post: 13, texte: "b" }, { post: 10, texte: "c" }]);
for (const n of ["membres", "posts", "reponses"]) for (const f of ["find", "findOne", "aggregate", "countDocuments"]) { const c = b.collection(n); const vrai = c[f].bind(c); c[f] = (...a) => { window.__lectures += 1; return vrai(...a); }; } })();
@depart
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j125");

export async function fil(limite) {
  const posts = await base.collection("posts").find().limit(limite).toArray();
  for (const post of posts) {
    post.auteur = await base.collection("membres").findOne({ _id: post.auteur });
    post.reponses = await base.collection("reponses").countDocuments({ post: post._id });
  }
  return posts;
}
@solution
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j125");

export async function fil(limite) {
  const posts = await base.collection("posts").find().sort({ date: -1 }).limit(limite).toArray();
  const [membres, comptes] = await Promise.all([
    base.collection("membres").find({ _id: { $in: [...new Set(posts.map((p) => p.auteur))] } }).project({ nom: 1 }).toArray(),
    base.collection("reponses").aggregate([
      { $match: { post: { $in: posts.map((p) => p._id) } } },
      { $group: { _id: "$post", nombre: { $sum: 1 } } },
    ]).toArray(),
  ]);
  const noms = new Map(membres.map((m) => [String(m._id), m.nom]));
  const nombres = new Map(comptes.map((c) => [String(c._id), c.nombre]));
  return posts.map((p) => ({
    texte: p.texte,
    auteur: { nom: noms.get(String(p.auteur)) ?? "Membre parti" },
    reponses: nombres.get(String(p._id)) ?? 0,
  }));
}
@tests
let r;
test("Du plus récent au plus ancien", async () => { __lectures = 0; r = await fil(4); egal(r.map((p) => p.texte), ["Quatrième", "Troisième", "Deuxième", "Premier"]); });
test("Trois appels à la base au plus", () => ok(__lectures <= 3, `${__lectures} appels`));
test("Chaque post a son auteur, sans donnée privée", () => egal(r.map((p) => p.auteur), [{ nom: "Awa" }, { nom: "Membre parti" }, { nom: "Brice" }, { nom: "Awa" }]));
test("Le nombre de réponses", () => egal(r.map((p) => p.reponses), [2, 0, 0, 1]));
test("La limite est respectée", async () => egal((await fil(2)).length, 2));

# 126 | Schémas : imbriquer ou relier
MongoDB te laisse ranger comme tu veux. C'est une liberté dangereuse : un mauvais choix coûte des semaines. La règle : **range ensemble ce qui se lit ensemble**.
| Imbrique quand… | Relie quand… |
|---|---|
| on le lit toujours avec le parent | on le lit aussi tout seul |
| il y en a peu (adresses) | il peut y en avoir des milliers (commentaires) |
| il n'appartient qu'à ce parent | plusieurs parents le partagent (auteur) |
## La limite qui surprend
Un document fait **16 Mo** au maximum. Un post populaire avec 50 000 commentaires imbriqués devient lent, puis casse. Un tableau qui grandit sans fin est toujours une erreur.
## Recopier exprès
Une commande garde le nom et le prix **au moment de l'achat**. Si le prix change demain, la facture d'hier ne bouge pas. Ici, recopier n'est pas de la paresse : c'est la vérité historique.
## Le mélange utile
Un post peut garder ses 3 derniers commentaires et un compteur, et le reste vit dans sa collection. L'écran s'affiche en une lecture.
> Commence par écrire les écrans et ce qu'ils lisent. Le schéma en découle, pas l'inverse.
@points
- Appliquer la question « lu ensemble ? »
- Repérer un tableau qui grandit sans fin
- Expliquer pourquoi une commande recopie le prix
- Réussir l'exercice des commentaires
@exercice node
Écris `commenter(postId, auteur, texte)` : range le commentaire dans `commentaires`, augmente `post.nombre` et garde dans `post.derniers` les **3 plus récents** `{ auteur, texte }`, le plus récent en premier. Et `commander(produitIds)`, qui rend la commande enregistrée avec `lignes: [{ nom, prix }]` **recopiés** et son `total` : un changement de prix ne la modifie pas. Un produit inconnu lève une erreur et n'enregistre rien.
@avant
bdd("j126").collection("posts").insertOne({ _id: 1, nombre: 0, derniers: [] });
bdd("j126").collection("produits").insertMany([{ _id: 1, nom: "Café", prix: 500 }, { _id: 2, nom: "Riz", prix: 1000 }]);
@depart
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j126");

export async function commenter(postId, auteur, texte) {
  await base.collection("posts").updateOne({ _id: postId }, { $push: { derniers: { auteur, texte } } });
}

export async function commander(produitIds) {
  await base.collection("commandes").insertOne({ produits: produitIds });
}
@solution
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j126");

export async function commenter(postId, auteur, texte) {
  const posts = base.collection("posts");
  await base.collection("commentaires").insertOne({ post: postId, auteur, texte, date: new Date() });
  const { derniers } = await posts.findOne({ _id: postId }, { projection: { derniers: 1 } });
  await posts.updateOne(
    { _id: postId },
    { $inc: { nombre: 1 }, $set: { derniers: [{ auteur, texte }, ...derniers].slice(0, 3) } },
  );
}

export async function commander(produitIds) {
  const produits = await base.collection("produits").find({ _id: { $in: produitIds } }).toArray();
  const lignes = produitIds.map((id) => {
    const produit = produits.find((p) => p._id === id);
    if (!produit) throw new Error(`Produit ${id} introuvable`);
    return { produit: id, nom: produit.nom, prix: produit.prix };
  });
  const commande = { lignes, total: lignes.reduce((s, l) => s + l.prix, 0), date: new Date() };
  const { insertedId } = await base.collection("commandes").insertOne(commande);
  return { ...commande, _id: insertedId };
}
@tests
const b = bdd("j126");
test("Cinq commentaires : tous rangés à part", async () => { for (const n of [1, 2, 3, 4, 5]) await commenter(1, "awa", `n${n}`); egal(await b.collection("commentaires").countDocuments({ post: 1 }), 5); });
test("Le post garde les trois derniers et le compte", async () => { const p = await b.collection("posts").findOne({ _id: 1 }); egal(p.nombre, 5); egal(p.derniers.map((c) => c.texte), ["n5", "n4", "n3"]); });
test("La commande recopie nom et prix", async () => { const c = await commander([1, 2, 1]); egal(c.total, 2000); egal(c.lignes.map((l) => [l.nom, l.prix]), [["Café", 500], ["Riz", 1000], ["Café", 500]]); });
test("Un prix qui change ne touche pas l’ancienne commande", async () => { await b.collection("produits").updateOne({ _id: 1 }, { $set: { prix: 900 } }); const c = await b.collection("commandes").findOne({}); egal([c.total, c.lignes[0].prix], [2000, 500]); });
test("Un produit inconnu n’enregistre rien", async () => { await leve(() => commander([1, 99])); egal(await b.collection("commandes").countDocuments(), 1); });

# 127 | Schémas : des règles dans la base
Ton code vérifie les données. Mais un script de correction, un collègue ou une vieille version y écrivent aussi. La base est le **dernier rempart**.
## L'index unique
```
await membres.createIndex({ email: 1 }, { unique: true });
```
Deux inscriptions au même instant : une seule passe, l'autre reçoit l'erreur `11000`. Aucune vérification dans le code ne donne cette garantie.
Un index unique sur **deux** champs interdit la répétition du couple : une personne ne suit la même qu'une fois.
```
await suivis.createIndex({ qui: 1, suit: 1 }, { unique: true });
```
## La forme des documents
MongoDB sait refuser un document mal formé avec `$jsonSchema`. Mongoose fait la même chose côté code.
```
validator: { $jsonSchema: {
  required: ["email", "cree"],
  properties: { email: { bsonType: "string", pattern: "@" } },
} }
```
## Traduire l'erreur
`E11000 duplicate key` ne veut rien dire pour une personne. `erreur.keyPattern` donne le champ : réponds « Cet e-mail est déjà utilisé ».
> Un index unique refuse de se créer s'il y a déjà des doublons. Pose-le le premier jour.
@points
- Créer un index unique, simple puis sur deux champs
- Traduire l'erreur 11000
- Dire pourquoi le code seul ne suffit pas
- Réussir l'exercice des garanties
@exercice node
Écris `preparer()`, qui pose les index : `email` unique et `pseudo` unique dans `membres`, couple `qui` + `suit` unique dans `suivis`. `inscrire({ email, pseudo })` rend `{ ok: true }` ou `{ ok: false, champ }` (le champ en double), avec l'e-mail rangé en minuscules. `suivre(qui, suit)` rend `true` si le lien est nouveau, `false` s'il existe ; se suivre soi-même lève une erreur. Une autre panne de la base remonte telle quelle.
@depart
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j127");
const membres = base.collection("membres");
const suivis = base.collection("suivis");

export async function preparer() {}

export async function inscrire({ email, pseudo }) {
  if (await membres.findOne({ email })) return { ok: false, champ: "email" };
  await membres.insertOne({ email, pseudo });
  return { ok: true };
}

export async function suivre(qui, suit) {
  await suivis.insertOne({ qui, suit });
  return true;
}
@solution
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j127");
const membres = base.collection("membres");
const suivis = base.collection("suivis");

export async function preparer() {
  await membres.createIndex({ email: 1 }, { unique: true });
  await membres.createIndex({ pseudo: 1 }, { unique: true });
  await suivis.createIndex({ qui: 1, suit: 1 }, { unique: true });
}

export async function inscrire({ email, pseudo }) {
  try {
    await membres.insertOne({ email: email.trim().toLowerCase(), pseudo });
    return { ok: true };
  } catch (erreur) {
    if (erreur.code !== 11000) throw erreur;
    return { ok: false, champ: Object.keys(erreur.keyPattern)[0] };
  }
}

export async function suivre(qui, suit) {
  if (qui === suit) throw new Error("On ne se suit pas soi-même");
  try {
    await suivis.insertOne({ qui, suit });
    return true;
  } catch (erreur) {
    if (erreur.code !== 11000) throw erreur;
    return false;
  }
}
@tests
test("Une inscription", async () => { await preparer(); egal(await inscrire({ email: "Awa@exemple.cg", pseudo: "awa" }), { ok: true }); });
test("Le même e-mail, autrement écrit", async () => egal(await inscrire({ email: "awa@EXEMPLE.cg", pseudo: "awa2" }), { ok: false, champ: "email" }));
test("Le même pseudo", async () => egal(await inscrire({ email: "autre@exemple.cg", pseudo: "awa" }), { ok: false, champ: "pseudo" }));
test("La base elle-même refuse le doublon", async () => { const e = await leve(() => bdd("j127").collection("membres").insertOne({ email: "awa@exemple.cg", pseudo: "z" }), "la base accepte un doublon"); egal(e.code, 11000); });
test("Suivre une fois, dans chaque sens", async () => egal([await suivre(1, 2), await suivre(1, 2), await suivre(2, 1), await suivre(1, 3)], [true, false, true, true]));
test("Pas soi-même", () => leve(() => suivre(1, 1)));
test("Une autre panne n’est pas cachée", async () => { const c = bdd("j127").collection("membres"); const vrai = c.insertOne; c.insertOne = async () => { throw new Error("réseau"); }; try { const e = await leve(() => inscrire({ email: "x@y.z", pseudo: "x" }), "la panne a été avalée"); egal(e.message, "réseau"); } finally { c.insertOne = vrai; } });

# 128 | Schémas : faire évoluer sans casser
Le champ `nom` doit devenir `prenom` et `famille`. La base contient 200 000 membres et le site ne peut pas s'arrêter. On procède par **migration**, en trois temps.
1. **Élargir** : le code écrit les anciens **et** les nouveaux champs, et sait lire les deux.
2. **Remplir** : un script convertit les anciens documents, par lots.
3. **Rétrécir** : quand tout est converti, on retire l'ancien champ et l'ancien code.
À chaque étape, l'ancienne et la nouvelle version du site fonctionnent ensemble. C'est indispensable : pendant une mise en ligne, les deux tournent.
## Un script qu'on peut relancer
Il s'arrêtera peut-être au milieu. Il doit pouvoir repartir sans abîmer ce qui est fait : cherche seulement les documents **pas encore** convertis.
```
{ prenom: { $exists: false } }
```
## Garder la trace
Une collection `migrations` note celles déjà passées. Le même fichier ne s'exécute jamais deux fois, et toute l'équipe a la même base.
> Avant une migration : une sauvegarde, et un essai sur une copie. Toujours.
@points
- Décrire les trois temps d'une migration
- Écrire un script qu'on peut relancer
- Noter les migrations déjà passées
- Réussir l'exercice de migration
@exercice node
Écris `separer(nom)` (`"Awa Marie Mbemba"` → `{ prenom: "Awa", famille: "Marie Mbemba" }`, `famille` vide s'il n'y a qu'un mot), la migration `couperLesNoms(taille)`, qui convertit les membres sans `prenom` par lots de `taille`, **garde** `nom` et rend le nombre converti, et `migrer(liste)`, qui joue dans l'ordre les `{ nom, jouer }` pas encore notés dans `migrations`, et rend les noms joués. Une migration en échec n'est pas notée et arrête la suite.
@avant
bdd("j128").collection("membres").insertMany([{ nom: "Awa Marie Mbemba" }, { nom: "Pelé" }, { nom: "  Brice   Okemba " }, { nom: "Ancien", prenom: "Déjà", famille: "Fait" }, { nom: "Chris Ngoma" }]);
@depart
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j128");
const membres = base.collection("membres");

export function separer(nom) {
  const [prenom, famille] = nom.split(" ");
  return { prenom, famille };
}

export async function couperLesNoms(taille) {
  return 0;
}

export async function migrer(liste) {
  for (const m of liste) await m.jouer();
  return liste.map((m) => m.nom);
}
@solution
import { MongoClient } from "mongodb";

const base = new MongoClient(process.env.MONGODB_URI).db("j128");
const membres = base.collection("membres");

export function separer(nom) {
  const [prenom = "", ...reste] = nom.trim().split(/\s+/);
  return { prenom, famille: reste.join(" ") };
}

export async function couperLesNoms(taille) {
  let total = 0;
  for (;;) {
    const lot = await membres.find({ prenom: { $exists: false } }).limit(taille).toArray();
    if (lot.length === 0) return total;
    for (const m of lot) await membres.updateOne({ _id: m._id }, { $set: separer(m.nom) });
    total += lot.length;
  }
}

export async function migrer(liste) {
  const notees = base.collection("migrations");
  const jouees = [];
  for (const { nom, jouer } of liste) {
    if (await notees.findOne({ nom })) continue;
    await jouer();
    await notees.insertOne({ nom, date: new Date() });
    jouees.push(nom);
  }
  return jouees;
}
@tests
const m = bdd("j128").collection("membres");
test("Séparer un nom", () => egal(["Awa Marie Mbemba", "Pelé", "  Brice   Okemba "].map(separer), [{ prenom: "Awa", famille: "Marie Mbemba" }, { prenom: "Pelé", famille: "" }, { prenom: "Brice", famille: "Okemba" }]));
test("Convertir par lots", async () => { egal(await couperLesNoms(2), 4); egal(await m.countDocuments({ prenom: { $exists: false } }), 0); });
test("Ce qui était fait n’a pas bougé, et nom reste", async () => { const d = await m.findOne({ nom: "Ancien" }); egal([d.prenom, d.famille], ["Déjà", "Fait"]); egal(await m.countDocuments({ nom: { $exists: true } }), 5); });
test("Relancer ne fait rien", async () => egal(await couperLesNoms(2), 0));
test("Chaque migration passe une fois, dans l’ordre", async () => { const vu = []; const l = ["001", "002"].map((nom) => ({ nom, jouer: async () => vu.push(nom) })); egal(await migrer(l), ["001", "002"]); egal(await migrer([...l, { nom: "003", jouer: async () => vu.push("003") }]), ["003"]); egal(vu, ["001", "002", "003"]); });
test("Un échec arrête, et pourra être rejoué", async () => { let n = 0; const l = [{ nom: "004", jouer: async () => { n += 1; if (n === 1) throw new Error("coupure"); } }, { nom: "005", jouer: async () => {} }]; await leve(() => migrer(l)); egal(await migrer(l), ["004", "005"]); });

# 129 | Index : trouver sans tout lire
Pour trouver un mot dans un livre sans index, il faut lire chaque page. La base fait pareil : sans index, elle lit **tous** les documents.
| Documents | Sans index | Avec index |
|---|---|---|
| 1 000 | 1 000 lus | environ 10 |
| 1 000 000 | 1 000 000 lus | environ 20 |
C'est rapide sur ton ordinateur avec 50 lignes, et le site tombe avec 500 000.
## Voir ce qui se passe
```
const plan = await posts.find({ auteur: 7 }).explain("executionStats");
plan.executionStats.totalDocsExamined; // documents lus
plan.executionStats.nReturned;         // documents rendus
```
`COLLSCAN` : tout a été lu. `IXSCAN` : un index a servi. Le bon signe : **lus ≈ rendus**.
## Créer un index
```
await posts.createIndex({ auteur: 1 });
```
Crée-le pour les champs qui servent à **filtrer**, **trier** et **joindre** dans des requêtes fréquentes.
## Ce que ça coûte
Chaque index prend de la place et ralentit les écritures : il faut le tenir à jour. Dix index sur une collection très écrite font plus de mal que de bien.
> N'ajoute pas un index « au cas où ». Trouve la requête lente, regarde son plan, ajoute, regarde encore.
@points
- Lire un plan avec `explain`
- Comparer documents lus et rendus
- Citer le coût d'un index
- Réussir l'exercice du diagnostic
@exercice node
Écris `diagnostic(collection, filtre)`, qui rend `{ index, lus, rendus, sain }` : `index` est le nom de l'index utilisé ou `null`, `sain` est vrai si l'on a lu au plus **2 fois** plus de documents que rendus (zéro lu et zéro rendu est sain). Puis `accelerer(collection, filtres)`, qui crée un index simple sur le premier champ de chaque filtre **non sain**, et rend les champs indexés, sans doublon.
@avant
bdd("j129").collection("posts").insertMany(Array.from({ length: 300 }, (_, i) => ({ auteur: i % 30, statut: i % 2 ? "public" : "prive", n: i })));
@depart
export async function diagnostic(collection, filtre) {
  return { index: null, lus: 0, rendus: 0, sain: true };
}

export async function accelerer(collection, filtres) {
  return [];
}
@solution
export async function diagnostic(collection, filtre) {
  const { queryPlanner, executionStats } = await collection.find(filtre).explain("executionStats");
  const lus = executionStats.totalDocsExamined;
  const rendus = executionStats.nReturned;
  return { index: queryPlanner.winningPlan.indexName ?? null, lus, rendus, sain: lus <= rendus * 2 };
}

export async function accelerer(collection, filtres) {
  const champs = [];
  for (const filtre of filtres) {
    if ((await diagnostic(collection, filtre)).sain) continue;
    const champ = Object.keys(filtre)[0];
    await collection.createIndex({ [champ]: 1 });
    if (!champs.includes(champ)) champs.push(champ);
  }
  return champs;
}
@tests
const posts = bdd("j129").collection("posts");
test("Sans index, tout est lu", async () => egal(await diagnostic(posts, { auteur: 7 }), { index: null, lus: 300, rendus: 10, sain: false }));
test("Lire la moitié pour la moitié est sain", async () => egal((await diagnostic(posts, { statut: "public" })).sain, true));
test("Seules les requêtes malades reçoivent un index", async () => egal(await accelerer(posts, [{ auteur: 7 }, { statut: "public" }, { auteur: 12 }, { n: 5 }]), ["auteur", "n"]));
test("Le diagnostic est maintenant bon", async () => egal(await diagnostic(posts, { auteur: 7 }), { index: "auteur_1", lus: 10, rendus: 10, sain: true }));
test("Aucun résultat, aucun document lu : sain", async () => egal((await diagnostic(posts, { auteur: 999 })).sain, true));

# 130 | Index : plusieurs champs
« Les posts publics d'Awa, du plus récent au plus ancien. » Trois champs, un seul index bien construit.
```
await posts.createIndex({ auteur: 1, statut: 1, date: -1 });
```
## L'ordre des champs
Pense à un annuaire trié par nom, puis par prénom. On y trouve vite « Mbemba », ou « Mbemba Awa ». Mais « Awa » seul oblige à tout lire. Un index sert par la **gauche**.
| Requête | Cet index sert ? |
|---|---|
| `auteur` | oui |
| `auteur` + `statut` | oui |
| `auteur`, tri par `date` | en partie |
| `statut` seul | non |
## La règle E-S-R
Dans cet ordre : **É**galité (`auteur: 7`), puis tri (**S**ort), puis intervalle (**R**ange : `$gt`, `$lt`). Un intervalle placé avant le tri oblige la base à retrier.
## Pas de doublon inutile
`{ auteur: 1, date: -1 }` couvre déjà `{ auteur: 1 }` : supprime le second.
## Des index particuliers
- **Partiel** : seulement une partie des documents, par exemple ceux non traités.
- **TTL** : supprime tout seul les documents après une durée. Idéal pour les sessions.
> `skip(100000)` lit et jette 100 000 lignes, même avec un index. C'est la raison du curseur du jour 115.
@points
- Ordonner les champs avec E-S-R
- Dire quelles requêtes un index sert
- Trouver un index devenu inutile
- Réussir l'exercice des index composés
@exercice js
Écris `sert(index, champs)` : l'index (tableau de noms) peut-il servir une requête d'**égalité** sur ces champs, dans n'importe quel ordre, sans trou à gauche ? `proposer({ egalites, tri, intervalle })` rend le tableau de champs selon E-S-R, sans doublon. `inutiles(liste)` rend les index entièrement couverts par le **début** d'un autre, plus long.
@depart
function sert(index, champs) {
  return champs.every((c) => index.includes(c));
}

function proposer({ egalites = [], tri = [], intervalle = [] }) {
  return [...intervalle, ...egalites, ...tri];
}

function inutiles(liste) {
  return [];
}
@solution
function sert(index, champs) {
  const debut = index.slice(0, champs.length);
  return champs.length > 0 && debut.length === champs.length && champs.every((c) => debut.includes(c));
}

function proposer({ egalites = [], tri = [], intervalle = [] }) {
  return [...new Set([...egalites, ...tri, ...intervalle])];
}

function inutiles(liste) {
  return liste.filter((court) => liste.some((long) => long.length > court.length && court.every((c, i) => long[i] === c)));
}
@tests
const I = ["auteur", "statut", "date"];
test("Par la gauche, l’index sert", () => egal([sert(I, ["auteur"]), sert(I, ["statut", "auteur"]), sert(I, ["date", "auteur", "statut"])], [true, true, true]));
test("Avec un trou, non", () => egal([sert(I, ["statut"]), sert(I, ["auteur", "date"]), sert(I, ["ville"]), sert(I, [])], [false, false, false, false]));
test("Égalité, tri, intervalle", () => egal(proposer({ egalites: ["auteur", "statut"], tri: ["date"], intervalle: ["vues"] }), ["auteur", "statut", "date", "vues"]));
test("Un champ trié et borné n’apparaît qu’une fois", () => egal(proposer({ egalites: ["auteur"], tri: ["date"], intervalle: ["date"] }), ["auteur", "date"]));
test("Les index couverts par un autre", () => egal(inutiles([["auteur"], ["auteur", "date"], ["date"], ["auteur", "statut"]]), [["auteur"]]));

# 131 | Relier front et back : la première jonction
Deux programmes : React sur le port 5173, l'API sur le port 3000. Le navigateur considère deux **origines** différentes, et se méfie.
## CORS
Par défaut, une page ne peut pas lire la réponse d'une autre origine. C'est l'API qui donne l'autorisation, avec un en-tête.
```
Access-Control-Allow-Origin: http://localhost:5173
Access-Control-Allow-Credentials: true
```
Pour un `POST` en JSON, le navigateur envoie d'abord une question, `OPTIONS` (« preflight ») : l'API doit y répondre.
## Plus simple : une seule origine
En développement, Vite transmet les appels à ta place. Plus de CORS du tout, et c'est le même montage qu'en ligne, avec `/api` servi par le même domaine.
```
// vite.config.js
server: { proxy: { "/api": "http://localhost:3000" } }
```
## Les erreurs de lecture
| Message | Cause habituelle |
|---|---|
| `Failed to fetch` | serveur éteint, mauvais port |
| `blocked by CORS` | en-tête absent, ou erreur 500 sans en-tête |
| `Unexpected token '<'` | tu as reçu une page HTML au lieu de JSON |
> `Access-Control-Allow-Origin: *` avec des cookies est refusé, et c'est tant mieux : cela ouvrirait les comptes à tous les sites.
@points
- Expliquer ce que protège CORS
- Configurer le proxy de développement
- Lire les trois erreurs fréquentes
- Réussir l'exercice du middleware CORS
@exercice node
Écris le middleware `cors(autorisees)`. Si `Origin` est dans la liste : `Access-Control-Allow-Origin` avec **cette** origine, `Access-Control-Allow-Credentials: true` et `Vary: Origin`. Sinon, aucun de ces en-têtes d'autorisation. Une requête `OPTIONS` autorisée reçoit 204, avec `Access-Control-Allow-Methods` et `Access-Control-Allow-Headers: Content-Type` ; non autorisée : 403.
@depart
export const cors = (autorisees) => (req, res, next) => {
  res.set("Access-Control-Allow-Origin", "*");
  next();
};
@solution
export const cors = (autorisees) => (req, res, next) => {
  const origine = req.get("origin");
  const permise = autorisees.includes(origine);
  res.set("Vary", "Origin");
  if (permise) {
    res.set("Access-Control-Allow-Origin", origine);
    res.set("Access-Control-Allow-Credentials", "true");
  }
  if (req.method !== "OPTIONS") return next();
  if (!permise) return res.status(403).end();
  res.set("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE");
  res.set("Access-Control-Allow-Headers", "Content-Type");
  res.status(204).end();
};
@tests
const express = require("express"); const app = express(); app.use(cors(["http://localhost:5173", "https://devnet.test"])); app.get("/x", (q, r) => r.json(1));
const va = (m, Origin) => requete(app, m, "/x", { entetes: Origin ? { Origin } : {} });
test("Une origine connue est nommée", async () => { const r = await va("GET", "https://devnet.test"); egal([r.statut, r.entetes["access-control-allow-origin"], r.entetes["access-control-allow-credentials"]], [200, "https://devnet.test", "true"]); });
test("Une inconnue ne reçoit pas d’autorisation", async () => { for (const o of ["https://piege.test", "https://devnet.test.piege.test"]) egal((await va("GET", o)).entetes["access-control-allow-origin"], undefined); });
test("Les caches sont prévenus", async () => egal((await va("GET", "https://devnet.test")).entetes.vary, "Origin"));
test("La question préalable reçoit 204", async () => { const r = await va("OPTIONS", "http://localhost:5173"); egal(r.statut, 204); ok(r.entetes["access-control-allow-methods"]?.includes("POST"), "POST manque"); egal(r.entetes["access-control-allow-headers"], "Content-Type"); });
test("Refusée pour une inconnue", async () => egal((await va("OPTIONS", "https://piege.test")).statut, 403));
test("Sans Origin (même site), tout marche", async () => egal((await va("GET")).statut, 200));

# 132 | Relier front et back : un client d'API
`fetch` partout, avec les mêmes en-têtes et les mêmes vérifications recopiées, devient vite ingérable. Écris **un** client, et n'appelle plus que lui.
```
const api = creerClient("/api");

const taches = await api.get("/taches");
await api.post("/taches", { titre: "Réviser" });
```
## Ce qu'il prend en charge
1. L'adresse de base et `Content-Type`.
2. `credentials: "include"` pour envoyer le cookie.
3. Une réponse non correcte devient une erreur qui porte `statut` et le message du serveur.
4. Une réponse 204 rend `null`, sans lire de JSON.
5. Une panne de réseau devient un message lisible.
## Une classe d'erreur
```
class ErreurApi extends Error {
  constructor(statut, message, champs) { … }
}
```
L'écran peut décider : 401 → connexion, 400 → erreurs par champ, 0 → « Vérifie ta connexion ».
## Réessayer, mais pas n'importe quoi
Un `GET` qui échoue par le réseau peut être retenté une fois. Jamais un `POST` : la première demande est peut-être arrivée, et tu créerais un doublon.
> Un seul endroit à modifier le jour où il faut ajouter un en-tête ou changer d'adresse. C'est la raison d'être d'une petite couche.
@points
- Centraliser les appels
- Transformer une réponse en erreur utile
- Dire pourquoi on ne retente pas un POST
- Réussir l'exercice du client
@exercice js
Écris `ErreurApi` (`statut`, `message`, `champs`) et `creerClient(base)`, avec `get`, `post`, `patch` et `supprimer`. Une réponse 204 rend `null`. Une réponse d'erreur lève `ErreurApi` avec `erreur` et `erreurs` du serveur (message « Erreur 500 » si le corps n'est pas du JSON). Une panne de réseau lève `ErreurApi` de statut 0, « Vérifie ta connexion », après **une** nouvelle tentative pour `get` seulement.
@avant
window.__pannes = 0;
window.__appels = serveur({
  "GET /api/taches": [{ id: 1 }],
  "POST /api/taches": ({ body, headers }) => ({ ...body, type: headers["content-type"] }),
  "DELETE /api/taches/1": () => new Response(null, { status: 204 }),
  "POST /api/membres": () => new Response(JSON.stringify({ erreur: "Formulaire incomplet", erreurs: { nom: "manque" } }), { status: 400 }),
  "GET /api/casse": () => new Response("<h1>Bad gateway</h1>", { status: 502 }),
  "GET /api/instable": () => (window.__pannes++ === 0 ? new Error("réseau") : "revenu"),
  "GET /api/mort": () => new Error("réseau"),
  "POST /api/mort": () => new Error("réseau"),
});
@depart
class ErreurApi extends Error {}

function creerClient(base) {
  const appeler = async (methode, chemin, corps) => {
    const r = await fetch(base + chemin, { method: methode, body: JSON.stringify(corps) });
    return r.json();
  };
  return { get: (c) => appeler("GET", c), post: (c, d) => appeler("POST", c, d) };
}
@solution
class ErreurApi extends Error {
  constructor(statut, message, champs = {}) {
    super(message);
    this.statut = statut;
    this.champs = champs;
  }
}

function creerClient(base) {
  async function envoyer(url, options, essais) {
    try {
      return await fetch(url, options);
    } catch {
      if (essais > 1) return envoyer(url, options, essais - 1);
      throw new ErreurApi(0, "Vérifie ta connexion");
    }
  }

  async function appeler(methode, chemin, corps) {
    const options = { method: methode, credentials: "include" };
    if (corps !== undefined) {
      options.headers = { "Content-Type": "application/json" };
      options.body = JSON.stringify(corps);
    }
    const r = await envoyer(base + chemin, options, methode === "GET" ? 2 : 1);
    if (r.ok) return r.status === 204 ? null : r.json();
    const dit = await r.json().catch(() => ({}));
    throw new ErreurApi(r.status, dit.erreur ?? `Erreur ${r.status}`, dit.erreurs);
  }

  return {
    get: (chemin) => appeler("GET", chemin),
    post: (chemin, corps) => appeler("POST", chemin, corps),
    patch: (chemin, corps) => appeler("PATCH", chemin, corps),
    supprimer: (chemin) => appeler("DELETE", chemin),
  };
}
@tests
const api = creerClient("/api"); const combien = (m, u) => __appels.filter((a) => a.method === m && a.url === u).length;
test("Lire et créer", async () => { egal(await api.get("/taches"), [{ id: 1 }]); egal(await api.post("/taches", { titre: "x" }), { titre: "x", type: "application/json" }); });
test("204 rend null", async () => egal(await api.supprimer("/taches/1"), null));
test("Une erreur garde statut, message et champs", async () => { const e = await leve(() => api.post("/membres", {})); ok(e instanceof ErreurApi, "ce n’est pas une ErreurApi"); egal([e.statut, e.message, e.champs], [400, "Formulaire incomplet", { nom: "manque" }]); });
test("Une page HTML d’erreur ne casse pas la lecture", async () => { const e = await leve(() => api.get("/casse")); egal([e.statut, e.message], [502, "Erreur 502"]); });
test("GET retente une fois", async () => egal(await api.get("/instable"), "revenu"));
test("Réseau coupé : message clair, POST jamais retenté", async () => { const e = await leve(() => api.get("/mort")); egal([e.statut, e.message], [0, "Vérifie ta connexion"]); await leve(() => api.post("/mort", {})); egal([combien("GET", "/api/mort"), combien("POST", "/api/mort")], [2, 1]); });

# 133 | Relier front et back : une interface qui répond tout de suite
Un clic sur « j'aime » qui attend 400 ms paraît cassé. La mise à jour **optimiste** : on affiche le résultat d'abord, on envoie ensuite, et on revient en arrière si le serveur refuse.
```
async function aimer() {
  const avant = etat;
  setEtat({ aime: !avant.aime, total: avant.total + (avant.aime ? -1 : 1) });
  try {
    await api.post(`/posts/${id}/aime`, { aime: !avant.aime });
  } catch {
    setEtat(avant);
    prevenir("Pas enregistré, vérifie ta connexion");
  }
}
```
## Quand l'utiliser
| Oui | Non |
|---|---|
| j'aime, cocher, réordonner | payer |
| envoyer un message | supprimer un compte |
| marquer comme lu | choisir un pseudo unique |
La question : est-ce que cela réussit presque toujours, et est-ce que revenir en arrière est sans gravité ?
## Les clics rapides
Deux clics partent en même temps et reviennent dans le désordre. Solution simple : ignorer un clic tant que le précédent n'est pas fini. L'autre : n'envoyer que l'état **final** voulu.
> Envoie l'état souhaité (`{ aime: true }`), pas « inverse ». Rejouée deux fois, la demande donne le même résultat.
@points
- Afficher avant d'envoyer, et savoir revenir
- Choisir quand être optimiste
- Envoyer un état plutôt qu'une bascule
- Réussir l'exercice du j'aime
@exercice react
Écris `Aime({ id, depart, api })` avec `depart = { aime, total }` et `api.aimer(id, valeur)` (une promesse). Le bouton porte `aria-pressed`, affiche le total et change **immédiatement**. En cas d'échec : retour à l'état d'avant et `role="alert"`. Un clic pendant l'envoi est ignoré. L'alerte disparaît au clic suivant.
@depart
import { useState } from "react";

export default function Aime({ id, depart, api }) {
  const [etat, setEtat] = useState(depart);

  async function basculer() {
    await api.aimer(id, !etat.aime);
    setEtat({ aime: !etat.aime, total: etat.total + 1 });
  }

  return <button onClick={basculer}>{etat.total} j'aime</button>;
}
@solution
import { useRef, useState } from "react";

export default function Aime({ id, depart, api }) {
  const [etat, setEtat] = useState(depart);
  const [echec, setEchec] = useState(false);
  const enCours = useRef(false);

  async function basculer() {
    if (enCours.current) return;
    enCours.current = true;
    const avant = etat;
    const aime = !avant.aime;
    setEchec(false);
    setEtat({ aime, total: avant.total + (aime ? 1 : -1) });
    try {
      await api.aimer(id, aime);
    } catch {
      setEtat(avant);
      setEchec(true);
    } finally {
      enCours.current = false;
    }
  }

  return (
    <div>
      <button aria-pressed={etat.aime} onClick={basculer}>{etat.total} j'aime</button>
      {echec && <p role="alert">Pas enregistré, vérifie ta connexion</p>}
    </div>
  );
}
@tests
let casse = false; const envois = [];
const api = { aimer: (id, v) => { envois.push([id, v]); return new Promise((oui, non) => setTimeout(() => (casse ? non(new Error("x")) : oui()), 120)); } };
const lu = () => [$("button").getAttribute("aria-pressed"), parseInt($("button").textContent, 10)];
test("Le clic se voit tout de suite", async () => { await monte(<Aime id={5} depart={{ aime: false, total: 9 }} api={api} />); await clic("button"); egal(lu(), ["true", 10]); });
test("L’état voulu est envoyé, une seule fois", async () => { await clic("button"); egal(envois, [[5, true]]); egal(lu(), ["true", 10]); await pause(150); });
test("Retirer enlève 1", async () => { await clic("button"); egal(lu(), ["false", 9]); await pause(150); });
test("Un échec revient en arrière et prévient", async () => { casse = true; await clic("button"); egal(lu(), ["true", 10]); await attends(() => $("[role=alert]"), "aucune alerte"); egal(lu(), ["false", 9]); });
test("L’alerte part au clic suivant", async () => { casse = false; await clic("button"); ok(!$("[role=alert]"), "l’alerte est restée"); });

# 134 | Relier front et back : envoyer un fichier
Une photo de profil semble simple. C'est l'une des portes les plus attaquées d'un site : on laisse des inconnus déposer des fichiers chez soi.
## L'envoi
```
const donnees = new FormData();
donnees.append("photo", fichier);
await fetch("/api/photo", { method: "POST", body: donnees });
```
Ne mets **pas** `Content-Type` toi-même : le navigateur ajoute une séparation indispensable.
## Les vérifications du serveur
1. **Taille** : arrête la lecture dès que la limite est dépassée.
2. **Vrai type** : le nom et le type annoncés viennent du client. Lis les premiers octets.
3. **Nom** : crée le tien. `../../.env` est un nom de fichier possible.
4. **Domaine** : sers les fichiers depuis un autre domaine, pour qu'une page piégée ne voie pas tes cookies.
| Type | Premiers octets |
|---|---|
| JPEG | `FF D8 FF` |
| PNG | `89 50 4E 47` |
| WebP | `RIFF` … `WEBP` |
## Où les ranger
Pas dans la base, ni sur le disque du serveur, qui s'efface à chaque mise en ligne. Un stockage d'objets (S3, R2, Supabase Storage), et l'adresse en base.
> Un SVG peut contenir du JavaScript. Refuse-le, ou convertis-le. Et retire les données de position des photos : elles disent où habite la personne.
@points
- Envoyer un fichier avec `FormData`
- Reconnaître un type par ses premiers octets
- Ne jamais utiliser le nom reçu
- Réussir l'exercice du contrôle
@exercice js
Écris `typeReel(octets)` (un `Uint8Array`) → `"jpg"`, `"png"`, `"webp"` ou `null`, d'après les premiers octets. Puis `controler({ nom, octets }, { max, identifiant })` → `{ ok: true, chemin }` ou `{ ok: false, erreur }`. Erreurs, dans l'ordre : « Fichier vide », « Fichier trop lourd » (au-delà de `max` octets), « Image JPEG, PNG ou WebP seulement ». Le chemin est `photos/IDENTIFIANT.ext`, avec l'extension du type **réel**.
@depart
function typeReel(octets) {
  return null;
}

function controler({ nom, octets }, { max, identifiant }) {
  if (!nom.endsWith(".png") && !nom.endsWith(".jpg")) return { ok: false, erreur: "Image seulement" };
  return { ok: true, chemin: `photos/${nom}` };
}
@solution
const texte = (octets, debut, fin) => String.fromCharCode(...octets.slice(debut, fin));

function typeReel(octets) {
  const commence = (...signes) => signes.every((s, i) => octets[i] === s);
  if (commence(0xff, 0xd8, 0xff)) return "jpg";
  if (commence(0x89, 0x50, 0x4e, 0x47)) return "png";
  if (texte(octets, 0, 4) === "RIFF" && texte(octets, 8, 12) === "WEBP") return "webp";
  return null;
}

function controler({ octets }, { max, identifiant }) {
  if (octets.length === 0) return { ok: false, erreur: "Fichier vide" };
  if (octets.length > max) return { ok: false, erreur: "Fichier trop lourd" };
  const type = typeReel(octets);
  if (!type) return { ok: false, erreur: "Image JPEG, PNG ou WebP seulement" };
  return { ok: true, chemin: `photos/${identifiant}.${type}` };
}
@tests
const o = (...x) => Uint8Array.from(x); const t = (s) => new TextEncoder().encode(s);
const png = o(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10); const jpg = o(0xff, 0xd8, 0xff, 0xe0, 0); const webp = t("RIFF1234WEBPVP8 ");
const reg = { max: 100, identifiant: "abc" };
test("Les trois types sont reconnus", () => egal([jpg, png, webp].map(typeReel), ["jpg", "png", "webp"]));
test("Le reste ne l’est pas", () => egal([t("<svg onload=alert(1)>"), t("RIFF1234WAVE"), o(), o(0x89)].map(typeReel), [null, null, null, null]));
test("Une page déguisée en image est refusée", () => egal(controler({ nom: "chat.png", octets: t("<script>") }, reg), { ok: false, erreur: "Image JPEG, PNG ou WebP seulement" }));
test("Le nom reçu n’est jamais utilisé", () => egal(controler({ nom: "../../.env", octets: png }, reg), { ok: true, chemin: "photos/abc.png" }));
test("L’extension suit le vrai type", () => egal(controler({ nom: "photo.png", octets: jpg }, reg).chemin, "photos/abc.jpg"));
test("Vide ou trop lourd", () => { egal(controler({ nom: "a", octets: o() }, reg).erreur, "Fichier vide"); egal(controler({ nom: "a", octets: new Uint8Array(101) }, reg).erreur, "Fichier trop lourd"); });

# 135 | Relier front et back : en direct
Un message arrive : la personne doit le voir sans recharger. Trois techniques, de la plus simple à la plus puissante.
| Technique | Sens | Pour |
|---|---|---|
| Redemander toutes les 30 s | client → serveur | un compteur, un tableau de bord |
| **Server-Sent Events** | serveur → client | notifications, progression |
| WebSocket | les deux | discussion, jeu, édition à plusieurs |
## Server-Sent Events
Une réponse HTTP qui ne se termine pas. Le navigateur se reconnecte tout seul après une coupure.
```
res.set("Content-Type", "text/event-stream");
res.write(`id: 42\nevent: message\ndata: ${JSON.stringify(m)}\n\n`);

const flux = new EventSource("/api/flux");
flux.addEventListener("message", (e) => ajouter(JSON.parse(e.data)));
```
Une ligne vide termine chaque événement. `id` est renvoyé à la reconnexion dans `Last-Event-ID` : le serveur sait ce qui manque.
## Les trois pièges du direct
1. **Doublons** : après une coupure, un événement peut revenir. Écarte ceux dont tu as déjà l'`id`.
2. **Désordre** : trie par date, pas par ordre d'arrivée.
3. **Trous** : au retour, demande ce que tu as manqué.
> Commence toujours par la solution la plus simple. Redemander toutes les 30 secondes suffit à beaucoup d'applications, et ne tombe jamais en panne.
@points
- Choisir entre les trois techniques
- Lire le format des Server-Sent Events
- Écarter les doublons à la reconnexion
- Réussir l'exercice du flux
@exercice js
Écris `creerLecteur(recevoir)`, qui rend une fonction prenant des **morceaux** de texte (coupés n'importe où) et appelle `recevoir({ id, type, donnees })` pour chaque événement complet ; `type` vaut `"message"` par défaut, `donnees` est le JSON lu. Les lignes qui commencent par `:` sont ignorées. Puis `fusionner(messages, nouveaux)` : sans doublon d'`id` (le plus récent remplace), triés par `date`, sans modifier les listes.
@depart
function creerLecteur(recevoir) {
  return (morceau) => {
    recevoir({ type: "message", donnees: morceau });
  };
}

function fusionner(messages, nouveaux) {
  return [...messages, ...nouveaux];
}
@solution
function lire(bloc) {
  const evenement = { id: null, type: "message" };
  const donnees = [];
  for (const ligne of bloc.split("\n")) {
    const trouve = ligne.match(/^(id|event|data): ?(.*)$/);
    if (!trouve) continue;
    const [, champ, valeur] = trouve;
    if (champ === "id") evenement.id = valeur;
    else if (champ === "event") evenement.type = valeur;
    else donnees.push(valeur);
  }
  return donnees.length ? { ...evenement, donnees: JSON.parse(donnees.join("\n")) } : null;
}

function creerLecteur(recevoir) {
  let reste = "";
  return (morceau) => {
    const blocs = (reste + morceau).split("\n\n");
    reste = blocs.pop();
    for (const bloc of blocs) {
      const evenement = lire(bloc);
      if (evenement) recevoir(evenement);
    }
  };
}

function fusionner(messages, nouveaux) {
  const parId = new Map([...messages, ...nouveaux].map((m) => [m.id, m]));
  return [...parId.values()].sort((a, b) => a.date - b.date);
}
@tests
const joue = (...morceaux) => { const recus = []; const l = creerLecteur((e) => recus.push(e)); morceaux.forEach((m) => l(m)); return recus; };
test("Un événement complet", () => egal(joue('id: 42\nevent: ami\ndata: {"nom":"Awa"}\n\n'), [{ id: "42", type: "ami", donnees: { nom: "Awa" } }]));
test("Coupé n’importe où", () => egal(joue('id: 1\nda', 'ta: {"a"', ':1}\n', '\nid: 2\ndata: 5\n\n').map((e) => [e.id, e.type, e.donnees]), [["1", "message", { a: 1 }], ["2", "message", 5]]));
test("Un événement inachevé attend", () => egal(joue("data: 1\n"), []));
test("Les lignes de maintien sont ignorées", () => egal(joue(": toujours là\n\n", "data: 7\n\n").length, 1));
test("Fusionner sans doublon, dans l’ordre des dates", () => { const a = Object.freeze([{ id: 1, date: 1, t: "a" }, { id: 3, date: 3, t: "c" }]); egal(fusionner(a, [{ id: 3, date: 3, t: "corrigé" }, { id: 2, date: 2, t: "b" }]).map((m) => m.t), ["a", "b", "corrigé"]); });

# 136 | Comptes de bout en bout : savoir qui est là
Au chargement, React ne sait pas si la personne est connectée : le cookie est `httpOnly`, donc invisible. Il demande au serveur.
```
GET /api/moi → 200 { id, nom }   ou   401
```
## Trois états, pas deux
| État | Écran |
|---|---|
| on ne sait pas encore | un écran d'attente discret |
| connecté | l'application |
| visiteur | la connexion |
Oublier le premier provoque un défaut connu : la page de connexion apparaît une demi-seconde à chaque visite.
## Un contexte pour toute l'application
```
const { membre, etat, connecter, deconnecter } = useSession();
```
Un seul endroit garde la session. Les composants la lisent, et personne ne refait l'appel.
## Panne ou visiteur ?
401 veut dire « pas connecté ». Une erreur 500 ou une coupure ne veut **pas** dire ça : ne déconnecte pas quelqu'un parce que son réseau a sauté.
> Ne range pas le membre dans `localStorage` pour gagner du temps : il resterait affiché après une déconnexion sur un autre appareil.
@points
- Distinguer « je ne sais pas », connecté et visiteur
- Partager la session par un contexte
- Ne pas confondre une panne et une déconnexion
- Réussir l'exercice de la session
@exercice react
Écris `SessionProvider({ api, children })` et `useSession()`, qui rend `{ etat, membre, connecter, deconnecter }`. `etat` vaut `"attente"`, `"connecte"`, `"visiteur"` ou `"panne"`. Au départ : `api.moi()` ; une erreur de `statut` 401 donne `visiteur`, toute autre donne `panne`. `connecter(infos)` appelle `api.connexion(infos)`, qui rend le membre ; un échec laisse l'état inchangé et remonte à l'appelant. `deconnecter()` appelle `api.deconnexion()`. Hors du fournisseur, `useSession` lève une erreur.
@depart
import { createContext, useContext, useEffect, useState } from "react";

const Contexte = createContext(null);

export function SessionProvider({ api, children }) {
  const [membre, setMembre] = useState(null);
  return <Contexte.Provider value={{ etat: "visiteur", membre }}>{children}</Contexte.Provider>;
}

export const useSession = () => useContext(Contexte);
@solution
import { createContext, useContext, useEffect, useState } from "react";

const Contexte = createContext(null);

export function SessionProvider({ api, children }) {
  const [session, setSession] = useState({ etat: "attente", membre: null });

  useEffect(() => {
    let actif = true;
    api.moi().then(
      (membre) => actif && setSession({ etat: "connecte", membre }),
      (erreur) => actif && setSession({ etat: erreur.statut === 401 ? "visiteur" : "panne", membre: null }),
    );
    return () => {
      actif = false;
    };
  }, [api]);

  async function connecter(infos) {
    const membre = await api.connexion(infos);
    setSession({ etat: "connecte", membre });
  }

  async function deconnecter() {
    await api.deconnexion();
    setSession({ etat: "visiteur", membre: null });
  }

  return <Contexte.Provider value={{ ...session, connecter, deconnecter }}>{children}</Contexte.Provider>;
}

export function useSession() {
  const session = useContext(Contexte);
  if (!session) throw new Error("useSession doit être dans SessionProvider");
  return session;
}
@tests
let s; const Voir = () => { s = useSession(); return <p>{s.etat} {s.membre?.nom}</p>; };
const refus = (statut) => Object.assign(new Error("non"), { statut });
const faux = (moi) => ({ moi, connexion: async (i) => { if (i.mdp !== "ok") throw refus(401); return { nom: "Awa" }; }, deconnexion: async () => {} });
const pose = async (api) => { await monte(<SessionProvider api={api}><Voir /></SessionProvider>); };
test("On attend la réponse avant de décider", async () => { let finir; await pose(faux(() => new Promise((r) => { finir = r; }))); egal(s.etat, "attente"); finir({ nom: "Brice" }); await attends(() => s.etat === "connecte", "jamais connecté"); egal(s.membre.nom, "Brice"); });
test("Une panne n’est pas une déconnexion", async () => { await demonte(); await pose(faux(async () => { throw refus(500); })); await attends(() => s.etat === "panne", `état ${s.etat}`); });
test("401 : visiteur", async () => { await demonte(); await pose(faux(async () => { throw refus(401); })); await attends(() => s.etat === "visiteur", `état ${s.etat}`); });
test("Un mauvais mot de passe remonte, sans rien changer", async () => { await leve(() => s.connecter({ mdp: "non" })); egal(s.etat, "visiteur"); });
test("Connexion, puis déconnexion", async () => { await s.connecter({ mdp: "ok" }); await attends(() => s.etat === "connecte", "pas connecté"); await s.deconnecter(); await attends(() => s.etat === "visiteur", "encore connecté"); egal(s.membre, null); });
test("Hors du fournisseur, une erreur claire", async () => { let vu; const Seul = () => { try { useSession(); } catch (e) { vu = e; } return null; }; await demonte(); await monte(<Seul />); ok(vu instanceof Error, "aucune erreur"); });

# 137 | Comptes de bout en bout : le formulaire d'inscription
C'est le premier contact avec ton application. Chaque champ en plus fait partir des gens : demande le strict nécessaire, le reste viendra après.
## Aider plutôt que punir
- Affiche les règles **avant** l'erreur : « 12 caractères au moins ».
- Vérifie un champ quand la personne le **quitte**, pas à chaque lettre.
- Ne vide jamais le formulaire après un échec.
- Place le curseur sur le premier champ en erreur.
## Aider le téléphone
```
<input type="email" autoComplete="email" inputMode="email" />
<input type="password" autoComplete="new-password" />
```
`autoComplete` permet au gestionnaire de mots de passe de proposer et de retenir. N'empêche jamais de coller.
## Relier l'erreur au champ
```
<input aria-invalid={!!erreur} aria-describedby="email-erreur" />
<p id="email-erreur">Cet e-mail est déjà utilisé.</p>
```
Un lecteur d'écran lit alors l'erreur avec le champ. Le rouge seul ne suffit pas.
> Le bouton désactivé tant que tout n'est pas parfait est un piège : la personne ne sait pas ce qui manque. Laisse cliquer, puis explique.
@points
- Réduire le formulaire au nécessaire
- Relier chaque erreur à son champ
- Garder les valeurs après un échec
- Réussir l'exercice d'inscription
@exercice react
Écris `Inscription({ inscrire })`. Champs reliés à leur `label` : « E-mail » et « Mot de passe » (`autoComplete` : `email`, `new-password`), bouton « Créer mon compte ». À l'envoi : e-mail avec `@`, mot de passe de 12 caractères au moins. Chaque erreur est reliée par `aria-describedby`, avec `aria-invalid="true"`, et le **premier** champ faux reçoit le curseur. Si `inscrire` échoue avec `erreur.champs`, affiche-les pareil. Les valeurs restent. Pendant l'envoi, le bouton est désactivé.
@depart
import { useState } from "react";

export default function Inscription({ inscrire }) {
  return (
    <form>
      <input name="email" placeholder="E-mail" />
      <input name="mdp" placeholder="Mot de passe" />
      <button>Créer mon compte</button>
    </form>
  );
}
@solution
import { useRef, useState } from "react";

const CHAMPS = [
  { nom: "email", titre: "E-mail", type: "email", aide: "email", juge: (v) => (v.includes("@") ? null : "Écris une adresse avec un @") },
  { nom: "mdp", titre: "Mot de passe", type: "password", aide: "new-password", juge: (v) => (v.length >= 12 ? null : "12 caractères au moins") },
];

export default function Inscription({ inscrire }) {
  const [valeurs, setValeurs] = useState({ email: "", mdp: "" });
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const champs = useRef({});

  function montrer(trouvees) {
    setErreurs(trouvees);
    const premier = CHAMPS.find((c) => trouvees[c.nom]);
    if (premier) champs.current[premier.nom].focus();
  }

  async function envoyer(e) {
    e.preventDefault();
    const trouvees = Object.fromEntries(CHAMPS.map((c) => [c.nom, c.juge(valeurs[c.nom])]).filter(([, dit]) => dit));
    montrer(trouvees);
    if (Object.keys(trouvees).length) return;
    setEnvoi(true);
    try {
      await inscrire(valeurs);
    } catch (erreur) {
      montrer(erreur.champs ?? {});
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form onSubmit={envoyer} noValidate>
      {CHAMPS.map((c) => (
        <div key={c.nom}>
          <label htmlFor={c.nom}>{c.titre}</label>
          <input
            id={c.nom}
            type={c.type}
            autoComplete={c.aide}
            ref={(el) => { champs.current[c.nom] = el; }}
            value={valeurs[c.nom]}
            onChange={(e) => setValeurs({ ...valeurs, [c.nom]: e.target.value })}
            aria-invalid={Boolean(erreurs[c.nom])}
            aria-describedby={erreurs[c.nom] ? `${c.nom}-erreur` : undefined}
          />
          {erreurs[c.nom] && <p id={`${c.nom}-erreur`}>{erreurs[c.nom]}</p>}
        </div>
      ))}
      <button disabled={envoi}>{envoi ? "Création…" : "Créer mon compte"}</button>
    </form>
  );
}
@tests
const champ = (nom) => { const l = $$("label").find((x) => x.textContent.trim().startsWith(nom)); return l && (l.control ?? document.getElementById(l.htmlFor)); };
const faute = (nom) => { const c = champ(nom); return document.getElementById(c.getAttribute("aria-describedby") ?? "")?.textContent ?? null; };
let recu = null; let suite = async () => {};
test("Les champs ont une étiquette et une aide", async () => { await monte(<Inscription inscrire={(v) => { recu = v; return suite(); }} />); egal([champ("E-mail")?.autocomplete, champ("Mot de passe")?.autocomplete, champ("Mot de passe")?.type], ["email", "new-password", "password"]); });
test("Deux erreurs, curseur sur la première", async () => { await envoie("form"); ok(faute("E-mail") && faute("Mot de passe"), "erreur non reliée"); egal(champ("E-mail").getAttribute("aria-invalid"), "true"); ok(document.activeElement === champ("E-mail"), "curseur ailleurs"); egal(recu, null); });
test("Seul le mot de passe reste faux", async () => { await ecris(champ("E-mail"), "awa@exemple.cg"); await ecris(champ("Mot de passe"), "court"); await envoie("form"); egal(faute("E-mail"), null); ok(document.activeElement === champ("Mot de passe"), "curseur ailleurs"); });
test("Le refus du serveur s’affiche au bon champ, sans rien effacer", async () => { suite = async () => { throw Object.assign(new Error("x"), { champs: { email: "Cet e-mail est déjà utilisé" } }); }; await ecris(champ("Mot de passe"), "mangue-pirogue"); await envoie("form"); await attends(() => faute("E-mail"), "erreur du serveur absente"); egal([faute("E-mail"), champ("E-mail").value, champ("Mot de passe").value], ["Cet e-mail est déjà utilisé", "awa@exemple.cg", "mangue-pirogue"]); });
test("Pendant l’envoi, le bouton attend", async () => { let finir; suite = () => new Promise((r) => { finir = r; }); await envoie("form"); ok($("button").disabled, "bouton encore actif"); finir(); await attends(() => !$("button").disabled, "bouton bloqué"); });

# 138 | Comptes de bout en bout : se connecter avec Google ou GitHub
OAuth évite un mot de passe de plus. Le principe : Google confirme l'identité, et ton site n'apprend jamais le mot de passe.
## Le trajet
1. Ton serveur envoie la personne chez Google, avec un `state` tiré au hasard.
2. Elle accepte. Google la renvoie vers `/retour?code=…&state=…`.
3. Ton serveur vérifie `state`, puis échange le `code` contre un jeton, **de serveur à serveur**.
4. Il lit le profil, trouve ou crée le membre, et ouvre **sa** session, comme d'habitude.
## À quoi sert `state` ?
Sans lui, quelqu'un te fait cliquer sur un lien de retour préparé avec **son** compte. Tu te retrouves connecté chez lui, et tu lui confies tes données. On garde `state` dans un cookie court, et on compare.
## PKCE
On envoie aussi l'empreinte d'un secret, puis le secret lui-même à l'échange. Un code volé en chemin ne sert plus à rien.
## Le piège de l'e-mail
Relier automatiquement un compte existant parce que l'e-mail est le même est dangereux si le fournisseur ne l'a pas **vérifié**. Regarde `email_verified`. Et reconnais ensuite la personne par son identifiant chez Google (`sub`), jamais par son e-mail, qui peut changer.
> L'adresse de retour doit être fixe et déclarée chez le fournisseur. Ne la construis jamais avec un paramètre reçu.
@points
- Raconter les quatre étapes d'OAuth
- Expliquer le rôle de `state`
- Relier un compte sans se fier à un e-mail non vérifié
- Réussir l'exercice du retour
@exercice node
Écris `depart()` → `{ url, state, verifieur }` : `state` et `verifieur` au hasard (32 octets) ; l'adresse `https://compte.test/auth` porte `client_id`, `redirect_uri`, `state`, `code_challenge` (SHA-256 de `verifieur`, en base64url) et `code_challenge_method=S256`. Puis `relier(profil, membres)`, avec `profil = { sub, email, email_verified, nom }` : trouver par `google === sub` ; sinon relier le compte au même e-mail **si vérifié** ; sinon créer. Si l'e-mail existe mais n'est pas vérifié, lève une erreur.
@depart
import crypto from "node:crypto";

const CONFIG = { client: "devnet-123", retour: "https://devnet.test/retour" };

export function depart() {
  return { url: `https://compte.test/auth?client_id=${CONFIG.client}`, state: "abc", verifieur: "" };
}

export function relier(profil, membres) {
  return membres.find((m) => m.email === profil.email);
}
@solution
import crypto from "node:crypto";

const CONFIG = { client: "devnet-123", retour: "https://devnet.test/retour" };
const alea = () => crypto.randomBytes(32).toString("base64url");

export function depart() {
  const state = alea();
  const verifieur = alea();
  const url = new URL("https://compte.test/auth");
  url.search = new URLSearchParams({
    client_id: CONFIG.client,
    redirect_uri: CONFIG.retour,
    state,
    code_challenge: crypto.createHash("sha256").update(verifieur).digest("base64url"),
    code_challenge_method: "S256",
  });
  return { url: url.href, state, verifieur };
}

export function relier(profil, membres) {
  const connu = membres.find((m) => m.google === profil.sub);
  if (connu) return connu;
  const memeEmail = membres.find((m) => m.email === profil.email.toLowerCase());
  if (memeEmail && !profil.email_verified) throw new Error("Cet e-mail appartient déjà à un compte");
  if (memeEmail) {
    memeEmail.google = profil.sub;
    return memeEmail;
  }
  const nouveau = { email: profil.email.toLowerCase(), nom: profil.nom, google: profil.sub };
  membres.push(nouveau);
  return nouveau;
}
@tests
test("L’adresse de départ est complète", () => { const d = depart(); const u = new URL(d.url); egal([u.origin + u.pathname, u.searchParams.get("client_id"), u.searchParams.get("redirect_uri"), u.searchParams.get("state"), u.searchParams.get("code_challenge_method")], ["https://compte.test/auth", "devnet-123", "https://devnet.test/retour", d.state, "S256"]); });
test("Le secret ne voyage pas, seulement son empreinte", () => { const d = depart(); ok(!d.url.includes(d.verifieur) && d.verifieur.length >= 43, "secret visible ou trop court"); egal(new URL(d.url).searchParams.get("code_challenge"), crypto.createHash("sha256").update(d.verifieur).digest("base64url")); });
test("Chaque départ est différent", () => { const a = depart(), b = depart(); ok(a.state !== b.state && a.verifieur !== b.verifieur && a.state !== a.verifieur, "valeurs répétées"); });
const membres = [{ email: "awa@exemple.cg", nom: "Awa" }];
test("E-mail non vérifié : refus", async () => { await leve(() => relier({ sub: "g9", email: "awa@exemple.cg", email_verified: false }, membres)); egal(membres[0].google, undefined); });
test("E-mail vérifié : le compte est relié", () => { ok(relier({ sub: "g1", email: "Awa@exemple.cg", email_verified: true }, membres) === membres[0], "autre compte"); egal(membres.length, 1); });
test("Ensuite, on la reconnaît même si l’e-mail change", () => ok(relier({ sub: "g1", email: "nouveau@exemple.cg", email_verified: true }, membres) === membres[0], "elle n’est plus reconnue"));
test("Une nouvelle personne est créée", () => { relier({ sub: "g2", email: "brice@exemple.cg", email_verified: true, nom: "Brice" }, membres); egal(membres.map((m) => m.google), ["g1", "g2"]); });

# 139 | Comptes de bout en bout : qui a le droit de quoi
Un projet a un propriétaire, des éditeurs et des lecteurs. Si chaque écran décide avec ses propres `if`, un jour l'un d'eux oubliera. Écris les règles **une fois**.
```
peut(membre, "modifier", projet)  // true ou false
```
## Un tableau plutôt que des conditions
| | lire | modifier | inviter | supprimer |
|---|---|---|---|---|
| lecteur | oui | | | |
| editeur | oui | oui | | |
| proprietaire | oui | oui | oui | oui |
Ce tableau devient un objet JavaScript. On le lit, on le teste, on le montre à l'équipe.
## Deux endroits, deux rôles
- **Le serveur** décide. Toujours, à chaque requête.
- **L'écran** cache ce qui est interdit, par politesse. Ce n'est pas une protection.
La même fonction peut servir aux deux : les réponses ne se contrediront jamais.
## Refuser par défaut
Une action inconnue, un rôle inconnu, une faute de frappe : la réponse est **non**. Un droit oublié dérange quelqu'un ; un droit en trop expose tout le monde.
> Garde toujours au moins un propriétaire. Sans cette règle, un projet finit un jour sans personne pour le gérer.
@points
- Écrire les droits dans un tableau
- Vérifier côté serveur, masquer côté écran
- Refuser par défaut
- Réussir l'exercice des droits
@exercice js
Écris `peut(membre, action, projet)` selon le tableau. `projet.equipe` est un objet `{ idMembre: role }`. Un projet `public` peut être **lu** par tous, même un visiteur (`membre` vaut `null`). Tout ce qui est inconnu est refusé, y compris des noms comme `"constructor"`. Puis `changerRole(auteur, projet, cible, role)`, qui rend un **nouveau** projet : il faut pouvoir `inviter`, le rôle doit exister, et il doit rester un propriétaire ; sinon, une erreur.
@depart
const DROITS = {
  lecteur: ["lire"],
};

function peut(membre, action, projet) {
  return DROITS[projet.equipe[membre.id]].includes(action);
}

function changerRole(auteur, projet, cible, role) {
  projet.equipe[cible] = role;
  return projet;
}
@solution
const DROITS = {
  lecteur: ["lire"],
  editeur: ["lire", "modifier"],
  proprietaire: ["lire", "modifier", "inviter", "supprimer"],
};
const lire = (objet, cle) => (Object.hasOwn(objet, cle) ? objet[cle] : undefined);

function peut(membre, action, projet) {
  if (action === "lire" && projet.public) return true;
  if (!membre) return false;
  const role = lire(projet.equipe, membre.id);
  return Boolean(role && lire(DROITS, role)?.includes(action));
}

function changerRole(auteur, projet, cible, role) {
  if (!peut(auteur, "inviter", projet)) throw new Error("Tu ne peux pas gérer l'équipe");
  if (!lire(DROITS, role)) throw new Error("Rôle inconnu");
  const equipe = { ...projet.equipe, [cible]: role };
  if (!Object.values(equipe).includes("proprietaire")) throw new Error("Il faut garder un propriétaire");
  return { ...projet, equipe };
}
@tests
const P = Object.freeze({ equipe: Object.freeze({ 1: "proprietaire", 2: "editeur", 3: "lecteur", 4: "chef" }) }); const m = (id) => ({ id });
const A = ["lire", "modifier", "inviter", "supprimer"];
test("Le tableau est respecté", () => egal([1, 2, 3].map((id) => A.map((a) => peut(m(id), a, P))), [[true, true, true, true], [true, true, false, false], [true, false, false, false]]));
test("Inconnu veut dire non", () => { egal([peut(m(9), "lire", P), peut(m(4), "lire", P), peut(m(1), "exploser", P), peut(null, "lire", P)], [false, false, false, false]); egal([peut(m("constructor"), "lire", P), peut(m(1), "constructor", P)], [false, false]); });
test("Un projet public se lit, sans plus", () => { const pub = { ...P, public: true }; egal([peut(null, "lire", pub), peut(null, "modifier", pub), peut(m(9), "lire", pub)], [true, false, true]); });
test("Le propriétaire change un rôle", () => { const n = changerRole(m(1), P, 3, "editeur"); egal([n.equipe[3], P.equipe[3]], ["editeur", "lecteur"]); });
test("Un éditeur ne peut pas se promouvoir", () => leve(() => changerRole(m(2), P, 2, "proprietaire")));
test("Rôle inventé refusé", async () => { await leve(() => changerRole(m(1), P, 3, "dieu")); await leve(() => changerRole(m(1), P, 3, "toString")); });
test("Il reste toujours un propriétaire", async () => { await leve(() => changerRole(m(1), P, 1, "lecteur")); const deux = changerRole(m(1), P, 2, "proprietaire"); egal(changerRole(m(1), deux, 1, "lecteur").equipe[1], "lecteur"); });

# 140 | Comptes de bout en bout : tester le trajet complet
Chaque morceau marche seul. Mais ensemble ? Un test **de bout en bout** ouvre un vrai navigateur et fait ce que ferait une personne.
```
test("une personne crée son compte et se reconnecte", async ({ page }) => {
  await page.goto("/inscription");
  await page.getByLabel("E-mail").fill("awa@exemple.cg");
  await page.getByLabel("Mot de passe").fill("mangue-pirogue-lune");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Bienvenue")).toBeVisible();
});
```
C'est Playwright. On cherche par **étiquette** et par **rôle**, comme une personne, pas par `.btn-2`. Si le test ne trouve pas un champ, un lecteur d'écran non plus.
## La pyramide
| Tests | Nombre | Vitesse |
|---|---|---|
| fonctions seules | beaucoup | millisecondes |
| API avec une base de test | moyennement | dixièmes de seconde |
| navigateur | peu, les trajets vitaux | secondes |
## Des tests qui ne mentent pas
- Chaque test crée ses données : aucun ne dépend d'un autre.
- N'attends jamais « 2 secondes » : attends que **quelque chose apparaisse**.
- Un test qui échoue une fois sur dix est à réparer ou à supprimer : bientôt, plus personne ne le croit.
> Vérifie qu'un test sait échouer : casse exprès le code une fois. Un test qui passe toujours ne protège de rien.
@points
- Installer Playwright et écrire un premier trajet
- Chercher par étiquette et par rôle
- Rendre chaque test indépendant
- Réussir l'exercice du trajet complet
@exercice node
À toi d'assembler. Avec `utilisateurs` (Map par e-mail) et `sessions` (Map par jeton), écris : `POST /inscription` (201, 409 si l'e-mail existe, 400 si le mot de passe fait moins de 12 caractères), `POST /connexion` (200 ou 401, **même message** pour un e-mail inconnu), `GET /moi` (`{ email }` ou 401) et `POST /deconnexion` (204). Le jeton voyage dans un cookie `session` `httpOnly`. Le mot de passe est rangé avec `pbkdf2Sync` et un sel (5 000 tours ici, 600 000 en vrai).
@depart
import express from "express";
import crypto from "node:crypto";

const utilisateurs = new Map();
const sessions = new Map();

const app = express();
app.use(express.json());

app.post("/inscription", (req, res) => {
  utilisateurs.set(req.body.email, { mdp: req.body.mdp });
  res.status(201).end();
});
@solution
import express from "express";
import crypto from "node:crypto";

const utilisateurs = new Map();
const sessions = new Map();

const app = express();
app.use(express.json());

const calculer = (mdp, sel) => crypto.pbkdf2Sync(mdp, sel, 5_000, 32, "sha256");
const jetonDe = (req) => req.get("cookie")?.match(/(?:^|; )session=([^;]+)/)?.[1];

function ouvrir(res, email) {
  const jeton = crypto.randomBytes(32).toString("base64url");
  sessions.set(jeton, email);
  res.cookie("session", jeton, { httpOnly: true, secure: true, sameSite: "Lax" });
}

app.post("/inscription", (req, res) => {
  const email = String(req.body.email ?? "").trim().toLowerCase();
  const mdp = String(req.body.mdp ?? "");
  if (!email.includes("@") || mdp.length < 12) return res.status(400).json({ erreur: "E-mail valide et 12 caractères au moins" });
  if (utilisateurs.has(email)) return res.status(409).json({ erreur: "Cet e-mail est déjà utilisé" });
  const sel = crypto.randomBytes(16);
  utilisateurs.set(email, { sel, empreinte: calculer(mdp, sel) });
  ouvrir(res, email);
  res.status(201).json({ email });
});

app.post("/connexion", (req, res) => {
  const email = String(req.body.email ?? "").trim().toLowerCase();
  const membre = utilisateurs.get(email);
  const donnee = calculer(String(req.body.mdp ?? ""), membre?.sel ?? "sel-factice");
  const bon = crypto.timingSafeEqual(donnee, membre?.empreinte ?? Buffer.alloc(32));
  if (!membre || !bon) return res.status(401).json({ erreur: "E-mail ou mot de passe incorrect" });
  ouvrir(res, email);
  res.json({ email });
});

app.get("/moi", (req, res) => {
  const email = sessions.get(jetonDe(req));
  if (!email) return res.status(401).json({ erreur: "Connecte-toi" });
  res.json({ email });
});

app.post("/deconnexion", (req, res) => {
  sessions.delete(jetonDe(req));
  res.clearCookie("session");
  res.status(204).end();
});
@tests
const compte = { email: "awa@exemple.cg", mdp: "mangue-pirogue" }; let cookie;
const va = (m, u, corps) => requete(app, m, u, { corps, entetes: cookie ? { Cookie: cookie } : {} });
const garde = (r) => { const c = [].concat(r.entetes["set-cookie"] ?? []).join(); cookie = c.match(/session=[^;]+/)?.[0]; return c; };
test("Visiteur : 401", async () => egal((await va("GET", "/moi")).statut, 401));
test("Inscription, cookie protégé, puis reconnu", async () => { const r = await va("POST", "/inscription", compte); egal(r.statut, 201); ok(/httponly/i.test(garde(r)), "cookie lisible par la page"); egal((await va("GET", "/moi")).corps, { email: "awa@exemple.cg" }); });
test("Le mot de passe n’est pas en clair", () => { const m = utilisateurs.get("awa@exemple.cg"); ok(m && !Object.values(m).includes(compte.mdp), "mot de passe en clair"); });
test("Doublon 409, mot de passe court 400", async () => egal([(await va("POST", "/inscription", { ...compte, email: "AWA@exemple.cg" })).statut, (await va("POST", "/inscription", { email: "b@c.cg", mdp: "court" })).statut], [409, 400]));
test("La déconnexion ferme vraiment la session", async () => { const ancien = cookie; egal((await va("POST", "/deconnexion")).statut, 204); cookie = ancien; egal((await va("GET", "/moi")).statut, 401); cookie = null; });
test("Même réponse pour un inconnu et un mauvais mot de passe", async () => { const a = await va("POST", "/connexion", { ...compte, mdp: "autre-chose-123" }); const b = await va("POST", "/connexion", { email: "x@y.cg", mdp: "autre-chose-123" }); egal([a.statut, a.corps], [401, b.corps]); });
test("On se reconnecte", async () => { garde(await va("POST", "/connexion", compte)); egal((await va("GET", "/moi")).statut, 200); });

# 141 | Paiement : compter l'argent sans erreur
```
0.1 + 0.2          // 0.30000000000000004
1.005 * 100        // 100.49999999999999
```
Un ordinateur ne sait pas écrire 0,1 exactement. Pour de l'argent, c'est interdit. On compte en **entiers**, dans la plus petite unité : 1 999 centimes, pas 19,99 €.
## Toutes les monnaies n'ont pas de centimes
| Monnaie | Décimales | 1 500 s'écrit |
|---|---|---|
| Euro (EUR) | 2 | 150000 |
| Franc CFA (XAF, XOF) | 0 | 1500 |
| Dinar tunisien (TND) | 3 | 1500000 |
Multiplier un prix en francs CFA par 100 fait payer cent fois trop. C'est une erreur réelle et fréquente.
## Afficher
```
new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XAF" }).format(1500);
// 1 500 FCFA
```
## Partager sans perdre un franc
1 000 F entre 3 personnes : 333 + 333 + 333 = 999. Où est passé le dernier ? On le donne au premier. La **somme des parts doit toujours égaler le total**.
> Range toujours le montant avec sa monnaie. « 1500 » tout seul ne veut rien dire.
@points
- Compter en entiers dans la plus petite unité
- Connaître les monnaies sans centimes
- Partager sans perdre ni créer d'argent
- Réussir l'exercice de l'argent
@exercice js
Écris `enUnites(texte, monnaie)`, qui convertit `"19,99"` ou `"1 500"` en entier selon `DECIMALES`, **sans calcul à virgule**, et lève une erreur si le texte est invalide, négatif ou a trop de décimales. Puis `remise(montant, pourcent)`, le montant après remise, arrondi à l'unité la plus proche. Enfin `partager(montant, parts)` : un tableau d'entiers dont la somme vaut le montant et dont l'écart est de 1 au plus, les plus gros d'abord.
@depart
const DECIMALES = { EUR: 2, XAF: 0, TND: 3 };

function enUnites(texte, monnaie) {
  return parseFloat(texte) * 100;
}

function remise(montant, pourcent) {
  return montant * (1 - pourcent / 100);
}

function partager(montant, parts) {
  return Array(parts).fill(montant / parts);
}
@solution
const DECIMALES = { EUR: 2, XAF: 0, TND: 3 };

function enUnites(texte, monnaie) {
  const decimales = DECIMALES[monnaie];
  if (decimales === undefined) throw new Error("Monnaie inconnue");
  const trouve = texte.replace(/\s/g, "").match(/^(\d+)(?:[.,](\d+))?$/);
  if (!trouve) throw new Error("Montant illisible");
  const [, entier, virgule = ""] = trouve;
  if (virgule.length > decimales) throw new Error("Trop de décimales");
  return Number(entier + virgule.padEnd(decimales, "0"));
}

function remise(montant, pourcent) {
  return montant - Math.round((montant * pourcent) / 100);
}

function partager(montant, parts) {
  const base = Math.floor(montant / parts);
  const reste = montant - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < reste ? 1 : 0));
}
@tests
test("Chaque monnaie a sa règle", () => egal([enUnites("19,99", "EUR"), enUnites("1 500", "XAF"), enUnites("1.5", "TND"), enUnites("20", "EUR")], [1999, 1500, 1500, 2000]));
test("Aucune erreur d’arrondi", () => { for (let i = 0; i < 300; i += 1) egal(enUnites(`${Math.floor(i / 100)},${String(i % 100).padStart(2, "0")}`, "EUR"), i); });
test("Les montants douteux sont refusés", async () => { for (const [t, m] of [["-5", "EUR"], ["", "EUR"], ["1,999", "EUR"], ["10,5", "XAF"], ["12abc", "EUR"], ["5", "???"]]) await leve(() => enUnites(t, m), `« ${t} » accepté`); });
test("Une remise reste un entier", () => egal([remise(1999, 10), remise(1500, 15), remise(999, 0), remise(999, 100)], [1799, 1275, 999, 0]));
test("Partager ne perd rien", () => { egal(partager(1000, 3), [334, 333, 333]); egal(partager(2, 3), [1, 1, 0]); for (let n = 1; n < 12; n += 1) egal(partager(9999, n).reduce((a, b) => a + b, 0), 9999); });

# 142 | Paiement : le trajet d'un paiement
Ton serveur ne touche **jamais** au numéro de carte. Un prestataire (Stripe, ou un agrégateur Mobile Money comme CinetPay, Flutterwave, PayDunya…) s'en charge. Toi, tu crées une demande et tu attends la réponse.
1. Le client valide son panier.
2. Ton serveur **recalcule** le total avec ses propres prix et crée la commande, `en_attente`.
3. Il demande une page de paiement au prestataire, et y envoie le client.
4. Le client paie, puis revient sur ton site.
5. Le prestataire prévient ton serveur (demain).
## Ne jamais croire le montant reçu
Le panier vient du navigateur : la personne peut écrire `prix: 1`. On n'accepte que des **identifiants et des quantités**, et on relit les prix en base.
## La page de retour ne prouve rien
Quelqu'un peut ouvrir `/merci` sans payer, ou payer puis fermer l'onglet. Ne livre jamais à partir de cette page.
## Payer une seule fois
Un double-clic crée deux demandes. On envoie une **clé d'idempotence** : même clé, même résultat, une seule transaction.
> Commence toujours avec les clés de **test** du prestataire. Les clés réelles vont dans les réglages du serveur, jamais dans le code ni dans le navigateur.
@points
- Raconter les cinq étapes
- Recalculer le total côté serveur
- Empêcher un double paiement
- Réussir l'exercice de la commande
@exercice node
Écris `POST /commandes`, corps `{ lignes: [{ id, quantite }] }`, en-tête `Idempotency-Key` obligatoire (400 sinon). Le total vient de `PRODUITS`. Quantité : entier de 1 à 20 ; produit inconnu ou panier vide : 400. Appelle `await payer.creer({ montant, monnaie: "XAF", reference })`, qui rend `{ adresse }`. Réponse 201 : `{ id, total, statut: "en_attente", adresse }`. La même clé rend **la même réponse** sans rappeler le prestataire, même pour deux requêtes simultanées. Si le prestataire échoue : 502, et on peut réessayer avec la même clé.
@avant
window.PRODUITS = { cafe: 500, riz: 1000 };
window.demandes = []; window.enPanne = false;
window.payer = { creer: async (d) => { await new Promise((r) => setTimeout(r, 20)); if (window.enPanne) throw new Error("clé sk_live_123 refusée"); demandes.push(d); return { adresse: `https://payer.test/${demandes.length}` }; } };
@depart
import express from "express";
import crypto from "node:crypto";

const app = express();
app.use(express.json());

app.post("/commandes", async (req, res) => {
  const total = req.body.lignes.reduce((s, l) => s + l.prix * l.quantite, 0);
  const { adresse } = await payer.creer({ montant: total, monnaie: "XAF" });
  res.status(201).json({ total, adresse });
});
@solution
import express from "express";
import crypto from "node:crypto";

const app = express();
app.use(express.json());

const faites = new Map();

function calculer(lignes) {
  if (!Array.isArray(lignes) || lignes.length === 0) return null;
  let total = 0;
  for (const { id, quantite } of lignes) {
    if (!Object.hasOwn(PRODUITS, id)) return null;
    if (!Number.isInteger(quantite) || quantite < 1 || quantite > 20) return null;
    total += PRODUITS[id] * quantite;
  }
  return total;
}

async function commander(total) {
  const id = crypto.randomUUID();
  const { adresse } = await payer.creer({ montant: total, monnaie: "XAF", reference: id });
  return { id, total, statut: "en_attente", adresse };
}

app.post("/commandes", async (req, res) => {
  const cle = req.get("idempotency-key");
  if (!cle) return res.status(400).json({ erreur: "Idempotency-Key manque" });
  const total = calculer(req.body?.lignes);
  if (total === null) return res.status(400).json({ erreur: "Panier invalide" });

  if (!faites.has(cle)) faites.set(cle, commander(total));
  try {
    res.status(201).json(await faites.get(cle));
  } catch {
    faites.delete(cle);
    res.status(502).json({ erreur: "Le paiement ne répond pas, réessaie" });
  }
});
@tests
const va = (lignes, cle) => requete(app, "POST", "/commandes", { corps: { lignes }, entetes: cle ? { "Idempotency-Key": cle } : {} });
test("Le total vient du serveur, pas du navigateur", async () => { const r = await va([{ id: "cafe", quantite: 2, prix: 1 }, { id: "riz", quantite: 1, prix: 1 }], "a"); egal([r.statut, r.corps.total, r.corps.statut, r.corps.adresse], [201, 2000, "en_attente", "https://payer.test/1"]); egal([demandes[0].montant, demandes[0].monnaie, demandes[0].reference], [2000, "XAF", r.corps.id]); });
test("La même clé ne paie pas deux fois", async () => { const [x, y] = await Promise.all([va([{ id: "riz", quantite: 1 }], "b"), va([{ id: "riz", quantite: 1 }], "b")]); egal(x.corps, y.corps); egal(demandes.length, 2); });
test("Les paniers douteux sont refusés", async () => { for (const l of [[], undefined, [{ id: "or", quantite: 1 }], [{ id: "constructor", quantite: 1 }], [{ id: "riz", quantite: -3 }], [{ id: "riz", quantite: 1.5 }], [{ id: "riz", quantite: 21 }]]) egal((await va(l, "c")).statut, 400); egal(demandes.length, 2); });
test("Sans clé : 400", async () => egal((await va([{ id: "riz", quantite: 1 }])).statut, 400));
test("Une panne : 502 sans détail, puis on réessaie", async () => { enPanne = true; const r = await va([{ id: "riz", quantite: 1 }], "d"); egal(r.statut, 502); ok(!JSON.stringify(r.corps).includes("sk_live"), "secret dévoilé"); enPanne = false; egal((await va([{ id: "riz", quantite: 1 }], "d")).statut, 201); });

# 143 | Paiement : le webhook, la seule preuve
Le prestataire appelle ton serveur quand l'argent est arrivé. Cet appel est un **webhook**. C'est lui, et lui seul, qui fait passer une commande à `payee`.
## N'importe qui peut appeler cette adresse
Elle est publique. Le prestataire **signe** donc son message avec un secret que vous partagez.
```
const attendue = crypto.createHmac("sha256", SECRET).update(`${date}.${corpsBrut}`).digest("hex");
```
Tu recalcules, tu compares avec `timingSafeEqual`. Il te faut le corps **brut**, exactement comme reçu : un JSON relu puis réécrit n'a plus la même signature.
## Vieux messages
La date fait partie de la signature. Refuse un message de plus de 5 minutes : quelqu'un pourrait rejouer un ancien.
## Reçu deux fois, dans le désordre
Le prestataire renvoie son message tant que tu n'as pas répondu 200. Note l'identifiant de chaque événement et ignore ceux déjà vus.
## Vérifier le montant
Compare le montant et la monnaie avec la commande. Un paiement de 1 F ne doit pas valider une commande de 50 000 F.
> Réponds vite (200), et fais le long travail ensuite : e-mail, facture. Un webhook trop lent est considéré comme raté, et renvoyé.
@points
- Expliquer pourquoi le webhook est la seule preuve
- Vérifier une signature sur le corps brut
- Ignorer un événement déjà reçu
- Réussir l'exercice du webhook
@exercice node
Écris `POST /webhook` avec `express.raw({ type: "application/json" })`. En-têtes `X-Date` (secondes) et `X-Signature` (HMAC SHA-256 hexadécimal de `date.corps`, clé `SECRET`). Signature fausse, absente ou date à plus de 300 s de `maintenant()` : 400. Événement `{ id, type, reference, montant }` : pour `"paiement.reussi"`, la commande passe à `"payee"` si le montant est exact, sinon `"a_verifier"`, et `livrer(reference)` est appelé **une seule fois**, seulement si elle est payée. Répète, type inconnu, commande inconnue : 200, sans effet.
@avant
window.SECRET = "whsec_test"; window.__t = 1_800_000_000; window.maintenant = () => window.__t;
window.COMMANDES = new Map([["c1", { total: 2000, statut: "en_attente" }], ["c2", { total: 50000, statut: "en_attente" }]]);
window.livrees = []; window.livrer = (r) => livrees.push(r);
@depart
import express from "express";
import crypto from "node:crypto";

const app = express();

app.post("/webhook", express.json(), (req, res) => {
  COMMANDES.get(req.body.reference).statut = "payee";
  livrer(req.body.reference);
  res.sendStatus(200);
});
@solution
import express from "express";
import crypto from "node:crypto";

const app = express();
const vus = new Set();

function signatureValable(req) {
  const date = req.get("x-date") ?? "";
  if (!(Math.abs(maintenant() - Number(date)) <= 300)) return false;
  const attendue = crypto.createHmac("sha256", SECRET).update(`${date}.${req.body}`).digest();
  const recue = Buffer.from(req.get("x-signature") ?? "", "hex");
  return recue.length === attendue.length && crypto.timingSafeEqual(recue, attendue);
}

app.post("/webhook", express.raw({ type: "application/json" }), (req, res) => {
  if (!signatureValable(req)) return res.status(400).json({ erreur: "Signature refusée" });

  const { id, type, reference, montant } = JSON.parse(req.body.toString());
  const commande = COMMANDES.get(reference);
  if (!vus.has(id) && type === "paiement.reussi" && commande?.statut === "en_attente") {
    commande.statut = montant === commande.total ? "payee" : "a_verifier";
    if (commande.statut === "payee") livrer(reference);
  }
  vus.add(id);
  res.sendStatus(200);
});
@tests
const envoi = (evt, { date = __t, secret = SECRET, corps = JSON.stringify(evt), signature } = {}) => requete(app, "POST", "/webhook", { brut: corps, entetes: { "Content-Type": "application/json", "X-Date": String(date), "X-Signature": signature ?? crypto.createHmac("sha256", secret).update(`${date}.${corps}`).digest("hex") } });
const e = { id: "e1", type: "paiement.reussi", reference: "c1", montant: 2000 };
test("Une fausse signature est refusée", async () => { egal([(await envoi(e, { secret: "autre" })).statut, (await envoi(e, { signature: "" })).statut, (await envoi(e, { signature: "zz" })).statut], [400, 400, 400]); egal(COMMANDES.get("c1").statut, "en_attente"); });
test("Un vieux message est refusé", async () => egal((await envoi(e, { date: __t - 301 })).statut, 400));
test("Un vrai paiement livre", async () => { egal((await envoi(e)).statut, 200); egal([COMMANDES.get("c1").statut, livrees], ["payee", ["c1"]]); });
test("Le corps est lu tel quel, espaces compris", async () => egal((await envoi(null, { corps: '{ "id":"e9",  "type":"autre" }' })).statut, 200));
test("Le même message ne livre pas deux fois", async () => { egal((await envoi(e)).statut, 200); await envoi({ ...e, id: "e2" }); egal(livrees, ["c1"]); });
test("Un montant faux est mis de côté", async () => { await envoi({ ...e, id: "e3", reference: "c2", montant: 1 }); egal([COMMANDES.get("c2").statut, livrees.length], ["a_verifier", 1]); });
test("Commande inconnue : 200, sans planter", async () => egal((await envoi({ ...e, id: "e4", reference: "zzz" })).statut, 200));

# 144 | Paiement : les états d'une commande
Une commande peut être en attente, payée, expédiée, livrée, annulée, remboursée. Certaines transitions sont impossibles : on n'expédie pas une commande annulée. Une **machine à états** rend ces règles visibles.
```
en_attente → payee → expediee → livree
     ↓          ↓                  ↓
  annulee   remboursee        remboursee
```
## Un seul champ, pas cinq booléens
Avec `payee: true`, `annulee: true` et `expediee: false`, que veut dire la commande ? Personne ne sait. Un seul `statut`, une seule vérité.
## Garder l'histoire
Chaque changement ajoute une ligne : quand, qui, d'où, vers où. Un client conteste ? Tu as la réponse.
## Rembourser
Un remboursement peut être **partiel**, et il peut y en avoir plusieurs. La somme remboursée ne dépasse jamais la somme payée. On ne supprime jamais le paiement d'origine : on ajoute une opération contraire.
> Ne range pas « 40 F restants » dans la commande. Range les opérations, et calcule le reste. Un nombre recopié finit toujours par se tromper.
@points
- Dessiner les états d'une commande
- Refuser une transition impossible
- Garder l'histoire de chaque changement
- Réussir l'exercice de la commande
@exercice js
Écris `avancer(commande, vers, qui, date)` → une **nouvelle** commande avec le nouveau `statut` et une ligne `{ de, vers, qui, date }` ajoutée à `histoire` ; lève une erreur si la flèche n'est pas dans le schéma. Puis `rembourser(commande, montant)` → une nouvelle commande avec le montant ajouté à `remboursements` : entier positif, sans dépasser `total` ; permis seulement si `payee`, `expediee` ou `livree`. Et `reste(commande)`, ce que la boutique garde.
@depart
function avancer(commande, vers, qui, date) {
  commande.statut = vers;
  return commande;
}

function rembourser(commande, montant) {
  return commande;
}

function reste(commande) {
  return commande.total;
}
@solution
const SUITES = {
  en_attente: ["payee", "annulee"],
  payee: ["expediee", "remboursee"],
  expediee: ["livree"],
  livree: ["remboursee"],
  annulee: [],
  remboursee: [],
};
const REMBOURSABLES = ["payee", "expediee", "livree"];

function avancer(commande, vers, qui, date) {
  const de = commande.statut;
  if (!SUITES[de]?.includes(vers)) throw new Error(`Impossible de passer de ${de} à ${vers}`);
  return { ...commande, statut: vers, histoire: [...commande.histoire, { de, vers, qui, date }] };
}

function reste(commande) {
  return commande.total - commande.remboursements.reduce((s, m) => s + m, 0);
}

function rembourser(commande, montant) {
  if (!REMBOURSABLES.includes(commande.statut)) throw new Error("Cette commande ne se rembourse pas");
  if (!Number.isInteger(montant) || montant <= 0 || montant > reste(commande)) throw new Error("Montant impossible");
  return { ...commande, remboursements: [...commande.remboursements, montant] };
}
@tests
const neuve = Object.freeze({ total: 5000, statut: "en_attente", histoire: Object.freeze([]), remboursements: Object.freeze([]) });
const suit = (...pas) => pas.reduce((c, v) => avancer(c, v, "awa", "2026-12-27"), neuve);
test("Le trajet normal", () => egal(suit("payee", "expediee", "livree").statut, "livree"));
test("L’histoire est gardée, l’original intact", () => { const c = suit("payee", "expediee"); egal(c.histoire.map((h) => [h.de, h.vers, h.qui]), [["en_attente", "payee", "awa"], ["payee", "expediee", "awa"]]); egal(neuve.statut, "en_attente"); });
test("Les flèches absentes sont refusées", async () => { for (const p of [["livree"], ["annulee", "payee"], ["payee", "annulee"], ["payee", "expediee", "remboursee"], ["n_importe"]]) await leve(() => suit(...p), `${p.join(" → ")} accepté`); });
test("Rembourser en plusieurs fois", () => { const c = rembourser(rembourser(suit("payee"), 2000), 500); egal(reste(c), 2500); egal(c.remboursements, [2000, 500]); });
test("Jamais plus que le total, ni zéro", async () => { const c = rembourser(suit("payee"), 3000); for (const m of [2001, 0, -5, 1.5]) await leve(() => rembourser(c, m), `${m} accepté`); egal(reste(rembourser(c, 2000)), 0); });
test("Rien à rembourser avant le paiement", async () => { await leve(() => rembourser(neuve, 10)); await leve(() => rembourser(suit("annulee"), 10)); });

# 145 | Paiement : la page de paiement
C'est la page où l'on perd le plus de monde. Elle doit être claire, rassurante, et ne jamais laisser de doute : « Ai-je payé ? »
## Ce que la personne doit voir
1. Le **total final**, livraison comprise, avant de choisir comment payer. Un frais découvert à la fin fait fuir.
2. Les moyens de paiement qu'elle connaît : Mobile Money, carte, à la livraison.
3. Ce qui va se passer : « Tu vas recevoir une demande sur ton téléphone. »
## Attendre une confirmation
Avec Mobile Money, la personne valide sur son téléphone. L'écran interroge ton serveur : toutes les 3 secondes, puis de moins en moins souvent, et s'arrête au bout d'un moment.
```
GET /api/commandes/c1 → { statut: "en_attente" }
```
## Les fins possibles
| Situation | Message |
|---|---|
| payée | « Merci ! Commande n° 1042 confirmée. » |
| refusée | « Le paiement n'est pas passé. Rien n'a été débité. » + réessayer |
| toujours rien | « Nous attendons encore. Tu peux fermer cette page, nous t'écrirons. » |
Pour la troisième, ne dis **jamais** « échec » : l'argent est peut-être en route, et la personne paierait deux fois.
> Teste avec une connexion lente et en fermant l'onglet au milieu. C'est la vraie vie.
@points
- Montrer le total complet dès le début
- Attendre une confirmation sans insister
- Écrire un message juste pour chaque fin
- Réussir l'exercice de l'attente
@exercice react
Écris `Attente({ lire, pauses, reessayer })`. `lire()` rend `{ statut }`. Lis tout de suite, puis après chaque durée de `pauses` (en ms), une lecture à la fois. `"payee"` → `role="status"` avec « Merci » ; `"refusee"` → `role="alert"` et un bouton « Réessayer » qui appelle `reessayer` ; encore en attente après la dernière lecture → `role="status"` avec « fermer cette page ». Une lecture en panne compte comme « en attente ». Au démontage, plus aucune lecture.
@depart
import { useEffect, useState } from "react";

export default function Attente({ lire, pauses, reessayer }) {
  const [statut, setStatut] = useState("en_attente");

  useEffect(() => {
    setInterval(() => lire().then((r) => setStatut(r.statut)), 1000);
  });

  return <p>{statut}</p>;
}
@solution
import { useEffect, useState } from "react";

export default function Attente({ lire, pauses, reessayer }) {
  const [statut, setStatut] = useState("en_attente");

  useEffect(() => {
    let actif = true;
    let minuteur;

    async function tour(n) {
      const suite = await lire().then((r) => r.statut, () => "en_attente");
      if (!actif) return;
      if (suite !== "en_attente") return setStatut(suite);
      if (n === pauses.length) return setStatut("long");
      minuteur = setTimeout(() => tour(n + 1), pauses[n]);
    }

    tour(0);
    return () => {
      actif = false;
      clearTimeout(minuteur);
    };
  }, []);

  if (statut === "payee") return <p role="status">Merci ! Ta commande est confirmée.</p>;
  if (statut === "refusee") {
    return (
      <div role="alert">
        <p>Le paiement n'est pas passé. Rien n'a été débité.</p>
        <button onClick={reessayer}>Réessayer</button>
      </div>
    );
  }
  if (statut === "long") return <p role="status">Nous attendons encore. Tu peux fermer cette page, nous t'écrirons.</p>;
  return <p role="status">Valide la demande sur ton téléphone…</p>;
}
@tests
const joue = (...suite) => { let n = 0; const lire = async () => { const s = suite[Math.min(n, suite.length - 1)]; n += 1; if (s === "casse") throw new Error("réseau"); return { statut: s }; }; return { lire, combien: () => n }; };
const pose = async (j, plus = {}) => { await demonte(); await monte(<Attente lire={j.lire} pauses={[60, 60]} reessayer={() => {}} {...plus} />); };
test("Payée dès la première lecture", async () => { const j = joue("payee"); await pose(j); await attends(() => $("[role=status]")?.textContent.includes("Merci"), "pas de merci"); await pause(150); egal(j.combien(), 1, "lectures"); });
test("Une coupure n’est pas un échec", async () => { await pose(joue("casse", "en_attente", "payee")); await attends(() => $("[role=status]")?.textContent.includes("Merci"), "pas de merci"); });
test("Refusée : une alerte et un nouvel essai", async () => { let clics = 0; await pose(joue("refusee"), { reessayer: () => { clics += 1; } }); await attends(() => $("[role=alert]"), "aucune alerte"); await clic("button"); egal(clics, 1); });
test("Trop long : on rassure, puis on arrête", async () => { const j = joue("en_attente"); await pose(j); await attends(() => $("[role=status]")?.textContent.includes("fermer cette page"), "message absent"); ok(!$("[role=alert]"), "ce n’est pas un échec"); await pause(150); egal(j.combien(), 3, "lectures"); });
test("Partir arrête tout", async () => { const j = joue("en_attente"); await pose(j); await demonte(); const n = j.combien(); await pause(160); egal(j.combien(), n); });

# 146 | Projet full stack : choisir et découper
Cinq jours pour une application complète. Le plus dur n'est pas le code : c'est de **ne pas** en faire trop.
## Une phrase
« [Qui] peut [faire quoi], pour [quel résultat]. » Par exemple : *« Une coiffeuse peut recevoir des rendez-vous en ligne, pour ne plus en oublier. »* Si tu n'arrives pas à l'écrire, l'idée n'est pas mûre.
## La plus petite version utile
Écris tout ce que tu imagines, puis range :
| Indispensable | Plus tard | Jamais |
|---|---|---|
| choisir un créneau | rappel par SMS | un réseau social |
| voir ses rendez-vous | statistiques | une monnaie virtuelle |
La première colonne, et rien d'autre, tient en cinq jours.
## Découper en tranches
Ne fais pas « toute la base », puis « toute l'API ». Fais une **tranche complète** : base + API + écran, pour une seule action. Au soir du premier jour, quelque chose marche de bout en bout.
## Dire quand c'est fini
« La liste des rendez-vous » est flou. « Une coiffeuse connectée voit ses rendez-vous du jour, triés par heure, et un message s'il n'y en a pas » se vérifie.
> Montre-le à une vraie personne dès le deuxième jour. Elle t'épargnera trois jours de travail inutile.
@points
- Écrire ton projet en une phrase
- Garder seulement l'indispensable
- Découper en tranches complètes
- Réussir l'exercice du planning
@exercice js
Écris `ordonner(taches)`, avec `{ nom, duree, apres: [] }` : un ordre où chaque tâche vient après celles dont elle dépend (à choix égal, l'ordre de la liste). Une dépendance inconnue ou un cercle lève une erreur qui nomme une tâche en cause. Puis `finAuPlusTot(taches)` : la durée totale si les tâches indépendantes se font **en même temps**.
@depart
function ordonner(taches) {
  return taches.map((t) => t.nom);
}

function finAuPlusTot(taches) {
  return taches.reduce((s, t) => s + t.duree, 0);
}
@solution
function ordonner(taches) {
  const parNom = new Map(taches.map((t) => [t.nom, t]));
  for (const t of taches) {
    const absente = t.apres.find((nom) => !parNom.has(nom));
    if (absente) throw new Error(`« ${t.nom} » dépend de « ${absente} », qui n'existe pas`);
  }
  const ordre = [];
  while (ordre.length < taches.length) {
    const suivante = taches.find((t) => !ordre.includes(t.nom) && t.apres.every((nom) => ordre.includes(nom)));
    if (!suivante) {
      const bloquee = taches.find((t) => !ordre.includes(t.nom));
      throw new Error(`Les tâches s'attendent en cercle, autour de « ${bloquee.nom} »`);
    }
    ordre.push(suivante.nom);
  }
  return ordre;
}

function finAuPlusTot(taches) {
  const parNom = new Map(taches.map((t) => [t.nom, t]));
  const fins = new Map();
  for (const nom of ordonner(taches)) {
    const { duree, apres } = parNom.get(nom);
    fins.set(nom, duree + Math.max(0, ...apres.map((a) => fins.get(a))));
  }
  return Math.max(0, ...fins.values());
}
@tests
const T = [{ nom: "écran", duree: 3, apres: ["api"] }, { nom: "base", duree: 2, apres: [] }, { nom: "logo", duree: 1, apres: [] }, { nom: "api", duree: 4, apres: ["base"] }, { nom: "mise en ligne", duree: 1, apres: ["écran", "logo"] }];
test("Les dépendances passent d’abord", () => egal(ordonner(T), ["base", "logo", "api", "écran", "mise en ligne"]));
test("En parallèle, on gagne du temps", () => egal(finAuPlusTot(T), 10));
test("Rien à faire", () => egal([ordonner([]), finAuPlusTot([])], [[], 0]));
test("Un cercle est signalé", async () => { const e = await leve(() => ordonner([{ nom: "A", duree: 1, apres: ["B"] }, { nom: "B", duree: 1, apres: ["A"] }])); ok(/[AB]/.test(e.message), e.message); });
test("Une dépendance inconnue aussi", async () => { const e = await leve(() => ordonner([{ nom: "A", duree: 1, apres: ["fantôme"] }])); ok(e.message.includes("fantôme"), e.message); });

# 147 | Projet full stack : la première tranche
Aujourd'hui, une action marche de bout en bout : **prendre un rendez-vous**. Base, API, écran. Moche, mais vrai.
## Le cœur du métier, sans base ni écran
« Quels créneaux sont libres ? » est une question de métier. Écris-la comme une fonction simple : des données entrent, une réponse sort. Elle se teste en une milliseconde, et survivra à tous les changements d'outils.
```
creneauxLibres({ ouverture: 540, fermeture: 720, duree: 60, pris: [{ debut: 600, fin: 660 }] })
// [540, 660]
```
Les heures sont en **minutes depuis minuit** : 540, c'est 9 h. Comparer des nombres est plus sûr que comparer `"9:00"` et `"10:00"`, où « 9 » passe après « 1 ».
## Deux intervalles se croisent-ils ?
```
a.debut < b.fin && b.debut < a.fin
```
Une ligne à connaître par cœur. Un rendez-vous qui finit à 10 h et un autre qui commence à 10 h ne se croisent pas.
## Le dernier mot à la base
Deux clientes choisissent 10 h en même temps. L'écran disait « libre » aux deux. Seule la base peut trancher : un index unique, ou une vérification au moment d'écrire.
> Fais un `commit` à chaque petite victoire. Quand tout casse à 23 h, tu reviens en arrière en dix secondes.
@points
- Isoler le calcul du métier
- Compter le temps en minutes
- Savoir si deux intervalles se croisent
- Réussir l'exercice des créneaux
@exercice js
Écris `creneauxLibres({ ouverture, fermeture, duree, pas, pris })` : les débuts possibles, en minutes, tous les `pas` depuis l'ouverture, où un rendez-vous de `duree` tient entièrement avant la fermeture et ne croise aucun de `pris`. Puis `reserver(agenda, demande)`, avec `agenda = { ouverture, fermeture, pris }` : rend un **nouvel** agenda trié par `debut`, ou lève une erreur si c'est occupé ou hors des heures. Enfin `heure(minutes)` → `"09:05"`.
@depart
function creneauxLibres({ ouverture, fermeture, duree, pas, pris }) {
  return [ouverture];
}

function reserver(agenda, demande) {
  agenda.pris.push(demande);
  return agenda;
}

function heure(minutes) {
  return `${minutes / 60}:00`;
}
@solution
const seCroisent = (a, b) => a.debut < b.fin && b.debut < a.fin;

function possible({ ouverture, fermeture, pris }, demande) {
  return demande.debut >= ouverture && demande.fin <= fermeture && demande.debut < demande.fin && !pris.some((p) => seCroisent(p, demande));
}

function creneauxLibres({ ouverture, fermeture, duree, pas, pris }) {
  const libres = [];
  for (let debut = ouverture; debut + duree <= fermeture; debut += pas) {
    if (possible({ ouverture, fermeture, pris }, { debut, fin: debut + duree })) libres.push(debut);
  }
  return libres;
}

function reserver(agenda, demande) {
  if (!possible(agenda, demande)) throw new Error("Ce créneau n'est pas libre");
  return { ...agenda, pris: [...agenda.pris, demande].sort((a, b) => a.debut - b.debut) };
}

function heure(minutes) {
  const deux = (n) => String(n).padStart(2, "0");
  return `${deux(Math.floor(minutes / 60))}:${deux(minutes % 60)}`;
}
@tests
const J = { ouverture: 540, fermeture: 720, pas: 30 };
test("Une journée vide", () => egal(creneauxLibres({ ...J, duree: 60, pris: [] }), [540, 570, 600, 630, 660]));
test("Un rendez-vous au milieu", () => egal(creneauxLibres({ ...J, duree: 60, pris: [{ debut: 600, fin: 660 }] }), [540, 660]));
test("Rien ne tient", () => egal(creneauxLibres({ ...J, duree: 200, pris: [] }), []));
test("Réserver bout à bout, sans toucher à l’original", () => { const a = Object.freeze({ ...J, pris: Object.freeze([{ debut: 600, fin: 660 }]) }); const b = reserver(a, { debut: 540, fin: 600 }); egal(b.pris.map((p) => p.debut), [540, 600]); egal(a.pris.length, 1); });
test("Occupé, hors heures ou à l’envers : refus", async () => { const a = { ...J, pris: [{ debut: 600, fin: 660 }] }; for (const d of [[590, 610], [610, 650], [560, 700], [500, 560], [700, 730], [560, 550]]) await leve(() => reserver(a, { debut: d[0], fin: d[1] }), `${d} accepté`); });
test("L’heure lisible", () => egal([heure(545), heure(720), heure(0)], ["09:05", "12:00", "00:00"]));

# 148 | Projet full stack : l'écran que l'on aime utiliser
La tranche marche. Rends-la agréable. Un écran a toujours **cinq** états, et on oublie presque toujours les quatre autres.
| État | À montrer |
|---|---|
| vide | quoi faire en premier, avec un bouton |
| en chargement | la forme de ce qui arrive |
| rempli | le contenu |
| en erreur | ce qui s'est passé, et comment réessayer |
| partiel | ce qu'on a, et ce qui manque |
## L'écran vide est un accueil
« Aucune donnée » est une porte fermée. « Aucun rendez-vous aujourd'hui. Partage ton lien pour en recevoir. » avec un bouton : la personne sait quoi faire.
## Les mots
Écris comme tu parles. « Annuler le rendez-vous de 10 h ? » plutôt que « Confirmer l'action ». Sur le bouton, mets l'action : « Annuler le rendez-vous », pas « OK ».
## Sur un petit téléphone
Teste à 360 pixels de large, au pouce, au soleil. Les zones à toucher : 44 pixels au moins.
> Regarde quelqu'un s'en servir, sans parler. Chaque hésitation est un défaut de l'écran, jamais de la personne.
@points
- Dessiner les cinq états de ton écran principal
- Écrire un état vide qui aide
- Tester à 360 pixels de large
- Réussir l'exercice de la journée
@exercice react
Écris `Journee({ charger, annuler })`. `charger()` rend `[{ id, heure, nom }]`. Pendant le chargement : `aria-busy="true"` sur la `section`. Erreur : `role="alert"` et un bouton « Réessayer » qui recharge. Vide : un texte qui contient « Partage ton lien ». Rempli : une `li` par rendez-vous, et un bouton dont le nom complet est « Annuler le rendez-vous de Awa à 10:00 ». Après `annuler(id)`, la ligne disparaît ; s'il échoue, elle reste et une alerte s'affiche.
@depart
import { useEffect, useState } from "react";

export default function Journee({ charger, annuler }) {
  const [liste, setListe] = useState([]);
  useEffect(() => {
    charger().then(setListe);
  }, []);
  return <ul>{liste.map((r) => <li key={r.id}>{r.heure} {r.nom} <button>X</button></li>)}</ul>;
}
@solution
import { useEffect, useState } from "react";

export default function Journee({ charger, annuler }) {
  const [liste, setListe] = useState(null);
  const [panne, setPanne] = useState(false);
  const [refus, setRefus] = useState(false);

  async function lire() {
    setPanne(false);
    setListe(null);
    try {
      setListe(await charger());
    } catch {
      setPanne(true);
    }
  }

  useEffect(() => {
    lire();
  }, []);

  async function retirer(id) {
    setRefus(false);
    try {
      await annuler(id);
      setListe((avant) => avant.filter((r) => r.id !== id));
    } catch {
      setRefus(true);
    }
  }

  if (panne) {
    return (
      <section>
        <p role="alert">La journée n'a pas pu être chargée.</p>
        <button onClick={lire}>Réessayer</button>
      </section>
    );
  }

  return (
    <section aria-busy={liste === null}>
      {refus && <p role="alert">Le rendez-vous n'a pas été annulé. Réessaie.</p>}
      {liste?.length === 0 && <p>Aucun rendez-vous aujourd'hui. Partage ton lien pour en recevoir.</p>}
      {liste?.length > 0 && (
        <ul>
          {liste.map((r) => (
            <li key={r.id}>
              {r.heure} {r.nom}
              <button aria-label={`Annuler le rendez-vous de ${r.nom} à ${r.heure}`} onClick={() => retirer(r.id)}>Annuler</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
@tests
const R = [{ id: 1, heure: "10:00", nom: "Awa" }, { id: 2, heure: "11:00", nom: "Brice" }]; let casse = true;
const nom = (b) => b.getAttribute("aria-label") ?? b.textContent.trim();
test("Le chargement est annoncé, puis la panne", async () => { let non; await monte(<Journee charger={() => (casse ? new Promise((_, r) => { non = r; }) : Promise.resolve(R))} annuler={async (id) => { if (id === 2) throw new Error("x"); }} />); egal($("section").getAttribute("aria-busy"), "true"); non(new Error("x")); await attends(() => $("[role=alert]"), "aucune alerte"); });
test("Réessayer recharge", async () => { casse = false; await clic(bouton("Réessayer")); await attends(() => $$("li").length === 2, "la liste n’arrive pas"); ok(!$("[role=alert]"), "l’alerte est restée"); ok($("section").getAttribute("aria-busy") !== "true", "encore occupé"); });
test("Le bouton dit ce qu’il annule", () => egal(nom($("li button")), "Annuler le rendez-vous de Awa à 10:00"));
test("Annuler retire la ligne", async () => { await clic($("li button")); await attends(() => $$("li").length === 1, "la ligne est restée"); ok(texte("li").includes("Brice"), "mauvaise ligne"); });
test("Un échec garde la ligne et prévient", async () => { await clic($("li button")); await attends(() => $("[role=alert]"), "aucune alerte"); egal($$("li").length, 1); });
test("Vide : on dit quoi faire", async () => { await demonte(); await monte(<Journee charger={async () => []} annuler={async () => {}} />); await attends(() => $("section").textContent.includes("Partage ton lien"), "texte d’accueil absent"); });

# 149 | Projet full stack : chercher les pannes
Avant de montrer ton projet, essaie de le casser. Tu trouveras en une heure ce que tes utilisateurs trouveraient en un mois.
## La tournée des mauvaises surprises
1. Coupe le réseau au milieu d'un envoi.
2. Double-clique sur chaque bouton.
3. Reviens en arrière après avoir envoyé un formulaire.
4. Écris un nom de 300 lettres, un emoji, du texte arabe.
5. Ouvre deux onglets, déconnecte-toi dans l'un.
6. Change le fuseau horaire de ton ordinateur.
## Le piège des heures
Un rendez-vous « à 10 h » à Brazzaville est à 9 h UTC. Range l'instant en UTC, et affiche avec le fuseau **du lieu** du rendez-vous, pas celui du téléphone.
```
new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Brazzaville", timeStyle: "short" }).format(date);
```
## Corriger une bonne fois
Pour chaque panne trouvée : écris d'abord un test qui **échoue**, corrige, regarde-le passer. Cette panne ne reviendra plus jamais.
> Une erreur que tu ne peux pas reproduire n'est pas corrigée. Note les étapes exactes avant de toucher au code.
@points
- Faire la tournée des six surprises
- Ranger en UTC, afficher dans le fuseau du lieu
- Écrire un test avant chaque correction
- Réussir l'exercice du débogage
@exercice js
Ce code a **cinq** défauts, tous vus dans de vrais projets. Corrige-le sans changer les noms. `ajouter` et `prochains` ne modifient pas la liste reçue ; `prochains` rend les `n` premiers à venir, dans l'ordre du temps ; `initiales` marche avec des espaces en trop, un seul mot, un emoji et un nom vide (`"?"`) ; `heureLocale` affiche l'heure de Brazzaville ; `moyenne` d'une liste vide vaut 0.
@depart
function ajouter(liste, rdv) {
  liste.push(rdv);
  return liste;
}

function prochains(liste, maintenant, n) {
  return liste.sort((a, b) => a.date > b.date).filter((r) => r.date > maintenant).slice(1, n);
}

function initiales(nom) {
  const [prenom, famille] = nom.split(" ");
  return (prenom[0] + famille[0]).toUpperCase();
}

function heureLocale(iso) {
  return new Date(iso).getUTCHours() + ":" + new Date(iso).getMinutes();
}

function moyenne(notes) {
  return notes.reduce((a, b) => a + b) / notes.length;
}
@solution
function ajouter(liste, rdv) {
  return [...liste, rdv];
}

function prochains(liste, maintenant, n) {
  return liste
    .filter((r) => r.date > maintenant)
    .sort((a, b) => a.date - b.date)
    .slice(0, n);
}

function initiales(nom) {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "?";
  return mots.slice(0, 2).map((mot) => [...mot][0]).join("").toUpperCase();
}

function heureLocale(iso) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Brazzaville", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function moyenne(notes) {
  return notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : 0;
}
@tests
const L = Object.freeze([{ id: "c", date: 30 }, { id: "a", date: 10 }, { id: "d", date: 100 }, { id: "b", date: 20 }]);
test("Ajouter rend une nouvelle liste", () => { egal(ajouter(L, { id: "e" }).length, 5); egal(L.length, 4); });
test("Les prochains, dans l’ordre", () => { egal(prochains(L, 10, 2).map((r) => r.id), ["b", "c"]); egal(prochains(L, 0, 9).map((r) => r.id), ["a", "b", "c", "d"]); egal(L[0].id, "c"); });
test("Les initiales de tout le monde", () => egal(["Awa Mbemba", "  awa   mbemba ", "Pelé", "", "   ", "🚀 Fusée", "Awa Marie Mbemba"].map(initiales), ["AM", "AM", "P", "?", "?", "🚀F", "AM"]));
test("L’heure de Brazzaville", () => egal([heureLocale("2026-12-27T09:05:00Z"), heureLocale("2026-12-27T23:30:00Z")], ["10:05", "00:30"]));
test("Une moyenne sans note", () => egal([moyenne([]), moyenne([10, 15])], [0, 12.5]));

# 150 | Projet full stack : le montrer
Un projet que personne ne peut ouvrir n'existe pas. Dernier jour du mois 5 : le rendre visible.
## Le README qui donne envie
1. Une phrase et une capture d'écran.
2. Un lien qui marche, avec un compte d'essai.
3. Les trois choix techniques importants, et **pourquoi**.
4. Comment le lancer, en trois commandes au plus.
5. Ce que tu améliorerais. Reconnaître une limite inspire confiance.
## Une démonstration de deux minutes
| Temps | Contenu |
|---|---|
| 0:00 | le problème, avec une vraie personne |
| 0:20 | la démonstration, sans parler de code |
| 1:20 | un choix technique dont tu es fier |
| 1:45 | la suite, et le lien |
Enregistre-la aussi en vidéo : le jour J, le réseau peut manquer.
## Écouter
Quand on te dit « je n'ai pas compris où cliquer », ne te défends pas. Écris-le. C'est un cadeau.
> Cinq mois ! Tu as construit, seul, une application avec une base, des comptes et des paiements. Le dernier mois la met en sécurité, en ligne, et te prépare au métier.
@points
- Écrire un README avec une capture et un lien
- Préparer une démonstration de deux minutes
- Montrer le projet à trois personnes et noter leurs remarques
- Réussir l'exercice de mise en version
@exercice terminal
Ton projet est prêt à être montré. Dans le terminal : crée `README.md` qui contient `# Rendez-vous` et une ligne `npm start`, vérifie que `.gitignore` écarte `node_modules` et `.env`, enregistre le tout sur `main`, pose l'étiquette `v1.0.0`, puis pousse la branche **et** l'étiquette vers `origin`.
@avant
{"index.js":"console.log(\"Rendez-vous : prêt\");","node_modules/express/index.js":"// lourd",".env":"SECRET=abc","package.json":"{\"name\":\"rendez-vous\",\"scripts\":{\"start\":\"node index.js\"}}","$":"git init\ngit remote add origin https://github.com/toi/rendez-vous.git"}
@depart
@solution
echo "# Rendez-vous" > README.md
echo "npm start" >> README.md
echo "node_modules" > .gitignore
echo ".env" >> .gitignore
git add .
git commit -m "Première version"
git tag v1.0.0
git push -u origin main
git push origin v1.0.0
@tests
Le README présente le projet :: contient README.md # Rendez-vous
Le README dit comment le lancer :: contient README.md npm start
Le secret n’est pas dans Git :: passuivi .env
node_modules n’est pas dans Git :: passuivi node_modules/express/index.js
Tout est enregistré :: propre
L’étiquette existe :: etiquette v1.0.0
La branche main est en ligne :: pousse origin/main
L’étiquette est en ligne :: pousse origin/v1.0.0
