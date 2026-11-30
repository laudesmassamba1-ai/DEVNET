---
name: devnet-experience-ultime
description: Protocole obligatoire pour toute intervention sur l'interface, le mouvement, les stories, les stickers, la latence, la compression des données ou l'exécution de code publié dans DevNet. À charger dès qu'une demande touche app/**, components/**, app/globals.css, lib/social.ts, lib/stories.ts, modules/feed/** ou une route /api/**. Impose la norme docs/ui/experience-standard.md, ses budgets mesurables et les portes de vérification ; refuse les motifs interdits (couleurs en dur, animation de disposition, code exécuté automatiquement, lecture directe de la base dans le navigateur).
---

# DevNet — expérience ultime

Ce skill n'est pas une inspiration : c'est le mode d'emploi obligatoire de
l'interface DevNet. Il ne remplace pas le jugement, il l'encadre.

## R0 — avant d'écrire une ligne

1. Lire `docs/ui/experience-standard.md` **en entier**. C'est la norme ; ce
   skill n'en est que l'exécution.
2. Lire `docs/ui/inventory.md` (état réel des surfaces) et
   `docs/ui/coverage.md` (feuille de route). Toute surface nouvelle y ajoute
   sa ligne **avant** d'être codée.
3. Identifier les cinq surfaces que la demande touche : lecture (payload),
   mouvement (tokens), action (écriture), état (vide/erreur/hors-ligne),
   accessibilité. Une demande qui n'en nomme aucune est incomplète.
4. Si la demande contredit la norme (couleur en dur, code exécuté sans clic,
   liste non bornée, requête par carte), **le dire avant de coder** et
   proposer la version conforme. Ne pas implémenter en silence puis
   s'excuser.

## R1 — les douze règles non négociables

| # | Règle | Vérification |
|---|---|---|
| 1 | Aucune valeur de couleur, durée, courbe ou rayon en dur dans un composant : uniquement les jetons de `app/globals.css`. Seuls `AnimatedLogo`, `SplashScreen`, `LoadingLogo` et `themeColor` échappent (marque). | `npm run test:experience` |
| 2 | Le mouvement est une **propriété** de l'élément, jamais un conteneur : `components/Motion.tsx`, rôles `fade/slide/rise/scale/soft/pop/press/sheet`. | revue + `test:experience` |
| 3 | On n'anime que `transform`, `opacity`, `filter`, `clip-path`. Largeur, hauteur, `top`, `left`, `margin` : interdits en animation. | revue |
| 4 | `prefers-reduced-motion` neutralise tout mouvement non essentiel, y compris ce qui dépend du JavaScript (`Tilt`, `useCount`). | `test:experience` |
| 5 | Le navigateur ne lit **jamais** la base : lecture par `/api/**`, identité lue côté serveur, RLS juge. Un adaptateur de lecture refuse explicitement l'écriture. | `test:boundaries` |
| 6 | Toute liste est bornée : curseur, plafond, virtualisation au-delà de 60 éléments, cache LRU. Aucune boucle de requêtes non plafonnée. | revue + budgets |
| 7 | Une page de fil = **une** requête de fil + **une** requête d'hydratation. Jamais une requête par carte. | `test:feed-postgres` |
| 8 | Le code publié ne s'exécute **jamais** tout seul : un clic explicite, un bac à sable, des limites de temps, de mémoire et de sortie. | revue + norme §5 |
| 9 | Aucun `innerHTML`/`dangerouslySetInnerHTML` avec du contenu utilisateur. Sortie de code rendue en texte. | revue |
| 10 | Chaque écran a cinq états : chargement (squelette), vide, erreur avec reprise, hors-ligne, succès. Un écran sans état vide n'est pas terminé. | revue |
| 11 | Accessibilité : cible tactile 44 px, focus visible, contraste AA, ordre de tabulation logique, `Escape` ferme les surfaces, piège de focus dans les modales. | `axe` + clavier |
| 12 | Aucune affirmation de performance sans mesure : taille de payload, latence p95, nombre de requêtes, mémoire. Sinon, dire « non mesuré ». | budgets §4 |

## R2 — workflow imposé

1. **Contrat avant écran** : écrire la forme du payload (champs, projection,
   taille estimée), l'état vide et l'erreur. Pas de maquette sans contrat.
2. **Port avant composant** : une lecture = un port + un adaptateur serveur +
   une route. Jamais de `supabase` dans un écran.
3. **Composant** : jetons seuls, mouvement déclaratif, état local minimal,
   aucune donnée dérivée stockée deux fois.
4. **Budgets** : mesurer (curl, DevTools, `wc -c`) et noter la mesure dans la
   ligne de `docs/ui/coverage.md`.
5. **Portes** : les commandes ci-dessous passent, sinon rien n'est livré.
6. **Trace** : la ligne de `docs/ui/coverage.md` passe de `planifiée` à
   `livrée` avec la mesure et les fichiers touchés.

## R3 — portes de vérification

```bash
npm run test:experience   # norme, jetons, mouvement, motifs interdits
npm run test:boundaries   # le navigateur ne touche pas la base
npm test                  # suite complète
npx tsc --noEmit          # types
npx eslint app components lib
```

Critères : zéro échec, zéro avertissement ESLint sur les fichiers touchés.
Un test affaibli pour passer est une régression déguisée : on corrige la
cause.

## R4 — budgets à ne pas dépasser

| Mesure | Plafond |
|---|---|
| JS initial par route | 170 Ko gzip |
| Première page de fil (JSON) | 60 Ko gzip |
| Hydratation du fil | 4 Ko gzip |
| p95 d'une route de lecture | 250 ms (local) |
| Requêtes SQL par écran de fil | 6 |
| Image de publication | 120 Ko, AVIF/WebP, `srcset` |
| Story vidéo | 1,5 Mo, ≤ 30 s, 9:16 |
| Sticker animé | 60 Ko, ≤ 512×512 |
| Animation d'interface | 90–300 ms |
| Éléments avant virtualisation | 60 |
| Mémoire d'un onglet au repos | 250 Mo |

Le détail des leviers de compression et de latence est en §4 de la norme.
Les budgets se mesurent, ils ne s'espèrent pas.

## R5 — fonctionnalités de référence

- **Stories** : aimer, répondre (DM), stickers posés, vue, progression,
  préchargement des deux suivantes, 24 h en base (§2).
- **Stickers** : studio (photo, dessin, texte, emoji), packs, usage dans les
  commentaires, stories et messages, modération, re-encodage serveur (§3).
- **Code dans le fil** : bouton « Exécuter », bac à sable isolé, limites,
  sortie en texte, rejouable depuis le code et jamais depuis une sortie
  stockée (§5).
- **Parité** : tableau Instagram / Facebook / WhatsApp / X dans §6, avec
  l'état réel de DevNet — jamais un « fait » qui ne l'est pas.
- **Complémentarité GitHub, pas concurrence** : le code publié reste lié au
  dépôt, aux issues et aux PR ; DevNet raconte le parcours, GitHub garde la
  forge (§6.3).

## R6 — phrases à refuser

- « On verra la mesure plus tard » → non : la mesure fait partie de la
  livraison.
- « C'est juste un style, on peut mettre la couleur en dur » → non : le
  thème clair/sombre est un contrat.
- « On exécute automatiquement pour que ce soit vivant » → non : une
  exécution est un clic, un bac à sable, des limites.
- « On affiche tout, la virtualisation complique » → non : on borne, puis on
  virtualise au-delà de 60.
- « Une requête par carte, c'est plus simple » → non : une page, une requête.
- « L'IA a fait ça » → jamais dans un livrable : le dépôt parle du produit,
  pas de l'outil.

## R7 — sortie attendue d'une intervention

1. Fichiers touchés, avec la raison de chacun.
2. Mesures avant/après pour tout ce qui touche latence, taille ou mémoire.
3. Portes exécutées et résultat exact (y compris les échecs).
4. Ligne(s) mise(s) à jour dans `docs/ui/coverage.md`.
5. Limites assumées : ce qui n'est pas fait, ce qui n'est pas mesuré.
