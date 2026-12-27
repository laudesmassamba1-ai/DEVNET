# 61 | Hooks : garder une valeur avec useState
Un composant est une fonction : à chaque affichage, ses variables repartent de zéro. `useState` lui donne une mémoire. Il rend deux choses : la valeur actuelle, et la fonction qui la change **et redessine l'écran**.
```
import { useState } from "react";

function Likes() {
  const [likes, setLikes] = useState(0);
  return <button onClick={() => setLikes(likes + 1)}>{likes} j'aime</button>;
}
```
## Partir de la valeur la plus récente
Un clic peut appeler `setLikes` deux fois. Avec `setLikes(likes + 1)`, les deux appels lisent la même ancienne valeur et tu perds un point. Donne plutôt une fonction : React lui passe la valeur à jour.
```
setLikes((n) => n + 1);
setLikes((n) => n + 1); // +2, comme prévu
```
## Objets et tableaux : toujours une copie
React compare l'ancienne et la nouvelle valeur. Si tu modifies l'objet sur place, il voit le même objet et ne redessine rien.
```
setProfil({ ...profil, ville: "Pointe-Noire" });   // un objet
setTaches([...taches, nouvelle]);                  // ajouter
setTaches(taches.filter((t) => t.id !== id));      // retirer
```
> Trois règles : appelle les hooks en haut du composant, jamais dans un `if` ni une boucle, et seulement dans un composant ou un autre hook.
@points
- Expliquer pourquoi une variable ordinaire ne redessine pas l'écran
- Utiliser la forme `set((n) => …)` quand la valeur dépend de l'ancienne
- Ajouter et retirer un élément d'un tableau d'état sans le modifier
- Réussir l'exercice du compteur
@exercice react
Écris un composant `Compteur` qui affiche la valeur dans un `<output>`, avec trois boutons : **Ajouter**, **Retirer** et **Remettre à zéro**. La valeur ne descend jamais sous 0.
@depart
import { useState } from "react";

export default function Compteur() {
  return (
    <div>
      <output>0</output>
      <button>Ajouter</button>
      <button>Retirer</button>
      <button>Remettre à zéro</button>
    </div>
  );
}
@solution
import { useState } from "react";

export default function Compteur() {
  const [n, setN] = useState(0);
  return (
    <div>
      <output>{n}</output>
      <button onClick={() => setN((v) => v + 1)}>Ajouter</button>
      <button onClick={() => setN((v) => Math.max(0, v - 1))}>Retirer</button>
      <button onClick={() => setN(0)}>Remettre à zéro</button>
    </div>
  );
}
@tests
test("Le compteur commence à 0", async () => { await monte(<Compteur />); egal($("output").textContent, "0"); });
test("Ajouter augmente de 1 à chaque clic", async () => { await clic(bouton("ajouter")); await clic(bouton("ajouter")); await clic(bouton("ajouter")); egal($("output").textContent, "3"); });
test("Retirer diminue de 1", async () => { await clic(bouton("retirer")); egal($("output").textContent, "2"); });
test("Remettre à zéro, puis Retirer reste à 0", async () => { await clic(bouton("zéro")); await clic(bouton("retirer")); egal($("output").textContent, "0"); });

# 62 | Hooks : agir au bon moment avec useEffect
Afficher, c'est calculer du JSX. Tout le reste (demander des données, lancer un minuteur, écrire dans `localStorage`) est un **effet** : cela se fait après l'affichage, dans `useEffect`.
```
useEffect(() => {
  document.title = `${n} messages`;
}, [n]); // relance quand n change
```
## Le tableau de dépendances décide quand
| Écriture | L'effet se lance |
|---|---|
| `useEffect(f, [])` | une fois, à l'arrivée du composant |
| `useEffect(f, [id])` | à l'arrivée, puis quand `id` change |
| `useEffect(f)` | après chaque affichage, presque jamais voulu |
## Ranger derrière soi
Un minuteur continue de tourner même si le composant a disparu. La fonction **rendue** par l'effet sert à l'arrêter. React l'appelle avant de relancer l'effet et quand le composant s'en va.
```
useEffect(() => {
  const minuteur = setInterval(() => setT((t) => t + 1), 1000);
  return () => clearInterval(minuteur);
}, []);
```
> En développement, React joue chaque effet deux fois pour vérifier que tu ranges bien. Si quelque chose arrive en double, il manque un nettoyage.
> Si une valeur se calcule depuis l'état, n'utilise pas d'effet : calcule-la dans le composant.
@points
- Dire quand se lance un effet selon son tableau de dépendances
- Nettoyer un minuteur ou un écouteur d'événement
- Reconnaître un effet inutile (une simple valeur calculée)
- Réussir l'exercice du chronomètre
@exercice react
Écris `Chrono` : le temps en secondes s'affiche dans `<output>` et avance de 1 à chaque battement. Le battement vient de `setInterval` (ici réglé à 100 ms avec la constante fournie). Le bouton bascule entre **Pause** et **Reprendre**. Arrête toujours le minuteur.
@avant
window.__actifs = new Set();
const __set = window.setInterval, __clear = window.clearInterval;
window.setInterval = (f, t) => { const id = __set(f, t); window.__actifs.add(id); return id; };
window.clearInterval = (id) => { window.__actifs.delete(id); __clear(id); };
@depart
import { useEffect, useState } from "react";

const BATTEMENT = 100;

export default function Chrono() {
  const [t, setT] = useState(0);

  return (
    <div>
      <output>{t}</output>
      <button>Pause</button>
    </div>
  );
}
@solution
import { useEffect, useState } from "react";

const BATTEMENT = 100;

export default function Chrono() {
  const [t, setT] = useState(0);
  const [marche, setMarche] = useState(true);

  useEffect(() => {
    if (!marche) return;
    const minuteur = setInterval(() => setT((n) => n + 1), BATTEMENT);
    return () => clearInterval(minuteur);
  }, [marche]);

  return (
    <div>
      <output>{t}</output>
      <button onClick={() => setMarche(!marche)}>{marche ? "Pause" : "Reprendre"}</button>
    </div>
  );
}
@tests
const lu = () => Number($("output").textContent);
test("Le temps avance tout seul", async () => { await monte(<Chrono />); await attends(() => lu() >= 2, "le chronomètre n’avance pas"); });
test("Un seul minuteur tourne à la fois", () => egal(__actifs.size, 1));
test("Pause arrête le temps", async () => { await clic(bouton("pause")); const a = lu(); await pause(300); egal(lu(), a); });
test("Reprendre le relance", async () => { const a = lu(); await clic(bouton("reprendre")); await attends(() => lu() > a); });
test("Le minuteur s’arrête quand le composant s’en va", async () => { await demonte(); egal(__actifs.size, 0, "minuteurs encore actifs"); });

# 63 | Rendu conditionnel
Une interface montre rarement tout à la fois : connecté ou non, vide ou plein, chargement ou résultat. En React, on choisit avec du JavaScript ordinaire.
```
if (!membre) return <Connexion />;              // sortir tôt : le plus lisible

return (
  <>
    {enLigne ? <Pastille /> : <Vu date={vu} />}   {/* l'un ou l'autre */}
    {messages > 0 && <Badge>{messages}</Badge>}   {/* montrer ou rien */}
  </>
);
```
## Le piège du zéro
`{messages && <Badge />}` affiche un **0** à l'écran quand il n'y a pas de message : `0` est faux, mais React sait l'afficher. Écris une vraie condition : `messages > 0 &&`.
## Un seul état plutôt que trois booléens
`chargement`, `erreur` et `vide` peuvent se contredire. Un mot unique ne le peut pas.
```
const ECRANS = {
  charge: <p>Un instant…</p>,
  erreur: <p role="alert">Le réseau ne répond pas.</p>,
  pret: <Liste />,
};
return ECRANS[etat];
```
> Un composant qui rend `null` n'affiche rien, mais il existe toujours : ses hooks continuent de tourner.
@points
- Choisir entre sortie anticipée, `? :` et `&&`
- Expliquer pourquoi un 0 peut apparaître à l'écran
- Remplacer plusieurs booléens par un seul état
- Réussir l'exercice de la boîte de réception
@exercice react
Écris `Boite({ etat, messages })`. Selon `etat` : `"charge"` affiche « Un instant », `"erreur"` affiche « Réseau indisponible » dans un élément `role="alert"`. Avec `"pret"` : une liste `<ul>` des messages, ou « Aucun message » si le tableau est vide. Un `<strong>` donne le nombre de messages, **seulement s'il y en a**.
@depart
export default function Boite({ etat, messages = [] }) {
  return (
    <section>
      {messages.length && <strong>{messages.length}</strong>}
      <ul>{messages.map((m) => <li key={m}>{m}</li>)}</ul>
    </section>
  );
}
@solution
export default function Boite({ etat, messages = [] }) {
  if (etat === "charge") return <p>Un instant…</p>;
  if (etat === "erreur") return <p role="alert">Réseau indisponible</p>;
  if (messages.length === 0) return <p>Aucun message</p>;
  return (
    <section>
      <strong>{messages.length}</strong>
      <ul>{messages.map((m) => <li key={m}>{m}</li>)}</ul>
    </section>
  );
}
@tests
test("Pendant le chargement, pas de liste", async () => { await monte(<Boite etat="charge" />); ok(texte().includes("Un instant"), "« Un instant » manque"); ok(!$("ul"), "la liste est déjà là"); });
test("L’erreur est annoncée", async () => { await monte(<Boite etat="erreur" />); ok($("[role=alert]")?.textContent.includes("Réseau indisponible"), "l’alerte manque"); });
test("Vide : une phrase, et aucun 0 à l’écran", async () => { await monte(<Boite etat="pret" messages={[]} />); ok(texte().includes("Aucun message"), "« Aucun message » manque"); ok(!texte().includes("0"), "un 0 apparaît"); });
test("Plein : le nombre et la liste", async () => { await monte(<Boite etat="pret" messages={["Salut", "Tu viens ?"]} />); egal($("strong").textContent, "2"); egal($$("li").length, 2); });

# 64 | Listes et keys
`map` transforme un tableau de données en tableau d'éléments. Chaque élément a besoin d'une `key` : son identité d'un affichage à l'autre.
```
<ul>
  {membres.map((m) => (
    <li key={m.id}>{m.nom}</li>
  ))}
</ul>
```
## À quoi sert vraiment la key
Si tu retires la première ligne, React doit savoir **laquelle** a disparu. Avec la `key`, il garde les autres lignes, leur texte tapé, leur focus. Avec l'index du tableau, la ligne 2 devient la « 1 » : React croit que c'est la dernière qui est partie, et ce que tu avais tapé se décale.
| Key | Bon choix ? |
|---|---|
| `m.id` | oui : unique et stable |
| `index` | seulement si la liste ne change jamais d'ordre |
| `Math.random()` | jamais : tout est détruit et refait à chaque affichage |
## Trier et filtrer sans abîmer l'état
`sort` modifie le tableau d'origine. Prends une copie, ou utilise `toSorted`.
```
const visibles = membres
  .filter((m) => m.nom.toLowerCase().includes(cherche.toLowerCase()))
  .toSorted((a, b) => a.nom.localeCompare(b.nom, "fr"));
```
> Ne garde pas `visibles` dans un état : c'est un calcul. L'état, c'est la liste complète et le texte cherché.
@points
- Donner une key stable à chaque élément
- Expliquer ce qui se casse avec l'index comme key
- Trier une copie avec `toSorted`
- Réussir l'exercice de l'annuaire
@exercice react
Écris `Annuaire({ membres })`, où chaque membre a `id` et `nom`. Affiche un `<li>` par membre, triés par nom, avec un bouton **Retirer** et un champ `<input className="note">` par ligne. Retirer une ligne ne doit pas déplacer les notes déjà tapées dans les autres, ni modifier le tableau reçu.
@depart
import { useState } from "react";

export default function Annuaire({ membres }) {
  const [liste, setListe] = useState(membres);
  return (
    <ul>
      {liste.sort((a, b) => a.nom.localeCompare(b.nom)).map((m, i) => (
        <li key={i}>
          <span>{m.nom}</span>
          <input className="note" aria-label={`Note sur ${m.nom}`} />
          <button>Retirer</button>
        </li>
      ))}
    </ul>
  );
}
@solution
import { useState } from "react";

export default function Annuaire({ membres }) {
  const [liste, setListe] = useState(membres);
  return (
    <ul>
      {liste.toSorted((a, b) => a.nom.localeCompare(b.nom, "fr")).map((m) => (
        <li key={m.id}>
          <span>{m.nom}</span>
          <input className="note" aria-label={`Note sur ${m.nom}`} />
          <button onClick={() => setListe(liste.filter((un) => un.id !== m.id))}>Retirer</button>
        </li>
      ))}
    </ul>
  );
}
@tests
const donnees = [{ id: 7, nom: "Merveille" }, { id: 2, nom: "Élodie" }, { id: 5, nom: "Brice" }];
test("Les membres sont triés par nom", async () => { await monte(<Annuaire membres={donnees} />); egal($$("li span").map((s) => s.textContent), ["Brice", "Élodie", "Merveille"]); });
test("Le tableau reçu n’a pas changé", () => egal(donnees.map((m) => m.id), [7, 2, 5]));
test("Retirer enlève la bonne ligne", async () => { $$(".note")[2].value = "à rappeler"; await clic($$("li button")[0]); egal($$("li span").map((s) => s.textContent), ["Élodie", "Merveille"]); });
test("La note tapée reste sur Merveille", () => egal($$(".note").map((n) => n.value), ["", "à rappeler"]));

# 65 | Formulaires React
Un champ **contrôlé** affiche l'état et le met à jour à chaque frappe. L'état devient la seule vérité : tu peux valider, compter, vider quand tu veux.
```
const [email, setEmail] = useState("");
<input value={email} onChange={(e) => setEmail(e.target.value)} />
```
## Un formulaire, un seul gestionnaire
Avec un objet d'état et l'attribut `name`, une fonction suffit pour tous les champs.
```
const [champs, setChamps] = useState({ nom: "", email: "" });
const change = (e) => setChamps({ ...champs, [e.target.name]: e.target.value });
```
## Envoyer
Écoute `onSubmit` sur le `<form>`, pas `onClick` sur le bouton : la touche Entrée marche aussi. `preventDefault` évite le rechargement de la page.
```
function envoyer(e) {
  e.preventDefault();
  const erreurs = verifier(champs);
  setErreurs(erreurs);
  if (Object.keys(erreurs).length === 0) onInscrire(champs);
}
```
## Une erreur se lit et s'entend
Relie le message au champ : `aria-invalid` dit qu'il est faux, `aria-describedby` donne la phrase. Montre l'erreur à l'envoi, pas pendant la première frappe.
> La vérification dans le navigateur aide la personne. Elle ne protège rien : le serveur revérifie toujours (jour 100).
@points
- Relier un champ à l'état avec `value` et `onChange`
- Traiter plusieurs champs avec une seule fonction
- Utiliser `onSubmit` et `preventDefault`
- Réussir l'exercice de l'inscription
@exercice react
Complète `Inscription({ onInscrire })` : champs `nom` et `email`. À l'envoi, un nom vide affiche « Dis-nous ton nom » et un e-mail sans `@` affiche « Cet e-mail n'est pas complet », chacun dans un `role="alert"`, et le champ fautif porte `aria-invalid="true"`. Si tout est bon, appelle `onInscrire` avec les valeurs **sans espaces autour**, puis vide les champs.
@depart
import { useState } from "react";

export default function Inscription({ onInscrire }) {
  const [champs, setChamps] = useState({ nom: "", email: "" });

  return (
    <form>
      <label>Nom <input name="nom" /></label>
      <label>E-mail <input name="email" /></label>
      <button>Créer mon compte</button>
    </form>
  );
}
@solution
import { useState } from "react";

const VIDE = { nom: "", email: "" };

export default function Inscription({ onInscrire }) {
  const [champs, setChamps] = useState(VIDE);
  const [erreurs, setErreurs] = useState({});
  const change = (e) => setChamps((c) => ({ ...c, [e.target.name]: e.target.value }));

  function envoyer(e) {
    e.preventDefault();
    const propre = { nom: champs.nom.trim(), email: champs.email.trim() };
    const faux = {};
    if (!propre.nom) faux.nom = "Dis-nous ton nom";
    if (!propre.email.includes("@")) faux.email = "Cet e-mail n'est pas complet";
    setErreurs(faux);
    if (Object.keys(faux).length > 0) return;
    onInscrire(propre);
    setChamps(VIDE);
  }

  return (
    <form onSubmit={envoyer} noValidate>
      {["nom", "email"].map((nom) => (
        <p key={nom}>
          <label>
            {nom === "nom" ? "Nom" : "E-mail"}{" "}
            <input name={nom} value={champs[nom]} onChange={change} aria-invalid={Boolean(erreurs[nom])} aria-describedby={`${nom}-erreur`} />
          </label>
          {erreurs[nom] && <span role="alert" id={`${nom}-erreur`}>{erreurs[nom]}</span>}
        </p>
      ))}
      <button>Créer mon compte</button>
    </form>
  );
}
@tests
let recu = [];
test("Envoyer vide montre deux erreurs", async () => { await monte(<Inscription onInscrire={(v) => recu.push(v)} />); await envoie(); egal($$("[role=alert]").length, 2, "alertes"); egal(recu.length, 0, "inscriptions"); });
test("Le champ fautif est signalé", () => egal($("[name=nom]").getAttribute("aria-invalid"), "true"));
test("Un e-mail sans @ est refusé seul", async () => { await ecris("[name=nom]", " Awa "); await ecris("[name=email]", "awa.cg"); await envoie(); egal($$("[role=alert]").length, 1); ok(texte().includes("Cet e-mail n'est pas complet"), "le message manque"); });
test("Correct : les valeurs propres partent", async () => { await ecris("[name=email]", "awa@exemple.cg "); await envoie(); egal(recu, [{ nom: "Awa", email: "awa@exemple.cg" }]); });
test("Les champs se vident ensuite", () => egal($$("input").map((i) => i.value), ["", ""]));

# 66 | React Router
Une application React est une seule page. React Router fait correspondre l'adresse à un composant, sans recharger : le bouton Retour marche, un lien se partage.
```
<BrowserRouter>
  <Routes>
    <Route path="/" element={<Accueil />} />
    <Route path="/membres/:pseudo" element={<Profil />} />
    <Route path="*" element={<Introuvable />} />
  </Routes>
</BrowserRouter>
```
- `:pseudo` est une partie variable : `const { pseudo } = useParams();`
- `*` attrape tout le reste : prévois toujours cette page.
- `<Link to="/">` remplace `<a href>` : un `<a>` rechargerait toute l'application.
## Un cadre commun
Une route peut en contenir d'autres. `<Outlet />` marque l'endroit où la page enfant s'affiche.
```
<Route element={<Cadre />}>
  <Route index element={<Accueil />} />
  <Route path="reglages" element={<Reglages />} />
</Route>
```
## Naviguer après une action
`useNavigate` sert après un enregistrement ou une connexion : `navigate("/fil", { replace: true })`. Avec `replace`, Retour ne ramène pas au formulaire.
> Une recherche ou un filtre va dans l'adresse (`useSearchParams`) : on peut recharger et partager la page telle quelle.
@points
- Déclarer des routes, dont une route variable et une page introuvable
- Utiliser `Link` plutôt que `<a>` à l'intérieur de l'application
- Partager un cadre avec `Outlet`
- Réussir l'exercice du mini-site
@exercice react
Construis `App` : `/` affiche le titre « Accueil » avec un lien vers chaque membre, `/membres/:pseudo` affiche le nom du membre en titre et un lien **Retour**, tout le reste affiche « Page introuvable ». Un pseudo inconnu affiche aussi « Page introuvable ». Les titres sont des `<h1>`.
@depart
import { BrowserRouter, Routes, Route, Link, useParams } from "react-router-dom";

const MEMBRES = { awa: "Awa Mbemba", brice: "Brice Okemba" };

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<h1>Accueil</h1>} />
      </Routes>
    </BrowserRouter>
  );
}
@solution
import { BrowserRouter, Routes, Route, Link, useParams } from "react-router-dom";

const MEMBRES = { awa: "Awa Mbemba", brice: "Brice Okemba" };

function Accueil() {
  return (
    <>
      <h1>Accueil</h1>
      {Object.entries(MEMBRES).map(([pseudo, nom]) => (
        <p key={pseudo}><Link to={`/membres/${pseudo}`}>{nom}</Link></p>
      ))}
    </>
  );
}

function Profil() {
  const { pseudo } = useParams();
  if (!Object.hasOwn(MEMBRES, pseudo)) return <Introuvable />;
  return (
    <>
      <h1>{MEMBRES[pseudo]}</h1>
      <Link to="/">Retour</Link>
    </>
  );
}

const Introuvable = () => <h1>Page introuvable</h1>;

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Accueil />} />
        <Route path="/membres/:pseudo" element={<Profil />} />
        <Route path="*" element={<Introuvable />} />
      </Routes>
    </BrowserRouter>
  );
}
@tests
const titre = () => $("h1")?.textContent;
test("L’accueil liste les membres", async () => { await monte(<App />); egal(titre(), "Accueil"); egal($$("a").length, 2, "liens"); });
test("Un lien ouvre le profil", async () => { await clic(bouton("awa")); egal(titre(), "Awa Mbemba"); });
test("Retour ramène à l’accueil", async () => { await clic(bouton("retour")); egal(titre(), "Accueil"); });
test("Une adresse inconnue a sa page", async () => { await monte(<App />, "/nulle/part"); egal(titre(), "Page introuvable"); });
test("Un membre inconnu aussi", async () => { await monte(<App />, "/membres/personne"); egal(titre(), "Page introuvable"); });

# 67 | Context API
Passer le membre connecté de composant en composant, sur cinq niveaux, alourdit tout. Un **contexte** rend une valeur disponible à tous les descendants.
```
const ThemeContext = createContext(null);

function ThemeProvider({ children }) {
  const [theme, setTheme] = useState("clair");
  return <ThemeContext value={{ theme, setTheme }}>{children}</ThemeContext>;
}
```
## Un hook pour le lire
Cache le contexte derrière un hook. Si quelqu'un l'utilise hors du fournisseur, l'erreur dit quoi faire.
```
function useTheme() {
  const valeur = useContext(ThemeContext);
  if (!valeur) throw new Error("useTheme doit être utilisé dans <ThemeProvider>");
  return valeur;
}
```
## Quand s'en servir, quand s'abstenir
- Bon usage : membre connecté, langue, thème, panier. Des valeurs lues partout.
- Mauvais usage : un texte de recherche lu par deux composants voisins. Remonte simplement l'état dans leur parent.
- Quand la valeur change, **tous** les lecteurs se redessinent. Sépare les contextes qui n'ont rien à voir.
> Avant de créer un contexte, essaie de passer un composant en `children` : souvent, il n'y a plus rien à transmettre.
@points
- Créer un contexte, son fournisseur et son hook
- Expliquer quand un contexte est exagéré
- Faire échouer clairement un hook utilisé hors du fournisseur
- Réussir l'exercice du panier
@exercice react
Crée `PanierProvider` et le hook `usePanier()`, qui rend `{ articles, ajouter, total }`. `ajouter({ id, nom, prix })` augmente la `quantite` si l'article est déjà là. `total` est la somme prix × quantité. Hors du fournisseur, `usePanier` lève une erreur qui contient `PanierProvider`.
@depart
import { createContext, useContext, useState } from "react";

const PanierContext = createContext(null);

export function PanierProvider({ children }) {
  return children;
}

export function usePanier() {
  return { articles: [], ajouter() {}, total: 0 };
}
@solution
import { createContext, useContext, useState } from "react";

const PanierContext = createContext(null);

export function PanierProvider({ children }) {
  const [articles, setArticles] = useState([]);
  const ajouter = (article) =>
    setArticles((avant) =>
      avant.some((a) => a.id === article.id)
        ? avant.map((a) => (a.id === article.id ? { ...a, quantite: a.quantite + 1 } : a))
        : [...avant, { ...article, quantite: 1 }],
    );
  const total = articles.reduce((somme, a) => somme + a.prix * a.quantite, 0);
  return <PanierContext value={{ articles, ajouter, total }}>{children}</PanierContext>;
}

export function usePanier() {
  const panier = useContext(PanierContext);
  if (!panier) throw new Error("usePanier doit être utilisé dans <PanierProvider>");
  return panier;
}
@tests
let vu;
function Lecteur() { vu = usePanier(); return <p>{vu.total}</p>; }
function Rayon() { const { ajouter } = usePanier(); return <><button onClick={() => ajouter({ id: 1, nom: "Café", prix: 500 })}>Café</button><button onClick={() => ajouter({ id: 2, nom: "Pain", prix: 200 })}>Pain</button></>; }
test("Le panier commence vide", async () => { await monte(<PanierProvider><Rayon /><Lecteur /></PanierProvider>); egal(vu.articles.length, 0); egal(vu.total, 0); });
test("Un article ajouté se voit ailleurs", async () => { await clic(bouton("café")); await clic(bouton("pain")); egal(vu.articles.length, 2); });
test("Le même article augmente sa quantité", async () => { await clic(bouton("café")); egal(vu.articles.find((a) => a.id === 1).quantite, 2); egal(vu.articles.length, 2); });
test("Le total suit", () => egal($("p").textContent, "1200"));
test("Hors du fournisseur, l’erreur est claire", async () => {
  let dit = "";
  class Garde extends React.Component { state = {}; static getDerivedStateFromError(e) { return { e }; } render() { if (this.state.e) { dit = this.state.e.message; return null; } return this.props.children; } }
  await monte(<Garde><Lecteur /></Garde>); ok(dit.includes("PanierProvider"), "aucune erreur claire");
});

# 68 | Intégration d'API
Demander des données depuis un composant pose trois questions : que montrer pendant l'attente, que faire si ça échoue, et que se passe-t-il si la personne change d'avis avant la réponse ?
```
useEffect(() => {
  const arret = new AbortController();
  setEtat({ statut: "charge" });
  fetch(`/api/villes/${id}`, { signal: arret.signal })
    .then((r) => {
      if (!r.ok) throw new Error(`Erreur ${r.status}`);
      return r.json();
    })
    .then((donnees) => setEtat({ statut: "pret", donnees }))
    .catch((e) => {
      if (e.name !== "AbortError") setEtat({ statut: "erreur" });
    });
  return () => arret.abort();
}, [id]);
```
## Trois erreurs classiques
1. **Oublier `r.ok`.** `fetch` ne rejette que si le réseau tombe. Une réponse 404 ou 500 est, pour lui, une réussite.
2. **La course.** Tu ouvres la ville A, puis B. Si A répond en dernier, elle écrase B. `abort()` dans le nettoyage l'empêche.
3. **La boucle.** Mettre un objet recréé à chaque affichage dans les dépendances relance la demande sans fin.
> Dans un vrai projet, TanStack Query ou SWR gèrent cache, reprises et courses. Comprendre cette version à la main te dira ce qu'elles font pour toi.
@points
- Vérifier `r.ok` avant de lire la réponse
- Annuler la demande dans le nettoyage de l'effet
- Montrer attente, erreur et résultat
- Réussir l'exercice de la fiche ville
@exercice react
Écris `Ville({ id })` qui lit `/api/villes/ID` et affiche `nom` dans un `<h1>`. Pendant l'attente : « Un instant ». En cas d'échec : un `role="alert"`. Si `id` change avant la réponse, seule la dernière ville s'affiche.
@avant
serveur({
  "GET /api/villes/bzv": async () => { await new Promise((r) => setTimeout(r, 120)); return { nom: "Brazzaville" }; },
  "GET /api/villes/pnr": { nom: "Pointe-Noire" },
});
@depart
import { useEffect, useState } from "react";

export default function Ville({ id }) {
  const [ville, setVille] = useState(null);

  useEffect(() => {
    fetch(`/api/villes/${id}`)
      .then((r) => r.json())
      .then(setVille);
  }, [id]);

  return <h1>{ville?.nom}</h1>;
}
@solution
import { useEffect, useState } from "react";

export default function Ville({ id }) {
  const [etat, setEtat] = useState({ statut: "charge" });

  useEffect(() => {
    const arret = new AbortController();
    let actif = true;
    setEtat({ statut: "charge" });
    fetch(`/api/villes/${id}`, { signal: arret.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`Erreur ${r.status}`);
        return r.json();
      })
      .then((ville) => actif && setEtat({ statut: "pret", ville }))
      .catch(() => actif && setEtat({ statut: "erreur" }));
    return () => {
      actif = false;
      arret.abort();
    };
  }, [id]);

  if (etat.statut === "charge") return <p>Un instant…</p>;
  if (etat.statut === "erreur") return <p role="alert">Cette ville ne s'affiche pas.</p>;
  return <h1>{etat.ville.nom}</h1>;
}
@tests
let changer;
function Banc({ depart }) { const [id, setId] = React.useState(depart); changer = setId; return <Ville id={id} />; }
test("L’attente se voit, puis la ville", async () => { await monte(<Banc depart="bzv" />); ok(texte().includes("Un instant"), "« Un instant » manque"); await attends(() => $("h1")?.textContent === "Brazzaville"); });
test("Une ville inconnue montre une alerte", async () => { changer("rien"); await attends(() => $("[role=alert]"), "aucune alerte pour une réponse 404"); });
test("La dernière ville demandée gagne", async () => { changer("bzv"); await pause(30); changer("pnr"); await pause(300); egal($("h1")?.textContent, "Pointe-Noire"); });

# 69 | Gestion d'erreurs React
Si un composant plante pendant l'affichage, React retire **toute** l'application : écran blanc. Une **barrière d'erreur** limite les dégâts à une partie de la page.
```
class Barriere extends Component {
  state = { erreur: null };
  static getDerivedStateFromError(erreur) {
    return { erreur };
  }
  componentDidCatch(erreur, infos) {
    envoyerAuJournal(erreur, infos.componentStack);
  }
  render() {
    return this.state.erreur ? this.props.secours : this.props.children;
  }
}
```
C'est le seul cas où une classe reste nécessaire. On la pose autour des parties indépendantes : le fil, la colonne de droite, un graphique.
## Ce qu'elle n'attrape pas
- les erreurs dans un `onClick` : utilise `try/catch` ;
- les promesses rejetées (`fetch`) : garde l'erreur dans l'état ;
- le rendu côté serveur.
## Permettre de réessayer
Une barrière qui ne se rouvre jamais oblige à recharger. Donne un bouton qui remet `erreur` à `null`, une fois la cause disparue.
> Un bon message dit ce qui s'est passé et quoi faire. « Une erreur est survenue » ne dit ni l'un ni l'autre.
@points
- Placer une barrière autour d'une partie de page
- Citer trois erreurs qu'une barrière n'attrape pas
- Proposer de réessayer
- Réussir l'exercice de la barrière
@exercice react
Écris la classe `Barriere`. Si un enfant plante, elle affiche `role="alert"` avec le texte « Cette partie ne s'affiche pas » et un bouton **Réessayer**, qui retente l'affichage. Elle appelle `onErreur(erreur)` une fois. Le reste de la page reste visible.
@depart
import { Component } from "react";

export default class Barriere extends Component {
  render() {
    return this.props.children;
  }
}
@solution
import { Component } from "react";

export default class Barriere extends Component {
  state = { erreur: null };

  static getDerivedStateFromError(erreur) {
    return { erreur };
  }

  componentDidCatch(erreur) {
    this.props.onErreur?.(erreur);
  }

  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <div role="alert">
        <p>Cette partie ne s'affiche pas.</p>
        <button onClick={() => this.setState({ erreur: null })}>Réessayer</button>
      </div>
    );
  }
}
@tests
let casse = true; const notees = [];
function Fragile() { if (casse) throw new Error("données abîmées"); return <p id="ok">Tout va bien</p>; }
test("Le reste de la page tient", async () => { await monte(<><h1>DevNet</h1><Barriere onErreur={(e) => notees.push(e.message)}><Fragile /></Barriere></>); egal($("h1")?.textContent, "DevNet"); ok($("[role=alert]"), "aucun message"); });
test("L’erreur est transmise une fois", () => egal(notees, ["données abîmées"]));
test("Réessayer rouvre la partie réparée", async () => { casse = false; await clic(bouton("réessayer")); ok($("#ok"), "la partie n’est pas revenue"); ok(!$("[role=alert]"), "l’alerte est restée"); });

# 70 | Performances de base
React est rapide. Mesure d'abord : l'onglet **Profiler** des React DevTools montre quels composants se redessinent, et combien de temps ils prennent. Optimiser sans mesurer ajoute du code pour rien.
## Pourquoi un composant se redessine
Parce que son état change, ou parce que son **parent** se redessine. Première solution, sans outil : descendre l'état. Un champ de recherche qui garde son texte dans son propre composant ne redessine pas la page.
## Les trois outils
```
const Ligne = memo(function Ligne({ tache, onCocher }) { … });

const triees = useMemo(() => trier(taches), [taches]);

const cocher = useCallback((id) => {
  setTaches((l) => l.map((t) => (t.id === id ? { ...t, faite: !t.faite } : t)));
}, []);
```
- `memo` saute l'affichage si les props sont **identiques**.
- `useMemo` garde un résultat coûteux.
- `useCallback` garde la même fonction, sinon `memo` voit une prop neuve à chaque fois et ne sert à rien.
## Charger moins
`lazy(() => import("./Editeur"))` ne télécharge une page lourde que lorsqu'on l'ouvre. Sur une connexion mobile, c'est souvent le plus gros gain.
> Le compilateur React pose ces mémoires à ta place dans les projets qui l'activent. Les comprendre reste utile pour lire un profil.
@points
- Mesurer avec le Profiler avant de corriger
- Expliquer pourquoi `memo` a besoin de `useCallback`
- Descendre un état pour éviter des affichages
- Réussir l'exercice de la liste rapide
@exercice react
Cocher une tâche redessine aujourd'hui les 50 lignes. Corrige `Liste` et `Ligne` pour que **seule la ligne cochée** se redessine. Garde l'appel `compte(tache.id)` dans `Ligne` : il sert à mesurer.
@avant
window.__vus = [];
window.compte = (id) => { window.__vus.push(id); };
@depart
import { useState } from "react";

function Ligne({ tache, onCocher }) {
  compte(tache.id);
  return (
    <li>
      <label>
        <input type="checkbox" checked={tache.faite} onChange={() => onCocher(tache.id)} /> {tache.nom}
      </label>
    </li>
  );
}

export default function Liste({ depart }) {
  const [taches, setTaches] = useState(depart);
  const cocher = (id) => setTaches(taches.map((t) => ({ ...t, faite: t.id === id ? !t.faite : t.faite })));
  return <ul>{taches.map((t) => <Ligne key={t.id} tache={t} onCocher={cocher} />)}</ul>;
}
@solution
import { memo, useCallback, useState } from "react";

const Ligne = memo(function Ligne({ tache, onCocher }) {
  compte(tache.id);
  return (
    <li>
      <label>
        <input type="checkbox" checked={tache.faite} onChange={() => onCocher(tache.id)} /> {tache.nom}
      </label>
    </li>
  );
});

export default function Liste({ depart }) {
  const [taches, setTaches] = useState(depart);
  const cocher = useCallback((id) => {
    setTaches((avant) => avant.map((t) => (t.id === id ? { ...t, faite: !t.faite } : t)));
  }, []);
  return <ul>{taches.map((t) => <Ligne key={t.id} tache={t} onCocher={cocher} />)}</ul>;
}
@tests
const cinquante = Array.from({ length: 50 }, (_, i) => ({ id: i, nom: `Tâche ${i}`, faite: false }));
test("Les 50 lignes s’affichent", async () => { await monte(<Liste depart={cinquante} />); egal($$("li").length, 50); });
test("Cocher marche", async () => { __vus.length = 0; await clic($$("input")[7]); ok($$("input")[7].checked, "la case n’est pas cochée"); });
test("Une seule ligne se redessine", () => egal(__vus, [7], "lignes redessinées"));
test("Et encore une seule au clic suivant", async () => { __vus.length = 0; await clic($$("input")[9]); egal(__vus, [9], "lignes redessinées"); ok($$("input")[7].checked, "la première case s’est décochée"); });

# 71 | Projet météo : préparer les données
Le projet de la semaine : une application météo. On commence par ce qui ne se voit pas, car une interface devient simple quand ses données sont propres.
## L'API
Open-Meteo est gratuite et sans clé. La réponse ressemble à ceci :
```
GET https://api.open-meteo.com/v1/forecast?latitude=-4.27&longitude=15.28&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min

{
  "current": { "temperature_2m": 27.4, "weather_code": 3 },
  "daily": { "time": ["2026-12-27", …], "temperature_2m_max": [31.2, …], "temperature_2m_min": [22.8, …] }
}
```
## Traduire à la frontière
Les tableaux parallèles (`time[0]`, `max[0]`, `min[0]`) sont pénibles à afficher. Écris **une** fonction qui transforme la réponse en objets à toi. Si l'API change un jour, un seul endroit bouge.
```
const jours = daily.time.map((date, i) => ({ date, max: daily.temperature_2m_max[i] }));
```
## Les codes du temps
`weather_code` suit la norme de l'Organisation météorologique mondiale : 0 ciel clair, 1 à 3 nuages, 45 et 48 brouillard, 51 à 67 pluie, 80 à 82 averses, 95 et plus orage.
> Une fonction pure se teste sans écran ni réseau. C'est pour cela qu'on la sépare du composant.
@points
- Lire la documentation d'Open-Meteo et ouvrir une réponse dans le navigateur
- Transformer la réponse en objets propres
- Traduire les codes du temps en mots
- Réussir l'exercice de transformation
@exercice js
Écris `ciel(code)` qui rend « Ciel clair », « Nuageux », « Brouillard », « Pluie », « Averses », « Orage » ou « Variable » pour le reste. Puis `lireMeteo(reponse)` qui rend `{ temperature, ciel, jours: [{ date, min, max }] }`, avec des températures **arrondies**.
@depart
function ciel(code) {
  return "";
}

function lireMeteo(reponse) {
  return reponse;
}
@solution
function ciel(code) {
  if (code === 0) return "Ciel clair";
  if (code <= 3) return "Nuageux";
  if (code === 45 || code === 48) return "Brouillard";
  if (code >= 51 && code <= 67) return "Pluie";
  if (code >= 80 && code <= 82) return "Averses";
  if (code >= 95) return "Orage";
  return "Variable";
}

function lireMeteo({ current, daily }) {
  return {
    temperature: Math.round(current.temperature_2m),
    ciel: ciel(current.weather_code),
    jours: daily.time.map((date, i) => ({
      date,
      min: Math.round(daily.temperature_2m_min[i]),
      max: Math.round(daily.temperature_2m_max[i]),
    })),
  };
}
@tests
const reponse = { current: { temperature_2m: 27.4, weather_code: 95 }, daily: { time: ["2026-12-27", "2026-12-28"], temperature_2m_max: [31.2, 29.5], temperature_2m_min: [22.8, 21.1] } };
test("Chaque code a son mot", () => egal([0, 2, 45, 61, 81, 96, 71].map(ciel), ["Ciel clair", "Nuageux", "Brouillard", "Pluie", "Averses", "Orage", "Variable"]));
test("La température est arrondie", () => egal(lireMeteo(reponse).temperature, 27));
test("Le ciel est en mots", () => egal(lireMeteo(reponse).ciel, "Orage"));
test("Les jours sont des objets", () => egal(lireMeteo(reponse).jours, [{ date: "2026-12-27", min: 23, max: 31 }, { date: "2026-12-28", min: 21, max: 30 }]));

# 72 | Projet météo : chercher une ville
On ne demande pas à quelqu'un sa latitude. L'API de géocodage d'Open-Meteo transforme un nom en coordonnées.
```
GET https://geocoding-api.open-meteo.com/v1/search?name=pointe&count=5&language=fr

{ "results": [{ "id": 2255414, "name": "Pointe-Noire", "country": "Congo", "latitude": -4.77, "longitude": 11.86 }] }
```
Sans résultat, la clé `results` **n'existe pas** : pense à `reponse.results ?? []`.
## Ne pas demander à chaque lettre
Taper « Pointe » lancerait six demandes. On attend une petite pause dans la frappe : c'est le *debounce*.
```
useEffect(() => {
  if (texte.trim().length < 2) return;
  const attente = setTimeout(() => chercher(texte), 300);
  return () => clearTimeout(attente);   // une nouvelle lettre annule l'attente
}, [texte]);
```
Le nettoyage de l'effet fait tout le travail : chaque lettre annule l'attente précédente.
> Encode toujours ce que la personne tape : `encodeURIComponent("São Tomé")`. Sinon un `&` casse l'adresse.
@points
- Attendre une pause dans la frappe avant de demander
- Encoder le texte dans l'adresse
- Gérer l'absence de résultat
- Réussir l'exercice de recherche
@exercice react
Écris `Recherche({ onChoisir })` : un champ, puis un bouton par ville trouvée (« Pointe-Noire, Congo »). Ne demande `/api/villes?nom=…` qu'après 150 ms sans frappe et à partir de 2 lettres. Aucun résultat affiche « Aucune ville trouvée ». Un clic appelle `onChoisir(ville)`.
@avant
window.__appels = serveur({
  "GET /api/villes?nom=pointe": { results: [{ id: 1, name: "Pointe-Noire", country: "Congo" }] },
  "GET /api/villes?nom=a%26b": {},
});
@depart
import { useEffect, useState } from "react";

export default function Recherche({ onChoisir }) {
  const [texte, setTexte] = useState("");
  const [villes, setVilles] = useState(null);

  useEffect(() => {
    fetch(`/api/villes?nom=${texte}`).then((r) => r.json()).then((r) => setVilles(r.results));
  }, [texte]);

  return <input aria-label="Ville" value={texte} onChange={(e) => setTexte(e.target.value)} />;
}
@solution
import { useEffect, useState } from "react";

export default function Recherche({ onChoisir }) {
  const [texte, setTexte] = useState("");
  const [villes, setVilles] = useState(null);

  useEffect(() => {
    const nom = texte.trim();
    if (nom.length < 2) return;
    let actif = true;
    const attente = setTimeout(async () => {
      const r = await fetch(`/api/villes?nom=${encodeURIComponent(nom)}`);
      const { results = [] } = await r.json();
      if (actif) setVilles(results);
    }, 150);
    return () => {
      actif = false;
      clearTimeout(attente);
    };
  }, [texte]);

  return (
    <div>
      <input aria-label="Ville" value={texte} onChange={(e) => setTexte(e.target.value)} />
      {villes?.length === 0 && <p>Aucune ville trouvée</p>}
      {villes?.map((v) => (
        <button key={v.id} onClick={() => onChoisir(v)}>{v.name}, {v.country}</button>
      ))}
    </div>
  );
}
@tests
let choix = null;
test("Une lettre ne demande rien", async () => { await monte(<Recherche onChoisir={(v) => { choix = v; }} />); await ecris("input", "p"); await pause(250); egal(__appels.length, 0, "demandes"); });
test("Taper vite ne fait qu’une demande", async () => { for (const t of ["po", "poi", "poin", "pointe"]) await ecris("input", t); await attends(() => $("button"), "aucune ville affichée"); egal(__appels.length, 1, "demandes"); });
test("La ville et son pays s’affichent", () => egal($("button").textContent, "Pointe-Noire, Congo"));
test("Choisir transmet la ville", async () => { await clic("button"); egal(choix?.id, 1); });
test("Le texte est encodé, et l’absence se dit", async () => { await ecris("input", "a&b"); await attends(() => texte().includes("Aucune ville trouvée")); });

# 73 | Projet météo : l'écran principal
Tout est prêt : une ville choisie, une fonction qui traduit la réponse. On assemble. Le composant `Meteo` connaît quatre situations : aucune ville, attente, erreur, prévisions.
## Un hook par responsabilité
Range la demande dans `useMeteo(ville)`. Le composant ne garde que l'affichage, et tu peux réutiliser le hook ailleurs.
```
function useMeteo(ville) {
  const [etat, setEtat] = useState({ statut: "vide" });
  useEffect(() => { … }, [ville]);
  return etat;
}
```
## Des dates lisibles
`Intl.DateTimeFormat` parle français sans bibliothèque. Ajoute l'heure de midi : `new Date("2026-12-27")` est minuit UTC et peut tomber la veille selon le fuseau.
```
const jour = new Intl.DateTimeFormat("fr", { weekday: "long" });
jour.format(new Date("2026-12-27T12:00")); // « dimanche »
```
## Un écran qui se comprend sans les couleurs
- la température actuelle est le plus gros élément de la page ;
- les jours sont une liste `<ol>` : l'ordre compte ;
- `31°` se lit mal seul : ajoute un texte pour les lecteurs d'écran.
> Dessine d'abord les états vides et d'erreur. Ce sont ceux qu'on oublie, et ceux que voit une personne sur un mauvais réseau.
@points
- Séparer la demande (hook) de l'affichage (composant)
- Afficher un jour en français avec `Intl`
- Prévoir les quatre situations de l'écran
- Réussir l'exercice de l'écran météo
@exercice react
Écris `Previsions({ jours })` : une `<ol>` avec un `<li>` par jour, sous la forme « dimanche : 23° / 31° » (min / max). Le premier jour s'appelle « aujourd'hui ». La journée la plus chaude contient en plus un `<strong>` « la plus chaude ». Sans jours, affiche « Pas de prévisions ».
@depart
export default function Previsions({ jours }) {
  return (
    <ul>
      {jours.map((j) => <li key={j.date}>{j.date}</li>)}
    </ul>
  );
}
@solution
const nomDuJour = new Intl.DateTimeFormat("fr", { weekday: "long" });

export default function Previsions({ jours }) {
  if (jours.length === 0) return <p>Pas de prévisions</p>;
  const record = Math.max(...jours.map((j) => j.max));
  return (
    <ol>
      {jours.map((j, i) => (
        <li key={j.date}>
          {i === 0 ? "aujourd'hui" : nomDuJour.format(new Date(`${j.date}T12:00`))} : {j.min}° / {j.max}°
          {j.max === record && <strong> la plus chaude</strong>}
        </li>
      ))}
    </ol>
  );
}
@tests
const semaine = [{ date: "2026-12-27", min: 23, max: 31 }, { date: "2026-12-28", min: 22, max: 33 }, { date: "2026-12-29", min: 21, max: 29 }];
test("Une liste ordonnée de trois jours", async () => { await monte(<Previsions jours={semaine} />); egal($$("ol > li").length, 3); });
test("Le premier jour est « aujourd’hui »", () => ok($$("li")[0].textContent.startsWith("aujourd'hui : 23° / 31°"), $$("li")[0].textContent));
test("Les autres ont leur nom", () => { ok($$("li")[1].textContent.startsWith("lundi"), $$("li")[1].textContent); ok($$("li")[2].textContent.startsWith("mardi"), $$("li")[2].textContent); });
test("La plus chaude est signalée, une seule fois", () => { egal($$("strong").length, 1); ok($$("li")[1].querySelector("strong"), "ce n’est pas le bon jour"); });
test("Sans données, une phrase", async () => { await monte(<Previsions jours={[]} />); ok(texte().includes("Pas de prévisions"), "la phrase manque"); });

# 74 | Projet météo : se souvenir des villes
Une bonne application se souvient. On garde les villes favorites dans `localStorage` avec un hook réutilisable.
```
function useStocke(cle, depart) {
  const [valeur, setValeur] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(cle)) ?? depart;
    } catch {
      return depart;
    }
  });
  useEffect(() => {
    localStorage.setItem(cle, JSON.stringify(valeur));
  }, [cle, valeur]);
  return [valeur, setValeur];
}
```
## Trois détails qui comptent
- `useState(() => …)` : avec une fonction, la lecture se fait une seule fois, pas à chaque affichage.
- `try/catch` : une valeur abîmée ne doit jamais empêcher l'application de s'ouvrir. En navigation privée, `localStorage` peut aussi refuser.
- `localStorage` ne garde que du texte : `JSON.stringify` à l'écriture, `JSON.parse` à la lecture.
> N'y range jamais un mot de passe ni un jeton de connexion : tout script de la page peut les lire.
@points
- Lire `localStorage` une seule fois au départ
- Survivre à une valeur abîmée
- Dire ce qu'on n'y range jamais
- Réussir l'exercice du hook
@exercice react
Écris le hook `useStocke(cle, depart)` et le composant `Favoris`, qui garde des villes sous la clé `"favoris"` : un champ, un bouton **Ajouter**, un `<li>` par ville. Une ville n'est ajoutée qu'une fois. La liste revient après un rechargement, et une valeur abîmée ne casse rien.
@depart
import { useEffect, useState } from "react";

export function useStocke(cle, depart) {
  return useState(depart);
}

export default function Favoris() {
  const [villes, setVilles] = useStocke("favoris", []);
  const [nom, setNom] = useState("");
  return (
    <div>
      <input aria-label="Ville" value={nom} onChange={(e) => setNom(e.target.value)} />
      <button onClick={() => setVilles([...villes, nom])}>Ajouter</button>
      <ul>{villes.map((v) => <li key={v}>{v}</li>)}</ul>
    </div>
  );
}
@solution
import { useEffect, useState } from "react";

export function useStocke(cle, depart) {
  const [valeur, setValeur] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(cle)) ?? depart;
    } catch {
      return depart;
    }
  });
  useEffect(() => {
    localStorage.setItem(cle, JSON.stringify(valeur));
  }, [cle, valeur]);
  return [valeur, setValeur];
}

export default function Favoris() {
  const [villes, setVilles] = useStocke("favoris", []);
  const [nom, setNom] = useState("");
  return (
    <div>
      <input aria-label="Ville" value={nom} onChange={(e) => setNom(e.target.value)} />
      <button onClick={() => setVilles([...new Set([...villes, nom.trim()])])}>Ajouter</button>
      <ul>{villes.map((v) => <li key={v}>{v}</li>)}</ul>
    </div>
  );
}
@tests
const villes = () => $$("li").map((l) => l.textContent);
test("Ajouter deux villes", async () => { await monte(<Favoris />); for (const v of ["Dolisie", "Oyo"]) { await ecris("input", v); await clic(bouton("ajouter")); } egal(villes(), ["Dolisie", "Oyo"]); });
test("Pas de doublon", async () => { await clic(bouton("ajouter")); egal(villes(), ["Dolisie", "Oyo"]); });
test("Elles reviennent après un rechargement", async () => { await demonte(); await monte(<Favoris />); egal(villes(), ["Dolisie", "Oyo"]); });
test("Une valeur abîmée n’empêche pas l’ouverture", async () => { await demonte(); localStorage.setItem("favoris", "{abîmé"); await monte(<Favoris />); egal(villes(), []); });

# 75 | Projet météo : finir et mettre en ligne
Il reste à polir. Un projet fini vaut mieux que trois projets commencés : c'est lui que verra un recruteur.
## La liste de contrôle
1. **Clavier** : Tab atteint tout, le focus se voit, Entrée choisit une ville.
2. **Mobile** : rien ne déborde à 360 px de large.
3. **Réseau lent** : dans l'onglet Réseau, choisis « 3G ». L'attente est-elle claire ?
4. **Hors ligne** : le message propose-t-il de réessayer ?
5. **Console** : aucune erreur, aucun avertissement de `key`.
## Construire et publier
```
npm run build      # crée le dossier dist/
npm run preview    # l'essayer comme en ligne
git add . && git commit -m "Météo : version 1"
git push
```
Relie ensuite le dépôt à Vercel, Netlify ou Cloudflare Pages : chaque `push` publiera la nouvelle version.
## Le README
Une phrase sur ce que fait l'application, une capture, le lien en ligne, comment la lancer, et ce que tu as appris. Cinq minutes d'écriture, beaucoup de crédit.
> Les coordonnées d'une personne sont une donnée personnelle. Demande la position seulement au clic sur « Ma position », jamais à l'ouverture.
@points
- Parcourir l'application au clavier seulement
- Construire la version finale sans avertissement
- Écrire un README avec le lien et une capture
- Réussir l'exercice de publication dans le terminal
@exercice terminal
Le projet météo est dans le dossier. Prépare sa publication : crée un `.gitignore` qui écarte `node_modules` et `dist`, écris un `README.md` qui commence par `# Météo`, initialise Git, fais un commit, relie `origin` à `https://github.com/moi/meteo.git` et pousse `main`.
@avant
{"package.json":"{\"name\":\"meteo\"}","src/App.jsx":"export default function App() { return null; }","node_modules/react/index.js":"// lourd","dist/index.html":"<!doctype html>"}
@solution
echo "node_modules" > .gitignore
echo "dist" >> .gitignore
echo "# Météo" > README.md
git init
git add .
git commit -m "Météo : version 1"
git remote add origin https://github.com/moi/meteo.git
git push -u origin main
@tests
Le fichier .gitignore écarte node_modules et dist :: contient .gitignore node_modules[\s\S]*dist|dist[\s\S]*node_modules
Le README commence par # Météo :: contient README.md ^# Météo
Un commit existe sur main :: commits main 1
Le code est suivi :: suivi src/App.jsx
node_modules n’est pas suivi :: passuivi node_modules/react/index.js
dist n’est pas suivi :: passuivi dist/index.html
Le dépôt distant est relié :: distant origin
main est poussée :: pousse origin/main

# 76 | Projet connexion : dessiner le parcours
Cette semaine : l'interface complète d'un compte. Avant les écrans, dessine le **parcours**. Une personne arrive, se connecte, se trompe, a oublié son mot de passe, se déconnecte. Chaque flèche est un cas à prévoir.
## Une machine à états
Un `useReducer` range toutes les transitions au même endroit. Une action décrit ce qui s'est passé, le réducteur décide du nouvel état.
```
function session(etat, action) {
  switch (action.type) {
    case "envoi":   return { statut: "attente" };
    case "reussi":  return { statut: "connecte", membre: action.membre };
    case "refuse":  return { statut: "erreur", message: action.message };
    case "sortie":  return { statut: "anonyme" };
    default: throw new Error(`Action inconnue : ${action.type}`);
  }
}
```
Impossible d'être « en attente » et « connecté » à la fois : ces états mélangés n'existent pas.
## Un réducteur est pur
Même état, même action, même résultat. Il ne demande rien au réseau, ne lit pas l'heure, ne modifie pas l'état reçu. C'est ce qui le rend facile à tester.
> Commence `useReducer` quand trois `useState` changent toujours ensemble.
@points
- Dessiner le parcours sur papier, erreurs comprises
- Écrire un réducteur pur
- Dire ce que `useReducer` apporte par rapport à plusieurs `useState`
- Réussir l'exercice du réducteur
@exercice js
Écris le réducteur `session(etat, action)` avec les actions `envoi`, `reussi` (avec `membre`), `refuse` (avec `message`) et `sortie`. Après **3 refus de suite**, le statut devient `"bloque"` ; un succès remet `essais` à 0. Un `envoi` est ignoré quand le compte est bloqué. Une action inconnue lève une erreur. L'état reçu ne change jamais.
@depart
const DEPART = { statut: "anonyme", membre: null, message: "", essais: 0 };

function session(etat, action) {
  return etat;
}
@solution
const DEPART = { statut: "anonyme", membre: null, message: "", essais: 0 };

function session(etat, action) {
  switch (action.type) {
    case "envoi":
      return etat.statut === "bloque" ? etat : { ...etat, statut: "attente", message: "" };
    case "reussi":
      return { ...DEPART, statut: "connecte", membre: action.membre };
    case "refuse": {
      const essais = etat.essais + 1;
      return { ...etat, essais, statut: essais >= 3 ? "bloque" : "erreur", message: action.message };
    }
    case "sortie":
      return DEPART;
    default:
      throw new Error(`Action inconnue : ${action.type}`);
  }
}
@tests
const joue = (...actions) => actions.reduce((e, a) => session(e, a), Object.freeze({ ...DEPART }));
const non = { type: "refuse", message: "Mot de passe incorrect" };
test("L’envoi met en attente", () => egal(joue({ type: "envoi" }).statut, "attente"));
test("La réussite garde le membre", () => { const e = joue({ type: "envoi" }, { type: "reussi", membre: { nom: "Awa" } }); egal([e.statut, e.membre], ["connecte", { nom: "Awa" }]); });
test("Un refus garde le message", () => { const e = joue(non); egal([e.statut, e.message, e.essais], ["erreur", "Mot de passe incorrect", 1]); });
test("Trois refus bloquent, et l’envoi est ignoré", () => { egal(joue(non, non, non).statut, "bloque"); egal(joue(non, non, non, { type: "envoi" }).statut, "bloque"); });
test("Une réussite efface les essais", () => egal(joue(non, non, { type: "reussi", membre: {} }).essais, 0));
test("Une action inconnue lève une erreur", () => leve(() => session(DEPART, { type: "???" })));

# 77 | Projet connexion : le formulaire
Un formulaire de connexion paraît simple. Voici ce qui sépare un bon d'un mauvais.
```
<label htmlFor="email">E-mail</label>
<input id="email" name="email" type="email" autoComplete="username" />

<label htmlFor="mdp">Mot de passe</label>
<input id="mdp" name="mdp" type={visible ? "text" : "password"} autoComplete="current-password" />
```
- Les `autoComplete` laissent le gestionnaire de mots de passe remplir. Bloquer le collage pousse aux mots de passe faibles.
- Le bouton **Afficher** évite des essais ratés sur téléphone. Il a `type="button"`, sinon il envoie le formulaire.
- Pendant l'envoi, désactive le bouton : un double clic ferait deux demandes.
## Le message ne doit rien révéler
« Ce compte n'existe pas » permet de tester une liste d'adresses. Réponds toujours la même chose : « E-mail ou mot de passe incorrect ».
## Garder ce qui est tapé
Après une erreur, l'e-mail reste. Rien n'est plus agaçant que de tout retaper.
> Place le focus sur le message ou le champ fautif : une personne qui n'a pas l'écran sous les yeux saura quoi corriger.
@points
- Poser les bons `autoComplete`
- Empêcher le double envoi
- Expliquer pourquoi le message d'erreur reste vague
- Réussir l'exercice du formulaire
@exercice react
Écris `Connexion({ onEnvoyer })`, avec les champs `email` et `mdp`, un bouton **Afficher** / **Masquer** qui n'envoie pas le formulaire, et un bouton **Se connecter**. `onEnvoyer({ email, mdp })` rend une promesse : pendant l'attente, le bouton est désactivé. Si elle échoue, un `role="alert"` affiche « E-mail ou mot de passe incorrect », le mot de passe se vide et l'e-mail reste.
@depart
import { useState } from "react";

export default function Connexion({ onEnvoyer }) {
  return (
    <form>
      <input name="email" type="email" />
      <input name="mdp" type="password" />
      <button>Afficher</button>
      <button>Se connecter</button>
    </form>
  );
}
@solution
import { useState } from "react";

export default function Connexion({ onEnvoyer }) {
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [visible, setVisible] = useState(false);
  const [attente, setAttente] = useState(false);
  const [refus, setRefus] = useState(false);

  async function envoyer(e) {
    e.preventDefault();
    if (attente) return;
    setAttente(true);
    setRefus(false);
    try {
      await onEnvoyer({ email, mdp });
    } catch {
      setRefus(true);
      setMdp("");
    } finally {
      setAttente(false);
    }
  }

  return (
    <form onSubmit={envoyer} noValidate>
      <label>E-mail <input name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Mot de passe <input name="mdp" type={visible ? "text" : "password"} autoComplete="current-password" value={mdp} onChange={(e) => setMdp(e.target.value)} /></label>
      <button type="button" onClick={() => setVisible(!visible)}>{visible ? "Masquer" : "Afficher"}</button>
      {refus && <p role="alert">E-mail ou mot de passe incorrect</p>}
      <button disabled={attente}>Se connecter</button>
    </form>
  );
}
@tests
let envois = 0;
const refuser = () => { envois += 1; return new Promise((_, non) => setTimeout(() => non(new Error("401")), 100)); };
test("Afficher montre le mot de passe sans envoyer", async () => { await monte(<Connexion onEnvoyer={refuser} />); await ecris("[name=email]", "awa@exemple.cg"); await ecris("[name=mdp]", "secret"); await clic(bouton("afficher")); egal($("[name=mdp]").type, "text"); egal(envois, 0, "envois"); await clic(bouton("masquer")); egal($("[name=mdp]").type, "password"); });
test("Pendant l’attente, le bouton est désactivé", async () => { await clic(bouton("se connecter")); ok(bouton("se connecter").disabled, "le bouton reste actif"); await envoie(); egal(envois, 1, "envois"); });
test("Un refus est annoncé sans détail", async () => { await attends(() => $("[role=alert]"), "aucune alerte"); egal($("[role=alert]").textContent, "E-mail ou mot de passe incorrect"); });
test("L’e-mail reste, le mot de passe se vide", () => egal([$("[name=email]").value, $("[name=mdp]").value], ["awa@exemple.cg", ""]));
test("Les gestionnaires de mots de passe sont aidés", () => egal($("[name=mdp]").autocomplete, "current-password"));

# 78 | Projet connexion : un mot de passe solide
À l'inscription, aide la personne à choisir. Les règles « une majuscule, un chiffre, un symbole » donnent `Motdepasse1!`. Ce qui compte vraiment, c'est la **longueur** et le fait de ne pas être déjà connu.
| Mot de passe | Pourquoi |
|---|---|
| `Azerty1!` | court, et dans toutes les listes volées |
| `motdepasse2026` | long, mais prévisible |
| `mangue bleue sur le toit` | long, facile à retenir, très solide |
## Dire quoi faire, pas ce qui est interdit
Montre les règles **avant** la saisie, et coche-les pendant la frappe. Un message par règle, écrit simplement.
```
const regles = [
  ["Au moins 12 caractères", (m) => m.length >= 12],
  ["Différent de ton e-mail", (m, email) => !m.toLowerCase().includes(email.split("@")[0].toLowerCase())],
];
```
Une liste de règles en données : en ajouter une ne change pas le composant.
> Le service « Have I Been Pwned » dit si un mot de passe a fuité, sans jamais le recevoir : on n'envoie que les 5 premiers signes de son empreinte.
@points
- Expliquer pourquoi la longueur compte plus que les symboles
- Afficher les règles avant la saisie
- Décrire des règles comme des données
- Réussir l'exercice du vérificateur
@exercice js
Écris `verifier(mdp, email)` qui rend la liste des problèmes, dans cet ordre : « Au moins 12 caractères », « Trop courant » (si, en minuscules, il contient `motdepasse`, `azerty`, `password` ou `123456`), « Trop proche de ton e-mail » (s'il contient la partie avant `@`, à partir de 3 lettres), « Toujours le même caractère » (un seul signe répété). Un tableau vide veut dire que tout va bien.
@depart
function verifier(mdp, email) {
  const problemes = [];
  if (!/[A-Z]/.test(mdp)) problemes.push("Une majuscule");
  return problemes;
}
@solution
const COURANTS = ["motdepasse", "azerty", "password", "123456"];

function verifier(mdp, email) {
  const bas = mdp.toLowerCase();
  const debut = email.split("@")[0].toLowerCase();
  const regles = [
    ["Au moins 12 caractères", mdp.length >= 12],
    ["Trop courant", !COURANTS.some((un) => bas.includes(un))],
    ["Trop proche de ton e-mail", debut.length < 3 || !bas.includes(debut)],
    ["Toujours le même caractère", new Set(mdp).size !== 1],
  ];
  return regles.filter(([, bon]) => !bon).map(([texte]) => texte);
}
@tests
test("Une longue phrase passe", () => egal(verifier("mangue bleue sur le toit", "awa@exemple.cg"), []));
test("Trop court", () => egal(verifier("x7!kQ", "awa@exemple.cg"), ["Au moins 12 caractères"]));
test("Long mais courant", () => egal(verifier("MotDePasse2026!", "awa@exemple.cg"), ["Trop courant"]));
test("Contient l’e-mail", () => egal(verifier("Merveille-du-congo", "merveille@exemple.cg"), ["Trop proche de ton e-mail"]));
test("Un seul signe répété", () => egal(verifier("aaaaaaaaaaaaaa", "bob@exemple.cg"), ["Toujours le même caractère"]));
test("Les problèmes s’additionnent dans l’ordre", () => egal(verifier("azerty", "aze@exemple.cg"), ["Au moins 12 caractères", "Trop courant", "Trop proche de ton e-mail"]));

# 79 | Projet connexion : protéger des pages
Certaines pages demandent d'être connecté. Une **route gardée** vérifie, puis laisse passer ou renvoie à la connexion.
```
function Prive() {
  const { membre, pret } = useSession();
  const { pathname } = useLocation();
  if (!pret) return <p>Un instant…</p>;
  if (!membre) return <Navigate to={`/connexion?retour=${encodeURIComponent(pathname)}`} replace />;
  return <Outlet />;
}
```
## Ne pas renvoyer trop vite
Au chargement, on ne sait pas encore si la personne est connectée. Sans l'état `pret`, elle verrait la page de connexion clignoter à chaque rechargement.
## Revenir au bon endroit
Elle voulait ouvrir `/reglages` : après la connexion, elle y va. Le paramètre `retour` vient de l'adresse, donc de n'importe qui. N'accepte qu'un chemin interne : il commence par `/`, mais pas par `//`, qui mène à un autre site.
> Cette garde améliore l'expérience, elle ne protège pas les données. Le code du navigateur se modifie : c'est l'API qui doit refuser (jour 105).
@points
- Attendre de connaître la session avant de rediriger
- Ramener la personne à la page demandée
- Refuser une redirection vers un autre site
- Réussir l'exercice de la garde
@exercice react
Écris `Prive` (avec `Outlet`) et `cheminSur(retour)`. `Prive` lit `useSession()` (fourni) : pas prêt → « Un instant », pas de membre → `/connexion?retour=…`, sinon la page. `cheminSur` rend le chemin s'il est interne, sinon `"/"`.
@avant
window.__session = { pret: false, membre: null };
window.useSession = () => window.__session;
@depart
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation, useSearchParams } from "react-router-dom";

export function cheminSur(retour) {
  return retour;
}

export function Prive() {
  return <Outlet />;
}

function Connexion() {
  const [params] = useSearchParams();
  return <p id="connexion">{cheminSur(params.get("retour"))}</p>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/connexion" element={<Connexion />} />
        <Route element={<Prive />}>
          <Route path="/reglages" element={<h1>Réglages</h1>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
@solution
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation, useSearchParams } from "react-router-dom";

export function cheminSur(retour) {
  return typeof retour === "string" && /^\/(?![/\\])/.test(retour) ? retour : "/";
}

export function Prive() {
  const { pret, membre } = useSession();
  const { pathname } = useLocation();
  if (!pret) return <p>Un instant…</p>;
  if (!membre) return <Navigate to={`/connexion?retour=${encodeURIComponent(pathname)}`} replace />;
  return <Outlet />;
}

function Connexion() {
  const [params] = useSearchParams();
  return <p id="connexion">{cheminSur(params.get("retour"))}</p>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/connexion" element={<Connexion />} />
        <Route element={<Prive />}>
          <Route path="/reglages" element={<h1>Réglages</h1>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
@tests
test("Tant que la session est inconnue, on attend", async () => { await monte(<App />, "/reglages"); ok(texte().includes("Un instant"), "l’attente manque"); ok(!$("h1") && !$("#connexion"), "l’écran a bougé trop tôt"); });
test("Sans membre, direction la connexion", async () => { __session = { pret: true, membre: null }; await monte(<App />, "/reglages"); egal($("#connexion")?.textContent, "/reglages"); });
test("Connecté, la page s’ouvre", async () => { __session = { pret: true, membre: { nom: "Awa" } }; await monte(<App />, "/reglages"); egal($("h1")?.textContent, "Réglages"); });
test("Un autre site est refusé", () => egal(["https://piege.test", "//piege.test", "/\\piege.test", null].map(cheminSur), ["/", "/", "/", "/"]));
test("Un chemin interne est gardé", () => egal(cheminSur("/fil?onglet=2"), "/fil?onglet=2"));

# 80 | Projet connexion : assembler et relire
Aujourd'hui, tu relies les morceaux : le réducteur du jour 76, le formulaire du jour 77, la garde du jour 79, dans un contexte `SessionProvider`.
```
<SessionProvider>
  <BrowserRouter>
    <Routes>
      <Route path="/connexion" element={<Connexion />} />
      <Route element={<Prive />}>
        <Route path="/" element={<Fil />} />
      </Route>
    </Routes>
  </BrowserRouter>
</SessionProvider>
```
## Relire comme si ce n'était pas ton code
1. Chaque composant fait-il une seule chose ?
2. Les noms disent-ils ce que c'est ? `data2` et `handleClick` ne disent rien.
3. Que se passe-t-il sans réseau, avec un nom de 60 lettres, au clavier ?
4. Reste-t-il du code mort, un `console.log`, un commentaire périmé ?
## Expliquer à voix haute
Raconte le parcours d'une connexion, du clic à l'écran suivant, sans regarder le code. Là où tu hésites, relis : c'est exactement ce qu'on te demandera en entretien.
> Un projet d'apprentissage garde une session fictive. Avec une vraie API, la session vit dans un cookie `HttpOnly` que JavaScript ne lit pas (jour 101).
@points
- Relier contexte, formulaire et routes
- Relire le code avec les quatre questions
- Expliquer le parcours à voix haute
- Réussir l'exercice de la session
@exercice react
Écris `SessionProvider` et `useSession()`, qui rend `{ membre, entrer, sortir }`. `entrer({ email, mdp })` envoie `POST /api/connexion` ; si la réponse n'est pas correcte, elle **lève une erreur** et `membre` reste `null`. `sortir()` envoie `POST /api/deconnexion` puis oublie le membre, même si le réseau tombe.
@avant
window.__appels = serveur({
  "POST /api/connexion": ({ body }) => (body.mdp === "bon" ? { nom: "Awa" } : new Response("{}", { status: 401 })),
  "POST /api/deconnexion": () => new Error("réseau"),
});
@depart
import { createContext, useContext, useState } from "react";

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [membre, setMembre] = useState(null);
  async function entrer(champs) {}
  async function sortir() {}
  return <SessionContext value={{ membre, entrer, sortir }}>{children}</SessionContext>;
}

export const useSession = () => useContext(SessionContext);
@solution
import { createContext, useContext, useState } from "react";

const SessionContext = createContext(null);

const poster = (url, corps) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps ?? {}) });

export function SessionProvider({ children }) {
  const [membre, setMembre] = useState(null);

  async function entrer(champs) {
    const r = await poster("/api/connexion", champs);
    if (!r.ok) throw new Error("E-mail ou mot de passe incorrect");
    setMembre(await r.json());
  }

  async function sortir() {
    try {
      await poster("/api/deconnexion");
    } catch {
      // Sans réseau, on ferme quand même la session à l'écran.
    }
    setMembre(null);
  }

  return <SessionContext value={{ membre, entrer, sortir }}>{children}</SessionContext>;
}

export const useSession = () => useContext(SessionContext);
@tests
let s;
function Vue() { s = useSession(); return <p>{s.membre ? s.membre.nom : "anonyme"}</p>; }
test("On commence anonyme", async () => { await monte(<SessionProvider><Vue /></SessionProvider>); egal($("p").textContent, "anonyme"); });
test("Un mauvais mot de passe lève une erreur", async () => { await leve(() => s.entrer({ email: "a@b.cg", mdp: "faux" }), "entrer() aurait dû échouer"); await pause(30); egal($("p").textContent, "anonyme"); });
test("Le bon mot de passe connecte", async () => { await s.entrer({ email: "a@b.cg", mdp: "bon" }); await pause(30); egal($("p").textContent, "Awa"); });
test("Les identifiants partent dans le corps, pas dans l’adresse", () => { const a = __appels.at(-1); egal(a.url, "/api/connexion"); egal(a.body.email, "a@b.cg"); });
test("Sortir oublie le membre, même sans réseau", async () => { await s.sortir(); await pause(30); egal($("p").textContent, "anonyme"); });

# 81 | Projet tableau de bord : des chiffres justes
Un tableau de bord répond à une question. Avant de dessiner, écris-la : « Mes ventes montent-elles ? ». Un graphique qui ne répond à rien s'enlève.
## Partir des données brutes
```
const ventes = [
  { date: "2026-12-01", ville: "Brazzaville", montant: 12000 },
  { date: "2026-12-01", ville: "Pointe-Noire", montant: 8000 },
];
```
Un écran a besoin d'autre chose : un total, une moyenne, des sommes par ville. `Object.groupBy` range par clé, `reduce` additionne.
```
const parVille = Object.groupBy(ventes, (v) => v.ville);
const total = ventes.reduce((s, v) => s + v.montant, 0);
```
## Comparer, sinon le chiffre ne dit rien
« 45 000 F » n'apprend rien seul. « 45 000 F, 12 % de plus que la semaine dernière » se comprend. Attention à la division par zéro : sans semaine précédente, il n'y a pas de pourcentage.
## Écrire l'argent
```
new Intl.NumberFormat("fr", { style: "currency", currency: "XAF" }).format(45000); // 45 000 FCFA
```
> Garde les montants en nombres entiers jusqu'au dernier moment. `0.1 + 0.2` ne vaut pas `0.3` : on compte en centimes, ou en francs entiers.
@points
- Écrire la question à laquelle répond chaque chiffre
- Regrouper et additionner des données brutes
- Éviter la division par zéro dans une évolution
- Réussir l'exercice du résumé
@exercice js
Écris `resumer(ventes, avant)` qui rend `{ total, panier, evolution, villes }` : `panier` est le montant moyen arrondi (0 sans vente), `evolution` le pourcentage arrondi par rapport au total de `avant` (`null` si ce total est 0), `villes` un tableau `{ ville, total }` trié du plus grand au plus petit.
@depart
function resumer(ventes, avant) {
  const total = ventes.length;
  return { total, panier: 0, evolution: 0, villes: [] };
}
@solution
const somme = (ventes) => ventes.reduce((s, v) => s + v.montant, 0);

function resumer(ventes, avant) {
  const total = somme(ventes);
  const base = somme(avant);
  return {
    total,
    panier: ventes.length ? Math.round(total / ventes.length) : 0,
    evolution: base ? Math.round(((total - base) / base) * 100) : null,
    villes: Object.entries(Object.groupBy(ventes, (v) => v.ville))
      .map(([ville, liste]) => ({ ville, total: somme(liste) }))
      .sort((a, b) => b.total - a.total),
  };
}
@tests
const v = (ville, montant) => ({ ville, montant, date: "2026-12-01" });
const ventes = [v("Oyo", 1000), v("Brazzaville", 4000), v("Oyo", 2500), v("Brazzaville", 3500)];
test("Le total", () => egal(resumer(ventes, []).total, 11000));
test("Le panier moyen", () => egal(resumer(ventes, []).panier, 2750));
test("L’évolution en pourcentage", () => { egal(resumer(ventes, [v("Oyo", 10000)]).evolution, 10); egal(resumer(ventes, [v("Oyo", 22000)]).evolution, -50); });
test("Sans période précédente, pas d’évolution", () => egal(resumer(ventes, []).evolution, null));
test("Les villes, de la plus grande à la plus petite", () => egal(resumer(ventes, []).villes, [{ ville: "Brazzaville", total: 7500 }, { ville: "Oyo", total: 3500 }]));
test("Sans aucune vente, rien ne casse", () => egal(resumer([], []), { total: 0, panier: 0, evolution: null, villes: [] }));

# 82 | Projet tableau de bord : un graphique à la main
Une bibliothèque de graphiques pèse souvent plus que le reste de la page. Pour des barres, le SVG suffit, et tu comprends ce que tu affiches.
## L'échelle
Tout graphique traduit une valeur en position. La plus grande valeur occupe toute la hauteur, les autres en proportion.
```
const max = Math.max(...valeurs, 1);           // jamais 0 : on va diviser
const hauteur = (v) => (v / max) * H;
```
En SVG, le zéro de l'axe vertical est **en haut**. Une barre part donc de `y = H - hauteur(v)`.
```
<svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label="Ventes par jour, de 12 000 à 45 000 F">
  {jours.map((j, i) => (
    <rect key={j.date} x={i * pas} y={H - hauteur(j.total)} width={pas - 4} height={hauteur(j.total)} />
  ))}
</svg>
```
`viewBox` donne la taille du dessin, le CSS celle à l'écran : le graphique s'adapte tout seul.
## Honnête et lisible
- L'axe des barres part de **0**. Sinon, 98 paraît le double de 96.
- Donne les nombres : au survol, à côté, ou dans un tableau en dessous.
- Ne compte pas sur la couleur seule pour distinguer deux séries.
> `role="img"` et `aria-label` transforment un dessin muet en une phrase pour les lecteurs d'écran.
@points
- Calculer une échelle sans diviser par zéro
- Placer des barres dans un repère dont le zéro est en haut
- Décrire le graphique en une phrase
- Réussir l'exercice des barres
@exercice react
Écris `Barres({ donnees })`, où chaque donnée est `{ nom, valeur }`. Un `<svg viewBox="0 0 400 100" role="img">` avec un `aria-label` non vide et un `<rect>` par donnée. La plus grande barre fait 100 de haut, les autres en proportion, et toutes sont posées en bas. Chaque `<rect>` contient un `<title>` « nom : valeur ». Que des zéros : hauteur 0, sans `NaN`.
@depart
export default function Barres({ donnees }) {
  return (
    <svg viewBox="0 0 400 100">
      {donnees.map((d, i) => (
        <rect key={d.nom} x={i * 40} y={0} width={36} height={d.valeur} />
      ))}
    </svg>
  );
}
@solution
const L = 400;
const H = 100;

export default function Barres({ donnees }) {
  const max = Math.max(...donnees.map((d) => d.valeur), 1);
  const pas = L / donnees.length;
  return (
    <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`Barres : ${donnees.map((d) => `${d.nom} ${d.valeur}`).join(", ")}`}>
      {donnees.map((d, i) => {
        const h = (d.valeur / max) * H;
        return (
          <rect key={d.nom} x={i * pas} y={H - h} width={pas - 4} height={h}>
            <title>{`${d.nom} : ${d.valeur}`}</title>
          </rect>
        );
      })}
    </svg>
  );
}
@tests
const n = (r, nom) => Number(r.getAttribute(nom));
const semaine = [{ nom: "lun", valeur: 50 }, { nom: "mar", valeur: 200 }, { nom: "mer", valeur: 100 }];
test("Une barre par donnée", async () => { await monte(<Barres donnees={semaine} />); egal($$("rect").length, 3); });
test("Les hauteurs sont en proportion", () => egal($$("rect").map((r) => n(r, "height")), [25, 100, 50]));
test("Toutes sont posées en bas", () => ok($$("rect").every((r) => n(r, "y") + n(r, "height") === 100), "une barre flotte"));
test("Elles ne débordent pas et ne se couvrent pas", () => { const r = $$("rect"); ok(r.every((un, i) => n(un, "x") + n(un, "width") <= (r[i + 1] ? n(r[i + 1], "x") : 400)), "chevauchement"); });
test("Le graphique se lit sans le voir", () => { egal($("svg").getAttribute("role"), "img"); ok($("svg").getAttribute("aria-label"), "aria-label manque"); egal($("rect title").textContent, "lun : 50"); });
test("Que des zéros", async () => { await monte(<Barres donnees={[{ nom: "lun", valeur: 0 }]} />); egal($("rect").getAttribute("height"), "0"); });

# 83 | Projet tableau de bord : trier un tableau
Un tableau de données se trie en cliquant sur l'en-tête. Deux informations suffisent : la colonne, et le sens.
```
const [tri, setTri] = useState({ cle: "nom", sens: 1 });

const clic = (cle) =>
  setTri((t) => ({ cle, sens: t.cle === cle ? -t.sens : 1 }));

const lignes = donnees.toSorted((a, b) => comparer(a[tri.cle], b[tri.cle]) * tri.sens);
```
## Comparer selon le type
`"10" < "9"` est vrai pour du texte. Compare les nombres par soustraction et le texte avec `localeCompare`, qui place « Élodie » avant « Fatou ».
```
const comparer = (a, b) =>
  typeof a === "number" ? a - b : a.localeCompare(b, "fr");
```
## Un vrai tableau HTML
`<table>`, `<th scope="col">` et un `<button>` dans l'en-tête : on l'atteint au clavier. `aria-sort="ascending"` annonce l'ordre actuel.
> Des milliers de lignes ? Ne les affiche pas toutes : trie et découpe côté serveur (jour 114).
@points
- Garder colonne et sens dans un seul état
- Comparer nombres et textes chacun à leur manière
- Annoncer l'ordre avec `aria-sort`
- Réussir l'exercice du tableau
@exercice react
Écris `Tableau({ lignes })` avec les colonnes `nom` et `ventes`. Au départ : tri par nom croissant. Cliquer sur un en-tête (un `<button>` dans un `<th>`) trie par cette colonne ; recliquer inverse. La colonne active porte `aria-sort` (`ascending` ou `descending`), l'autre n'en porte pas.
@depart
export default function Tableau({ lignes }) {
  return (
    <table>
      <thead>
        <tr><th>Nom</th><th>Ventes</th></tr>
      </thead>
      <tbody>
        {lignes.map((l) => <tr key={l.nom}><td>{l.nom}</td><td>{l.ventes}</td></tr>)}
      </tbody>
    </table>
  );
}
@solution
import { useState } from "react";

const COLONNES = [["nom", "Nom"], ["ventes", "Ventes"]];
const comparer = (a, b) => (typeof a === "number" ? a - b : a.localeCompare(b, "fr"));

export default function Tableau({ lignes }) {
  const [tri, setTri] = useState({ cle: "nom", sens: 1 });
  const triees = lignes.toSorted((a, b) => comparer(a[tri.cle], b[tri.cle]) * tri.sens);
  return (
    <table>
      <thead>
        <tr>
          {COLONNES.map(([cle, titre]) => (
            <th key={cle} scope="col" aria-sort={tri.cle === cle ? (tri.sens === 1 ? "ascending" : "descending") : undefined}>
              <button onClick={() => setTri((t) => ({ cle, sens: t.cle === cle ? -t.sens : 1 }))}>{titre}</button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {triees.map((l) => <tr key={l.nom}><td>{l.nom}</td><td>{l.ventes}</td></tr>)}
      </tbody>
    </table>
  );
}
@tests
const noms = () => $$("tbody tr").map((l) => l.firstChild.textContent);
const donnees = [{ nom: "Fatou", ventes: 9 }, { nom: "Élodie", ventes: 100 }, { nom: "Zola", ventes: 20 }];
test("Trié par nom, accents compris", async () => { await monte(<Tableau lignes={donnees} />); egal(noms(), ["Élodie", "Fatou", "Zola"]); });
test("Les ventes se trient comme des nombres", async () => { await clic(bouton("ventes")); egal(noms(), ["Fatou", "Zola", "Élodie"]); });
test("Recliquer inverse", async () => { await clic(bouton("ventes")); egal(noms(), ["Élodie", "Zola", "Fatou"]); });
test("L’ordre est annoncé sur la bonne colonne", () => egal($$("th").map((t) => t.getAttribute("aria-sort")), [null, "descending"]));
test("Changer de colonne repart en croissant", async () => { await clic(bouton("nom")); egal(noms(), ["Élodie", "Fatou", "Zola"]); });

# 84 | Projet tableau de bord : filtres dans l'adresse
Une personne filtre par ville, puis envoie le lien à une collègue. Si le filtre vit seulement dans un `useState`, la collègue voit autre chose. L'adresse est le bon endroit pour ce qui se partage.
```
const [params, setParams] = useSearchParams();
const ville = params.get("ville") ?? "toutes";

const choisir = (v) => {
  const suite = new URLSearchParams(params);   // garder les autres filtres
  if (v === "toutes") suite.delete("ville");   // pas de paramètre inutile
  else suite.set("ville", v);
  setParams(suite);
};
```
## Où ranger quoi
| Donnée | Endroit |
|---|---|
| filtre, page, tri, onglet | l'adresse |
| champ en cours de frappe, menu ouvert | `useState` |
| membre connecté, thème | un contexte |
| commandes, messages | le serveur |
## Ne jamais croire l'adresse
`?page=-3` ou `?ville=<script>` arrivent de l'extérieur. Vérifie et retombe sur une valeur connue.
> React échappe le texte affiché : `{ville}` ne peut pas injecter de HTML. `dangerouslySetInnerHTML`, si. Évite-le.
@points
- Choisir où ranger chaque donnée
- Modifier un paramètre sans perdre les autres
- Valider ce qui vient de l'adresse
- Réussir l'exercice des filtres
@exercice js
Écris `lireFiltres(recherche)` qui lit une chaîne comme `"?ville=Oyo&page=2"` et rend `{ ville, page }` : ville inconnue ou absente → `"toutes"`, page invalide → `1`. Puis `ecrireFiltres(recherche, changement)` qui rend la nouvelle chaîne : elle garde les autres paramètres, retire les valeurs par défaut, et changer de ville ramène à la page 1.
@depart
const VILLES = ["Brazzaville", "Pointe-Noire", "Oyo"];

function lireFiltres(recherche) {
  const params = new URLSearchParams(recherche);
  return { ville: params.get("ville"), page: params.get("page") };
}

function ecrireFiltres(recherche, changement) {
  return "?" + new URLSearchParams(changement);
}
@solution
const VILLES = ["Brazzaville", "Pointe-Noire", "Oyo"];

function lireFiltres(recherche) {
  const params = new URLSearchParams(recherche);
  const ville = params.get("ville");
  const page = Number(params.get("page"));
  return {
    ville: VILLES.includes(ville) ? ville : "toutes",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

function ecrireFiltres(recherche, changement) {
  const params = new URLSearchParams(recherche);
  const avant = lireFiltres(recherche);
  const suite = { ...avant, ...("ville" in changement ? { page: 1 } : {}), ...changement };
  if (suite.ville === "toutes") params.delete("ville");
  else params.set("ville", suite.ville);
  if (suite.page === 1) params.delete("page");
  else params.set("page", String(suite.page));
  const texte = params.toString();
  return texte ? `?${texte}` : "";
}
@tests
test("Lire des filtres corrects", () => egal(lireFiltres("?ville=Oyo&page=2"), { ville: "Oyo", page: 2 }));
test("Rien dans l’adresse", () => egal(lireFiltres(""), { ville: "toutes", page: 1 }));
test("Des valeurs folles retombent sur du connu", () => { for (const r of ["?ville=<script>&page=-3", "?page=1.5", "?page=abc"]) egal(lireFiltres(r), { ville: "toutes", page: 1 }); });
test("Changer de page garde le reste", () => { const p = new URLSearchParams(ecrireFiltres("?ville=Oyo&tri=nom", { page: 3 })); egal([p.get("ville"), p.get("tri"), p.get("page")], ["Oyo", "nom", "3"]); });
test("Changer de ville ramène à la page 1", () => egal(ecrireFiltres("?ville=Oyo&page=4", { ville: "Brazzaville" }), "?ville=Brazzaville"));
test("Les valeurs par défaut disparaissent", () => egal(ecrireFiltres("?ville=Oyo", { ville: "toutes" }), ""));

# 85 | Projet tableau de bord : une mise en page solide
Dernier jour du tableau de bord : tout doit tenir, du téléphone au grand écran, sans barre de défilement horizontale.
## Une grille qui décide seule
```
.cartes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 16px;
}
```
`auto-fit` met autant de colonnes que possible, chacune d'au moins 220 px. Aucune media query. Le `min(100%, 220px)` évite de déborder sur un très petit écran.
## Les débordements classiques
- Un enfant de grille ne rétrécit pas sous son contenu : ajoute `min-width: 0`.
- Un long mot ou un e-mail pousse la page : `overflow-wrap: anywhere`.
- Un tableau large défile **dans** son cadre : `overflow-x: auto` sur un parent.
## Des chiffres qui ne dansent pas
`font-variant-numeric: tabular-nums` donne la même largeur à chaque chiffre : les colonnes s'alignent, un compteur ne tremble plus.
> Teste avec du vrai contenu : un nom de 40 lettres, un montant à 9 chiffres, une liste vide. Les maquettes ne montrent que les cas faciles.
@points
- Faire une grille sans media query
- Trouver et corriger un débordement horizontal
- Aligner des chiffres en colonne
- Réussir l'exercice de mise en page
@exercice html
Corrige cette page sans toucher au HTML du corps. À 900 px, les 4 cartes tiennent sur plusieurs colonnes ; la page ne déborde jamais ; le tableau défile dans `.cadre` ; les montants utilisent des chiffres de même largeur.
@depart
<style>
  .cartes { display: grid; grid-template-columns: 1fr; gap: 16px; }
  .carte { padding: 16px; background: #eee; }
</style>
<section class="cartes">
  <div class="carte"><b class="montant">45 000 F</b></div>
  <div class="carte">contact-tres-tres-long-qui-ne-se-coupe-jamais-tout-seul-dans-la-page@une-entreprise-au-nom-interminable.example</div>
  <div class="carte"><b class="montant">1 111 F</b></div>
  <div class="carte">Oyo</div>
</section>
<div class="cadre"><table style="width:1600px"><tr><td>Un tableau très large</td></tr></table></div>
@solution
<style>
  .cartes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 16px; }
  .carte { padding: 16px; background: #eee; min-width: 0; overflow-wrap: anywhere; }
  .cadre { overflow-x: auto; }
  .montant { font-variant-numeric: tabular-nums; }
</style>
<section class="cartes">
  <div class="carte"><b class="montant">45 000 F</b></div>
  <div class="carte">contact-tres-tres-long-qui-ne-se-coupe-jamais-tout-seul-dans-la-page@une-entreprise-au-nom-interminable.example</div>
  <div class="carte"><b class="montant">1 111 F</b></div>
  <div class="carte">Oyo</div>
</section>
<div class="cadre"><table style="width:1600px"><tr><td>Un tableau très large</td></tr></table></div>
@tests
const racine = document.documentElement;
test("Plusieurs cartes par ligne", () => { document.querySelector(".cartes").style.width = "860px"; const hauts = $$(".carte").map((c) => c.offsetTop); ok(hauts[0] === hauts[1], "les cartes sont empilées"); document.querySelector(".cartes").style.width = ""; });
test("Sur 280 px, une seule colonne, sans déborder", () => { const c = $(".cartes"); c.style.width = "280px"; ok($$(".carte").every((x) => x.offsetWidth <= 280), "une carte déborde"); c.style.width = ""; });
test("La page ne déborde pas", () => ok(racine.scrollWidth <= racine.clientWidth, `déborde de ${racine.scrollWidth - racine.clientWidth} px`));
test("Le tableau défile dans son cadre", () => ok(["auto", "scroll"].includes(style(".cadre", "overflow-x")), "overflow-x manque"));
test("Les montants s’alignent", () => egal(style(".montant", "font-variant-numeric"), "tabular-nums"));

# 86 | Grand projet React : cadrer
Cinq jours pour une application complète : un gestionnaire de dépenses partagées entre amis. Un projet échoue rarement par manque de code ; il échoue parce qu'on n'a pas décidé ce qu'il fait.
## Écrire ce qu'on ne fera pas
| Version 1 | Plus tard |
|---|---|
| ajouter une dépense | plusieurs monnaies |
| voir qui doit combien | photos de tickets |
| supprimer une dépense | rappels automatiques |
## Modéliser avant d'afficher
```
{ id: "d1", titre: "Taxi", montant: 6000, payeur: "awa", pour: ["awa", "brice", "chris"] }
```
Le solde de chacun = ce qu'il a payé, moins sa part de chaque dépense. La somme de tous les soldes vaut **toujours 0** : c'est une vérification gratuite de ton calcul.
## Le reste de la division
6 000 F pour 7 personnes ne tombe pas juste. Donne la part entière à tous, et les francs restants aux premiers. Personne ne perd un franc en route.
```
const part = Math.floor(montant / n);
const reste = montant - part * n;   // à distribuer, un par un
```
> Écris la logique et ses vérifications avant le moindre bouton. L'écran changera dix fois, pas la règle.
@points
- Écrire la liste de la version 1 et ce qui attendra
- Choisir la forme des données
- Trouver une vérification qui doit toujours être vraie
- Réussir l'exercice des soldes
@exercice js
Écris `soldes(depenses)`, qui rend un objet `{ personne: solde }`. Positif : on lui doit de l'argent. Le reste d'une division va, un franc chacun, aux premières personnes de `pour`. La somme de tous les soldes vaut 0.
@depart
function soldes(depenses) {
  const resultat = {};
  for (const d of depenses) {
    for (const p of d.pour) resultat[p] = -d.montant / d.pour.length;
    resultat[d.payeur] = d.montant;
  }
  return resultat;
}
@solution
function soldes(depenses) {
  const resultat = {};
  const ajouter = (qui, combien) => {
    resultat[qui] = (resultat[qui] ?? 0) + combien;
  };
  for (const { montant, payeur, pour } of depenses) {
    const part = Math.floor(montant / pour.length);
    const reste = montant - part * pour.length;
    ajouter(payeur, montant);
    pour.forEach((qui, i) => ajouter(qui, -(part + (i < reste ? 1 : 0))));
  }
  return resultat;
}
@tests
const d = (montant, payeur, pour) => ({ montant, payeur, pour });
test("Une dépense à trois", () => egal(soldes([d(6000, "awa", ["awa", "brice", "chris"])]), { awa: 4000, brice: -2000, chris: -2000 }));
test("Plusieurs dépenses s’additionnent", () => { const s = soldes([d(6000, "awa", ["awa", "brice", "chris"]), d(3000, "brice", ["awa", "brice", "chris"])]); egal([s.awa, s.brice, s.chris], [3000, 0, -3000]); });
test("Le payeur peut ne pas participer", () => { const s = soldes([d(1000, "awa", ["brice"])]); egal([s.awa, s.brice], [1000, -1000]); });
test("Le reste va aux premiers", () => { const s = soldes([d(100, "z", ["a", "b", "c"])]); egal([s.a, s.b, s.c], [-34, -33, -33]); });
test("La somme vaut toujours 0", () => { const s = soldes([d(6000, "a", ["a", "b", "c", "d", "e", "f", "g"]), d(101, "b", ["c", "d"])]); egal(Object.values(s).reduce((x, y) => x + y, 0), 0); });

# 87 | Grand projet React : l'état de l'application
Où vivent les dépenses ? Dans un `useReducer`, tout en haut, avec trois actions. Les composants en dessous n'en connaissent que ce qu'ils utilisent.
```
const [depenses, agir] = useReducer(reducteur, [], chargerDepuisStockage);

agir({ type: "ajouter", depense });
agir({ type: "supprimer", id });
agir({ type: "annuler" });
```
## Annuler plutôt que confirmer
Une fenêtre « Es-tu sûr ? » fatigue et on clique sans lire. Supprime tout de suite et propose **Annuler**. Il suffit de garder l'état d'avant.
```
{ present: [...], passe: [[...], [...]] }
```
Comme on ne modifie jamais un état sur place, garder l'ancien ne coûte qu'une référence.
## Un identifiant stable
`crypto.randomUUID()` crée un identifiant unique, même hors ligne. Crée-le **dans l'événement** (le clic), pas dans le réducteur : un réducteur reste pur.
> Limite l'historique, à 20 étapes par exemple : sinon il grandit toute la journée.
@points
- Centraliser les actions dans un réducteur
- Proposer Annuler à la place d'une confirmation
- Créer les identifiants dans l'événement
- Réussir l'exercice de l'historique
@exercice js
Écris le réducteur `depenses(etat, action)` sur `{ present, passe }`, avec `ajouter` (`depense`), `supprimer` (`id`) et `annuler`. Supprimer un `id` absent ne change **rien** et ne crée pas d'étape. Annuler sans passé rend l'état tel quel. Le passé garde au plus 20 étapes.
@depart
const VIDE = { present: [], passe: [] };

function depenses(etat, action) {
  if (action.type === "ajouter") etat.present.push(action.depense);
  return etat;
}
@solution
const VIDE = { present: [], passe: [] };

function depenses(etat, action) {
  const avancer = (present) => ({ present, passe: [...etat.passe, etat.present].slice(-20) });
  switch (action.type) {
    case "ajouter":
      return avancer([...etat.present, action.depense]);
    case "supprimer":
      return etat.present.some((d) => d.id === action.id) ? avancer(etat.present.filter((d) => d.id !== action.id)) : etat;
    case "annuler":
      return etat.passe.length ? { present: etat.passe.at(-1), passe: etat.passe.slice(0, -1) } : etat;
    default:
      return etat;
  }
}
@tests
const plus = (id) => ({ type: "ajouter", depense: { id } });
const ids = (e) => e.present.map((d) => d.id);
const joue = (...a) => a.reduce(depenses, Object.freeze({ present: Object.freeze([]), passe: Object.freeze([]) }));
test("Ajouter, sans modifier l’état reçu", () => egal(ids(joue(plus(1), plus(2))), [1, 2]));
test("Supprimer", () => egal(ids(joue(plus(1), plus(2), { type: "supprimer", id: 1 })), [2]));
test("Annuler rend la dépense supprimée", () => egal(ids(joue(plus(1), plus(2), { type: "supprimer", id: 1 }, { type: "annuler" })), [1, 2]));
test("Supprimer un absent ne crée pas d’étape", () => { const e = joue(plus(1)); ok(depenses(e, { type: "supprimer", id: 9 }) === e, "un nouvel état a été créé"); });
test("Annuler sans passé ne casse rien", () => { const e = joue(); ok(depenses(e, { type: "annuler" }) === e, "l’état a changé"); });
test("Vingt étapes au plus", () => egal(joue(...Array.from({ length: 30 }, (_, i) => plus(i))).passe.length, 20));

# 88 | Grand projet React : les écrans
Découpe l'interface en composants à partir du dessin : entoure ce qui se répète, et ce qui change ensemble.
```
<Groupe>
  <Resume soldes={soldes} />
  <FormulaireDepense amis={amis} onAjouter={ajouter} />
  <ListeDepenses depenses={depenses} onSupprimer={supprimer} />
</Groupe>
```
## Les données descendent, les événements remontent
Un composant reçoit des props et prévient par une fonction (`onAjouter`). Il ne sait pas qui l'utilise : c'est ce qui le rend réutilisable.
## Des cases à cocher pour choisir plusieurs personnes
Garde un tableau des personnes cochées. Cocher ajoute, décocher retire.
```
const basculer = (ami) =>
  setPour((p) => (p.includes(ami) ? p.filter((x) => x !== ami) : [...p, ami]));
```
Entoure le groupe d'un `<fieldset>` avec une `<legend>` : la question est lue avec chaque case.
## Un nombre tapé est du texte
`e.target.value` vaut `"1500"`. Convertis avec `Number()` et vérifie que c'est un entier positif.
> `inputMode="numeric"` ouvre le clavier à chiffres sur téléphone, sans les flèches gênantes de `type="number"`.
@points
- Découper l'interface à partir d'un dessin
- Faire descendre les données et remonter les événements
- Gérer un groupe de cases à cocher
- Réussir l'exercice du formulaire de dépense
@exercice react
Écris `FormulaireDepense({ amis, onAjouter })` : champs `titre` et `montant`, une case à cocher par ami (toutes cochées au départ) dans un `<fieldset>`, bouton **Ajouter**. `onAjouter({ titre, montant, pour })` reçoit un montant en **nombre**. Il n'est pas appelé si le titre est vide, le montant n'est pas un entier positif, ou personne n'est coché.
@depart
import { useState } from "react";

export default function FormulaireDepense({ amis, onAjouter }) {
  const [titre, setTitre] = useState("");
  const [montant, setMontant] = useState("");

  return (
    <form onSubmit={(e) => { e.preventDefault(); onAjouter({ titre, montant, pour: amis }); }}>
      <label>Titre <input name="titre" value={titre} onChange={(e) => setTitre(e.target.value)} /></label>
      <label>Montant <input name="montant" value={montant} onChange={(e) => setMontant(e.target.value)} /></label>
      <button>Ajouter</button>
    </form>
  );
}
@solution
import { useState } from "react";

export default function FormulaireDepense({ amis, onAjouter }) {
  const [titre, setTitre] = useState("");
  const [montant, setMontant] = useState("");
  const [pour, setPour] = useState(amis);
  const basculer = (ami) => setPour((p) => (p.includes(ami) ? p.filter((x) => x !== ami) : [...p, ami]));

  function envoyer(e) {
    e.preventDefault();
    const somme = Number(montant);
    if (!titre.trim() || !Number.isInteger(somme) || somme <= 0 || pour.length === 0) return;
    onAjouter({ titre: titre.trim(), montant: somme, pour: amis.filter((a) => pour.includes(a)) });
  }

  return (
    <form onSubmit={envoyer}>
      <label>Titre <input name="titre" value={titre} onChange={(e) => setTitre(e.target.value)} /></label>
      <label>Montant <input name="montant" inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value)} /></label>
      <fieldset>
        <legend>Pour qui ?</legend>
        {amis.map((ami) => (
          <label key={ami}><input type="checkbox" checked={pour.includes(ami)} onChange={() => basculer(ami)} /> {ami}</label>
        ))}
      </fieldset>
      <button>Ajouter</button>
    </form>
  );
}
@tests
const recu = [];
test("Une case par ami, toutes cochées", async () => { await monte(<FormulaireDepense amis={["awa", "brice", "chris"]} onAjouter={(d) => recu.push(d)} />); egal($$("fieldset [type=checkbox]").map((c) => c.checked), [true, true, true]); });
test("Vide ou faux : rien ne part", async () => { await envoie(); await ecris("[name=titre]", "Taxi"); for (const m of ["", "abc", "-5", "12.5", "0"]) { await ecris("[name=montant]", m); await envoie(); } egal(recu, []); });
test("Correct : le montant est un nombre", async () => { await ecris("[name=montant]", "1500"); await clic($$("[type=checkbox]")[1]); await envoie(); egal(recu, [{ titre: "Taxi", montant: 1500, pour: ["awa", "chris"] }]); });
test("Personne de coché : rien ne part", async () => { await clic($$("[type=checkbox]")[0]); await clic($$("[type=checkbox]")[2]); await envoie(); egal(recu.length, 1); });

# 89 | Grand projet React : vérifier son code
« Ça marche chez moi » ne dure pas. Un test est un petit programme qui utilise le tien et compare le résultat à ce que tu attends.
```
import { expect, test } from "vitest";
import { soldes } from "./soldes";

test("la somme des soldes vaut 0", () => {
  const s = soldes([{ montant: 100, payeur: "a", pour: ["a", "b", "c"] }]);
  expect(Object.values(s).reduce((x, y) => x + y)).toBe(0);
});
```
## Quoi tester
1. La **règle métier** : calculs, conversions, cas limites. Rapide et très rentable.
2. Un **parcours** : ajouter une dépense, la voir, la supprimer. Avec React Testing Library ou Playwright.
3. Chaque **bug corrigé** : écris d'abord le test qui échoue, puis la correction. Il ne reviendra pas.
## Tester ce que voit la personne
Cherche un bouton par son nom, pas par sa classe CSS. `getByRole("button", { name: "Ajouter" })` échoue si le bouton n'est plus accessible : c'est une bonne chose.
> Un test qui réussit toujours ne vaut rien. Casse ton code exprès : si le test reste vert, il ne vérifie pas ce que tu crois.
@points
- Écrire un test avant de corriger un bug
- Chercher les éléments par leur rôle et leur nom
- Casser le code pour vérifier le test
- Réussir l'exercice du mini-outil de test
@exercice js
Construis ton propre outil. `attendre(valeur)` rend `{ egale, contient, leve }` : `egale(x)` compare aussi le contenu des objets, `contient(x)` marche pour un tableau ou un texte, `leve(motif)` appelle `valeur()` et vérifie que l'erreur contient `motif`. Chacune **lève une erreur** si c'est faux. `lancer(tests)` prend `{ nom: fonction }` (certaines asynchrones) et rend une promesse de `{ reussis, rates: [nom, …] }`.
@depart
function attendre(valeur) {
  return {
    egale(x) { return valeur == x; },
    contient(x) { return true; },
    leve(motif) { return true; },
  };
}

async function lancer(tests) {
  return { reussis: 0, rates: [] };
}
@solution
function attendre(valeur) {
  const exiger = (vrai, message) => {
    if (!vrai) throw new Error(message);
  };
  return {
    egale(x) {
      exiger(JSON.stringify(valeur) === JSON.stringify(x), `attendu ${JSON.stringify(x)}, reçu ${JSON.stringify(valeur)}`);
    },
    contient(x) {
      exiger(valeur.includes(x), `${JSON.stringify(x)} est absent`);
    },
    leve(motif) {
      let erreur = null;
      try {
        valeur();
      } catch (e) {
        erreur = e;
      }
      exiger(erreur, "aucune erreur levée");
      exiger(erreur.message.includes(motif), `message différent : ${erreur.message}`);
    },
  };
}

async function lancer(tests) {
  const rates = [];
  for (const [nom, essai] of Object.entries(tests)) {
    try {
      await essai();
    } catch {
      rates.push(nom);
    }
  }
  return { reussis: Object.keys(tests).length - rates.length, rates };
}
@tests
const casse = () => { throw new Error("montant négatif"); };
test("egale accepte des objets de même contenu", () => attendre({ a: [1, 2] }).egale({ a: [1, 2] }));
test("egale refuse 1 et \"1\"", () => leve(() => attendre(1).egale("1")));
test("contient marche pour textes et tableaux", async () => { attendre("Brazzaville").contient("zza"); attendre([1, 2]).contient(2); await leve(() => attendre([1]).contient(5)); });
test("leve vérifie le message", async () => { attendre(casse).leve("négatif"); await leve(() => attendre(casse).leve("vide")); await leve(() => attendre(() => 1).leve("")); });
test("lancer compte, asynchrones compris", async () => egal(await lancer({ bon: () => {}, faux: () => { throw new Error("x"); }, lent: async () => { await pause(5); throw new Error("y"); } }), { reussis: 1, rates: ["faux", "lent"] }));

# 90 | Grand projet React : assembler et livrer
Dernier jour du mois 3. L'application se relie, se vérifie, se publie. Fais une passe complète avant d'ajouter quoi que ce soit.
## L'ordre qui marche
1. Le parcours principal, de bout en bout, même laid.
2. Les états vides, d'attente et d'erreur.
3. Le clavier et le téléphone.
4. L'apparence.
Dans l'autre sens, on polit un bouton qui sera supprimé demain.
## Régler les dettes simplement
Les soldes disent combien chacun doit, pas **à qui**. L'algorithme : prends celui qui doit le plus et celui à qui on doit le plus, règle le plus petit des deux montants, recommence. Avec *n* personnes, il suffit d'au plus *n − 1* virements.
```
Awa +4000, Brice −3000, Chris −1000
→ Brice donne 3000 à Awa, Chris donne 1000 à Awa
```
## Ce que tu sais faire maintenant
Composants, état, effets, formulaires, routes, contexte, demandes réseau, tests. Relis un projet du mois 2 : ce qui te gêne aujourd'hui, c'est ta progression.
> Demande à quelqu'un d'utiliser ton application devant toi, sans l'aider. Tu apprendras plus en cinq minutes qu'en une journée de relecture.
@points
- Suivre le parcours principal de bout en bout
- Publier l'application et mettre le lien dans le README
- Faire essayer l'application par quelqu'un
- Réussir l'exercice des virements
@exercice js
Écris `virements(soldes)`, qui rend une liste `{ de, a, montant }` remettant tout le monde à 0. À chaque étape : le plus gros débiteur paie le plus gros créancier. Au plus *n − 1* virements. Ne modifie pas l'objet reçu.
@depart
function virements(soldes) {
  return [];
}
@solution
function virements(soldes) {
  const reste = new Map(Object.entries(soldes).filter(([, s]) => s !== 0));
  const liste = [];
  while (reste.size > 1) {
    const tri = [...reste].sort((x, y) => x[1] - y[1]);
    const [de, dette] = tri[0];
    const [a, du] = tri.at(-1);
    const montant = Math.min(-dette, du);
    liste.push({ de, a, montant });
    for (const [qui, change] of [[de, montant], [a, -montant]]) {
      const suite = reste.get(qui) + change;
      if (suite === 0) reste.delete(qui);
      else reste.set(qui, suite);
    }
  }
  return liste;
}
@tests
const apres = (s) => { const r = { ...s }; for (const v of virements(s)) { r[v.de] += v.montant; r[v.a] -= v.montant; } return Object.values(r); };
test("Deux personnes doivent à une", () => egal(virements({ awa: 4000, brice: -3000, chris: -1000 }), [{ de: "brice", a: "awa", montant: 3000 }, { de: "chris", a: "awa", montant: 1000 }]));
test("Tout le monde à zéro : rien à faire", () => egal(virements({ a: 0, b: 0 }), []));
test("Chacun revient à zéro", () => ok(apres({ a: 700, b: -200, c: 300, d: -650, e: -150 }).every((x) => x === 0), "il reste des dettes"));
test("Jamais plus de n − 1 virements", () => ok(virements({ a: 700, b: -200, c: 300, d: -650, e: -150 }).length <= 4, "trop de virements"));
test("L’objet reçu ne change pas", () => { const s = Object.freeze({ a: 5, b: -5 }); virements(s); egal(s, { a: 5, b: -5 }); });
