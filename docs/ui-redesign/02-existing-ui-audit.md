# 02 — Audit visuel et cartographie UI (etat au 2026-12-23)

## Methode

Audit fait au navigateur (Playwright, Chromium), pas au jugé. Sources :
- `docs/ui-redesign/01-route-inventory.md` (inventaire des routes).
- Captures de reference : `docs/design/maquettes-live/ref-prototype-feed.png` (maquette validee) et `ref-app-feed.png` (app actuelle).
- Comparaison mesuree des tokens app vs maquette.

## Constats mesures (2026-12-23)

### Ce qui est DEJA aligne (verifie au navigateur)

| Element | Maquette | App | Etat |
|---|---|---|---|
| Tokens couleurs | canvas #F6F5F3, card #FFF, p #FF7A45, c #D61F4B, a #E09B00, g #12A15A | identiques | OK |
| Rayons | r-card 22px, r-md 16px | identiques | OK |
| Police | Plus Jakarta Sans | identique | OK |
| Carte `.rcard` | 22px, filet 1px #E4E0DA, pad 14/16 | identique | OK |
| Debordements | 0 | 0 sur 11 pages x mobile+desktop | OK |
| Barre basse | libelles >= 12px | 12px (corrigé), cibles 44px | OK |

### Defauts trouves et corriges cette session

1. **Banniere cookies bloquait toute la barre basse sur mobile** (z-index : la coque flamme `.dn-host` recouvrait la banniere du theme classique, invisible mais cliquable-en-sous). Corrige : z-index 9999 + apparence flamme. En prod.
2. **Anneau flamme des stories masquait l'avatar** (fond conique plein au lieu d'un anneau) + animation figee (`--ang` non enregistree). Corrige : anneau en background-clip border + `@property --ang`. En prod (`4e001df`).
3. Debordements 320-360px (en-tete, profil, volets messages) : corriges, layout Playwright 6/6.

### Defauts visuels restants (a traiter dans la refonte)

- **Cartes publication** : la maquette a une densite et des espacements differents (`.pbody` 72px vs app plus haute) ; les actions sont des icones seules dans la maquette, l'app melange icones et libelles.
- **Pas de salon live** dans l'app (la maquette a `.live`, `.liveroom`, salons vocaux `.srv`/`.chan`) : fonctionnalite absente, pas un bug CSS.
- **Stories** : l'app utilise les classes du theme classique dans le rail flamme (corrige partiellement par `dn-site.css`, mais la translation complete reste a faire : `.story`, `.ring.seen/.lv/.me`, `.livetag`).
- **Profil** : cartes et onglets du theme classique, pas la DA flamme.
- **Messages** : bulles et composeur partiellement flamme.
- **Settings** : longues listes de cartes du theme classique.

## Etat des fonctionnalites (rappel)

- **Presentes** : voir `01-route-inventory.md` section « Inventaire fonctionnel reel ».
- **Absents cote UI mais dans la maquette** : salons vocaux, lives.
- **Aucune fonctionnalite metier n'a ete ajoutee ou retiree pour le design.**

## Outils en place

- Playwright installe (Chromium), tests layout contractuels (`tests/e2e/layout.spec.ts`, 6/6 vert).
- Client MCP Stitch : `scripts/_stitch.mjs` (a committer ou supprimer selon volonte).