# 31 | Scope et hoisting
@exercice js
Écris `creerCompteur(depart)` → une fonction `suivant()` qui rend `depart`, puis `depart + 1`… : deux compteurs ne se gênent pas. Écris `uneFois(fn)` → une fonction qui appelle `fn` la première fois seulement, puis rend toujours le premier résultat. Enfin, corrige `minuteries()` : elle doit rendre trois fonctions qui donnent 0, 1 et 2.
@depart
let n = 0;
function creerCompteur(depart) {
  return () => n++;
}

function uneFois(fn) {
  return fn;
}

function minuteries() {
  var liste = [];
  for (var i = 0; i < 3; i++) {
    liste.push(function () { return i; });
  }
  return liste;
}
@solution
function creerCompteur(depart) {
  let n = depart;
  return function suivant() {
    const valeur = n;
    n += 1;
    return valeur;
  };
}

function uneFois(fn) {
  let faite = false;
  let resultat;
  return (...infos) => {
    if (!faite) {
      faite = true;
      resultat = fn(...infos);
    }
    return resultat;
  };
}

function minuteries() {
  const liste = [];
  for (let i = 0; i < 3; i += 1) {
    liste.push(() => i);
  }
  return liste;
}
@tests
test("Un compteur se souvient", () => { const c = creerCompteur(5); egal([c(), c(), c()], [5, 6, 7]); });
test("Deux compteurs indépendants", () => { const [a, b] = [creerCompteur(0), creerCompteur(100)]; a(); a(); egal([a(), b()], [2, 100]); });
test("Une seule fois", () => { let n = 0; const f = uneFois((x) => { n += 1; return x * 2; }); egal([f(4), f(50), n], [8, 8, 1]); });
test("Même si le résultat est undefined", () => { let n = 0; const f = uneFois(() => { n += 1; }); f(); f(); egal(n, 1); });
test("Chaque tour garde son i", () => egal(minuteries().map((f) => f()), [0, 1, 2]));

# 32 | Arrow functions
@exercice js
Écris en fonctions fléchées : `double` (une seule ligne) ; `creerMembre(nom)` → l'objet `{ nom, actif: true }`, **sans** le mot `return` ; `ajouter` → `ajouter(2)(3)` donne 5. Puis corrige `chrono` : `demarrer` doit augmenter `this.secondes` toutes les 10 ms, 3 fois, puis appeler `fini`.
@depart
const double = (n) => { n * 2; };

const creerMembre = (nom) => { nom: nom };

const ajouter = (a, b) => a + b;

const chrono = {
  secondes: 0,
  demarrer(fini) {
    const minuterie = setInterval(function () {
      this.secondes += 1;
      if (this.secondes === 3) {
        clearInterval(minuterie);
        fini();
      }
    }, 10);
  },
};
@solution
const double = (n) => n * 2;

const creerMembre = (nom) => ({ nom, actif: true });

const ajouter = (a) => (b) => a + b;

const chrono = {
  secondes: 0,
  demarrer(fini) {
    const minuterie = setInterval(() => {
      this.secondes += 1;
      if (this.secondes === 3) {
        clearInterval(minuterie);
        fini();
      }
    }, 10);
  },
};
@tests
test("double, en une ligne", () => { egal([double(4), double(0)], [8, 0]); ok(!/return|\{/.test(double.toString()), "sans accolades ni return"); });
test("Un objet entre parenthèses", () => { egal(creerMembre("Awa"), { nom: "Awa", actif: true }); ok(!/return/.test(creerMembre.toString()), "sans return"); });
test("Une fonction qui rend une fonction", () => { egal(ajouter(2)(3), 5); egal([1, 2].map(ajouter(10)), [11, 12]); });
test("this reste le chrono", async () => { let fin = false; chrono.demarrer(() => { fin = true; }); await attends(() => fin, "fini n’a jamais été appelé"); egal(chrono.secondes, 3); await pause(40); egal(chrono.secondes, 3, "il ne s’arrête pas"); });

# 33 | Méthodes de tableaux
@exercice js
Avec `PANIER` (`{ nom, prix, quantite, rayon }`), écris avec les méthodes de tableaux, **sans boucle `for`** : `noms(p)` ; `chers(p, min)` (prix ≥ min) ; `total(p)` ; `parPrix(p)` (du moins cher au plus cher, sans modifier `p`) ; `toutDisponible(p)` (toutes les quantités > 0) ; `parRayon(p)` → `{ rayon: [noms] }`.
@avant
window.PANIER = Object.freeze([{ nom: "riz", prix: 1000, quantite: 2, rayon: "épicerie" }, { nom: "savon", prix: 300, quantite: 1, rayon: "maison" }, { nom: "café", prix: 2500, quantite: 1, rayon: "épicerie" }].map(Object.freeze));
@depart
const noms = (p) => p;
const chers = (p, min) => p;
const total = (p) => 0;
const parPrix = (p) => p.sort();
const toutDisponible = (p) => true;
const parRayon = (p) => ({});
@solution
const noms = (p) => p.map((a) => a.nom);
const chers = (p, min) => p.filter((a) => a.prix >= min);
const total = (p) => p.reduce((somme, a) => somme + a.prix * a.quantite, 0);
const parPrix = (p) => [...p].sort((a, b) => a.prix - b.prix);
const toutDisponible = (p) => p.every((a) => a.quantite > 0);
const parRayon = (p) =>
  p.reduce((rayons, a) => ({ ...rayons, [a.rayon]: [...(rayons[a.rayon] ?? []), a.nom] }), {});
@tests
test("Les noms", () => egal(noms(PANIER), ["riz", "savon", "café"]));
test("Les plus chers", () => egal([chers(PANIER, 1000).map((a) => a.nom), chers(PANIER, 9999)], [["riz", "café"], []]));
test("Le total, même vide", () => egal([total(PANIER), total([])], [4800, 0]));
test("Triés sans toucher au panier", () => { egal(parPrix(PANIER).map((a) => a.prix), [300, 1000, 2500]); egal(PANIER[0].nom, "riz"); });
test("Tout est disponible ?", () => egal([toutDisponible(PANIER), toutDisponible([...PANIER, { quantite: 0 }])], [true, false]));
test("Rangés par rayon, sans boucle for", () => { egal(parRayon(PANIER), { épicerie: ["riz", "café"], maison: ["savon"] }); ok(!/\bfor\b|\bwhile\b/.test(source), "sans boucle"); });

# 34 | Méthodes de chaînes
@exercice js
Écris : `heureValide(t)` → vrai pour `"12h55"`, de `00h00` à `23h59` ; `palindrome(t)`, sans tenir compte des majuscules, espaces et signes (« Ésope reste ici et se repose » compte : retire les accents) ; `conjuguer(verbe)` → les 6 formes d'un verbe en `-er` au présent (« je parle », « tu parles »…, « j'aime » devant une voyelle), et `null` pour un autre verbe ; `raccourcir(t, max)` → au plus `max` caractères, `…` compris.
@depart
const heureValide = (t) => t.includes("h");
const palindrome = (t) => t === t;
const conjuguer = (verbe) => [];
const raccourcir = (t, max) => t.slice(0, max) + "…";
@solution
const heureValide = (t) => /^([01]\d|2[0-3])h[0-5]\d$/.test(t);

const palindrome = (t) => {
  const net = t.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");
  return net === [...net].reverse().join("");
};

const conjuguer = (verbe) => {
  if (!verbe.endsWith("er")) return null;
  const racine = verbe.slice(0, -2);
  const je = /^[aeiouyéèêh]/i.test(racine) ? "j'" : "je ";
  return [
    `${je}${racine}e`,
    `tu ${racine}es`,
    `il ${racine}e`,
    `nous ${racine}ons`,
    `vous ${racine}ez`,
    `ils ${racine}ent`,
  ];
};

const raccourcir = (t, max) => (t.length <= max ? t : `${t.slice(0, max - 1)}…`);
@tests
test("Une heure valide", () => egal(["12h55", "00h00", "23h59", "24h00", "12h60", "1h30", "12:55", "x12h55"].map(heureValide), [true, true, true, false, false, false, false, false]));
test("Les palindromes", () => egal(["kayak", "Radar", "devnet", "Ésope reste ici et se repose", ""].map(palindrome), [true, true, false, true, true]));
test("Le présent", () => egal(conjuguer("parler"), ["je parle", "tu parles", "il parle", "nous parlons", "vous parlez", "ils parlent"]));
test("L’apostrophe, et les autres verbes", () => egal([conjuguer("aimer")[0], conjuguer("écouter")[0], conjuguer("finir")], ["j'aime", "j'écoute", null]));
test("Raccourcir dans la limite", () => egal([raccourcir("Brazzaville", 6), raccourcir("Oyo", 6), raccourcir("Oyo", 3)], ["Brazz…", "Oyo", "Oyo"]));

# 35 | Déstructuration
@exercice js
Écris, avec la déstructuration : `extremes(liste)` → `[premier, troisième]` ; `presenter({ … })` → `"Awa (Oyo)"` à partir de `{ nom, adresse: { ville } }`, avec `"ville inconnue"` si `adresse` ou `ville` manque ; `echanger([a, b])` → `[b, a]` ; et `sansMdp(membre)` → `{ mdp retiré, tout le reste }`, sans modifier `membre`.
@depart
function extremes(liste) {
  return [];
}

function presenter(membre) {
  return membre.nom + " (" + membre.adresse.ville + ")";
}

function echanger(paire) {
  return paire;
}

function sansMdp(membre) {
  delete membre.mdp;
  return membre;
}
@solution
function extremes([premier, , troisieme]) {
  return [premier, troisieme];
}

function presenter({ nom, adresse: { ville = "ville inconnue" } = {} }) {
  return `${nom} (${ville})`;
}

function echanger([a, b]) {
  return [b, a];
}

function sansMdp({ mdp, ...reste }) {
  return reste;
}
@tests
test("Le premier et le troisième", () => egal(extremes(["a", "b", "c", "d"]), ["a", "c"]));
test("Présenter, même incomplet", () => egal([presenter({ nom: "Awa", adresse: { ville: "Oyo" } }), presenter({ nom: "Brice" }), presenter({ nom: "Chris", adresse: {} })], ["Awa (Oyo)", "Brice (ville inconnue)", "Chris (ville inconnue)"]));
test("Échanger", () => egal(echanger([1, 2]), [2, 1]));
test("Le mot de passe ne sort pas", () => { const m = Object.freeze({ nom: "Awa", mdp: "x", ville: "Oyo" }); egal(sansMdp(m), { nom: "Awa", ville: "Oyo" }); });
test("Dans la signature", () => ok([extremes, presenter, sansMdp].every((f) => /^function \w+\(\s*[[{]/.test(f.toString())), "déstructure directement dans les parenthèses"));

# 36 | Spread et rest
@exercice js
Écris : `reglages(options)` → les `DEFAUTS` remplacés par `options`, y compris **dans** `couleurs`, sans modifier `DEFAUTS` ; `somme(...nombres)` ; `plusGrand(liste)` avec `Math.max` et `...` (ou `null` si vide) ; `fusionner(...listes)` → une seule liste ; et `modifier(liste, id, changement)` → une nouvelle liste où l'objet `id` a reçu `changement`.
@avant
window.DEFAUTS = Object.freeze({ taille: "M", son: true, couleurs: Object.freeze({ fond: "blanc", texte: "noir" }) });
@depart
function reglages(options) {
  return Object.assign(DEFAUTS, options);
}

function somme(a, b) {
  return a + b;
}

function plusGrand(liste) {
  return Math.max(liste);
}

function fusionner(a, b) {
  return [a, b];
}

function modifier(liste, id, changement) {
  return liste;
}
@solution
function reglages(options = {}) {
  return { ...DEFAUTS, ...options, couleurs: { ...DEFAUTS.couleurs, ...options.couleurs } };
}

function somme(...nombres) {
  return nombres.reduce((total, n) => total + n, 0);
}

function plusGrand(liste) {
  return liste.length ? Math.max(...liste) : null;
}

function fusionner(...listes) {
  return listes.flat();
}

function modifier(liste, id, changement) {
  return liste.map((x) => (x.id === id ? { ...x, ...changement } : x));
}
@tests
test("Les réglages se complètent, en profondeur", () => egal([reglages({ son: false, couleurs: { fond: "vert" } }), reglages({}), reglages()], [{ taille: "M", son: false, couleurs: { fond: "vert", texte: "noir" } }, DEFAUTS, DEFAUTS]));
test("Autant de nombres qu’on veut", () => egal([somme(1, 2, 3, 4), somme(5), somme()], [10, 5, 0]));
test("Le plus grand", () => egal([plusGrand([3, 9, 2]), plusGrand([-5, -2]), plusGrand([])], [9, -2, null]));
test("Réunir des listes", () => egal([fusionner([1], [2, 3], [4]), fusionner()], [[1, 2, 3, 4], []]));
test("Modifier un seul objet, sur une copie", () => { const l = Object.freeze([Object.freeze({ id: 1, n: "a" }), Object.freeze({ id: 2, n: "b" })]); egal(modifier(l, 2, { n: "z" }), [{ id: 1, n: "a" }, { id: 2, n: "z" }]); });

# 37 | Callbacks
@exercice js
Écris : `pourChaque(liste, action)`, ton propre `forEach` (valeur, indice) ; `transformer(liste, fn)`, ton propre `map` ; `repeter(fois, delai, action, fin)`, qui appelle `action(1)`, `action(2)`… toutes les `delai` ms, puis `fin()` après la dernière ; et `calmer(fn, delai)`, qui n'appelle `fn` qu'une fois, quand on a cessé d'appeler depuis `delai` ms, avec les **derniers** arguments. N'utilise ni `forEach` ni `map`.
@depart
function pourChaque(liste, action) {
  action(liste);
}

function transformer(liste, fn) {
  return liste;
}

function repeter(fois, delai, action, fin) {
  for (let i = 1; i <= fois; i++) action(i);
}

function calmer(fn, delai) {
  return fn;
}
@solution
function pourChaque(liste, action) {
  for (let i = 0; i < liste.length; i += 1) action(liste[i], i);
}

function transformer(liste, fn) {
  const resultat = [];
  pourChaque(liste, (valeur, i) => resultat.push(fn(valeur, i)));
  return resultat;
}

function repeter(fois, delai, action, fin) {
  let n = 0;
  const minuterie = setInterval(() => {
    n += 1;
    action(n);
    if (n === fois) {
      clearInterval(minuterie);
      fin();
    }
  }, delai);
}

function calmer(fn, delai) {
  let minuterie;
  return (...infos) => {
    clearTimeout(minuterie);
    minuterie = setTimeout(() => fn(...infos), delai);
  };
}
@tests
test("Parcourir", () => { const vu = []; pourChaque(["a", "b"], (v, i) => vu.push([v, i])); egal(vu, [["a", 0], ["b", 1]]); });
test("Transformer", () => { egal(transformer([1, 2, 3], (n, i) => n * 10 + i), [10, 21, 32]); ok(!/\.(forEach|map)\(/.test(source), "sans forEach ni map"); });
test("Répéter, puis finir une seule fois", async () => { const vu = []; repeter(3, 10, (n) => vu.push(n), () => vu.push("fin")); egal(vu, [], "la première attend le délai"); await pause(120); egal(vu, [1, 2, 3, "fin"]); });
test("Calmer ne garde que le dernier", async () => { const vu = []; const f = calmer((x) => vu.push(x), 40); f("a"); await pause(10); f("aw"); await pause(10); f("awa"); egal(vu, []); await pause(90); egal(vu, ["awa"]); });

# 38 | Promises
@exercice js
Écris avec des promesses, **sans** `async` ni `await` : `attendre(ms)` ; `diviser(a, b)` → une promesse du résultat, rejetée avec `Error("Division par zéro")` ; `enchainer(n)` → part de `n`, ajoute 1, puis double, puis rend le texte `"Résultat : X"` ; `toutes(promesses)`, ton propre `Promise.all` (dans l'ordre, rejeté au premier échec, `[]` si vide). N'utilise pas `Promise.all`.
@depart
function attendre(ms) {
  return setTimeout(() => {}, ms);
}

function diviser(a, b) {
  return a / b;
}

function enchainer(n) {
  return Promise.resolve(n);
}

function toutes(promesses) {
  return Promise.resolve(promesses);
}
@solution
function attendre(ms) {
  return new Promise((resoudre) => setTimeout(resoudre, ms));
}

function diviser(a, b) {
  return b === 0 ? Promise.reject(new Error("Division par zéro")) : Promise.resolve(a / b);
}

function enchainer(n) {
  return Promise.resolve(n)
    .then((x) => x + 1)
    .then((x) => x * 2)
    .then((x) => `Résultat : ${x}`);
}

function toutes(promesses) {
  return new Promise((resoudre, rejeter) => {
    const resultats = [];
    let restantes = promesses.length;
    if (restantes === 0) resoudre([]);
    promesses.forEach((promesse, i) => {
      Promise.resolve(promesse).then((valeur) => {
        resultats[i] = valeur;
        restantes -= 1;
        if (restantes === 0) resoudre(resultats);
      }, rejeter);
    });
  });
}
@tests
test("Attendre", async () => { const t = performance.now(); const p = attendre(50); ok(p instanceof Promise, "ce n’est pas une promesse"); await p; ok(performance.now() - t >= 45, "trop court"); });
test("Diviser, ou refuser", async () => { egal(await diviser(10, 4), 2.5); egal((await leve(() => diviser(1, 0))).message, "Division par zéro"); });
test("Une chaîne de then", async () => { egal(await enchainer(4), "Résultat : 10"); ok(!/\b(async|await)\b/.test(source), "sans async ni await"); });
test("Toutes, dans l’ordre donné", async () => { egal(await toutes([pause(30).then(() => "lente"), Promise.resolve("vite"), 3]), ["lente", "vite", 3]); egal(await toutes([]), []); });
test("Un seul échec suffit", async () => { const e = await leve(() => toutes([pause(20), Promise.reject(new Error("non"))])); egal(e.message, "non"); ok(!/Promise\.all/.test(source), "sans Promise.all"); });

# 39 | async/await
@exercice js
`charger(nom)` est fournie : elle prend 40 ms et échoue pour `"casse"`. Écris : `duo(a, b)` → les deux résultats, demandés **en même temps** ; `suite(noms)` → un tableau, demandés **l'un après l'autre** ; `avecDefaut(nom, defaut)` → le résultat, ou `defaut` en cas d'échec ; `reessayer(fn, fois)` → le premier succès, sinon la **dernière** erreur.
@avant
window.enVol = 0; window.maximum = 0;
window.charger = async (nom) => { window.enVol += 1; window.maximum = Math.max(window.maximum, window.enVol); await new Promise((r) => setTimeout(r, 40)); window.enVol -= 1; if (nom === "casse") throw new Error("panne"); return `« ${nom} »`; };
@depart
async function duo(a, b) {
  return [await charger(a), await charger(b)];
}

async function suite(noms) {
  return noms.map((nom) => charger(nom));
}

async function avecDefaut(nom, defaut) {
  return charger(nom);
}

async function reessayer(fn, fois) {
  return fn();
}
@solution
async function duo(a, b) {
  return Promise.all([charger(a), charger(b)]);
}

async function suite(noms) {
  const resultats = [];
  for (const nom of noms) resultats.push(await charger(nom));
  return resultats;
}

async function avecDefaut(nom, defaut) {
  try {
    return await charger(nom);
  } catch {
    return defaut;
  }
}

async function reessayer(fn, fois) {
  let derniere;
  for (let i = 0; i < fois; i += 1) {
    try {
      return await fn();
    } catch (erreur) {
      derniere = erreur;
    }
  }
  throw derniere;
}
@tests
test("Deux en même temps", async () => { maximum = 0; egal(await duo("a", "b"), ["« a »", "« b »"]); egal(maximum, 2, "demandes simultanées"); });
test("L’un après l’autre", async () => { maximum = 0; egal(await suite(["a", "b", "c"]), ["« a »", "« b »", "« c »"]); egal(maximum, 1, "demandes simultanées"); });
test("Une valeur de secours", async () => egal([await avecDefaut("ok", "?"), await avecDefaut("casse", "secours")], ["« ok »", "secours"]));
test("Réessayer jusqu’au succès", async () => { let n = 0; egal(await reessayer(async () => { n += 1; if (n < 3) throw new Error(`e${n}`); return "ouf"; }, 5), "ouf"); egal(n, 3, "essais"); });
test("Puis renoncer avec la dernière erreur", async () => { let n = 0; egal((await leve(() => reessayer(async () => { n += 1; throw new Error(`e${n}`); }, 3))).message, "e3"); });

# 40 | Gestion d'erreurs
@exercice js
Crée `ErreurSaisie`, qui étend `Error`, avec un `champ` et `name` égal à `"ErreurSaisie"`. `lireAge(texte)` → un entier de 0 à 120, sinon lève `ErreurSaisie` sur le champ `"age"`. `traiter(fn)` → `{ ok: true, valeur }`, ou `{ ok: false, message }` : le message de l'erreur si c'est une `ErreurSaisie`, sinon « Une panne est survenue » ; et `essais` augmente à **chaque** appel, dans un `finally`.
@depart
let essais = 0;

class ErreurSaisie {}

function lireAge(texte) {
  return Number(texte);
}

function traiter(fn) {
  return { ok: true, valeur: fn() };
}
@solution
let essais = 0;

class ErreurSaisie extends Error {
  constructor(message, champ) {
    super(message);
    this.name = "ErreurSaisie";
    this.champ = champ;
  }
}

function lireAge(texte) {
  const age = Number(texte);
  if (String(texte).trim() === "" || !Number.isInteger(age) || age < 0 || age > 120) {
    throw new ErreurSaisie("Donne un âge entre 0 et 120", "age");
  }
  return age;
}

function traiter(fn) {
  try {
    return { ok: true, valeur: fn() };
  } catch (erreur) {
    return { ok: false, message: erreur instanceof ErreurSaisie ? erreur.message : "Une panne est survenue" };
  } finally {
    essais += 1;
  }
}
@tests
test("Une vraie erreur, avec son champ", async () => { const e = await leve(() => lireAge("abc")); ok(e instanceof ErreurSaisie && e instanceof Error, "elle doit étendre Error"); egal([e.name, e.champ], ["ErreurSaisie", "age"]); ok(e.message.length > 5, "message vide"); });
test("Les bons âges", () => egal([lireAge("20"), lireAge("0"), lireAge("120")], [20, 0, 120]));
test("Les mauvais", async () => { for (const t of ["", "  ", "-1", "121", "3.5", "vingt"]) await leve(() => lireAge(t), `« ${t} » accepté`); });
test("Traiter ne lève jamais", () => { egal(traiter(() => 5), { ok: true, valeur: 5 }); egal(traiter(() => null.x), { ok: false, message: "Une panne est survenue" }); const r = traiter(() => lireAge("x")); ok(!r.ok && r.message !== "Une panne est survenue", "le message utile est perdu"); });
test("Chaque appel est compté", () => { const n = essais; traiter(() => 1); traiter(() => null.x); egal(essais - n, 2); ok(/finally/.test(source), "utilise finally"); });

# 41 | Mini-projets JS (1/5)
@exercice js
Un compte à rebours. `joursAvant(date, aujourdhui)` : le nombre de jours entre deux textes `"AAAA-MM-JJ"` (négatif si c'est passé, juste même au changement d'heure). `phrase(date, aujourdhui)` : « C'est aujourd'hui ! », « C'est demain ! », « Il reste N jours », « C'était hier » ou « C'est passé depuis N jours ». `prochain(evenements, aujourdhui)` : le nom du prochain événement (aujourd'hui compte), ou `null`.
@depart
function joursAvant(date, aujourdhui) {
  return new Date(date).getDate() - new Date(aujourdhui).getDate();
}

function phrase(date, aujourdhui) {
  return `Il reste ${joursAvant(date, aujourdhui)} jours`;
}

function prochain(evenements, aujourdhui) {
  return evenements[0].nom;
}
@solution
const JOUR = 24 * 60 * 60 * 1000;

function joursAvant(date, aujourdhui) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${aujourdhui}T00:00:00Z`)) / JOUR);
}

function phrase(date, aujourdhui) {
  const n = joursAvant(date, aujourdhui);
  if (n === 0) return "C'est aujourd'hui !";
  if (n === 1) return "C'est demain !";
  if (n === -1) return "C'était hier";
  return n > 0 ? `Il reste ${n} jours` : `C'est passé depuis ${-n} jours`;
}

function prochain(evenements, aujourdhui) {
  const avenir = evenements
    .filter((e) => joursAvant(e.date, aujourdhui) >= 0)
    .sort((a, b) => joursAvant(a.date, b.date));
  return avenir.length ? avenir[0].nom : null;
}
@tests
test("D’un mois à l’autre, d’une année à l’autre", () => egal([joursAvant("2027-01-01", "2026-12-27"), joursAvant("2026-03-01", "2026-02-27"), joursAvant("2028-03-01", "2028-02-28")], [5, 2, 2]));
test("Le changement d’heure ne trompe pas", () => egal([joursAvant("2026-03-30", "2026-03-28"), joursAvant("2026-10-26", "2026-10-24"), joursAvant("2027-12-27", "2026-12-27")], [2, 2, 365]));
test("La bonne phrase", () => egal(["2026-12-27", "2026-12-28", "2027-01-06", "2026-12-26", "2026-12-20"].map((d) => phrase(d, "2026-12-27")), ["C'est aujourd'hui !", "C'est demain !", "Il reste 10 jours", "C'était hier", "C'est passé depuis 7 jours"]));
test("Le prochain événement", () => { const E = Object.freeze([{ nom: "Fête", date: "2027-05-01" }, { nom: "Passé", date: "2026-01-01" }, { nom: "Atelier", date: "2027-01-02" }]); egal([prochain(E, "2026-12-27"), prochain(E, "2027-01-02"), prochain(E, "2028-01-01"), prochain([], "2026-12-27")], ["Atelier", "Atelier", null, null]); egal(E[0].nom, "Fête"); });

# 42 | Mini-projets JS (2/5)
@exercice js
Une banque. `SoldeError` étend `Error` et porte `manque`. `creerBanque(maintenant)` → `ouvrir(nom)`, `deposer(nom, montant)`, `retirer(nom, montant)`, `virer(de, vers, montant)`, `solde(nom)`, `historique(nom)`. Un montant non positif ou un compte inconnu lève une erreur. Un retrait trop grand lève `SoldeError`. Un virement impossible ne change **rien**. L'historique : `{ date, type, montant }`, avec les types `"dépôt"` et `"retrait"`.
@depart
class SoldeError extends Error {}

function creerBanque(maintenant) {
  const comptes = {};
  return {
    ouvrir(nom) { comptes[nom] = 0; },
    deposer(nom, montant) { comptes[nom] += montant; },
    retirer(nom, montant) { comptes[nom] -= montant; },
    virer(de, vers, montant) { comptes[de] -= montant; comptes[vers] += montant; },
    solde: (nom) => comptes[nom],
    historique: () => [],
  };
}
@solution
class SoldeError extends Error {
  constructor(manque) {
    super(`Il manque ${manque} F`);
    this.name = "SoldeError";
    this.manque = manque;
  }
}

function creerBanque(maintenant) {
  const comptes = new Map();

  function trouver(nom) {
    if (!comptes.has(nom)) throw new Error(`Compte inconnu : ${nom}`);
    return comptes.get(nom);
  }
  function solde(nom) {
    return trouver(nom).reduce((s, o) => s + (o.type === "dépôt" ? o.montant : -o.montant), 0);
  }
  function verifier(montant) {
    if (!(montant > 0)) throw new Error("Le montant doit être positif");
  }
  function deposer(nom, montant) {
    verifier(montant);
    trouver(nom).push({ date: maintenant(), type: "dépôt", montant });
  }
  function retirer(nom, montant) {
    verifier(montant);
    const manque = montant - solde(nom);
    if (manque > 0) throw new SoldeError(manque);
    trouver(nom).push({ date: maintenant(), type: "retrait", montant });
  }

  return {
    ouvrir: (nom) => { comptes.set(nom, []); },
    deposer,
    retirer,
    virer(de, vers, montant) {
      trouver(vers);
      retirer(de, montant);
      deposer(vers, montant);
    },
    solde,
    historique: (nom) => trouver(nom).map((o) => ({ ...o })),
  };
}
@tests
let t = 0; const b = creerBanque(() => `jour ${++t}`); b.ouvrir("awa"); b.ouvrir("brice");
test("Déposer, retirer", () => { b.deposer("awa", 1000); b.retirer("awa", 300); egal([b.solde("awa"), b.solde("brice")], [700, 0]); });
test("Un retrait trop grand dit ce qui manque", async () => { const e = await leve(() => b.retirer("awa", 1000)); ok(e instanceof SoldeError, "ce n’est pas une SoldeError"); egal([e.manque, b.solde("awa")], [300, 700]); });
test("Un virement", () => { b.virer("awa", "brice", 200); egal([b.solde("awa"), b.solde("brice")], [500, 200]); });
test("Un virement impossible ne change rien", async () => { await leve(() => b.virer("awa", "brice", 9999)); await leve(() => b.virer("awa", "fantome", 100)); egal([b.solde("awa"), b.solde("brice")], [500, 200]); });
test("Montants et comptes douteux", async () => { for (const m of [0, -5, NaN]) await leve(() => b.deposer("awa", m), `${m} accepté`); await leve(() => b.deposer("fantome", 5)); });
test("Tout est tracé", () => egal(b.historique("awa").map((o) => [o.date, o.type, o.montant]), [["jour 1", "dépôt", 1000], ["jour 2", "retrait", 300], ["jour 3", "retrait", 200]]));

# 43 | Mini-projets JS (3/5)
@exercice js
Un quiz. `creerQuiz(questions)`, avec `{ texte, choix, bonne }` (`bonne` : l'indice), rend : `question()` → `{ numero, texte, choix }` sans la réponse, ou `null` à la fin ; `repondre(indice)` → `true` ou `false`, puis passe à la suite ; `bilan()` → `{ score, total, niveau, erreurs }`, où `niveau` est « À revoir » sous 50 %, « Bien » sous 80 %, « Excellent » sinon, et `erreurs` les textes ratés ; `rejouer()` remet à zéro. Répondre après la fin lève une erreur.
@depart
function creerQuiz(questions) {
  let i = 0;
  return {
    question: () => questions[i],
    repondre(indice) { return questions[i].bonne === indice; },
    bilan: () => ({ score: 0, total: questions.length }),
    rejouer() {},
  };
}
@solution
function creerQuiz(questions) {
  let reponses = [];

  const niveau = (score) => {
    const part = score / questions.length;
    if (part < 0.5) return "À revoir";
    return part < 0.8 ? "Bien" : "Excellent";
  };

  return {
    question() {
      const q = questions[reponses.length];
      return q ? { numero: reponses.length + 1, texte: q.texte, choix: [...q.choix] } : null;
    },
    repondre(indice) {
      const q = questions[reponses.length];
      if (!q) throw new Error("Le quiz est fini");
      const juste = q.bonne === indice;
      reponses.push(juste);
      return juste;
    },
    bilan() {
      const score = reponses.filter(Boolean).length;
      const erreurs = questions.filter((_, i) => reponses[i] === false).map((q) => q.texte);
      return { score, total: questions.length, niveau: niveau(score), erreurs };
    },
    rejouer() {
      reponses = [];
    },
  };
}
@tests
const Q = ["A", "B", "C", "D", "E"].map((texte, i) => ({ texte, choix: ["x", "y"], bonne: i % 2 })); const joue = (q, ...r) => r.map((x) => q.repondre(x));
test("La question ne donne pas la réponse", () => egal(creerQuiz(Q).question(), { numero: 1, texte: "A", choix: ["x", "y"] }));
test("Répondre fait avancer", () => { const q = creerQuiz(Q); egal(joue(q, 0, 0), [true, false]); egal(q.question().numero, 3); });
test("Le bilan", () => { const q = creerQuiz(Q); joue(q, 0, 0, 0, 1, 1); egal(q.bilan(), { score: 3, total: 5, niveau: "Bien", erreurs: ["B", "E"] }); });
test("Les niveaux, aux bords", () => { const n = (...r) => { const q = creerQuiz(Q); joue(q, ...r); return q.bilan().niveau; }; egal([n(0, 1, 0, 1, 1), n(0, 1, 1, 0, 1), n(0, 1, 0, 1, 0)], ["Excellent", "À revoir", "Excellent"]); });
test("La fin, puis on rejoue", async () => { const q = creerQuiz(Q); joue(q, 0, 0, 0, 0, 0); egal(q.question(), null); await leve(() => q.repondre(0)); q.rejouer(); egal([q.question().numero, q.bilan().score], [1, 0]); });

# 44 | Mini-projets JS (4/5)
@exercice js
Une petite boutique. `chercher(articles, { mot, budget })` : sans tenir compte des majuscules ni des accents, prix ≤ `budget` (les deux sont facultatifs), du moins cher au plus cher. `creerPanier()` → `ajouter(article)` (rend `false` et écrit un `console.error` si son `id` y est déjà), `retirer(id)`, `total()`, `plusCher()` (le nom, ou `null`), `taille()`.
@depart
function chercher(articles, { mot, budget }) {
  return articles.filter((a) => a.nom === mot);
}

function creerPanier() {
  const lignes = [];
  return {
    ajouter(article) { lignes.push(article); return true; },
    retirer(id) {},
    total: () => 0,
    plusCher: () => lignes[0].nom,
    taille: () => lignes.length,
  };
}
@solution
const net = (texte) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function chercher(articles, { mot = "", budget = Infinity } = {}) {
  return articles
    .filter((a) => net(a.nom).includes(net(mot)) && a.prix <= budget)
    .sort((a, b) => a.prix - b.prix);
}

function creerPanier() {
  const lignes = new Map();
  return {
    ajouter(article) {
      if (lignes.has(article.id)) {
        console.error(`${article.nom} est déjà dans le panier`);
        return false;
      }
      lignes.set(article.id, article);
      return true;
    },
    retirer: (id) => lignes.delete(id),
    total: () => [...lignes.values()].reduce((s, a) => s + a.prix, 0),
    plusCher: () => [...lignes.values()].sort((a, b) => b.prix - a.prix)[0]?.nom ?? null,
    taille: () => lignes.size,
  };
}
@tests
const A = Object.freeze([{ id: 1, nom: "Café moulu", prix: 2500 }, { id: 2, nom: "Tasse à CAFÉ", prix: 900 }, { id: 3, nom: "Riz", prix: 1000 }]); const noms = (f) => chercher(A, f).map((a) => a.nom);
test("Chercher sans accents ni majuscules", () => egal(noms({ mot: "cafe" }), ["Tasse à CAFÉ", "Café moulu"]));
test("Avec un budget, ou sans rien", () => { egal(noms({ budget: 1000 }), ["Tasse à CAFÉ", "Riz"]); egal(noms({ mot: "Café", budget: 1000 }), ["Tasse à CAFÉ"]); egal(noms({}).length, 3); });
test("Le panier compte", () => { const p = creerPanier(); egal([p.total(), p.plusCher()], [0, null]); p.ajouter(A[1]); p.ajouter(A[0]); egal([p.total(), p.plusCher(), p.taille()], [3400, "Café moulu", 2]); });
test("Pas de doublon, et on le dit", () => { const p = creerPanier(); egal([p.ajouter(A[2]), p.ajouter({ ...A[2] }), p.taille()], [true, false, 1]); ok(dit().includes("Riz"), "rien dans la console"); });
test("Retirer, puis remettre", () => { const p = creerPanier(); p.ajouter(A[0]); p.retirer(1); egal([p.taille(), p.ajouter(A[0])], [0, true]); });

# 45 | Mini-projets JS (5/5)
@exercice js
Un carnet, et ton propre outil de test. `creerCarnet(maintenant)` → `ajouter(texte)` (rend `{ id, texte, date }`, date ISO, texte nettoyé ; vide : erreur), `chercher(mot)`, `supprimer(id)` (vrai ou faux), `toutes()` (la plus récente d'abord). `assertEgal(recu, attendu, nom)` écrit `✓ nom` ou `✗ nom : attendu …, reçu …` dans la console, compare aussi les **objets et tableaux**, et rend vrai ou faux. Écris ensuite au moins 3 assertions sur ton carnet.
@depart
function creerCarnet(maintenant) {
  const notes = [];
  return {
    ajouter(texte) { notes.push(texte); },
    chercher: (mot) => [],
    supprimer: (id) => true,
    toutes: () => notes,
  };
}

function assertEgal(recu, attendu, nom) {
  return recu === attendu;
}
@solution
function creerCarnet(maintenant) {
  let notes = [];
  let suivant = 1;
  return {
    ajouter(texte) {
      const propre = texte.trim();
      if (!propre) throw new Error("La note est vide");
      const note = { id: suivant, texte: propre, date: maintenant().toISOString() };
      suivant += 1;
      notes = [note, ...notes];
      return note;
    },
    chercher: (mot) => notes.filter((n) => n.texte.toLowerCase().includes(mot.toLowerCase())),
    supprimer(id) {
      const avant = notes.length;
      notes = notes.filter((n) => n.id !== id);
      return notes.length < avant;
    },
    toutes: () => [...notes],
  };
}

function assertEgal(recu, attendu, nom) {
  const [r, a] = [JSON.stringify(recu), JSON.stringify(attendu)];
  const juste = r === a;
  console.log(juste ? `✓ ${nom}` : `✗ ${nom} : attendu ${a}, reçu ${r}`);
  return juste;
}

const essai = creerCarnet(() => new Date("2026-12-27T10:00:00Z"));
assertEgal(essai.toutes(), [], "un carnet neuf est vide");
assertEgal(essai.ajouter("  Réviser ").texte, "Réviser", "la note est nettoyée");
assertEgal(essai.supprimer(99), false, "supprimer une note absente");
@tests
const affiche = dit();
test("Tes propres vérifications passent", () => { ok((affiche.match(/✓/g) ?? []).length >= 3, "écris 3 assertions qui réussissent"); ok(!affiche.includes("✗"), affiche); });
let h = 0; const c = creerCarnet(() => new Date(Date.UTC(2026, 11, 27, h++)));
test("Ajouter une note", async () => { const n = c.ajouter("  Acheter du riz "); egal([n.texte, n.date], ["Acheter du riz", "2026-12-27T00:00:00.000Z"]); await leve(() => c.ajouter("   ")); });
test("La plus récente d’abord, chaque id unique", () => { c.ajouter("Appeler Awa"); const l = c.toutes(); egal(l.map((n) => n.texte), ["Appeler Awa", "Acheter du riz"]); ok(l[0].id !== l[1].id, "même id"); });
test("Chercher et supprimer", () => { const [n] = c.chercher("RIZ"); egal(n.texte, "Acheter du riz"); egal([c.supprimer(n.id), c.supprimer(n.id), c.toutes().length], [true, false, 1]); });
test("assertEgal compare aussi les objets, et avoue ses échecs", () => { egal([assertEgal({ a: [1] }, { a: [1] }, "z1"), assertEgal([1], [2], "z2")], [true, false]); const t = dit(); ok(t.includes("✓ z1") && /✗ z2.*\[2\].*\[1\]/.test(t), t.split("\n").at(-1)); });

# 46 | Bases du DOM
@exercice html
Écris le script : au clic sur « Ajouter », crée une carte `article` avec un `h3` (le texte du champ `#nom`) et un bouton « Retirer », et place-la **en premier** dans `#liste`. « Retirer » enlève **sa** carte (`closest`). `#nombre` affiche toujours le nombre de cartes. Un champ vide n'ajoute rien. Un nom comme `<b>x</b>` s'affiche tel quel.
@depart
<input id="nom" aria-label="Nom">
<button id="ajouter">Ajouter</button>
<p><span id="nombre">0</span> carte(s)</p>
<div id="liste"></div>

<script>
  document.querySelector("#ajouter").onclick = () => {
    document.querySelector("#liste").innerHTML += document.querySelector("#nom").value;
  };
</script>
@solution
<input id="nom" aria-label="Nom">
<button id="ajouter">Ajouter</button>
<p><span id="nombre">0</span> carte(s)</p>
<div id="liste"></div>

<script>
  const champ = document.querySelector("#nom");
  const liste = document.querySelector("#liste");
  const nombre = document.querySelector("#nombre");
  const compter = () => { nombre.textContent = liste.children.length; };

  function creerCarte(nom) {
    const carte = document.createElement("article");
    const titre = document.createElement("h3");
    const bouton = document.createElement("button");
    titre.textContent = nom;
    bouton.textContent = "Retirer";
    carte.append(titre, bouton);
    return carte;
  }

  document.querySelector("#ajouter").addEventListener("click", () => {
    const nom = champ.value.trim();
    if (!nom) return;
    liste.prepend(creerCarte(nom));
    champ.value = "";
    compter();
  });

  liste.addEventListener("click", (e) => {
    if (e.target.tagName !== "BUTTON") return;
    e.target.closest("article").remove();
    compter();
  });
</script>
@tests
const ajoute = async (t) => { await ecris("#nom", t); await clic("#ajouter"); }; const titres = () => $$("#liste article h3").map((h) => h.textContent);
test("Une carte complète", async () => { await ajoute("Awa"); egal(titres(), ["Awa"]); ok($("#liste article button")?.textContent.includes("Retirer"), "bouton Retirer"); });
test("La nouvelle passe en premier", async () => { await ajoute("Brice"); await ajoute("Chris"); egal(titres(), ["Chris", "Brice", "Awa"]); egal($("#nombre").textContent.trim(), "3"); });
test("Retirer enlève la bonne", async () => { await clic($$("#liste article")[1].querySelector("button")); egal([titres(), $("#nombre").textContent.trim()], [["Chris", "Awa"], "2"]); });
test("Un champ vide n’ajoute rien", async () => { await ajoute("   "); egal(titres().length, 2); });
test("Du HTML reste du texte", async () => { await ajoute("<b>x</b>"); egal(titres()[0], "<b>x</b>"); ok(!$("#liste b"), "du HTML a été inséré"); });

# 47 | Événements
@exercice html
Écris le script : 1. `#compteur` affiche le nombre de clics sur `#clic`. 2. Le formulaire ne recharge pas la page (`preventDefault`) et écrit `Envoyé : …` dans la console. 3. La touche `Échap` dans `#recherche` vide le champ. 4. Un **seul** écouteur sur `#liste` (délégation) : cliquer un `li`, même ajouté plus tard, lui donne la classe `choisi` et la retire aux autres.
@depart
<button id="clic">Clique</button> <output id="compteur">0</output>
<form><input name="mot" value="bonjour" aria-label="Mot"><button>Envoyer</button></form>
<input id="recherche" value="react" aria-label="Recherche">
<ul id="liste"><li>Un</li><li>Deux</li></ul>

<script>
  document.querySelectorAll("li").forEach((li) => {
    li.addEventListener("click", () => li.classList.add("choisi"));
  });
</script>
@solution
<button id="clic">Clique</button> <output id="compteur">0</output>
<form><input name="mot" value="bonjour" aria-label="Mot"><button>Envoyer</button></form>
<input id="recherche" value="react" aria-label="Recherche">
<ul id="liste"><li>Un</li><li>Deux</li></ul>

<script>
  const compteur = document.querySelector("#compteur");
  let clics = 0;
  document.querySelector("#clic").addEventListener("click", () => {
    clics += 1;
    compteur.textContent = clics;
  });

  document.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    console.log(`Envoyé : ${e.target.elements.mot.value}`);
  });

  document.querySelector("#recherche").addEventListener("keydown", (e) => {
    if (e.key === "Escape") e.target.value = "";
  });

  document.querySelector("#liste").addEventListener("click", (e) => {
    const ligne = e.target.closest("li");
    if (!ligne) return;
    for (const li of e.currentTarget.children) li.classList.toggle("choisi", li === ligne);
  });
</script>
@tests
test("Le compteur", async () => { await clic("#clic"); await clic("#clic"); egal($("#compteur").textContent.trim(), "2"); });
test("Le formulaire parle sans recharger", async () => { const f = $("form"); const e = new SubmitEvent("submit", { bubbles: true, cancelable: true }); let stop; const vrai = e.preventDefault.bind(e); e.preventDefault = () => { stop = true; vrai(); }; await ecris("form input", "salut"); f.addEventListener("submit", () => {}, { once: true }); f.dispatchEvent(e); ok(stop, "preventDefault manque"); ok(dit().includes("Envoyé : salut"), "console"); });
test("Échap vide, les autres touches non", () => { const r = $("#recherche"); r.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true })); egal(r.value, "react"); r.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); egal(r.value, ""); });
const choisis = () => $$("#liste .choisi").map((l) => l.textContent);
test("Un seul choisi", async () => { await clic($$("#liste li")[0]); await clic($$("#liste li")[1]); egal(choisis(), ["Deux"]); });
test("Même une ligne ajoutée plus tard", async () => { const li = document.createElement("li"); li.textContent = "Trois"; $("#liste").append(li); await clic(li); egal(choisis(), ["Trois"]); });

# 48 | Gestion des formulaires
@exercice html
Écris la validation à l'envoi : le nom fait 3 caractères au moins, l'e-mail contient `@` et un point après, l'accord est coché. Chaque erreur s'écrit dans le `p.erreur` du champ, qui reçoit `aria-invalid="true"`. Une erreur corrigée disparaît à l'envoi suivant. Si tout est bon : `#merci` affiche `Merci NOM`, et le formulaire se vide (`reset`).
@depart
<form novalidate>
  <div><label for="nom">Nom</label><input id="nom" name="nom"><p class="erreur"></p></div>
  <div><label for="email">E-mail</label><input id="email" name="email"><p class="erreur"></p></div>
  <div><label><input id="accord" name="accord" type="checkbox"> J'accepte</label><p class="erreur"></p></div>
  <button>Envoyer</button>
</form>
<p id="merci" role="status"></p>

<script>
  document.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    document.querySelector("#merci").textContent = "Merci";
  });
</script>
@solution
<form novalidate>
  <div><label for="nom">Nom</label><input id="nom" name="nom"><p class="erreur"></p></div>
  <div><label for="email">E-mail</label><input id="email" name="email"><p class="erreur"></p></div>
  <div><label><input id="accord" name="accord" type="checkbox"> J'accepte</label><p class="erreur"></p></div>
  <button>Envoyer</button>
</form>
<p id="merci" role="status"></p>

<script>
  const REGLES = {
    nom: (c) => (c.value.trim().length >= 3 ? "" : "Écris au moins 3 caractères"),
    email: (c) => (/^\S+@\S+\.\S+$/.test(c.value.trim()) ? "" : "Écris une adresse comme nom@exemple.cg"),
    accord: (c) => (c.checked ? "" : "Coche la case pour continuer"),
  };

  document.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const formulaire = e.target;
    let bon = true;
    for (const [nom, juger] of Object.entries(REGLES)) {
      const champ = formulaire.elements[nom];
      const erreur = juger(champ);
      champ.setAttribute("aria-invalid", String(erreur !== ""));
      champ.closest("div").querySelector(".erreur").textContent = erreur;
      if (erreur) bon = false;
    }
    if (!bon) return;
    document.querySelector("#merci").textContent = `Merci ${formulaire.elements.nom.value.trim()}`;
    formulaire.reset();
  });
</script>
@tests
const err = (id) => $(`#${id}`).closest("div").querySelector(".erreur").textContent.trim(); const faux = (id) => $(`#${id}`).getAttribute("aria-invalid") === "true";
test("Tout vide : trois erreurs", async () => { await envoie(); ok(["nom", "email", "accord"].every((i) => err(i) && faux(i)), "une erreur manque"); egal($("#merci").textContent.trim(), ""); });
test("Une erreur corrigée disparaît", async () => { await ecris("#nom", "Awa"); await envoie(); egal([err("nom"), faux("nom")], ["", false]); ok(err("email"), "l’autre doit rester"); });
test("L’e-mail est vérifié", async () => { for (const m of ["awa", "awa@", "awa@exemple"]) { await ecris("#email", m); await envoie(); ok(err("email"), `« ${m} » accepté`); } });
test("La case compte", async () => { await ecris("#email", "awa@exemple.cg"); await envoie(); egal([err("email"), $("#merci").textContent.trim()], ["", ""]); ok(err("accord"), "accord"); });
test("Tout est bon : merci, et on vide", async () => { $("#accord").checked = true; await envoie(); egal($("#merci").textContent.trim(), "Merci Awa"); egal([$("#nom").value, $("#accord").checked], ["", false]); });

# 49 | LocalStorage
@exercice js
Écris `lire(cle, defaut)` et `ecrire(cle, valeur)`, qui rangent n'importe quelle valeur en JSON : `lire` rend `defaut` si la clé est absente **ou** abîmée ; `ecrire` rend `false` au lieu de planter si le stockage refuse. Puis `creerPreferences()` → `{ get(nom), set(nom, valeur), oublier() }`, rangées ensemble sous la clé `"preferences"`, avec `{ theme: "clair", taille: 16 }` au départ.
@depart
function lire(cle, defaut) {
  return localStorage.getItem(cle);
}

function ecrire(cle, valeur) {
  localStorage.setItem(cle, valeur);
}

function creerPreferences() {
  return {};
}
@solution
function lire(cle, defaut) {
  try {
    const texte = localStorage.getItem(cle);
    return texte === null ? defaut : JSON.parse(texte);
  } catch {
    return defaut;
  }
}

function ecrire(cle, valeur) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
    return true;
  } catch {
    return false;
  }
}

const DEPART = { theme: "clair", taille: 16 };

function creerPreferences() {
  const toutes = () => ({ ...DEPART, ...lire("preferences", {}) });
  return {
    get: (nom) => toutes()[nom],
    set: (nom, valeur) => ecrire("preferences", { ...toutes(), [nom]: valeur }),
    oublier: () => localStorage.removeItem("preferences"),
  };
}
@tests
test("Aller-retour de toutes les sortes", () => { for (const v of [{ a: [1, 2] }, "texte", 0, false, null]) { ecrire("x", v); egal(lire("x", "défaut"), v); } });
test("Une clé absente ou abîmée", () => { localStorage.setItem("y", "{cassé"); egal([lire("absente", 5), lire("y", {})], [5, {}]); });
test("Un stockage plein ne fait pas planter", () => { const s = localStorage; const vrai = s.setItem; Object.defineProperty(s, "setItem", { value: () => { throw new Error("plein"); }, configurable: true, writable: true }); let r; try { r = ecrire("z", 1); } finally { Object.defineProperty(s, "setItem", { value: vrai, configurable: true, writable: true }); } egal([r, ecrire("z", 1)], [false, true]); });
test("Les préférences se gardent", () => { localStorage.removeItem("preferences"); const p = creerPreferences(); egal([p.get("theme"), p.get("taille")], ["clair", 16]); p.set("theme", "sombre"); egal([creerPreferences().get("theme"), creerPreferences().get("taille")], ["sombre", 16]); });
test("Oublier revient au départ", () => { const p = creerPreferences(); p.oublier(); egal([p.get("theme"), localStorage.getItem("preferences")], ["clair", null]); });

# 50 | Fetch API
@exercice js
Écris : `lireMembre(id)` → l'objet de `GET /api/membres/ID` ; une réponse 404 rend `null`, toute autre erreur lève `Error("Erreur 500")` avec son code. `creerNote(texte)` → envoie `{ texte }` en JSON à `POST /api/notes`, avec le bon en-tête, et rend la réponse. `accueil(id)` → `{ membre, notes }`, avec `GET /api/notes` et le membre demandés **en même temps**.
@avant
window.appels = serveur({
  "GET /api/membres/1": { id: 1, nom: "Awa" },
  "GET /api/membres/5": () => new Response("panne", { status: 500 }),
  "GET /api/notes": [{ texte: "Réviser" }],
  "POST /api/notes": ({ body, headers }) => ({ id: 9, ...body, json: /application\/json/.test(headers["content-type"] ?? "") }),
});
@depart
async function lireMembre(id) {
  const reponse = await fetch(`/api/membres/${id}`);
  return reponse;
}

async function creerNote(texte) {
  return fetch("/api/notes", { method: "POST", body: { texte } });
}

async function accueil(id) {
  return {};
}
@solution
async function lireMembre(id) {
  const reponse = await fetch(`/api/membres/${id}`);
  if (reponse.status === 404) return null;
  if (!reponse.ok) throw new Error(`Erreur ${reponse.status}`);
  return reponse.json();
}

async function creerNote(texte) {
  const reponse = await fetch("/api/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texte }),
  });
  if (!reponse.ok) throw new Error(`Erreur ${reponse.status}`);
  return reponse.json();
}

async function lireNotes() {
  const reponse = await fetch("/api/notes");
  if (!reponse.ok) throw new Error(`Erreur ${reponse.status}`);
  return reponse.json();
}

async function accueil(id) {
  const [membre, notes] = await Promise.all([lireMembre(id), lireNotes()]);
  return { membre, notes };
}
@tests
test("Un membre", async () => egal(await lireMembre(1), { id: 1, nom: "Awa" }));
test("Absent : null", async () => egal(await lireMembre(404), null));
test("Une panne est une erreur", async () => egal((await leve(() => lireMembre(5), "la panne est passée inaperçue")).message, "Erreur 500"));
test("Créer une note en JSON", async () => egal(await creerNote("Lire"), { id: 9, texte: "Lire", json: true }));
test("Les deux en même temps", async () => { const n = appels.length; const p = accueil(1); await Promise.resolve(); egal(appels.length - n, 2, "demandes parties tout de suite"); egal(await p, { membre: { id: 1, nom: "Awa" }, notes: [{ texte: "Réviser" }] }); });

# 51 | Apps JS (Todo, Calculatrice) (1/5)
@exercice html
Écris la liste de tâches : le formulaire ajoute une tâche (jamais vide), la case la coche, `✕` la supprime, `#reste` affiche le nombre de tâches **non faites**, et tout est gardé dans `localStorage` sous `"taches"` (un tableau de `{ id, texte, faite }`), relu à l'ouverture. Chaque tâche est un `li` avec une case et un bouton nommé `Supprimer TEXTE` (`aria-label`).
@depart
<form><input id="texte" aria-label="Nouvelle tâche"><button>Ajouter</button></form>
<p>Reste : <span id="reste">0</span></p>
<ul id="taches"></ul>

<script>
  const liste = document.querySelector("#taches");
  document.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    liste.innerHTML += "<li>" + document.querySelector("#texte").value + "</li>";
  });
</script>
@solution
<form><input id="texte" aria-label="Nouvelle tâche"><button>Ajouter</button></form>
<p>Reste : <span id="reste">0</span></p>
<ul id="taches"></ul>

<script>
  const liste = document.querySelector("#taches");
  const champ = document.querySelector("#texte");
  let taches = lireTaches();

  function lireTaches() {
    try {
      return JSON.parse(localStorage.getItem("taches")) ?? [];
    } catch {
      return [];
    }
  }

  function changer(suite) {
    taches = suite;
    localStorage.setItem("taches", JSON.stringify(taches));
    afficher();
  }

  function creerLigne({ id, texte, faite }) {
    const li = document.createElement("li");
    li.dataset.id = id;
    const etiquette = document.createElement("label");
    const boite = document.createElement("input");
    boite.type = "checkbox";
    boite.checked = faite;
    etiquette.append(boite, ` ${texte}`);
    const croix = document.createElement("button");
    croix.textContent = "✕";
    croix.setAttribute("aria-label", `Supprimer ${texte}`);
    li.append(etiquette, croix);
    return li;
  }

  function afficher() {
    liste.replaceChildren(...taches.map(creerLigne));
    document.querySelector("#reste").textContent = taches.filter((t) => !t.faite).length;
  }

  document.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const texte = champ.value.trim();
    if (!texte) return;
    changer([...taches, { id: crypto.randomUUID(), texte, faite: false }]);
    champ.value = "";
  });
  liste.addEventListener("change", (e) => {
    const { id } = e.target.closest("li").dataset;
    changer(taches.map((t) => (t.id === id ? { ...t, faite: !t.faite } : t)));
  });
  liste.addEventListener("click", (e) => {
    if (!e.target.closest("button")) return;
    const { id } = e.target.closest("li").dataset;
    changer(taches.filter((t) => t.id !== id));
  });

  afficher();
</script>
@tests
const ajoute = async (t) => { await ecris("#texte", t); await envoie(); }; const l = () => $$("#taches li"); const reste = () => $("#reste").textContent.trim(); const gardees = () => JSON.parse(localStorage.getItem("taches") ?? "[]");
test("Ajouter, sauf le vide", async () => { await ajoute("Lire"); await ajoute("  "); await ajoute("Coder"); egal(l().map((x) => x.textContent.replace("✕", "").trim()), ["Lire", "Coder"]); egal([reste(), $("#texte").value], ["2", ""]); });
test("Cocher change le reste", async () => { await clic(l()[0].querySelector("input[type=checkbox]")); egal(reste(), "1"); ok(l()[0].querySelector("input").checked, "la case s’est décochée"); });
test("Tout est gardé", () => egal(gardees().map((t) => [t.texte, t.faite]), [["Lire", true], ["Coder", false]]));
test("Supprimer la bonne", async () => { await clic(bouton("Supprimer Lire")); egal([l().length, gardees().map((t) => t.texte)], [1, ["Coder"]]); });
test("Un texte piégé reste du texte", async () => { await ajoute("<img src=x>"); ok(!$("#taches img"), "du HTML a été inséré"); });
test("La liste est relue à l’ouverture", () => ok(/localStorage\.getItem\(\s*["'`]taches/.test(source), "lis localStorage au démarrage"));

# 52 | Apps JS (Todo, Calculatrice) (2/5)
@exercice html
Écris la calculatrice, **sans `eval`**. `#ecran` affiche le nombre en cours. `2 + 3 =` donne 5 ; `2 + 3 × 4 =` donne 20 (de gauche à droite, comme une petite calculatrice) ; un seul `.` par nombre ; `C` remet à 0 ; diviser par 0 affiche `Impossible` ; après `=`, un chiffre commence un nouveau calcul ; `0,1 + 0,2` donne `0.3`.
@depart
<output id="ecran">0</output>
<div id="touches">
  <button>7</button><button>8</button><button>9</button><button>÷</button>
  <button>4</button><button>5</button><button>6</button><button>×</button>
  <button>1</button><button>2</button><button>3</button><button>-</button>
  <button>0</button><button>.</button><button>=</button><button>+</button>
  <button>C</button>
</div>

<script>
  const ecran = document.querySelector("#ecran");
  document.querySelector("#touches").addEventListener("click", (e) => {
    ecran.textContent += e.target.textContent;
  });
</script>
@solution
<output id="ecran">0</output>
<div id="touches">
  <button>7</button><button>8</button><button>9</button><button>÷</button>
  <button>4</button><button>5</button><button>6</button><button>×</button>
  <button>1</button><button>2</button><button>3</button><button>-</button>
  <button>0</button><button>.</button><button>=</button><button>+</button>
  <button>C</button>
</div>

<script>
  const ecran = document.querySelector("#ecran");
  const CALCULS = { "+": (a, b) => a + b, "-": (a, b) => a - b, "×": (a, b) => a * b, "÷": (a, b) => a / b };
  const NEUF = { affiche: "0", gauche: null, signe: null, debut: true };
  let etat = { ...NEUF };

  function calculer() {
    if (etat.signe === null || etat.debut) return Number(etat.affiche);
    const resultat = CALCULS[etat.signe](etat.gauche, Number(etat.affiche));
    return Number(resultat.toPrecision(12));
  }

  function appuyer(touche) {
    if (touche === "C") return { ...NEUF };
    if (/^[\d.]$/.test(touche)) {
      const texte = etat.debut ? "0" : etat.affiche;
      if (touche === "." && texte.includes(".")) return etat;
      const affiche = texte === "0" && touche !== "." ? touche : texte + touche;
      return { ...etat, affiche, debut: false };
    }
    if (etat.affiche === "Impossible") return etat;
    const resultat = calculer();
    if (!Number.isFinite(resultat)) return { ...NEUF, affiche: "Impossible" };
    return { affiche: String(resultat), gauche: resultat, signe: touche === "=" ? null : touche, debut: true };
  }

  document.querySelector("#touches").addEventListener("click", (e) => {
    if (e.target.tagName !== "BUTTON") return;
    etat = appuyer(e.target.textContent);
    ecran.textContent = etat.affiche;
  });
</script>
@tests
const T = (n) => $$("#touches button").find((b) => b.textContent.trim() === n); const tape = (suite) => { T("C").click(); for (const t of suite.split(" ")) T(t).click(); return $("#ecran").textContent.trim(); };
test("Les nombres s’écrivent", () => egal([tape("1 2 3"), tape("0 0 7"), tape("1 . 5 . 2")], ["123", "7", "1.52"]));
test("Les quatre opérations", () => egal(["2 + 3 =", "9 - 1 2 =", "6 × 7 =", "9 ÷ 2 ="].map(tape), ["5", "-3", "42", "4.5"]));
test("Une suite de calculs", () => egal([tape("2 + 3 × 4 ="), tape("1 0 - 1 - 1 =")], ["20", "8"]));
test("Division par zéro, puis on repart", () => { egal(tape("5 ÷ 0 ="), "Impossible"); egal(tape("4 + 4 ="), "8"); });
test("Après =, un nouveau calcul", () => egal([tape("2 + 3 = 7"), tape("2 + 3 = + 1 =")], ["7", "6"]));
test("0,1 + 0,2, et sans eval", () => { egal(tape("0 . 1 + 0 . 2 ="), "0.3"); ok(!/\beval\b|new Function/.test(source), "eval est interdit"); });

# 53 | Apps JS (Todo, Calculatrice) (3/5)
@exercice js
Écris le cœur d'un chronomètre, sans écran. `fmt(ms)` → `"01:05.3"` (minutes, secondes, dixièmes, sans arrondir vers le haut). `creerChrono(maintenant)` → `demarrer()`, `pause()`, `temps()`, `tour()` et `tours()`, `remettre()`. Démarrer deux fois ne change rien ; la pause garde le temps ; `tour()` ajoute la durée **depuis le tour précédent** ; pas de compteur qui s'ajoute avec `setInterval` : il dériverait.
@depart
function fmt(ms) {
  return `${ms / 1000}`;
}

function creerChrono(maintenant) {
  let total = 0;
  return {
    demarrer() { setInterval(() => { total += 100; }, 100); },
    pause() {},
    temps: () => total,
    tour() {},
    tours: () => [],
    remettre() { total = 0; },
  };
}
@solution
function fmt(ms) {
  const dixiemes = Math.floor(ms / 100);
  const deux = (n) => String(n).padStart(2, "0");
  return `${deux(Math.floor(dixiemes / 600))}:${deux(Math.floor(dixiemes / 10) % 60)}.${dixiemes % 10}`;
}

function creerChrono(maintenant) {
  let depart = null;
  let garde = 0;
  let liste = [];

  const temps = () => garde + (depart === null ? 0 : maintenant() - depart);

  return {
    demarrer() {
      if (depart === null) depart = maintenant();
    },
    pause() {
      garde = temps();
      depart = null;
    },
    temps,
    tour() {
      const deja = liste.reduce((s, t) => s + t, 0);
      liste = [...liste, temps() - deja];
    },
    tours: () => [...liste],
    remettre() {
      depart = null;
      garde = 0;
      liste = [];
    },
  };
}
@tests
test("L’affichage", () => egal([0, 65300, 999, 59999, 600000, 3661000].map(fmt), ["00:00.0", "01:05.3", "00:00.9", "00:59.9", "10:00.0", "61:01.0"]));
let t = 1000; const c = creerChrono(() => t);
test("Le temps suit l’horloge", () => { egal(c.temps(), 0); c.demarrer(); t += 1500; egal(c.temps(), 1500); });
test("Démarrer deux fois ne change rien", () => { c.demarrer(); t += 500; egal(c.temps(), 2000); });
test("La pause garde le temps", () => { c.pause(); t += 9999; egal(c.temps(), 2000); c.pause(); c.demarrer(); t += 100; egal(c.temps(), 2100); });
test("Les tours", () => { c.tour(); t += 400; c.tour(); egal(c.tours(), [2100, 400]); });
test("Remettre à zéro, sans setInterval", () => { c.remettre(); t += 50; egal([c.temps(), c.tours()], [0, []]); ok(!/setInterval/.test(source), "lis l’horloge plutôt"); });

# 54 | Apps JS (Todo, Calculatrice) (4/5)
@exercice html
Une galerie qui lit `GET /api/photos?page=N` → `{ photos: [{ id, titre }], suite }`. À l'ouverture, charge la page 1. « Voir plus » **ajoute** la suivante ; il est désactivé pendant l'attente et disparaît quand `suite` est faux. Une panne affiche « Réessaie » dans `#etat` et laisse le bouton utilisable. Cliquer une photo ouvre le `dialog` (`showModal`) avec son titre ; « Fermer » le ferme.
@avant
window.panne = false;
window.appels = serveur({
  "GET /api/photos?page=1": { photos: [{ id: 1, titre: "Fleuve" }, { id: 2, titre: "Marché" }], suite: true },
  "GET /api/photos?page=2": () => (window.panne ? new Response("", { status: 500 }) : { photos: [{ id: 3, titre: "Forêt" }], suite: false }),
});
@depart
<div id="photos"></div>
<p id="etat" role="status"></p>
<button id="plus">Voir plus</button>
<dialog><h2></h2><button id="fermer">Fermer</button></dialog>

<script>
  fetch("/api/photos?page=1").then((r) => r.json()).then((d) => {
    document.querySelector("#photos").innerHTML = d.photos.map((p) => `<button>${p.titre}</button>`).join("");
  });
</script>
@solution
<div id="photos"></div>
<p id="etat" role="status"></p>
<button id="plus">Voir plus</button>
<dialog><h2></h2><button id="fermer">Fermer</button></dialog>

<script>
  const photos = document.querySelector("#photos");
  const etat = document.querySelector("#etat");
  const plus = document.querySelector("#plus");
  const fenetre = document.querySelector("dialog");
  let page = 1;

  function vignette({ titre }) {
    const bouton = document.createElement("button");
    bouton.textContent = titre;
    bouton.addEventListener("click", () => {
      fenetre.querySelector("h2").textContent = titre;
      fenetre.showModal();
    });
    return bouton;
  }

  async function charger() {
    plus.disabled = true;
    etat.textContent = "Chargement…";
    try {
      const reponse = await fetch(`/api/photos?page=${page}`);
      if (!reponse.ok) throw new Error(`Erreur ${reponse.status}`);
      const donnees = await reponse.json();
      photos.append(...donnees.photos.map(vignette));
      page += 1;
      plus.hidden = !donnees.suite;
      etat.textContent = "";
    } catch {
      etat.textContent = "Les photos n'ont pas pu être chargées. Réessaie.";
    } finally {
      plus.disabled = false;
    }
  }

  plus.addEventListener("click", charger);
  document.querySelector("#fermer").addEventListener("click", () => fenetre.close());
  charger();
</script>
@tests
const titres = () => $$("#photos button").map((b) => b.textContent.trim());
test("La première page arrive seule", async () => { await attends(() => titres().length === 2, "aucune photo"); egal(titres(), ["Fleuve", "Marché"]); });
test("Une panne se dit, le bouton reste", async () => { panne = true; await clic("#plus"); await attends(() => /réessaie/i.test($("#etat").textContent), "aucun message"); egal([titres().length, $("#plus").disabled, $("#plus").hidden], [2, false, false]); });
test("Le bouton attend pendant le chargement", async () => { panne = false; $("#plus").click(); ok($("#plus").disabled, "un double-clic chargerait deux fois"); await attends(() => titres().length === 3, "la suite n’arrive pas"); egal(titres(), ["Fleuve", "Marché", "Forêt"]); });
test("Plus rien à charger : il disparaît", () => ok($("#plus").hidden || style("#plus", "display") === "none", "le bouton est encore là"));
test("La fenêtre s’ouvre et se ferme", async () => { await clic($$("#photos button")[2]); ok($("dialog").open, "fermée"); ok($("dialog").textContent.includes("Forêt"), "mauvais titre"); await clic("#fermer"); ok(!$("dialog").open, "encore ouverte"); });

# 55 | Apps JS (Todo, Calculatrice) (5/5)
@exercice js
Le bilan : une petite **boîte à états**, la même idée que celle de React. `creerEtat(depart)` → `{ lire(), changer(suite), ecouter(fn) }`. `changer` accepte un objet à **fusionner**, ou une fonction `(avant) => objet` ; elle prévient chaque écouteur avec le nouvel état, sauf si rien n'a changé ; `ecouter` rend une fonction pour arrêter. L'état rendu ne peut pas être modifié du dehors. Puis `relier(etat, choisir, afficher)`, qui appelle `afficher` tout de suite, puis seulement quand la partie **choisie** change.
@depart
function creerEtat(depart) {
  let valeur = depart;
  return {
    lire: () => valeur,
    changer(suite) { valeur = suite; },
    ecouter(fn) {},
  };
}

function relier(etat, choisir, afficher) {
  afficher(choisir(etat.lire()));
}
@solution
function creerEtat(depart) {
  let valeur = Object.freeze({ ...depart });
  const ecouteurs = new Set();
  return {
    lire: () => valeur,
    changer(suite) {
      const ajout = typeof suite === "function" ? suite(valeur) : suite;
      if (Object.entries(ajout).every(([cle, v]) => Object.is(valeur[cle], v))) return;
      valeur = Object.freeze({ ...valeur, ...ajout });
      for (const fn of [...ecouteurs]) fn(valeur);
    },
    ecouter(fn) {
      ecouteurs.add(fn);
      return () => ecouteurs.delete(fn);
    },
  };
}

function relier(etat, choisir, afficher) {
  let montre = choisir(etat.lire());
  afficher(montre);
  return etat.ecouter((suite) => {
    const partie = choisir(suite);
    if (Object.is(partie, montre)) return;
    montre = partie;
    afficher(partie);
  });
}
@tests
test("Fusionner, avec un objet ou une fonction", () => { const e = creerEtat({ n: 1, nom: "Awa" }); e.changer({ n: 2 }); e.changer((a) => ({ n: a.n + 10 })); egal(e.lire(), { n: 12, nom: "Awa" }); });
test("Les écouteurs sont prévenus, puis arrêtés", () => { const e = creerEtat({ n: 0 }); const vu = []; const stop = e.ecouter((s) => vu.push(s.n)); e.changer({ n: 1 }); e.changer({ n: 1 }); stop(); e.changer({ n: 2 }); egal(vu, [1]); });
test("Personne ne modifie l’état du dehors", () => { const d = { n: 1 }; const e = creerEtat(d); try { e.lire().n = 99; } catch { /* refusé, c'est bien */ } d.n = 50; egal(e.lire().n, 1); });
test("Un écouteur qui s’arrête n’empêche pas les autres", () => { const e = creerEtat({ n: 0 }); const vu = []; const stop = e.ecouter(() => { stop(); vu.push("a"); }); e.ecouter(() => vu.push("b")); e.changer({ n: 1 }); e.changer({ n: 2 }); egal(vu, ["a", "b", "b"]); });
test("relier n’affiche que ce qui change", () => { const e = creerEtat({ n: 0, nom: "Awa" }); const vu = []; relier(e, (s) => s.nom, (x) => vu.push(x)); e.changer({ n: 1 }); e.changer({ nom: "Brice" }); egal(vu, ["Awa", "Brice"]); });

# 56 | Bases de React
@exercice react
Écris un composant `Titre({ texte })` qui rend un `h1`, puis `App`, qui affiche : ce titre avec « Bonjour Awa » (le prénom vient d'une variable), un paragraphe avec l'année en cours **calculée**, et une image avec un `alt`. Le tout dans un seul élément parent.
@depart
export default function App() {
  return <p>Modifie-moi</p>;
}
@solution
function Titre({ texte }) {
  return <h1>{texte}</h1>;
}

const prenom = "Awa";

export default function App() {
  const annee = new Date().getFullYear();
  return (
    <main>
      <Titre texte={`Bonjour ${prenom}`} />
      <p>Nous sommes en {annee}.</p>
      <img src="https://picsum.photos/200" alt="Une photo au hasard" width="200" height="200" />
    </main>
  );
}
@tests
test("Le titre utilise le composant", async () => { await monte(<Titre texte="Essai" />); egal($("h1").textContent, "Essai"); });
test("Bonjour, avec une variable", async () => { await monte(<App />); ok(/^Bonjour \S+/.test($("h1")?.textContent ?? ""), "h1 absent"); ok(/<Titre\s+texte=/.test(source), "utilise <Titre texte=…>"); });
test("L’année est calculée", () => { ok($("p").textContent.includes(String(new Date().getFullYear())), "année absente"); ok(/new Date\(\)/.test(source), "calcule-la"); });
test("Une image décrite", () => ok($("img")?.alt.length > 3, "alt"));
test("Un seul parent", () => egal($("#racine").children.length, 1));

# 57 | JSX et composants
@exercice react
Compose un tableau comme Trello : `Carte({ titre, urgent })` → un `article` (avec un `strong` « Urgent » seulement si `urgent`) ; `Colonne({ nom, cartes })` → une `section` avec un `h2` qui montre le nom **et le nombre**, puis les cartes, ou « Rien ici » ; `Tableau({ colonnes })` → les colonnes, avec de bonnes `key` (les `id`).
@depart
function Carte({ titre }) {
  return <article>{titre}</article>;
}

export default function Tableau({ colonnes }) {
  return <div>{colonnes.length} colonnes</div>;
}
@solution
function Carte({ titre, urgent }) {
  return (
    <article>
      {urgent && <strong>Urgent</strong>} {titre}
    </article>
  );
}

function Colonne({ nom, cartes }) {
  return (
    <section>
      <h2>{nom} ({cartes.length})</h2>
      {cartes.length === 0 ? <p>Rien ici</p> : cartes.map((c) => <Carte key={c.id} titre={c.titre} urgent={c.urgent} />)}
    </section>
  );
}

export default function Tableau({ colonnes }) {
  return (
    <div>
      {colonnes.map((c) => <Colonne key={c.id} nom={c.nom} cartes={c.cartes} />)}
    </div>
  );
}
@tests
const C = [{ id: "a", nom: "À faire", cartes: [{ id: 1, titre: "Lire" }, { id: 2, titre: "Coder", urgent: true }] }, { id: "b", nom: "Fait", cartes: [] }];
test("Deux colonnes et leur nombre", async () => { await monte(<Tableau colonnes={C} />); egal($$("section h2").map((h) => h.textContent.replace(/\s+/g, " ").trim()), ["À faire (2)", "Fait (0)"]); });
test("Les cartes dans la bonne colonne", () => egal($$("section").map((s) => s.querySelectorAll("article").length), [2, 0]));
test("Urgent seulement quand il le faut", () => egal($$("article").map((a) => Boolean(a.querySelector("strong"))), [false, true]));
test("Une colonne vide le dit", () => ok($$("section")[1].textContent.includes("Rien ici"), "colonne muette"));
test("Des clés sans avertissement ni indice", () => { ok(!/unique "?key/i.test(dit()), "React réclame une key"); ok(!/key=\{(i|index|idx)\}/.test(source), "la key ne doit pas être l’indice"); });

# 58 | Props
@exercice react
Écris `Bouton({ children, taille = "moyenne", icone, inactif = false, onAction })` : un `button` avec `data-taille`, l'icône (un élément) avant le texte dans un `span aria-hidden="true"` si elle est donnée, `disabled` selon `inactif`, et `onAction` appelé au clic. Puis `Compteur({ valeur, onChange })`, qui ne modifie **jamais** ses props : « − » demande `valeur - 1` (pas sous 0), « + » demande `valeur + 1`.
@depart
export function Bouton(props) {
  return <button>{props.texte}</button>;
}

export default function Compteur(props) {
  return <button onClick={() => { props.valeur++; }}>{props.valeur}</button>;
}
@solution
export function Bouton({ children, taille = "moyenne", icone, inactif = false, onAction }) {
  return (
    <button data-taille={taille} disabled={inactif} onClick={() => onAction?.()}>
      {icone && <span aria-hidden="true">{icone}</span>}
      {children}
    </button>
  );
}

export default function Compteur({ valeur, onChange }) {
  return (
    <div>
      <Bouton inactif={valeur === 0} onAction={() => onChange(valeur - 1)}>−</Bouton>
      <output>{valeur}</output>
      <Bouton onAction={() => onChange(valeur + 1)}>+</Bouton>
    </div>
  );
}
@tests
let n = 0;
test("Un bouton par défaut", async () => { await monte(<Bouton onAction={() => { n += 1; }}>Envoyer</Bouton>); egal([$("button").textContent, $("button").dataset.taille, $("button").disabled, Boolean($("span"))], ["Envoyer", "moyenne", false, false]); await clic("button"); egal(n, 1); });
test("Un bouton réglé", async () => { await monte(<Bouton taille="grande" inactif icone={<b>★</b>} onAction={() => { n += 1; }}>Aimer</Bouton>); egal([$("button").dataset.taille, $("button").disabled, $("span[aria-hidden=true] b")?.textContent], ["grande", true, "★"]); await clic("button"); egal(n, 1); });
const vu = [];
test("Le compteur demande, sans se modifier", async () => { await monte(<Compteur valeur={5} onChange={(v) => vu.push(v)} />); const [moins, plus] = $$("button"); await clic(plus); await clic(moins); egal(vu, [6, 4]); ok(texte().includes("5"), "la valeur a changé toute seule"); });
test("Jamais sous zéro", async () => { await monte(<Compteur valeur={0} onChange={(v) => vu.push(v)} />); await clic($$("button")[0]); egal(vu.length, 2); });
test("Les props ne sont pas modifiées", () => ok(!/props\.\w+\s*(\+\+|--|[+-]?=(?!=))|valeur\s*(\+\+|--)/.test(source), "tu modifies une prop"));

# 59 | State
@exercice react
Écris `Profil()` : un champ « Prénom » contrôlé et une phrase `Bonjour PRÉNOM` (ou `Bonjour toi` s'il est vide) ; un bouton « Voir plus » / « Voir moins » qui montre `#details` ; un bouton « +3 » qui ajoute 3 points en appelant **trois fois** `setPoints` ; et « Effacer », qui remet tout au départ.
@depart
import { useState } from "react";

export default function Profil() {
  let prenom = "";
  let points = 0;
  return (
    <div>
      <label>Prénom <input onChange={(e) => { prenom = e.target.value; }} /></label>
      <p>Bonjour {prenom}</p>
      <button onClick={() => { points += 3; }}>+3</button> {points}
    </div>
  );
}
@solution
import { useState } from "react";

export default function Profil() {
  const [prenom, setPrenom] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const [points, setPoints] = useState(0);

  function ajouterTrois() {
    setPoints((p) => p + 1);
    setPoints((p) => p + 1);
    setPoints((p) => p + 1);
  }

  function effacer() {
    setPrenom("");
    setOuvert(false);
    setPoints(0);
  }

  return (
    <div>
      <label>Prénom <input value={prenom} onChange={(e) => setPrenom(e.target.value)} /></label>
      <p>Bonjour {prenom.trim() || "toi"}</p>
      <button aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>{ouvert ? "Voir moins" : "Voir plus"}</button>
      {ouvert && <p id="details">J'apprends React.</p>}
      <button onClick={ajouterTrois}>+3</button>
      <output>{points} points</output>
      <button onClick={effacer}>Effacer</button>
    </div>
  );
}
@tests
const reste = () => { const c = $("#racine").cloneNode(true); c.querySelectorAll("button").forEach((b) => b.remove()); return c.textContent; };
test("La phrase suit le champ", async () => { await monte(<Profil />); ok(texte().includes("Bonjour toi"), "Bonjour toi"); await ecris("input", "Awa"); ok(texte().includes("Bonjour Awa"), "la phrase ne suit pas"); });
test("Voir plus, voir moins", async () => { ok(!$("#details"), "déjà ouvert"); await clic(bouton("Voir plus")); ok($("#details"), "rien ne s’ouvre"); await clic(bouton("Voir moins")); ok(!$("#details"), "resté ouvert"); });
test("Trois appels, trois points", async () => { await clic(bouton("+3")); await clic(bouton("+3")); ok(/(^|\D)6(\D|$)/.test(reste()), reste()); ok((source.match(/setPoints\(/g) ?? []).length >= 3, "appelle setPoints trois fois"); });
test("Effacer remet tout", async () => { await clic(bouton("Voir plus")); await clic(bouton("Effacer")); egal([$("input").value, Boolean($("#details"))], ["", false]); ok(/(^|\D)0(\D|$)/.test(reste()) && texte().includes("Bonjour toi"), "il reste quelque chose"); });

# 60 | Petite app React
@exercice react
Une application d'habitudes. `App({ depart })`, avec `[{ id, nom, faite }]` : la liste en cases à cocher ; une barre `progress` dont la valeur est **calculée** (0 à 100, arrondie) et un texte `2 sur 3` ; un formulaire pour ajouter une habitude (ni vide, ni en double, même avec d'autres majuscules) ; un filtre « Toutes » / « À faire » ; et « Bravo ! » quand tout est fait. Un seul état pour la liste, aucun compteur à part.
@depart
import { useState } from "react";

export default function App({ depart }) {
  const [faites, setFaites] = useState(0);
  return (
    <ul>
      {depart.map((h) => (
        <li key={h.id}><input type="checkbox" onChange={() => setFaites(faites + 1)} /> {h.nom}</li>
      ))}
    </ul>
  );
}
@solution
import { useState } from "react";

function Habitude({ habitude, onBascule }) {
  return (
    <li>
      <label>
        <input type="checkbox" checked={habitude.faite} onChange={() => onBascule(habitude.id)} />
        {habitude.nom}
      </label>
    </li>
  );
}

export default function App({ depart }) {
  const [habitudes, setHabitudes] = useState(depart);
  const [aFaire, setAFaire] = useState(false);
  const [nom, setNom] = useState("");

  const faites = habitudes.filter((h) => h.faite).length;
  const total = habitudes.length;
  const visibles = aFaire ? habitudes.filter((h) => !h.faite) : habitudes;

  function basculer(id) {
    setHabitudes((l) => l.map((h) => (h.id === id ? { ...h, faite: !h.faite } : h)));
  }

  function ajouter(e) {
    e.preventDefault();
    const propre = nom.trim();
    const deja = habitudes.some((h) => h.nom.toLowerCase() === propre.toLowerCase());
    if (!propre || deja) return;
    setHabitudes((l) => [...l, { id: crypto.randomUUID(), nom: propre, faite: false }]);
    setNom("");
  }

  return (
    <main>
      <progress max={100} value={total ? Math.round((faites * 100) / total) : 0} />
      <p>{faites} sur {total}</p>
      {total > 0 && faites === total && <p role="status">Bravo !</p>}
      <button aria-pressed={!aFaire} onClick={() => setAFaire(false)}>Toutes</button>
      <button aria-pressed={aFaire} onClick={() => setAFaire(true)}>À faire</button>
      <ul>
        {visibles.map((h) => <Habitude key={h.id} habitude={h} onBascule={basculer} />)}
      </ul>
      <form onSubmit={ajouter}>
        <input aria-label="Nouvelle habitude" value={nom} onChange={(e) => setNom(e.target.value)} />
        <button>Ajouter</button>
      </form>
    </main>
  );
}
@tests
const D = Object.freeze([{ id: 1, nom: "Lire", faite: true }, { id: 2, nom: "Coder", faite: false }, { id: 3, nom: "Marcher", faite: false }].map(Object.freeze));
const noms = () => $$("li").map((l) => l.textContent.trim()); const val = () => $("progress").value;
test("L’avancement est calculé", async () => { await monte(<App depart={D} />); egal([noms(), val()], [["Lire", "Coder", "Marcher"], 33]); ok(texte().includes("1 sur 3"), "1 sur 3"); });
test("Cocher et décocher", async () => { await clic($$("li input")[1]); egal(val(), 67); await clic($$("li input")[1]); egal(val(), 33); });
test("Le filtre", async () => { await clic(bouton("À faire")); egal(noms(), ["Coder", "Marcher"]); await clic(bouton("Toutes")); egal(noms().length, 3); });
test("Ajouter, sans vide ni doublon", async () => { const ajoute = async (t) => { await ecris("form input", t); await envoie(); }; await ajoute("Dormir tôt"); await ajoute("  "); await ajoute("lire"); egal(noms(), ["Lire", "Coder", "Marcher", "Dormir tôt"]); egal(val(), 25); });
test("Tout est fait : bravo", async () => { ok(!texte().includes("Bravo"), "trop tôt"); for (const i of [1, 2, 3]) await clic($$("li input")[i]); ok(texte().includes("Bravo") && val() === 100, `${val()} %`); });
