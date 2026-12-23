# Analyse du prototype de référence — `design-reference/devnet-reference.html`

Référence visuelle officielle de DEVNET (2026-12-23). Source : copie de `.impeccable/mocks/prototype/index.html` (130 Ko, autonome). L'app doit acquérir cette identité ; le dépôt reste la source de vérité fonctionnelle.

## 1. Identité visuelle

« Le réseau des développeurs africains, avec le code au milieu de la conversation » : papier chaud (clair) ou noir profond (sombre), accents flamme, le code comme contenu premier (bloc sombre coloré au centre des publications), vie sociale (stories, lives, salons) traitée avec la même intensité visuelle. Ton : chaleureux, mature, technique. Jamais SaaS, jamais Bootstrap, jamais violet.

## 2. Palette (variables CSS exactes du prototype)

Clair (`:root`, thème par défaut) et sombre (`.app[data-theme=dark]`) :

| Jeton | Clair | Sombre | Usage |
|---|---|---|---|
| --canvas | #F6F5F3 | #0D0E10 | fond |
| --card | #FFFFFF | #15171A | cartes |
| --raised | #EFEDE9 | #1D2024 | chips, pills, survols |
| --sunk | #E8E5E0 | #111215 | champs, zones enfoncées |
| --line / --line2 | #E4E0DA / #CFC9C0 | #272A30 / #363A42 | filets |
| --tx / --tx2 / --tx3 | #141210 / #4A4642 / #6A655F | #F4F4F5 / #AAAFB7 / #878D96 | texte |
| --p (primaire) | #FF7A45 | #FF7A45 | actions primaires |
| --onp | #241007 | #241007 | texte sur primaire |
| --ptx | #C2410C | #FF8F5E | primaire texte sur fond |
| --psoft | rgba(255,122,69,.14) | rgba(255,122,69,.15) | fond primaire doux |
| --c (secondaire) | #D61F4B | #FF4D6D | live, urgent, non-lus |
| --a (tertiaire) | #E09B00 | #FFC53D | niveaux, XP, défi |
| --g (succès) | #12A15A | #3DDC84 | validé, présence |
| --me / --metx | #FFE1D3 / #1A0B05 | #4A2213 / #FFF1EA | bulles envoyées |
| --code | #F6F9F8 | #0A1113 | fond blocs de code |
| --kw --str --fn --num --com | (voir fichier) | (voir fichier) | coloration syntaxique |

Dégradé signature : `--flame: conic-gradient(from var(--ang),#FF7A45,#FF3D7F,#FFC53D,#FF7A45)` et `--flameL` (linéaire). Réservé aux éléments vivants : anneau de story non vue (animé via `--ang` et `@keyframes spinang`), bouton Publier, badge live. Pas de décoration systématique.

## 3. Typographie

- **Bricolage Grotesque** : titres, chiffres expressifs, noms d'écran (26 px 800 en-tête ; jusqu'à 900 pour le masthead).
- **Plus Jakarta Sans** : tout le contenu (15 px base, 13 px secondaire, 12 px minimum absolu).
- **JetBrains Mono** : code, pseudo-tag, métriques techniques.
- Hauteurs de ligne : 1.5 corps, 1.1–1.25 titres. Graisses : 400/500/600/700/800 (+900 display).

## 4. Proportions, espacements, rayons

- Rayons : cartes 22 px (--r-card), blocs 16 px (--r-md), petits éléments 12 px (--r-sm), pilules 999 px.
- Padding de carte : 14–16 px. Gaps : 4/8/14/16/24 px.
- Cibles tactiles ≥ 44 px ; barre basse 66 px de haut, onglets 54 px.
- Easing : `--e-out: cubic-bezier(.22,1,.36,1)` partout ; feuilles `--e-sheet: cubic-bezier(.32,.72,0,1)`.

## 5. Composants (langage visuel à conserver)

- Boutons : pilules pleines (primaire orange, texte #241007), secondaires (raised), « soft ». Une couleur par bouton.
- Navigation : latérale sur desktop (`.side` 252 px, logo, 7 destinations, bouton Publier, communauté, bloc « moi »), flottante basse sur mobile (`.tabbar`, 4 onglets, pastille peach sur l'onglet actif).
- Headers translucides : `background: var(--glass); backdrop-filter: blur(16-20px)`.
- Cartes `.rcard`/`.card` : fond --card, filet 1 px --line, 22 px.
- Stories : 64–70 px, anneau conique animé (non vues), filet gris (vues), badge « direct » cramoisi.
- Avatars `.av` : pastilles de couleur nominative avec initiales (P{} dans le prototype — données de démo, à ne PAS copier).
- Badges compteur : cramoisi plein. Tabs : `.tabs` pilule avec indicateur `.ind` qui glisse (transform).
- Sondages `.poll` : options avec barre `.bar` qui se remplit, pastille vote.
- Bottom sheets `.sheet` : 28 px coins hauts, poignée `.grab`, scrim ; centrées en desktop.
- Modales/overlays, notifications entrantes `.incoming` (toast haut).
- Code : bloc sombre `--code`, coloration --kw/--str/--fn/--num/--com, bouton copier, « voir tout le code ».
- Lives : `.liveroom` plein écran, `livepill` clignotant, compteur de spectateurs, salon vocal `.vc`/`.joinv`.

## 6. Layouts

- Desktop (≥ 960 px via `@container app`) : trois zones — side 252 px | main (wrap centré, 640 px fil) | rail 340 px (recherche, progression, tendance, à suivre). Messages/communautés : leur propre composition multi-panneaux (liste 360 px + volet).
- Mobile : `.device` simulé dans la maquette → dans l'app, plein écran ; tabbar flottante ; vues liste → détail avec `translateX` (`.pane`), fil ouvert qui masque la tabbar.
- Safe areas : `viewport-fit=cover` (l'app a déjà pt-sure etc.).

## 7. Interactions (39 handlers dans le prototype)

Navigation (data-go), composeur (compose), réactions/votes (react, poll, vote), stories (svprev/svnext/svlike/svclose), salons (srv, chan, vjoin, vplay, vspd, vmute, vleave), lives (liveroom, lrclose, lvclose), notifications (readall), thème (theme, tog), stickers/GIF/émojis (sheets à onglets), appels. Animations : 21 keyframes (spinang, pop, rise, fresh, stick, ripple, flyup, spark, fall, xpup, tick, livepulse, blink, shake, nudge, spin, slide, load, tdot, flick, scrollcode) + `prefers-reduced-motion` respecté.

## 8. Responsive

- Une seule rupture réelle : `@container app (min-width: 960px)` (desktop 3 zones, panes côte à côte). En dessous : mobile plein écran, tabbar.
- Le prototype simule un appareil ; l'app doit tester 320/375/390/768/1024/1440.
- `prefers-reduced-motion` coupe les boucles.

## 9. Données de démo à ne PAS copier

P{} (profils koffi/aminata/thabo/zainab/youssef/nadia + communautés py/fe/cy/al), publications fictives, messages, votes, « 128 yeux », stories simulées, fakeReply. Uniquement les principes visuels et d'interaction sont la référence.