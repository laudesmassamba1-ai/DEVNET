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
| `pop` | feedback | Fondu d'un compteur quand sa valeur change. |
| `lift` | feedback | Élévation au survol. |
| `press` | feedback | Aucun déplacement : la réponse vient de `Trace`. |
| `spin` | feedback | Rotation continue : chargement uniquement. |
| `pulse` | feedback | Opacité pulsée : chargement et présence. |
| `breathe` | hiérarchie | Respiration discrète d'un état actif. |
| `scan` | feedback | Balayage vertical : chargement. |
| `burst` | plaisir | Éclat d'une réaction ou d'un sticker posé. |
| `deny` | feedback | Refus : un fondu bref. |
| `sheet` | orientation | Montée d'une feuille depuis le bas. |
| `veil` | hiérarchie | Assombrissement du voile derrière une feuille. |

## Utilitaires CSS (`mo-*`)

| Utilitaire | But | Notes |
|---|---|---|
| `mo-exit` | feedback | Sortie. |
| `mo-pop` | feedback | Valeur qui change. |
| `mo-press` | feedback | Cible tactile, sans déplacement. |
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

## Le trait : le système de mouvement de l'application

Une seule idée, tirée du logo : **un trait**. Il se dessine, il change de forme,
il laisse un sillage. Une chose ne clignote pas, ne tremble pas, ne s'enfonce
pas et ne penche pas pour attirer l'œil : elle devient ce qu'elle doit être,
puis se pose.

| Geste | But | Ce qu'il fait | Où |
|---|---|---|---|
| `SlideMark` | orientation | Le repère d'une barre court jusqu'à l'onglet choisi et laisse un sillage qui s'affine. Il part au clic, avant la page. | `components/flamme/SlideMark.tsx` |
| `Sillage` | orientation | Un voile de couleur, sans bord franc, traverse l'écran dans le sens de la section ouverte. | `components/flamme/Sillage.tsx` |
| `Trace` | feedback | Un trait part du point touché et fait le tour du bouton. Le bouton ne bouge pas ; s'il change de largeur, le trait suit. | `components/flamme/Trace.tsx` |
| `Swap` | feedback | Un libellé devient le suivant : les lettres communes voyagent, les chiffres roulent dans le sens du compte. | `components/flamme/Swap.tsx` |
| `bloomIn`, `bloomOut` | orientation | Un bouton devient la feuille, ou la salle, qu'il ouvre ; elle y retourne en se fermant. | `lib/ui/bloom.ts` |
| Morphing d'icône | feedback | Une icône devient l'autre point par point : plus et coche, micro et envoi. | `lib/ui/morph.ts` |
| Remplissage (`.fx-ic__fill`) | feedback | Voter ou garder remplit l'icône depuis le bas ou le haut. | `components/flamme/FxIcon.tsx` |
| Logo | orientation | Le contour du « D » se trace, la matière le remplit, le chevron se découpe. | `components/Logo.tsx`, `LoadingLogo.tsx` |
| `VoiceLine` | feedback | La ligne d'un direct prend la forme de l'onde réellement entendue. Droite quand personne ne parle. | `components/live/VoiceLine.tsx` |
| `Chemin` | feedback | Valider un jour de cours allonge le trait jusqu'au suivant. | `components/shift180/Chemin.tsx` |
| Coche d'un exercice (`s18-trace`) | feedback | Le trait de la coche se dessine quand un contrôle réussit. | `components/shift180/Results.tsx` |
| `Diplome` | plaisir | Le motif du certificat, unique pour chaque code, se trace anneau par anneau à l'ouverture. | `components/shift180/Diplome.tsx` |
| `Courbe` | feedback | Les jours validés se tracent de gauche à droite, puis se parcourent. | `components/shift180/Courbe.tsx` |
| `LiveSparks` | plaisir | Les réactions d'un direct montent en ondulant, sans grossir ni tourner. Elles sont clonées hors de React : cent cœurs ne redessinent pas la salle. | `components/live/LiveSparks.tsx` |
| Parts d'un sondage | feedback | Chaque part entre par la gauche et glisse jusqu'à sa place quand le compte change ; ses coins restent ronds. | `RoundCard.tsx`, `app/dn-direct.css` |
| Temps d'une manche | hiérarchie | Un trait se retire d'un bord à l'autre pendant la durée exacte de la manche. | `RoundCard.tsx` |
| Juste ou faux | feedback | Le cercle se trace, puis la coche ou la croix. | `RoundCard.tsx` |
| Nuage de mots | orientation | Un mot nouveau monte ; quand un mot grossit, ses voisins glissent vers leur nouvelle place. | `RoundCard.tsx` |
| `RoundMark` | orientation | Le dessin d'une manche retrace son trait au survol, une fois. | `RoundMark.tsx` |
| Régie flottante | orientation | Elle suit le doigt, finit son élan et se range au bord. De la pastille au panneau, elle s'ouvre depuis sa place. | `useFloat.ts`, `RemotePanel.tsx` |
| Audience d'un direct | plaisir | Dans le bilan, la courbe se trace du début à la fin. | `LiveEnd.tsx` |
| `PullLine` | feedback | Tirer vers le bas plie une corde sous le doigt ; elle épaissit et vibre à bout de course, puis oscille deux fois quand on lâche. | `components/flamme/PullLine.tsx` |
| Appel qui sonne | état | Un contour à lobes tourne lentement autour de l'avatar. Il ne bat pas et ne clignote pas. | `components/calls/CallStage.tsx` |

Ce qui joue pendant une navigation n'anime que `transform` et `opacity` : la
page suivante se charge au même moment.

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
