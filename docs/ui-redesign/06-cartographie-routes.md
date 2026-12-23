# Cartographie : routes DEVNET → familles du prototype

Chaque route existante (41 pages) est associée à une famille du prototype (`design-reference/devnet-reference.html`). Le dépôt reste la source fonctionnelle ; le prototype la source visuelle.

| Route | Famille prototype | État flamme actuel | À faire |
|---|---|---|---|
| `/feed` | home (stories, cartes, tabs, composeur) | **déjà flamme** (FlammeShell, StoryRail flamme) | peaufiner densité, états |
| `/post/[id]` | home détail + commentaires | partiel | compléter flamme |
| `/decouvrir` | explore (grille `show`, tendances) | partiel (cartes .show en dn.css) | vérifier états |
| `/search` | explore recherche | à vérifier | aligner |
| `/messages` | messages (liste + volet, stickers, appels) | partiel (dn msgs/bub) | bulles me/them, composer |
| `/communities`, `/communities/[slug]` | communities (srv, chans, voice) | partiel | salons, vocaux |
| `/groups`, `/groups/[id]` | communities détail groupe | partiel | appels CallButtons en flamme |
| `/profile`, `/u/[pseudo]`, `/u/[pseudo]/followers` | profile (stats, tabs, niveau) | thème classique | **port flamme complet** |
| `/notifications` | notifs (onglets, cartes) | thème classique | **port flamme** |
| `/settings` (+ developpeur/protection/retours) | hors prototype | thème classique | **concevoir en flamme** (même langage) |
| `/login`, `/register`, `/connect`, `/mot-de-passe-oublie`, `/reinitialiser-mot-de-passe`, `/setup`, `/auth/confirmer`, `/desktop-auth` | hors prototype | à vérifier | plein écran flamme |
| `/admin`, `/admin/[section]`, `/moderation` | hors prototype | classique | console en flamme |
| `/github`, `/github/[owner]/[repo]`, `/projects`, `/projects/[id]`, `/ide/[project]`, `/preview-code` | home code (vitrines .show, bloc code) | partiel | aligner |
| `/signets` | home signets | à vérifier | aligner |
| `/stickers` | sheet stickers (stk-grid) | partiel | aligner |
| `/aide`, `/a-propos`, `/cgu`, `/confidentialite` | hors prototype | pages texte | habillage flamme léger |

États à traiter partout : chargement (squelettes dn), vide, erreur, succès, désactivé, sélectionné, non-lu, actif.

## Ordre des lots

1. ~~Analyse + cartographie~~ (fait)
2. Extraction design system : tokens Doop déjà posés ; `dn.css` = port généré ; vérifier que `app/dn-site.css` ne contredit pas la maquette
3. Layouts/navigation : FlammeShell complet (side/tabbar/rail) sur TOUTES les routes flamme
4. Feed + post
5. Explorer + search
6. Communautés + groupes + salons (+ vocaux : chantier séparé)
7. Messages + appels
8. Profil + notifications (ports flamme les plus lourds)
9. Secondaires : settings, auth, admin, aide
10. Responsive (320→1440), animations, états, finition