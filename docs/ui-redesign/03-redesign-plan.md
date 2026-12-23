# 03 — Plan de refonte (etat d'avancement)

## Principe

La reference visuelle est la **maquette HTML validee** (`.impeccable/mocks/prototype/index.html`, theme flamme). La DA exacte est transmise a Stitch via le design system « DevNet Flamme » (`assets/11557824067588828879`, genere depuis `docs/ui-redesign/DESIGN.md`). Le guide de port React/TS/CSS produit par Stitch est dans `04-stitch-port-guide.md`.

Regle : on translate la maquette dans l'app existante (prefixe `.dn`, tokens CSS), on ne remplace ni le framework ni le routage, ni les appels API, ni l'auth.

## Suivi des lots

| Lot | Perimetre | Ecrans Stitch | Statut integration |
|---|---|---|---|
| 0 | Design system + guide de port | DESIGN.md uploade, guide recu | **FAIT** |
| 1 | Coque + navigation (FlammeShell, TabBar, side, rail) | 05-accueil-flamme (coque visible) | a faire |
| 2 | Fil + carte publication | 05-accueil-flamme | a faire |
| 3 | Stories + live (rail flamme, badge EN DIRECT, salon live) | maquette HTML = reference ; live = chantier code | partiel (anneau corrige) |
| 4 | Explorer / decouverte | 06-explorer-flamme | a faire |
| 5 | Profils | (a generer avec le DS flamme) | a faire |
| 6 | Messagerie | (a generer avec le DS flamme) | a faire |
| 7 | Notifications | a generer | a faire |
| 8 | Parametres | a generer | a faire |
| 9 | Publications (creation/edition/preview) | a generer | a faire |
| 10 | Responsive/PWA + finition | tests layout 6/6 deja verts | en cours |

## Ecrans Stitch du projet « DevNet - refonte UI 2026 »

| Fichier local | Ecran | DS utilise |
|---|---|---|
| `stitch/01-accueil-mobile.png` | Accueil (premiere version) | auto (anterieur) |
| `stitch/02-explorer-mobile.png` | Explorer (premiere version) | auto (anterieur) |
| `stitch/03-profil-mobile.png` | Profil (premiere version) | auto (anterieur) |
| `stitch/04-conversation-mobile.png` | Conversation (premiere version) | auto (anterieur) |
| `stitch/05-accueil-flamme-mobile.png` | **Accueil, DS flamme** | DevNet Flamme |
| `stitch/06-explorer-flamme-mobile.png` | **Explorer, DS flamme** | DevNet Flamme |

Projet visible sur https://stitch.withgoogle.com.

## Prochaines actions (ordre)

1. Generer Profil, Messages, Notifications, Parametres avec le DS flamme (memes prompts que 05/06 en changeant le contenu).
2. Traduire le guide de port (04) en composants reels : `components/flamme/` existe deja ; y aligner StoryRail, FxPost, FlammeShell sur la maquette.
3. Chantier live (tables + routes + UI) separe, sur validation de l'utilisateur.
4. Apres chaque lot : Playwright layout + captures avant/apres + validation utilisateur.

## Ce qui ne change pas

- Routes, auth (Supabase Auth + OAuth), API, permissions, donnees.
- Les themes charte/classique restent disponibles ; la flamme reste le defaut.