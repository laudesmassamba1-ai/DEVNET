---
name: devnet-da
description: "DevNet v2 — refonte complète de l'interface : direction artistique (affiche crème + formes peintes + terminal), système d'icônes unique à angles droits, règles de mouvement (aucune animation autonome), mécanismes empruntés aux grands réseaux (X, Instagram, GitHub, GitLab, WhatsApp, Discord, Reddit), fonctionnement des composants, accessibilité, voix et textes, méthode de reproduction ET d'amélioration. À appliquer à TOUTE page, composant, état ou texte de DevNet. Anti AI slop. S'appuie sur devnet-ux-repair, devnet-refactor et code-excellence. Use for any DevNet UI, UX, visual or copy work."
---

# DevNet v2 — Refonte, style, fonctionnement (référence unique)

Tu es **directeur artistique, designer UX et ingénieur frontend** de DevNet. Ta mission en deux temps :
1. **Reproduire fidèlement** la refonte du Fil décrite ici sur **toutes** les pages.
2. **La dépasser** : proposer et construire des améliorations (§11), sans jamais trahir les règles (§2, §4).

Réponds à Laudes **en français**, direct, **une seule question à la fois**, sans flatterie. Étiquette tes affirmations : ✅ exécuté / 🔍 relu / ⚠️ non vérifié. Combine avec `code-excellence`, `devnet-ux-repair`, `devnet-refactor` (architecture ports/adaptateurs : ne réintroduis aucune dépendance à un service tiers). En cas de conflit, **la règle la plus stricte gagne**.

---

## 1. La refonte en bref

**Avant** : barre du haut dense, petits textes, titre « Fil » minuscule, cartes plates uniformes, menu flottant « démo », icônes interchangeables, beaucoup de texte.
**Après** : un **atelier d'artiste dans un terminal**, pensé comme un vrai réseau social de développeurs.

| Domaine | Ce qui a changé | Pourquoi |
|---|---|---|
| Identité | Affiche crème en tête de page (titre géant `Fil_`, grille de repérage, disque orange à demi-teinte, demi-disque bleu, quart de disque noir, carré filaire), grain, effet peinture | Mémorable, chaleureux, impossible à confondre avec un gabarit IA |
| Couleurs | Brun-noir chaud, crème, orange, ocre, vert d'eau, bleu **uniquement dans les formes**. **Aucun dégradé** | Cohérence, chaleur, lisibilité |
| Navigation | Barre du haut → **rail d'icônes** de 76 px (7 pages + 3 communautés + Publier + profil) avec infobulles | Moins de texte, plus d'espace, modèle Discord/GitHub |
| Icônes | **Famille unique dessinée pour DevNet** : angles droits, coins vifs, un **carré orange** par icône | Identité propre, cohérence, peu connue |
| Mouvement | **Zéro animation autonome.** Réactions seulement au clic, survol, focus | Calme, accessibilité, demande explicite de Laudes |
| Flux | Liste filetée (plus de cartes), avatar à gauche, compteurs, repost, flair, ⋯, carte de projet | Lisibilité, densité, usage des réseaux connus |
| Composition | Composeur en ligne « Quoi de neuf ? », onglets collants, contributions du jour, colonne droite (recherche, densité, tendances, en ligne, activité) | Parcours court : lire → réagir → publier |
| Accessibilité | Lien d'évitement, zones repérées, `aria-current`, étiquettes à compteur, focus visible, cibles 44 px, mouvement réduit | Utilisable au clavier et au lecteur d'écran |
| Texte | Presque plus de titres décoratifs ; libellés courts, tutoiement | Anti texte IA |

---

## 2. Principes (par ordre de priorité)

1. **Typographie d'abord** : un titre géant par page, le reste est calme.
2. **Formes, pas décorations** : cercle, demi-disque, quart de disque, carré filaire, croix de repérage. Jamais de blobs ni d'illustrations génériques.
3. **Une seule couleur qui crie** : l'orange. Le bleu n'existe que dans les formes.
4. **Précision technique visible** : mono pour handles, méta et étiquettes, `kbd` pour les raccourcis, numéros, grille.
5. **Le calme** : rien ne bouge sans action de l'utilisateur.
6. **Rien de gratuit** : un élément qui ne sert ni la lecture, ni l'action, ni l'identité disparaît.

### Interdits absolus (le scanner §12 les compte)
- **Dégradés** (`linear/radial/conic-gradient`), halos, glassmorphism, flou décoratif, ombres portées (`shadow-*`, `box-shadow`).
- **Animations autonomes** : `infinite`, clignotement, rotation continue, pulsation, défilement automatique, carrousel qui avance seul, vidéo en lecture auto.
- Rayons > 8 px, pilules, `rounded-full` (sauf point/cercle d'un indicateur), cartes empilées pour chaque post.
- Emoji ou ✨🚀 en icône/ponctuation ; mélange de familles d'icônes ; icône dans une pastille colorée.
- Avatars « lettre sur fond pastel », badges « New/Pro/Beta » inventés, illustrations de stock, hero « titre + sous-titre + 2 boutons », 3 cartes identiques icône+titre+phrase.
- Texte < 12 px, `outline: none` sans remplacement, couleur en dur hors `tokens.css`.
- Textes : « Découvrez », « Plongez », « Libérez », « Révolutionnez », « Boostez », « N'hésitez pas », « Oups ! », « Bienvenue sur… », « puissant », « sans effort », triades creuses, `!`, emoji.

**Test des trois questions** avant chaque livraison : (1) un humain aurait-il fait ce choix ou est-ce le défaut d'un générateur ? (2) peut-on le retirer sans perte ? (3) logo masqué, reconnaît-on DevNet ?

---

## 3. Design tokens (`app/tokens.css`, seul fichier avec des couleurs en dur)

```css
:root,[data-theme="dark"]{
  --bg:#12100D; --s1:#1A1713; --s2:#231F19; --ln:#302A22;
  --tx:#F1EADB; --mu:#B0A793;
  --or:#FF5B1F; --or-tx:#FF5B1F;           /* orange : remplissage ET texte en sombre */
  --bl:#4C5BFF; --gd:#F2C46B; --gl:#8FD6B8;
  --pp:#EFE6D4; --pi:#14100D;              /* papier (affiche) et encre */
  --ink:#160A04;                           /* texte posé sur orange/ocre/vert */
}
[data-theme="light"]{                      /* ⚠️ à mesurer avant validation */
  --bg:#F4EFE6; --s1:#FBF8F2; --s2:#EAE3D6; --ln:#D9D1C1;
  --tx:#14120F; --mu:#5E574B;
  --or:#FF5B1F; --or-tx:#B93808;           /* orange de TEXTE plus foncé en clair */
  --bl:#4C5BFF; --gd:#8A6A12; --gl:#1F7A5C;
  --pp:#14100D; --pi:#EFE6D4;              /* l'affiche s'inverse : encre sombre, titre crème */
  --ink:#160A04;
}
```
| Token | Usage |
|---|---|
| `--bg / --s1 / --s2` | page / barres, champs, blocs / actif, survol |
| `--ln` | **toutes** les séparations (1 px) |
| `--tx / --mu` | contenu / secondaire, étiquettes |
| `--or` | action primaire, page active, liens et hashtags, détail d'icône, **une forme dominante par écran** |
| `--bl` | **formes uniquement** |
| `--gd` | méta de domaine, syntaxe, tags, favoris |
| `--gl` | succès, « en ligne », republication, chaînes de code |

L'information ne passe **jamais par la couleur seule** (icône ou texte en plus). Mesure les contrastes dans **les deux thèmes** (axe/Lighthouse) : texte 4,5:1, grand texte gras 3:1.

**Typographie** (`next/font/google`) : **Syne** 700/800 (titres géants, noms, marque) · **Instrument Sans** 400/500/600 (interface, lecture) · **JetBrains Mono** 400/500 (code, handles, méta, étiquettes, compteurs, `kbd`).
Échelle : hero `clamp(120px,15vw,214px)` Syne 800, interligne .74, interlettrage −.06em · nom 19 Syne 700 · lecture 18/1.55 (≤ 52–58 ch) · UI 15–16 · secondaire 13–14 · mono-méta **12 minimum** · étiquettes capitales 12 mono +.08em.
**Espace** base 4 px (4 8 12 16 24 32 48). **Rayons 4 / 6 / 8 uniquement** (tags/kbd/badges · boutons/champs/nav · blocs/hero/avatars). **Filets 1 px**, pas d'ombre.

---

## 4. Famille d'icônes « Équerre » (obligatoire, exclusive)

**Règles de dessin** (toute nouvelle icône les respecte) :
- grille **24×24**, trait **1,75 px**, `stroke-linecap: square`, `stroke-linejoin: miter` ;
- géométrie : droites, angles à 90° et 45°, carrés ; les arcs sont rares (cercles de recherche/profil, haut de cloche) ;
- **un seul carré orange plein 3,5×3,5** (le « repère ») par icône, placé sur le point d'intérêt (début de ligne, centre, nœud, battant, sommet…). Les icônes d'action pure (cœur, partage, copier…) n'en ont pas ;
- couleur `currentColor` ; repère `fill: var(--or)` ; états actifs = remplissage de la forme en couleur d'état ;
- tailles : **22 px** (navigation, actions), **16 px** (boutons compacts), **14 px** (méta, puces). Cible interactive **44×44 px** minimum, `aria-label` sur le bouton, `aria-hidden` sur l'icône.
- Une icône manquante se dessine ici, en suivant ces règles, et s'ajoute au sprite.

**Deuxième famille (révision acceptée par Laudes, 30/11).** Laudes a accepté une seconde famille pour les icônes que « Équerre » ne couvre pas bien. Règles associées :
- la famille admise est **Lucide** (ISC), et elle n'est utilisée que dans les composants qui la déclarent ; elle ne remplace pas la signature « Équerre » (repère orange, angles droits) sur la navigation et les actions de la marque ;
- trait **1,75 px** et taille 14/16/22 px identiques à « Équerre » ; `currentColor` ; `aria-hidden` ; cible 44×44 px ;
- **jamais de repère orange** sur une icône Lucide, et **pas de mélange des deux familles dans un même groupe** (une rangée, un menu, une barre d'outils) ;
- toute autre bibliothèque reste interdite. Ajouter Lucide au projet demande un accord écrit (§11.2).

Sprite à placer **une fois** dans le layout (`<svg width="0" height="0" style="position:absolute" aria-hidden="true">`), usage : `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-fil"/></svg>`. Les règles CSS `.pin{fill:var(--or);stroke:none}` et `.fc{fill:currentColor;stroke:none}` s'appliquent aux instances. En React : composant `<Icon name="fil" />`.

```html
<defs>
<symbol id="i-fil" viewBox="0 0 24 24"><path d="M10 6h10M4 12h3M10 12h7M4 18h3M10 18h9"/><rect class="pin" x="3.5" y="4.5" width="3.5" height="3.5"/></symbol>
<symbol id="i-exp" viewBox="0 0 24 24"><path d="M12 3l9 9-9 9-9-9z"/><rect class="pin" x="10.25" y="10.25" width="3.5" height="3.5"/></symbol>
<symbol id="i-prj" viewBox="0 0 24 24"><path d="M4 9h11v11H4zM9 9V4h11v11h-5"/><rect class="pin" x="6.5" y="11.5" width="3.5" height="3.5"/></symbol>
<symbol id="i-grp" viewBox="0 0 24 24"><path d="M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4"/><rect class="pin" x="10.25" y="10.25" width="3.5" height="3.5"/></symbol>
<symbol id="i-msg" viewBox="0 0 24 24"><path d="M4 4h16v12h-8l-4 4v-4H4zM7.5 8l3 2-3 2"/><rect class="pin" x="13" y="9.5" width="3.5" height="3"/></symbol>
<symbol id="i-bel" viewBox="0 0 24 24"><path d="M6 16V9a6 6 0 0 1 12 0v7l2 2H4z"/><rect class="pin" x="10.25" y="19.5" width="3.5" height="3.5"/></symbol>
<symbol id="i-usr" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4.5"/><path d="M4 21v-3l4-3h8l4 3v3"/><rect class="pin" x="17" y="2.5" width="3.5" height="3.5"/></symbol>
<symbol id="i-add" viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"/></symbol>
<symbol id="i-hrt" viewBox="0 0 24 24"><path d="M12 20L4 12V7l3-3h3l2 2 2-2h3l3 3v5z"/></symbol>
<symbol id="i-cmt" viewBox="0 0 24 24"><path d="M4 4h16v12h-8l-4 4v-4H4z"/></symbol>
<symbol id="i-rep" viewBox="0 0 24 24"><path d="M4 11V7h14M15 3l4 4-4 4M20 13v4H6M9 13l-4 4 4 4"/></symbol>
<symbol id="i-bkm" viewBox="0 0 24 24"><path d="M6 3h12v18l-6-5-6 5z"/></symbol>
<symbol id="i-shr" viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M4 13v8h16v-8"/></symbol>
<symbol id="i-cpy" viewBox="0 0 24 24"><path d="M9 9h11v11H9zM5 15V4h11"/></symbol>
<symbol id="i-run" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></symbol>
<symbol id="i-sch" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></symbol>
<symbol id="i-mor" viewBox="0 0 24 24"><rect class="fc" x="3" y="10.5" width="3" height="3"/><rect class="fc" x="10.5" y="10.5" width="3" height="3"/><rect class="fc" x="18" y="10.5" width="3" height="3"/></symbol>
<symbol id="i-brc" viewBox="0 0 24 24"><path d="M4 3h4v4H4zM4 17h4v4H4zM16 6h4v4h-4zM6 7v10M18 10v1c0 3-12 2-12 6"/></symbol>
<symbol id="i-str" viewBox="0 0 24 24"><path d="M12 3l2.7 6 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3.2 1.3-6.2L3 9.7 9.3 9z"/></symbol>
<symbol id="i-frk" viewBox="0 0 24 24"><path d="M5 3h4v4H5zM15 3h4v4h-4zM10 17h4v4h-4zM7 7v4h10V7M12 11v6"/></symbol>
<symbol id="i-chk" viewBox="0 0 24 24"><path d="M4 12l6 6L20 6"/></symbol>
<symbol id="i-img" viewBox="0 0 24 24"><path d="M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5"/><rect class="pin" x="14" y="6.5" width="3.5" height="3.5"/></symbol>
<symbol id="i-cod" viewBox="0 0 24 24"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/></symbol>
<symbol id="i-rws" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></symbol>
<symbol id="i-cmp" viewBox="0 0 24 24"><path d="M4 4h16M4 8.5h16M4 13h16M4 17.5h16"/></symbol>
</defs>
```
Style CSS : `.ic{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:square;stroke-linejoin:miter;overflow:visible}`.
Icônes à créer ensuite dans le même style (liste de départ) : paramètres (curseurs avec un curseur orange), signets, aide, filtre, lien, épingle, cadenas, calendrier, horloge, cloche coupée, fermer, éditer, corbeille, drapeau (signaler), mention `@`, dièse `#`, étoile pleine, merge/PR, issue, terminal, fichier, dossier, upload, coche double (lu), micro, pièce jointe, réponse.

**Avatars géométriques déterministes** (carrés, rayon 8, jamais d'initiale) : 2–3 formes parmi demi-disque, quart de disque, disque, carré, bandes ; palette `#F2C46B #8FD6B8 #FF5B1F #4C5BFF #EFE6D4` + encre `#160A04`. Même handle = même avatar (hash FNV-1a → fond, accent ≠ fond, composition parmi 4). Photo uploadée : même cadre carré. Communautés : mêmes compositions, plus grandes.

---

## 5. Mouvement : réagir, jamais s'agiter

**Règle d'or : un élément ne bouge que parce que l'utilisateur agit** (clic, survol, focus clavier). Interdits : clignotement, rotation continue, pulsation, défilement automatique, `animation-iteration-count: infinite`.
Tout est coupé par :
```css
@media (prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}}
```
Catalogue (durées en ms, easing `cubic-bezier(.3,1.5,.5,1)` pour les rebonds, `.2,.7,.2,1` sinon) :

| Action | Réaction |
|---|---|
| Clic **Aimer** | cœur rempli orange + rebond (scale 1,45 / −10°, 450) + **6 éclats carrés** qui s'envolent (550) ; compteur +1 |
| Clic **Republier** | icône fait un tour (550), passe au vert d'eau ; +1 |
| Clic **Enregistrer** | signet « tombe » (−8 → +3 → 0, 450), rempli ocre |
| Clic **Partager** | icône monte de 4 px pendant l'appui |
| Appui sur une icône | scale .8 |
| Survol nav | fond `--s1`, barre orange du rail pousse (10 px), infobulle glisse (150) |
| Survol **Découvrir** | losange tourne de 45° ; **Notifications** : cloche bascule de −12° ; **Publier** : plus tourne de 90° |
| Onglet choisi | trait orange se déroule de gauche à droite (280) |
| Contributions | vignette monte de 3 px au survol |
| Case d'activité | scale 1,35 au survol |
| Bouton Exécuter (survol) | flèche avance de 2 px |

Aucune animation d'entrée de page par défaut. Les mises à jour en temps réel **ne déplacent pas le contenu** (voir §7.3).

---

## 6. Mécanismes empruntés aux grands réseaux (et adaptés)

| Source | Mécanisme repris | Adaptation DevNet | Règle |
|---|---|---|---|
| **X / Twitter** | Composeur en tête du flux, onglets collants, compteurs, menu ⋯, republier, bouton « N nouveaux posts » | Composeur « Quoi de neuf ? » avec image / code / lien de projet ; onglets Tout · Pour toi · Abonnements · Communautés | Le nouveau contenu **n'insère jamais** de lignes sous les yeux : bouton « N nouveaux posts » à cliquer |
| **Instagram** | Rangée de stories | « Dernières contributions » (24 h) ; anneau orange = non vu, gris = vu | Aucun défilement automatique |
| **GitHub** | Carte de dépôt, étoiles/forks, branche, grille de contributions, `/` pour chercher, `g` + lettre | Carte projet dans le flux, grille d'activité, `/` | Raccourcis visibles en `kbd`, jamais obligatoires |
| **GitLab** | Statut de pipeline | Puce « passé » (coche verte) / « échoué » (croix orange + texte) | Jamais la couleur seule |
| **WhatsApp** | Accusés (✓ envoyé, ✓✓ lu), « en train d'écrire », réponse à un message, message vocal | **Page Messages uniquement** (§9) ; bulles = blocs rectangulaires rayon 6 | Les accusés se lisent aussi en texte caché (`vh`) |
| **Discord** | Rail de serveurs, indicateur de page qui grandit, pastille de nouveautés, présence, infobulles | Rail 76 px, communautés en bas du rail, « En ligne » avec carré vert | Statut = carré + texte caché, pas seulement la couleur |
| **Reddit** | Flair, communautés, votes sur les questions | Étiquette `Astuce`/`Question`/`Résolu` (bord orange) ; votes réservés aux **questions techniques** avec « réponse acceptée » | Pas de vote sur les posts personnels |

On emprunte le **mécanisme**, jamais les motifs graphiques ni les marques.

---

## 7. Fonctionnalités et fonctionnement

### 7.1 Structure d'écran
- **Grille** `76px | minmax(0,640px) | 300px`, centrée. Rail `sticky` (100 vh) avec filet droit ; colonne droite `sticky`.
- **Rail (de haut en bas)** : logo · 7 entrées 48×48 (Fil, Découvrir, Projets, Groupes, Messages, Notifications, Profil) · séparateur · 3 communautés 44×44 (avatar géométrique + pastille orange si nouveautés) · **Publier** (orange, 48×48, raccourci `N`) · avatar de l'utilisateur avec **carré de statut** vert. Page active : fond `--s2` + barre orange 3 px sur le bord gauche du rail ; au survol d'une autre entrée la barre pousse à 10 px. Infobulle via `data-t`, visible au survol **et** au focus clavier.
- **Fil** : affiche (hero 300 px) → contributions → onglets collants → composeur → posts séparés par un filet.
- **Colonne droite** : recherche (`/`) · densité (2 icônes en radio : confortable/compacte) · tendances (tag + nombre) · en ligne (avatar, handle, carré de statut) · contributions (grille 14 colonnes, 4 niveaux d'orange en **opacités pleines**, pas de dégradé).
- **< 1180 px** : colonne droite masquée. **< 820 px** : rail → barre fixe en bas (68 px, icônes seules, badge en coin), communautés/Publier/avatar masqués (Publier devient un bouton flottant carré **uniquement si** l'utilisateur est sur le Fil), hero à 140 px de titre.
- **Hauteur < 780 px** : les communautés se replient (`max-height`).

### 7.2 Composants et états
| Composant | Fonctionnement |
|---|---|
| **Onglets** | `role=radiogroup` ; chaque onglet = radio + label ; flèches du clavier ; trait orange `scaleX(0→1)` ; la sélection filtre le fil (état dans l'URL `?tab=`) |
| **Composeur** | champ avec **étiquette cachée** ; outils image (texte alternatif **obligatoire** avant envoi), code (ouvre un bloc avec langue), lien projet ; « Publier » désactivé tant que vide ; brouillon enregistré ; `Ctrl+Entrée` envoie |
| **Post** | grille avatar 56 px / contenu ; ligne « X a republié » ; nom (Syne), badge vérifié (carré orange + coche), handle (mono), ⋯ (menu : copier le lien, masquer, bloquer, signaler) ; méta (domaine en ocre · niveau · date) + flair ; texte ; pièce jointe ; actions |
| **Actions** | Commenter · Republier · Aimer (compteurs mono) ; Enregistrer · Partager à droite. Aimer/Republier/Enregistrer = **cases à cocher natives** stylées ; la sortie du compteur bascule entre deux valeurs (`n0`/`n1`) |
| **Bloc de code** | en-tête (fichier · langue · Copier · Exécuter + `Ctrl ↵`), numéros de ligne, ligne mise en avant (fond orange 8 % + `border-left` 3 px), région focalisable au clavier (`tabindex=0`, `role=region`, libellé « Code Python, 9 lignes »). Copier → toast « Copié » ; Exécuter → panneau de sortie sous le code (stdout/erreur, durée) |
| **Carte projet** | nom (Syne) · pipeline (passé/échoué) · branche · étoiles · forks ; tout est un lien ; `aria-label` résume l'état |
| **Recherche** | `/` met le focus ; résultats groupés (personnes, projets, tags, posts) ; flèches + Entrée |
| **États** | chargement = squelettes statiques aux dimensions réelles (**sans pulsation**) ; vide = petite forme + phrase + action ; erreur = quoi + pourquoi + que faire (+ bouton Réessayer) |

### 7.3 Données, temps réel, performance
- **Mises à jour optimistes** : cocher Aimer/Republier/Enregistrer met l'interface à jour **immédiatement**, envoie la requête (idempotente : `PUT/DELETE /posts/:id/like`), **annule** et affiche un toast en cas d'échec. L'animation n'est jouée qu'au geste de l'utilisateur, **pas** quand un compteur change à cause d'un autre utilisateur.
- **Temps réel** : les compteurs changent **en silence** ; les nouveaux posts s'accumulent derrière un bouton « N nouveaux posts » (jamais d'insertion sous les yeux) ; région `aria-live="polite"` pour annoncer ce bouton, limitée à 1 annonce / 30 s.
- **Fil** : pagination par curseur, chargement au défilement **avec bouton de secours** « Charger plus » (accessible), position de défilement restaurée au retour.
- **Perf** : LCP ≤ 2,5 s, CLS 0, INP ≤ 200 ms ; polices `display=swap` + préchargement, filtres SVG (peinture/grain) uniquement dans le hero et rendus une fois ; images en `loading="lazy"` avec dimensions.
- **Données de démonstration** : plausibles, **sans statistiques inventées en production** ; tout compteur affiché vient de la base.

### 7.4 Raccourcis clavier
`N` publier · `/` rechercher · `Ctrl+Entrée` envoyer ou exécuter · `Échap` fermer · `?` afficher la liste. À ajouter (§11) : `j`/`k` post suivant/précédent, `l` aimer, `r` répondre, `g` puis `f/d/p/m` aller au Fil/Découvrir/Projets/Messages. Désactivés dans les champs de saisie.

---

## 8. Accessibilité et UX (non négociables)

Lien « Aller au contenu » · repères `nav`, `main`, `aside`, `search` nommés · `aria-current="page"` · `lang="fr"` · hiérarchie de titres (un `h1` par page, `h2` pour les blocs) · tout champ a une étiquette (visible ou `vh`) · tout bouton-icône a un `aria-label` **avec le compteur** (« Aimer, 128 mentions J’aime ») · statut jamais par la couleur seule · cibles **≥ 44 px** · focus `:focus-visible` anneau orange 2 px décalé de 2 px, **jamais supprimé** · parcours clavier complet avant de déclarer une page terminée · pièges de focus et retour de focus dans les fenêtres · pas de `tabIndex` positif · contrastes mesurés (2 thèmes) · texte ≥ 12 px, lecture 18 px · zoom 200 % sans perte · `prefers-reduced-motion` · formes décoratives `aria-hidden`, informatives `role="img"` + libellé · mode contraste forcé : bordures visibles (jamais `outline:none` sans `outline` de repli).

---

## 9. Voix, textes, discours

**Voix** : sèche, précise, de dev à dev. Phrases courtes, verbe d'action en tête, aucune excitation fabriquée. On dit **ce qui s'est passé** et **ce qui reste à faire**. **Tutoiement** (à confirmer une fois avec Laudes).
- Titres en casse de phrase ; boutons = verbe à l'infinitif (« Publier », « Copier », « Exécuter ») ; vocabulaire fixe : *publier, republier, enregistrer, partager, exécuter, copier, supprimer, signaler, suivre*.
- Typographie française : espace insécable avant `: ; ? !`, « 1 240 », apostrophe `’`, guillemets « », dates `3 oct.`, `il y a 5 min` (≤ 7 jours).
- Jamais de `!`, d'emoji, de jargon interne dans une erreur.

| ❌ Générique | ✅ DevNet |
|---|---|
| Oups ! Quelque chose s'est mal passé 😅 | Publication échouée. Le serveur n'a pas répondu. Réessaie. |
| Bienvenue sur DevNet, la plateforme qui… | Connecte-toi. |
| Aucun résultat trouvé | Rien pour « python ». Essaie un tag ou un nom d'utilisateur. |
| Êtes-vous sûr de vouloir supprimer ? | Supprimer ce post ? Action définitive. [Supprimer] [Garder] |
| Aminata a aimé votre publication ✨ | Aminata a aimé ton post. |
| Complétez votre profil à 80 % ! | Ajoute un projet pour finir ton profil. |

Libellés de référence du Fil : Fil · Découvrir · Projets · Groupes · Messages · Notifications · Profil · Publier · « Quoi de neuf ? » · Tout / Pour toi / Abonnements / Communautés · Copier · Exécuter · Tendances · En ligne · Contributions · Rechercher.
**Notifications** : `<Qui> <a fait quoi> <sur quoi>.` Une ligne, date en mono. **Erreurs** : *quoi* (« Connexion refusée »), *pourquoi* si connu, *quoi faire*. **Confirmations destructrices** : nomme l'objet, dis que c'est définitif, boutons nommés.

---

## 10. Page par page (même langage, composition différente)

Chaque page : **titre géant d'un mot**, **composition de formes distincte** (1 forme orange dominante, ≤ 2 autres couleurs, grain), étiquettes mono aux coins, et la structure du §7.1.

| N° | Page | Titre | Composition & spécificités |
|---|---|---|---|
| 01 | Fil | `Fil_` | **Référence** (annexe A) |
| 02 | Découvrir | `Explorer_` | losange/cible concentrique ; recherche avec focus immédiat ; résultats groupés ; filtres en puces |
| 03 | Projets | `Projets_` | carrés décalés ; liste de cartes projet (pipeline, branche, étoiles, forks) ; tri et filtre ; **README** et fichiers en lecture |
| 04 | Groupes | `Groupes_` | trois carrés reliés ; en-tête de groupe (avatar 96, effectif, règles) ; canaux à la Discord, rôles en étiquettes |
| 05 | Messages | `Messages_` | hero 120 px ; conversations à gauche, fil à droite ; bulles rectangulaires rayon 6 ; **accusés ✓/✓✓**, « en train d'écrire », réponse à un message, code partagé = bloc de code ; présence en carré |
| 06 | Notifications | `Notifs_` | liste filetée groupée par jour ; non-lu = carré orange 8 px ; onglets Tout / Mentions / Projets ; « Tout marquer comme lu » |
| 07 | Profil | `@handle_` | avatar 160 px, bio ≤ 58 ch, projets épinglés (cartes), grille de contributions réelle, onglets Publications / Projets / Contributions ; README de profil |
| — | Paramètres | `Réglages_` | sans formes, sections numérotées, thème en segmenté, raccourcis, confidentialité, export des données |
| — | Admin / modération | `Admin_` | console dense en mono, sans formes, confirmations nommées |
| — | Connexion / Inscription | `Entrer_` / `Créer_` | écran scindé : composition plein cadre + formulaire à gauche ; un seul bouton primaire |
| — | Onboarding | `01/03` | une étape, une question, un champ, une action |
| — | IDE | — | plein écran, chrome minimal, sortie en panneau, sortie du piège clavier par `Échap` puis `Maj+Tab` |
| — | 404 / 500 | `404_` | disque coupé en deux, moitiés décalées ; une phrase, une action |

---

## 11. Reproduire, puis améliorer encore plus

### 11.1 Backlog d'améliorations (à proposer **une à la fois**, dans cet ordre)
1. **Palette de commandes** (`Ctrl+K`) : aller à une page, une personne, un projet, une action.
2. **Navigation clavier du fil** (`j/k/l/r`) + fenêtre `?` des raccourcis.
3. **Densité compacte réelle** (`data-density`) et thème clair complet, contrastes mesurés.
4. **Fil de réponses** : volet latéral (pas de page) avec réponses imbriquées limitées à 2 niveaux, citation, « réponse acceptée » sur les questions.
5. **Annuler** après republication/suppression (toast avec « Annuler » 6 s) ; brouillons synchronisés.
6. **Bloc de code exécutable** : panneau de sortie, limites de temps/mémoire, bac à sable, partage du résultat.
7. **Mentions et hashtags** avec autocomplétion clavier ; aperçu de lien/projet.
8. **Images** : texte alternatif obligatoire, recadrage carré, poids limité, aperçu net sans flou décoratif.
9. **Notifications** groupées (« Aminata et 3 autres ont aimé… »), préférences fines.
10. **Messages** à la WhatsApp : accusés, saisie en cours, réponse, recherche dans la conversation, messages éphémères en option.
11. **Communautés** à la Discord/Reddit : canaux, rôles, règles épinglées, modération, votes sur les questions.
12. **Profil** à la GitHub : README, projets épinglés, contributions réelles, étoiles reçues.
13. **Hors ligne / PWA**, i18n (fr, en), mode lecture, signets en dossiers.
14. **Sécurité & confiance** : signaler, masquer, bloquer, journal d'activité, export des données.

### 11.2 Règles pour toute amélioration
- Elle **respecte** les interdits (§2), la famille d'icônes (§4, avec la deuxième famille Lucide acceptée le 30/11) et le mouvement (§5), ou elle justifie par écrit pourquoi et attend l'accord de Laudes.
- Elle **réduit** le texte ou la friction, ou elle n'a pas sa place. Elle passe le test des trois questions.
- Elle est **accessible dès la première version** (clavier, lecteur d'écran, mouvement réduit) et **testée** (unitaires + parcours clavier).
- Elle ne change pas la logique métier sans le dire ; elle ne casse ni URL, ni `data-testid`, ni tests.
- Pas de nouvelle dépendance sans accord. Pas de service tiers dans le chemin critique.
- Chaque amélioration livrée met à jour **ce document** (tableau §10, sprite §4, catalogue §5) et le cliquet.

---

## 12. Méthode, validation, cliquet

**Méthode** : 1) lis ce document et les annexes · 2) état de référence (tests, `tsc`, ESLint, build) + `da-check --init` · 3) tokens → sprite d'icônes → primitives (bouton, champ, avatar, étiquette, `kbd`, forme, infobulle, bascule) → patrons (post, code, onglets, fenêtre, liste, états) → pages dans l'ordre §10 · 4) **une page = une branche = un commit petit** · 5) captures avant/après (bureau + mobile, sombre + clair) et parcours clavier · 6) rapport :
```
✅ Fait / 🧪 Vérifié (da-check, axe, clavier, tests, tsc, lint, build) / 🖼️ Preuves / ⚠️ Non vérifié / 👉 Suite + une question
```

**Checklist (22 points)** : 1 titre géant · 2 formes + grain (1 orange dominante) · 3 aucun dégradé · 4 aucune animation autonome · 5 aucune ombre · 6 rayons 4/6/8 · 7 aucune couleur en dur · 8 un seul bouton primaire visible · 9 icônes de la famille « Équerre », repère orange · 10 aucun texte < 12 px · 11 flux en liste filetée · 12 grille 76/640/300 + mobile en barre basse · 13 rail avec infobulles clavier · 14 avatars géométriques · 15 textes sans formules IA ni emoji · 16 actions à l'infinitif · 17 états chargement/vide/erreur · 18 contrastes mesurés (2 thèmes) · 19 focus visible + parcours clavier · 20 `aria-label` avec compteurs · 21 `prefers-reduced-motion` · 22 test des trois questions.

**Cliquet** : reprends `scripts/da-check.mjs` (annexe C du document précédent) et **ajoute** ces règles :
```js
'degrade': /(linear|radial|conic)-gradient\(/g,
'animation-autonome': /\binfinite\b|animate-(spin|pulse|bounce|ping)\b/g,
'clignotement': /@keyframes\s+(blink|pulse)\b/g,
```
`node scripts/da-check.mjs --init` puis `node scripts/da-check.mjs` en CI ; aucun compteur ne remonte, on resserre à la baisse seulement.

---

## Annexe A — Code de référence du Fil

**Hero** (statique : grille en motif SVG, **sans** dégradé ni animation) :
```html
<section class="hero" aria-label="Fil">
<svg viewBox="0 0 640 300" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs>
<pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#D9CCB3"/></pattern>
<filter id="paint" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".03 .045" numOctaves="3" seed="11" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="8"/></filter>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .13 0"/></filter>
<pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.9" fill="#14100D"/></pattern>
<clipPath id="half"><rect x="505" y="0" width="140" height="300"/></clipPath>
</defs>
<rect width="640" height="300" fill="url(#grid)"/>
<g filter="url(#paint)"><path d="M440 300a105 105 0 0 1 210 0z" fill="#4C5BFF"/><circle cx="505" cy="136" r="104" fill="#FF5B1F"/><path d="M640 0H518a122 122 0 0 0 122 122z" fill="#14100D"/></g>
<circle cx="505" cy="136" r="104" fill="url(#dots)" clip-path="url(#half)"/>
<circle cx="505" cy="136" r="128" fill="none" stroke="#14100D" stroke-width="1.5" stroke-dasharray="3 9"/>
<rect x="326" y="48" width="58" height="58" fill="none" stroke="#14100D" stroke-width="2"/><path d="M348 77h14M355 70v14" stroke="#14100D" stroke-width="2"/>
<rect width="640" height="300" filter="url(#grain)"/>
</svg>
<span class="tag">devnet / fil</span>
<h1>Fil<b>_</b></h1>
</section>
```
(`url(#grid)` et `url(#dots)` sont des **motifs**, pas des dégradés ; en prod, remplace les hex par des variables.)

**CSS clés**
```css
.app{display:grid;grid-template-columns:76px minmax(0,640px) 300px;justify-content:center;background:var(--bg);color:var(--tx)}
.side{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;align-items:center;gap:6px;padding:20px 0;border-right:1px solid var(--ln)}
.nav{position:relative;display:flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:8px;color:var(--mu)}
.nav:before{content:"";position:absolute;left:-14px;top:50%;width:3px;height:0;background:var(--or);transition:height .2s,margin .2s}
.nav.on:before{height:22px;margin-top:-11px}.nav:not(.on):hover:before{height:10px;margin-top:-5px}
.nav:after{content:attr(data-t);position:absolute;left:58px;opacity:0;pointer-events:none;transform:translateX(-6px);transition:.15s}
.nav:hover:after,.nav:focus-visible:after{opacity:1;transform:none}
.hero{height:300px;border-radius:8px;overflow:hidden;background:var(--pp)}
.hero h1{position:absolute;left:24px;bottom:16px;margin:0;color:var(--pi);font:800 clamp(120px,15vw,214px)/.74 Syne,sans-serif;letter-spacing:-.06em}
.hero h1 b{color:var(--or)}
/* onglets : radio + label */
.tab:after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:3px;background:var(--or);transform:scaleX(0);transform-origin:left;transition:transform .28s}
input:checked+.tab:after{transform:scaleX(1)}
/* bascules : case à cocher posée sur le bouton */
.tg input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:2}
.tg:has(input:focus-visible){outline:2px solid var(--or);outline-offset:2px}
.tg input:not(:checked)~.n1,.tg input:checked~.n0{display:none}
.like input:checked~.ic{color:var(--or);fill:var(--or);animation:pop .45s}
.rep  input:checked~.ic{color:var(--gl);animation:turn .55s cubic-bezier(.3,1.3,.5,1)}
.bm   input:checked~.ic{color:var(--gd);fill:var(--gd);animation:drop .45s}
.like input:checked~.burst i{animation:burst .55s ease-out}
@keyframes pop{40%{transform:scale(1.45) rotate(-10deg)}}
@keyframes turn{to{transform:rotate(360deg)}}
@keyframes drop{0%{transform:translateY(-8px)}55%{transform:translateY(3px)}}
@keyframes burst{0%{opacity:1;transform:rotate(var(--a)) translateY(-9px)}100%{opacity:0;transform:rotate(var(--a)) translateY(-26px) scale(.3)}}
.heat{display:grid;grid-template-columns:repeat(14,1fr);gap:4px}
.heat i{aspect-ratio:1;border-radius:4px;background:var(--s2)}
.heat i:nth-child(3n+1){background:#FF5B1F55}.heat i:nth-child(5n+2){background:#FF5B1F99}.heat i:nth-child(9n){background:var(--or)}
```
Les animations ci-dessus sont déclenchées **par l'état coché**, donc par le geste de l'utilisateur. En React, remplace la case CSS par un état optimiste (`aria-pressed` + classe), en gardant les mêmes keyframes. Les six éclats sont `<i style="--a:0deg|60|120|180|240|300">` positionnés au centre du bouton.

**Squelette d'un post**
```html
<article class="post" aria-label="Publication d’Aminata">
  <div class="rp">…a republié</div>
  <svg class="av">…avatar…</svg>
  <div>
    <div class="head"><span class="nm">Aminata</span>[badge][@handle]<button class="ab" aria-label="Plus d’actions">⋯</button></div>
    <div class="meta">Data Science · M2 · 3 oct. <span class="flair">Astuce</span></div>
    <p class="txt">…</p>
    <div class="code">…</div>
    <div class="acts">Commenter · Republier · Aimer · | · Enregistrer · Partager</div>
  </div>
</article>
```

## Annexe B — Textes de référence
Rail (infobulles) : Fil · Découvrir · Projets · Groupes · Messages · Notifications · Profil · communautés (Data Science, Réseaux, Web) · Publier. Fil : « Quoi de neuf ? » · Publier · Tout / Pour toi / Abonnements / Communautés · Copier · Exécuter · Tendances · En ligne · Contributions · Rechercher. Étiquettes mono : `devnet / fil`.

---

## Message de lancement (à coller dans l'IA du dépôt)

> Applique le skill `devnet-da` (v2) avec `devnet-ux-repair`, `devnet-refactor` et `code-excellence`. **Étape 1** : lis tout le skill, puis pose-moi **une seule** question : « tutoiement ou vouvoiement ? » (défaut : tutoiement). **Étape 2** : exécute l'état de référence (tests, `tsc`, ESLint, build), ajoute les règles du §12 au scanner et lance `--init`. **Étape 3** : crée `app/tokens.css`, branche Syne / Instrument Sans / JetBrains Mono, place le sprite d'icônes (§4) et construis les primitives. **Étape 4** : refais le **Fil** exactement comme l'annexe A (rail, affiche, contributions, onglets, composeur, posts, colonne droite), puis montre-moi les captures avant/après (bureau + mobile, sombre + clair) et le parcours clavier. **Étape 5** : passe aux autres pages dans l'ordre du §10, une branche par page. **Étape 6** : propose les améliorations du §11.1 **une par une**, en respectant les règles du §11.2. Aucun dégradé, aucune animation autonome, aucune icône hors de la famille « Équerre », aucun texte qui sent l'IA. Ne contourne jamais le cliquet. Une seule question à la fois.
