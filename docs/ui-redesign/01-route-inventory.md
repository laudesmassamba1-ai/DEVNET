# 01 — Inventaire des routes DEVNET

Genere le 2026-12-23 a partir du depot reel (`app/` Next.js App Router). Statut au 2026-12-23.

Légende : **P** = publique · **A** = authentifiee · **AD** = admin/moderation

## A. Pages publiques

| Route | Objectif | Layout | Etat vide/erreur connus |
|---|---|---|---|
| `/` | Renvoi vers le fil ou la connexion | redirect | — |
| `/login` | Connexion (mot de passe, Google, GitHub, session demo) | plein ecran centre | erreurs OAuth affichees sur place |
| `/register` | Inscription invite-only (code d'invitation Supabase) | plein ecran | invitation invalide/exiree |
| `/mot-de-passe-oublie` | Reset de mot de passe (EmailJS / Resend) | plein ecran | 503 si aucun fournisseur configure |
| `/aide` | Aide, FAQ, liens CGU | page + rail | — |
| `/a-propos` | A propos du produit | page simple | — |
| `/cgu`, `/confidentialite` | Mentales legales | page texte | — |

## B. Authentification et session

| Route | Objectif | Notes |
|---|---|---|
| `/connect` | Ecran de connexion etabli (OAuth) | boutons Google/GitHub toujours affiches, message si non configuré |
| `/auth/*` (API) | Sessions, OAuth callbacks, desktop redeem/ticket | serveur |
| `/desktop-auth` | Pont d'authentification app de bureau | — |

## C. Onboarding

| Route | Objectif | Notes |
|---|---|---|
| `/setup` | Premier demarrage du compte | existant, a auditer visuellement |

## D. Interface principale et navigation

| Element | Fichier | Notes |
|---|---|---|
| Coque flamme | `components/flamme/FlammeShell.tsx` | side + main + rail + tabbar (mobile) |
| Coque classique | `components/da/DaShell.tsx` | theme « charte » et « classique » |
| Barre basse mobile | dans FlammeShell (`.tabbar`) | 4 onglets : Accueil, Explorer, Salons, Messages |
| Navigation desktop | `.side` + rail droit | 7 destinations |
| Cookies / PWA install | `CookieConsent`, `PwaInstallSection` | banniere corrigee 2026-12-23 |

## E. Fil d'actualité

| Route | Objectif | Notes |
|---|---|---|
| `/feed` | Fil personnalise (onglets Pour toi / Suivis / Populaire / Recents) | stories rail, composeur, cartes publication avec code, votes, commentaires |
| `/post/[id]` | Detail d'une publication | fil de commentaires, reactions |

## F. Recherche et decouverte

| Route | Objectif | Notes |
|---|---|---|
| `/decouvrir` | Decouverte : cartes code, tendances, communautés | grille `show` avec livepill CODE |
| `/search?q=` | Recherche globale | posts, gens, tags |

## G. Profils

| Route | Objectif | Notes |
|---|---|---|
| `/profile` | Mon profil (onglets Posts / Travail / Progres / Infos / Reglages) | stats, niveau, bio, liens |
| `/u/[pseudo]` | Profil public d'un dev | meme famille de vues |
| `/signets` | Signets enregistres | |

## H. Publications et creation

| Route / composant | Objectif | Notes |
|---|---|---|
| Composeur (feed) | Poster texte + code + projet | apercu coloration |
| `/preview-code` | Apersu/executions de code | |

## I. Stories et statuts

| Element | Objectif | Notes |
|---|---|---|
| `StoryRail` + lecteur | Stories 24 h, audience, stickers, GIF | rail flamme anneau anime |
| Composeur story | texte/media/GIF, sticker | `StatusComposer` |
| **LIVE** | **ABSENT** | maquette « Salon live » proposee, aucune table ni route |

## J. Messagerie

| Route | Objectif | Notes |
|---|---|---|
| `/messages` | Conversations (liste + volet fil), stickers, GIF, vocaux, appels | mobile : liste puis volet plein ecran |
| `/groups/[id]` | Salon de groupe avec CallButtons | appels WebRTC deja cablés |

## K. Groupes et communautes

| Route | Objectif | Notes |
|---|---|---|
| `/communities` | Liste/decouverte de communautes | creer, rejoindre, favorites |
| `/groups` | Mes groupes | |
| `/groups/[id]` | Detail groupe (fils, membres, appel) | roles owner/mod/member |

## L. Canaux et discussions

| Element | Objectif | Notes |
|---|---|---|
| Salons texte/vocaux | Dans la structure communaute | **vocaux ABSENTS cote UI** (la maquette `.srv`/`.chan` vocaux n'est pas portee) |

## M. Notifications

| Route | Objectif | Notes |
|---|---|---|
| `/notifications` | Centre : Tout / Mentions / Commentaires / Messages / Moderation / Recours | onglets defilants, badges |

## N. Parametres et preferences

| Route | Objectif | Notes |
|---|---|---|
| `/settings` | Theme (flamme/charte/classique), densite, motion, PWA, compte | longues listes de cartes |

## O. Moderation et administration

| Route | Objectif | Notes |
|---|---|---|
| `/moderation` | Console moderation (cases, sanctions, signalements) | AD |
| API admin | comptes, activite, audit, plugins, automation | AD |

## P. Autres pages et etats

| Route | Objectif | Notes |
|---|---|---|
| `/projects`, `/projects/[id]` | Projets et details | |
| `/ide` | Editeur/code | |
| `/tokens` | Jetons/XP | |
| `/error`, `/not-found`, `global-error`, `loading` | Etats d'erreur/chargement | a integrer a la refonte |

---

## Inventaire fonctionnel reel (extrait du depot)

**Deja implemente** : publications (texte/code/diff/sortie), votes, commentaires, reactions, republier, signets, stories 24 h avec audience et stickers, messagerie privee et de groupe (GIF, stickers, vocaux, editions, reponses), appels WebRTC (groupe/DM, partage d'écran, TURN), communautes et groupes (roles, permissions, epingles, votes), notifications multi-types, gamification (niveaux, XP, series, defis quotidiens, jury), moderation (signalements, sanctions, recours, ensemble), themes (3) + densite + motion, PWA hors-ligne, OAuth Google/GitHub, wiki (pages/knowledge).

**Partiel** : recherche (pas de filtres avances), profils (pas de portfolio structuré), statuts (pas de reponses en direct).

**Envisage seulement (pas dans le depot)** : salons vocaux persistants, **lives** (aucune table), wiki public, paiement.