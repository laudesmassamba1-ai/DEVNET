# DevNet — consigne Freebuff

## Mission DevNet — OBLIGATOIRE
Avant toute action, lis `docs/MISSION.md` puis **un seul** skill de
`.agents/skills/`. Applique-le ; la règle la plus stricte gagne.
Ne contourne jamais une règle, un test ou une porte de contrôle.
Aucun secret en clair. Aucune écriture distante. Réponds en français.
Une seule question à la fois.

## Rôle Freebuff
- **Interface uniquement** : `app/`, `components/`, `docs/ui/`, styles et
  parcours. Lis `docs/ui/motion.md` et `docs/ui/defects.md` avant de coder.
- Skills autorisés : `devnet-experience-ultime`, `devnet-ux-repair`.
- **Aucun MCP, aucun identifiant, aucune connexion base.** Ne touche jamais
  à `db/`, aux migrations, à `lib/adapters/`, aux `.env*`, à `scripts/db/`.
- Travaille en mode démo : `NEXT_PUBLIC_FORCE_DEMO=true` pour les parcours
  hors ligne. Les données réelles passent par `/api/**`, jamais par un SDK.
- Portes avant de livrer : `npm run verify:ui`, puis `npx tsc --noEmit` et
  `npx eslint` sur les fichiers touchés. Zéro échec, zéro avertissement.

## Coordination
- Une branche par outil : `feat/ui-…` pour Freebuff, `refactor/db-…` pour
  OpenCode. Ne fusionne pas sans que tout soit vert.
- Termine chaque session par le rapport de `docs/MISSION.md` §9 pour que
  la reprise ne perde rien.
