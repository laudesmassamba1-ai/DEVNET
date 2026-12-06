# DevNet — Charte de design

*Version 1 · établie le 22 novembre 2026 · établie à partir de 10 questions d'identité,
6 ambiances, 6 palettes, 6 combinaisons de polices, 12 familles de formes,
4 structures d'écran, 4 tons de voix, 3 assemblages complets.*

**Règle d'usage** : cette charte est relue **avant chaque nouvel écran**. Si une décision
de design contredit une ligne d'ici, c'est la décision qui est fausse. La charte ne se
relève pas au fil de l'eau — on la modifie en haut de page, avec la date.

---

## 1. Ce que c'est

Un **réseau social pour développeurs**. On y publie du code, on y fait la pub de ses
projets, on y rencontre des devs, on y discute, on y collabore sur un dépôt, et on y
rigole. Un lieu de vie, pas un outil.

**Public** : aucun segment. Étudiant, professionnel, entreprise, curieux de
l'informatique — tout le monde dans le même fil, à égalité.

**Deux choses ne se perdent jamais** : la **communauté** (elle passe avant la fonctionnalité)
et la **sobriété** (l'app ne crie jamais).

---

## 2. Couleurs

Une palette à **cinq rôles**, pas à cinq couleurs. Chaque rôle a un usage et un seul.
Les valeurs sont en variables CSS ; les jetons de l'app les consomment par le nom du rôle.

```css
:root {
  /* 1 · Fond — la page elle-même. Ne sert jamais de texte. */
  --da-fond:     #EFEAE0;

  /* 2 · Surface — ce qui est posé sur le fond : blocs, champs, panneaux. */
  --da-surface:  #FFFFFF;

  /* 3 · Encre — le texte principal, et les filets marqués. */
  --da-encre:    #0B0B0B;

  /* 4 · Accent — une seule raison d'exister : signaler ce qui agit ou
     ce qui est actif. Jamais de décor. Jamais deux accents à la fois. */
  --da-accent:   #B3120F;

  /* 5 · Méta — horodatage, compteurs, libellés secondaires, filets fins. */
  --da-meta:     #6E6558;

  /* Filet de séparation — la version fine du trait. */
  --da-filet:    #D8D0C2;

  /* Bloc de code — surface d'éditeur. Elle reste sombre dans les deux
     thèmes : c'est un objet, pas une page. */
  --da-code-bg:  #0B0B0B;
  --da-code-tx:  #E6E6E3;
}
```

### Règles de couleur

- **Le rouge s'économise.** S'il est sur l'écran, il veut dire quelque chose.
  Un écran sans rouge est un écran calme ; un écran avec un rouge est un écran qui signale.
- **Un seul rouge par écran.** Si deux rouges se disputent l'attention, l'un d'eux devient
  noir ou gris méta. *Exception assumée : l'écran de référence (structure 2) en porte
  deux — la porte de publication et le vote actif — parce qu'ils n'apparaissent jamais
  en même temps dans le champ de vision.*
- **Le rouge ne sert jamais de texte de lecture.** Un paragraphe, un titre, une
  description : jamais en rouge.
- **Aucun dégradé.** La couleur se pose en aplat, comme de l'encre sur une presse.
  Seule exception, et elle est comptée : les **textures de la gouttière** — le
  pointillé d'une trouvaille et le double trait d'un projet, sur 5 px de large.
  Ce ne sont pas des fondus de couleur mais des **traits**, rendus avec la
  seule syntaxe qui les fasse à cette échelle. Un dégradé qui adoucit un bord,
  réchauffe un fond ou imite une lumière reste interdit.
- **Aucune ombre portée, aucune lueur, aucun halo, aucun voile de verre.**
- **Aucun fond teinté.** Le papier est `#EFEAE0`, point.
- **La coloration syntaxique est une information, pas un habit.** Elle porte les couleurs
  de code suivantes, mesurées sur `#0B0B0B` : mot-clé `#FF7B72` (7,9:1) · chaîne
  `#A5D6FF` (13:1) · nombre `#79C0FF` (10:1) · fonction `#D2A8FF` (10:1) · type
  `#7EE787` (13:1) · commentaire `#8B949E` (6,5:1) · ponctuation `#B9BDC1` (10:1).
  Seule l'encre change ; le fond reste noir.

### Contraste

Toute paire texte/fond est mesurée. **4,5:1 minimum** pour le texte courant,
**3:1** pour le grand texte et les contours. Les valeurs ci-dessus sont conformes ;
si l'on change une valeur, on remesure.

### Thème

**Clair d'abord.** Le sombre viendra, accordé paire par paire — pas avant.

---

## 3. Polices

| Rôle | Police | Usage |
|---|---|---|
| **Titre** | **Space Grotesk** | Titres de publication, titres de bloc, noms |
| **Texte** | **Inter** | Corps de texte, libellés, boutons |
| **Mono** | **JetBrains Mono** | Code, métadonnées, compteurs, étiquettes |

### Échelle

| Élément | Taille | Graisse | Interlettrage |
|---|---|---|---|
| Titre de publication | 19 px | 700 | −0,03 em |
| Titre de bloc | 13 px | 700 | −0,015 em |
| Corps de texte | 13 px | 400 | 0 |
| Nom d'auteur | 12,5 px | 700 | −0,015 em |
| Bouton | 13 px | 600 | −0,01 em |
| Méta / horodatage | 9,5 px (mono) | 400 | +0,05 em |
| Étiquette de section | 9 px (mono) | 500 | +0,16 em, capitales |

### Règles de typographie

- **Le corps de texte est en Inter.** Space Grotesk pour un paragraphe long fatigue.
- **Le mono est réservé aux données** : code, chiffres, horodatages, étiquettes.
- **Interligne du corps : 1,6 à 1,68.** En dessous de 1,5, un paragraphe se serre ;
  au-dessus de 1,8, il se disloque.
- **On ne descend pas sous 12 px** pour du texte lisible. Les méta en mono descendent
  à 9 px parce qu'ils sont traités comme des données, pas comme du texte.
- **Les ligatures sont désactivées dans le code** (`font-variant-ligatures: none`) :
  un `!==` barré se lit comme du code désactivé.

---

## 4. Formes

**Des angles doux, jamais mous.** La charte garde le papier, l'encre et
le rouge ; elle arrondit seulement la coupe. Quatre rayons suffisent, et
ils restent contenus : une étiquette, un contrôle, une surface, une
pilule. Le reste — filets, gouttières, composition — continue de tenir la
page.

| Élément | Règle |
|---|---|
| **Boutons** | `--radius-input` · hauteur 30 px · padding 15 px horizontal · contour 1 px |
| **Champs de recherche** | `--radius-input` · hauteur 34 px · fond de surface · contour 1 px d'encre |
| **Blocs de code** | Angle droit — une **plaque** d'encre, bord à bord avec son retrait · fond `--code-bg` |
| **Icônes** | Famille **pleine** (formes remplies, aucun contour) · 15-19 px · jamais de contour |
| **Séparations** | Filet d'un des quatre rangs : 4 plan · 3 région · 2 bloc · 1 interne |
| **Cartes** | `--radius-card` sur les surfaces posées ; une publication reste une bande du plan blanc, fermée par son filet de 640 px |
| **Avatars** | **Disque** — la composition géométrique ou la photo est rognée en cercle |
| **Puces d'état** | Le point de 6 px, disque, rouge |
| **Pastilles de contrôle** | `--radius-pill` · verre mesuré (voile 46 %, flou 14 px) sur les pistes segmentées, la date et le rappel de confidentialité · repli opaque sans `backdrop-filter` |

### Pourquoi des angles doux

Un rayon n'est pas une décoration : c'est ce qui distingue un **contrôle**
d'une **plaque**. À 10-16 px, il rapproche la charte des messageries que
la communauté pratique tous les jours sans diluer son encre. Au-delà, la
forme devient une bulle générique et la page perd sa tenue.

Les rayons littéraux restent dans `app/tokens.css`. Un composant qui
écrit son propre rayon sort de l'échelle et sera repris.

### Le verre, mesure

Le verre n'est pas une matière de page. Il sert à **poser un contrôle sur
un contenu** : la piste des onglets, les filtres d'un fil, la date, le
rappel de confidentialité. Quatre objets, pas un décor.

Le voile est un blanc translucide (`--glass-fill`, 46 %) ; les pastilles
qui portent un petit texte prennent le voile plus dense
(`--glass-fill-strong`, 64 %). Le flou est de 14 px, l'arête haute reçoit
un filet de lumière, l'ombre reste un contact. Une seule arête claire,
jamais deux ; aucune animation. Champs, bulles, cartes et menus restent
opaques : on doit pouvoir lire sans que le fond bouge. Sans
`backdrop-filter`, la pastille reprend simplement `--s2`.

### Règles de forme---

## 5. Structure

**Mobile d'abord.** Le bureau obéit aux mêmes règles que le téléphone.

```
MOBILE                          BUREAU
┌──────────────┐                ┌────┬──────────────────┬──────────────┐
│  DevNet   (◦) │                │ ◦  │                  │              │
├──────────────┤                │ ◦  │      FIL         │   SUJETS     │
│              │                │ ◦  │                  │  BATISSEURS  │
│     FIL      │                │ ◦  │   (large, centré)│  ACTIVITÉ    │
│              │                │────│                  │              │
│  (plein)     │                │ (+)│                  │              │
│              │                └────┴──────────────────┴──────────────┘
│              │
├──────────────┤                Rail d'icônes fin · fil · panneau droit
│ (◦)(◦)(+)(◦) │                avec les trois blocs de droite.
└──────────────┘
 barre flottante
```

- **Le rail gauche est un rail d'icônes**, pas une colonne de 248 px. Libellés visibles
  à partir de 1280 px, icônes seules en dessous.
- **La porte de publication est toujours visible** : rouge, dans le rail (bureau) ou dans
  la barre flottante (mobile).
- **La barre d'onglets mobile est flottante**, encadrée, séparée du bord.
- **Le panneau droit porte trois blocs** : sujets qui montent, bâtisseurs actifs,
  activité de contribution.
- **On n'empile pas deux barres avant le contenu.** Si un écran demande un bandeau, des
  filtres et une barre d'onglets, il y en a une de trop.
- **La densité est une qualité.** L'écran de référence montre deux publications et demie ;
  on ne force pas le défilement.

---

## 6. La voix

**Vouvoiement.** L'app s'adresse à l'utilisateur, pas à un pote.

**Ton de base : neutre institutionnel.** Un fait, pas une émotion. Phrase courte.
Aucun adjectif.

**Touches éditoriales** — et seulement là — sur **l'accueil, les écrans vides et les
notifications** : les moments où l'app a la place d'écrire juste.

### Vocabulaire des boutons

Verbes à l'**infinitif**, **un mot quand c'est possible** :

`Publier` · `Enregistrer` · `Annuler` · `Supprimer` · `Réessayer` · `Commenter` ·
`Partager` · `Conserver` · `Renoncer`

*Ne jamais écrire :* « Cliquez ici », « Valider », « OK », « Suivant » sans contexte.

### Modèles de textes

| Situation | Texte | Sous-texte |
|---|---|---|
| Erreur d'envoi | La publication n'a pas pu être envoyée. | Vérifiez votre connexion, puis réessayez. |
| Écran vide | Votre fil attend sa première publication. | Quelques cercles suffisent à le mettre en mouvement. |
| Notification | Koffi a commenté votre publication. | *(aperçu du commentaire)* |
| Bienvenue | Votre compte est prêt. | Indiquez ce que vous codez : le fil s'ajuste dès la première publication. |
| Suppression | Supprimer définitivement cette publication ? | Les commentaires et les votes seront supprimés avec elle. |

### Mots interdits

`Oups` · `Oops` · `Whoops` · `Super !` · `Génial !` · `Bravo` · `Félicitations` ·
`Profitez` · `Plongez` · `Découvrez` · `Révolutionnez` · `Boostez` · `N'hésitez pas` ·
`Il semblerait` · `Malheureusement` · « Une erreur est survenue » ·
« Quelque chose s'est mal passé » · `Magique` · `Intelligent` · `Puissant` ·
`Superchargez` · `Sans effort` · `Expérience fluide` · `Pensé pour vous`

### Règles de voix

- **L'app ne ment jamais.** Pas de fausse notification, pas de faux compte, pas de
  statistique inventée, pas de contenu fabriqué — même pour être sympathique.
- **L'humour vit dans le contenu des utilisateurs**, jamais dans la bouche de la plateforme.
- **On explique, on ne s'excuse pas.** Un message d'erreur dit ce qui s'est passé et
  quoi faire maintenant.
- **Le texte dit ce qu'on peut faire**, pas ce qui a raté.

---

## 7. Interdits — la liste courte

À relire avant chaque écran :

1. Aucun **dégradé**.
2. Aucune **ombre décorative**, aucune **lueur**, aucun **halo** ; le verre garde une ombre de contact, rien de plus.
3. Aucune **couleur de fond teintée**.
4. Aucun **mot de la liste interdite**.
5. Aucun **texte sous 12 px** — sauf les méta monospace.
6. Aucun **trait épais** (3 px et plus).
7. Aucun **état actif teinté** : ça s'inverse ou ça ne change pas.
8. Aucun **contenu fabriqué**.
9. Aucun **emoji décoratif** dans l'interface de l'app.
10. Aucune **animation de mise en page** (largeur, hauteur, marge animées).
11. Aucun **ressort** : une courbe dont un contrôle sort de 0 à 1 est une erreur, pas un style.

Les trois derniers items de cette liste ne sont plus de la bonne volonté :
`da-check` compte les **ressorts** (plafonné à zéro), les **rayons
littéraux** en CSS et les **durées littérales** hors de l'échelle. Un
rayon hors jeton ou un ressort réintroduit fait échouer la porte, pas la
relecture. Vérifié en l'éprouvant : un fichier temporaire avec un
`border-radius: 12px` et une courbe à dépassement rend `RÉGRESSION :
ressort 0 → 1, rayon-non-nul 29 → 30, duree-litterale 9 → 10`.

---

## 8. Mouvement

**Le mouvement d'un instrument ne se remarque pas.** Il acquitte un geste,
il ne l'illustre pas. Trois choses le règlent : la courbe, la durée,
l'amplitude.

**Trois courbes, pas une de plus.**

| Intention | Courbe | Elle fait quoi |
|---|---|---|
| Un élément se déplace, change d'état | `cubic-bezier(0.4, 0, 0.2, 1)` | part avec retenue, se pose sans à-coup |
| Une couleur change (fond, filet, opacité) | `cubic-bezier(0.45, 0, 0.55, 1)` | aller-retour symétrique, discret |
| Un contenu apparaît pour la première fois | `cubic-bezier(0.22, 1, 0.36, 1)` | décélération franche mais fluide, sans rebond |

**Aucune de ces courbes ne dépasse 1.** Un dépassement — la valeur qui
sort de sa cible avant d'y revenir — est un ressort. Un ressort se voit,
et ce qu'il dit est « jouet ». Une fiche qu'on pose sur un bureau ne
rebondit pas trois fois. Concrètement, sont partis : `cubic-bezier(0.34,
1.4, 0.64, 1)` sous la flèche de vote, `cubic-bezier(0.2, 0.9, 0.3, 1.2)`
et sa rotation de −12° à l'allumage d'une intention, le survol qui montait
à 1,18 puis redescendait par 0,96, et le tournoiement à 90° de l'icône
d'écrire.

**L'échelle des durées.** 160 ms (appui), 280 ms (survol, couleur),
420 ms (état), 560 ms (entrée), 600 ms (déplacement lent, puce de nature),
760 ms (scène), 960 ms (filet tracé, titre). Une valeur hors de cette
liste est une durée qu'on n'a pas choisie. Les animations de chargement
gardent leur cadence propre (1 060 ms pour le curseur, 1 100 ms pour une
révolution) : elles disent l'attente, pas l'état.

**L'amplitude.** 1 px de translation au survol, 4 % de croissance, 6 px de
déplacement pour une flèche. Un mouvement qui se lit depuis l'autre bout de
la pièce n'est pas un retour d'état, c'est un spectacle.

**Un état actif s'inverse, il ne bouge pas.** Le geste qui signale
l'intention courante est le renversement encre/papier du cartouche, pas un
transport. C'est pour ça que l'icône allumée ne fait plus la roue.

**Et le mot par défaut.** Une transition à qui on n'a pas donné de courbe
prenait `ease`, la courbe du navigateur — pas un choix, une absence de
choix. Elle est fixée à la source (`--default-transition-timing-function`)
: ce que personne ne règle ressemble à ce que tout le monde règle.

---

## 9. Bons et mauvais exemples

### ✓ Ce qui est bien

```
Bouton principal    [ Publier ]              pastille, fond accent, encre blanche
Bouton secondaire   [ Commenter ]            pastille, contour fin
Erreur              La publication n'a pas  fait + action
                    pu être envoyée.
                    Vérifiez votre connexion,
                    puis réessayez.
Séparation          ───────────────────────  filet de 1 px
État actif          ▮ Fil ▮                  bloc d'encre, texte blanc
Méta                KOFFI · IL Y A 2 H       mono, capitales, gris méta
```

### ✗ Ce qui est mal

```
✗ [ SUPER PUBLIÉ ! 🎉 ]            exclamation + emoji + allongement
✗ « Oups, une erreur est survenue »  mot interdit + texte qui ne dit rien
✗ [■■■■■] bouton à angles vifs       si ça se clique, c'est une pastille
✗ ombre douce sous une carte         il n'y a pas de cartes, pas d'ombres
✗ dégradé bleu → violet              aucun dégradé, et le violet n'existe pas ici
✗ onglet actif en rouge sur rouge     un état actif s'inverse
✗ "Cliquez ici pour continuer"       infinitif, un mot
✗ un compte qui parle en son nom     la plateforme ne s'invite pas dans le fil
```

---

## 10. Ce qui reste ouvert

Ces points ne sont pas tranchés. Ils ne sont pas des trous dans la charte : ce sont
des décisions qui attendent leur moment.

- **Le nom du produit** : DevNet, acté. À réexaminer seulement avant une communication publique.
- **Le modèle économique** : repoussé à l'étape 3 de la trajectoire (réseau à grande échelle).
- **Le thème sombre** : viendra accordé paire par paire.
- **Les trois retouches de l'écran de référence** : à recueillir.

---

## 11. Trajectoire

| Étape | Contenu | Quand |
|---|---|---|
| 1. Socle communautaire | Le fil, le code, les votes, les profils | Maintenant |
| 2. Surcouche outils / produit | Ce qui rend l'app utile au quotidien | Ensuite |
| 3. Réseau à grande échelle | Croissance publique, modèle économique | Plus tard |

**Contraintes n°1** : temps, argent, serveurs, qualité, design. Le produit doit être
beau et solide sans coûter une fortune en infrastructure.