# Mouvement — catalogue et buts (MO-06)

Chaque animation de DevNet est listée ici avec **un but**. Pas de but, pas
d'animation. Les durées et courbes viennent des tokens de
`app/globals.css` (`--d-instant`, `--d-fast`, `--d-base`, `--d-slow`,
`--d-enter`, `--d-scene`, `--d-trait`, `--ease-*`) : aucune valeur en dur
dans un composant (MO-01).

L'échelle : 160 ms (appui), 280 ms (survol, couleur), 420 ms (état),
560 ms (entrée), 600 ms (déplacement lent), 760 ms (scène), 960 ms (trait
qui se trace). La puce de nature d'une publication se déploie sur 600 ms
et ne change que de 12 % de largeur : elle accompagne le survol, elle ne
le signale pas.

**Buts** : *feedback* (confirmer une action), *orientation* (d'où vient /
où va un élément), *hiérarchie* (guider l'attention), *plaisir* (rare,
mérité).

## Rôles du composant `Motion`

| Rôle | But | Ce qu'il fait |
|---|---|---|
| `fade` | orientation | Fondu simple, texte secondaire. |
| `slide` | orientation | Ascension + fondu : un contenu qui arrive. |
| `rise` | orientation | Ascension avec léger recul, panneaux et cartes. |
| `scale` | orientation | Apparition par l'échelle, surfaces (feuille, carte). |
| `soft` | hiérarchie | Émergence par le flou, surfaces uniques (héros, en-tête). |
| `rotate` | plaisir | Entrée à 4°, marques et prompts. |
| `exit` | feedback | Retrait d'un élément qui disparaît. |
| `pop` | feedback | Rebond d'un compteur quand sa valeur change. |
| `lift` | feedback | Élévation au survol. |
| `press` | feedback | Compression au clic. |
| `spin` | feedback | Rotation continue : chargement uniquement. |
| `pulse` | feedback | Opacité pulsée : chargement et présence. |
| `breathe` | hiérarchie | Respiration discrète d'un état actif. |
| `scan` | feedback | Balayage vertical : chargement. |
| `burst` | plaisir | Éclat d'une réaction ou d'un sticker posé. |
| `deny` | feedback | Refus : deux secousses, sans déplacement final. |
| `sheet` | orientation | Montée d'une feuille depuis le bas. |
| `veil` | hiérarchie | Assombrissement du voile derrière une feuille. |

## Utilitaires CSS (`mo-*`)

| Utilitaire | But | Notes |
|---|---|---|
| `mo-exit` | feedback | Sortie. |
| `mo-pop` | feedback | Valeur qui change. |
| `mo-press` | feedback | Cible tactile : compression de 1 px. |
| `mo-lift` | feedback | Survol d'une surface actionnable. |
| `mo-burst` | plaisir | Média qui se pose (sticker, GIF). |
| `mo-deny` | feedback | Refus. |
| `mo-sheet` | orientation | Feuille du bas. |
| `mo-veil` | hiérarchie | Voile de feuille. |
| `mo-msg-in` | orientation | Bulle reçue (arrive par la gauche). |
| `mo-msg-in-alt` | orientation | Bulle envoyée (arrive par la droite). |
| `mo-spin` | feedback | Chargement. |
| `mo-pulse` | feedback | Chargement (squelette). |
| `mo-breathe` | hiérarchie | État actif. |
| `mo-shimmer` | feedback | Chargement (squelette) : un reflet balaie le bloc de gauche à droite — la direction dit *où regarder*, la pulsation seule ne dit rien. Indicateur de chargement uniquement. |
| `mo-scan` | feedback | Chargement (balayage). |
| `mo-pre` | — | Neutralise l'animation avant hydratation. |
| `mo-tab-mark` | orientation | Repère de l'onglet actif dans la barre du bas : il se dresse une fois, puis reste. |

## `app/dn-motion.css` : calme, par transformation

Une chose ne se déplace pas pour attirer l'œil : elle change de forme, de
teinte ou d'opacité, là où elle est. Rien ne bouge au survol, rien ne rebondit,
rien ne penche. Seul le repère d'une barre voyage, parce qu'il dit où l'on est.

| Geste | But | Ce qu'il fait |
|---|---|---|
| `SlideMark` | orientation | Le repère d'une barre glisse jusqu'à l'onglet choisi, en 380 ms, sans dépassement. `clip-path`. |
| `MorphIcon` | feedback | Une icône devient l'autre point par point (`d`) : micro et flèche d'envoi, lecture et pause. 360 ms. |
| `IconMotion` (`data-live`) | feedback | Une icône dont le dessin change après un clic se fond sur place. 280 ms. |
| `lg-loading`, `lg-open` | orientation | Le `>` du logo s'efface et revient pendant un chargement ; il se découvre une fois à la connexion. |
| `data-vt="mode"` | orientation | Clair et sombre se fondent l'un dans l'autre. 400 ms. |
| `casc`, `badge--pop` | orientation, feedback | Une liste ou un compteur apparaît par opacité seule. |
| `dm-form` | feedback | Un message neuf se forme depuis son coin, échelle .95 à 1. |
| `.vw__row--on` | feedback | L'onde d'une note vocale se remplit à mesure qu'on l'écoute, à la position réelle du son. |
| `.fw` | feedback | « Suivre » se fond dans « Suivi ». |

La section 8 du fichier redéfinit, sous leur nom, les anciennes images clés
(`dn-pop`, `dn-rise`, `sv-*`, `msgIn*`…) pour qu'elles se fondent elles aussi.

Tous s'effacent sous `prefers-reduced-motion` et `data-reduce-motion`.

## Règles tenues par `verify:ui`

- Aucune boucle `infinite` hors indicateur de chargement (MO-05) :
  `ui-lint` échoue sinon. `mode-live` bat trois fois puis se tait.
- Aucune animation de `width`, `height`, `top`, `left`, `margin`,
  `padding` (MO-02) : `ui-lint` échoue. Les déplacements passent par
  `transform`.
- Aucune couleur en dur dans un composant (DS-01) : les lueurs et anneaux
  sont des tokens (`--glow-signal`, `--shadow-avatar-ring`,
  `--color-signal-soft`).
- `prefers-reduced-motion` coupe les animations non essentielles
  (`app/globals.css`, bloc mouvement réduit) — vérifié à la main, test
  Playwright à brancher (voir `docs/ui/defects.md`, dette de mesure).
- Une animation ne dépasse pas 1 s hors célébration unique (MO-05).

## Dette connue

- Le niveau de mouvement **est surchargeable dans les réglages** depuis
  l'ajout des trois niveaux Sobre / Essentiel / Standard (`Mouvement de
  l'interface`, page Réglages) : `sobre` porte `data-reduce-motion`,
  `essentiel` coupe l'ambiance continue via `data-motion-level`.
- Les tests Playwright de mouvement existent (`tests/e2e/motion.spec.ts`) :
  boucles décoratives coupées sous mouvement réduit, transitions courtes,
  `mo-pre` levé (aucune carte invisible), niveau essentiel appliqué.
  Reste à brancher un test par **niveau** sur plus d'un écran (aujourd'hui
  : fil et Découvrir).
