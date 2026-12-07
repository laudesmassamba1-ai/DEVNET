# DevNet — automatisation Cloudflare

Infrastructure d'automatisation de DevNet sur Cloudflare (Workers + Workflows
+ D1 + Cron Triggers). Tout tourne dans les forfaits gratuits.

## Ce qui a été fait

1. **Audit du dépôt** — voir [AUDIT.md](./AUDIT.md) : la boîte d'envoi
   transactionnelle existait déjà (`event_outbox`, migration 043), de même que
   le catalogue d'événements versionnés (`shared/plugin-sdk`). L'automatisation
   s'y branche au lieu de la dupliquer.
2. **Ce qui est réutilisé** : la boîte d'envoi et son adaptateur Postgres, les
   API de statistiques, les bibliothèques de notifications (`lib/push/*`,
   `lib/device-notify.ts`), les routes de purge, le Worker de planification
   `cloudflare/cron`.
3. **Ce qui a été créé** : ce package (Worker d'automatisation, 7 workflows,
   D1 technique), le contrat `/api/internal/automation/*` côté application, et
   le canal signé HMAC entre les deux.

## Architecture

```
Application (Neon Postgres)                 Cloudflare (forfait gratuit)
  services métier ──► event_outbox ────────┐
                      (transactionnel)     │  POST /v1/events (signé)
  routes internes ◄────────────────────────┤  ou drainage /outbox/claim
  /api/internal/automation/*               ▼
                                    devnet-automation (Worker)
                                       ├─ D1 : idempotence, journal, usage
                                       ├─ 7 workflows Cloudflare
                                       └─ 1 horloge Cron (3 moments : 5 min, 03:15, lundi 08:00)
```

- **Jamais de requête SQL directe sur la base de production depuis le Worker** :
  tout passe par les routes internes, signées HMAC et portées par un jeton
  distinct.
- **Au moins une fois, idempotent toujours** : l'idempotence est consignée dans
  D1, les rejets atomiques empêchent tout double traitement.
- **Les événements ne portent que des identifiants** : aucun contenu privé dans
  les payloads, aucun secret dans les journaux.

## Arborescence

```
migrations/0001_automation.sql    tables D1 techniques (idempotence, journal…)
src/index.ts                      API + horloges (3 déclencheurs)
src/schemas/events.ts             enveloppe versionnée + routage (table)
src/security/                     signature HMAC, idempotence
src/services/                     client backend signé, routeur d'événements
src/workflows/                    les 7 workflows de la mission
src/monitoring/logger.ts          journal d'activité, usage, lettres mortes
tests/                            Vitest (runtime Workers réel)
```

## Commandes

```bash
npm install            # dépendances du package
npm test               # Vitest dans le runtime Workers (Miniflare)
npm run typecheck      # typage strict
npm run dev            # wrangler dev
npm run deploy         # wrangler deploy (après configuration des secrets)
npm run db:local       # schéma D1 local
npm run db:remote      # schéma D1 distant
```

## Secrets (jamais dans le dépôt)

| Secret | Usage |
| --- | --- |
| `DEVNET_API_BASE_URL` | racine du backend |
| `DEVNET_EVENT_HMAC_SECRET` | signature des événements (canal Worker ↔ backend) |
| `DEVNET_INTERNAL_API_TOKEN` | jeton des appels internes |
| `AUTOMATION_ADMIN_TOKEN` | endpoints d'administration |
| `AUTOMATION_ENVIRONMENT` | `production`, `staging`, `test` |
| `AUTOMATION_SCHEMA_VERSION` | version du schéma D1 |

`wrangler secret put <NOM>` pour chacun. Voir [OPERATIONS.md](./OPERATIONS.md).

## Production d'événements

Les gestes métier réels publient dans `public.event_outbox` **dans la même
transaction** que l'écriture, par des déclencheurs PostgreSQL : publication,
édition, suppression, commentaire, abonnement, statut, signalement, mention,
média, sondage, inscription, demande de suppression. Une écriture annulée
n'émet rien. La correspondance complète est dans [EVENTS.md](./EVENTS.md).

Aucun événement n'est créé pour une lecture, une vue, une frappe ou une
présence. Les notifications unitaires sont elles aussi écrites par des
déclencheurs ; l'automatisation ajoute seulement le push et réserve
`push_sent_at` pour ne pas vibrer deux fois.

## Points d'intégration

Les routes internes sont implémentées sur les tables et services existants
(voir [INTERNAL_API.md](./INTERNAL_API.md)), y compris `maintenance/close-polls`
sur la table `polls`. Les sondages ont leurs routes publiques
(`/api/polls`, `/api/polls/:id`, `/api/polls/:id/vote`) et leur comptage reste
transactionnel dans le backend.

## Documentation

- [AUDIT.md](./AUDIT.md) — état du dépôt avant travaux.
- [EVENTS.md](./EVENTS.md) — contrat, production, absences assumées.
- [INTERNAL_API.md](./INTERNAL_API.md) — contrat des routes internes.
- [OPERATIONS.md](./OPERATIONS.md) — déploiement, rejeu, erreurs, restauration.
- [MCP.md](./MCP.md) — configuration MCP vérifiée.
- [MIGRATION.md](./MIGRATION.md) — passage à Kestra ou Windmill.

La console d'administration existante expose ces données dans
`/admin/automation` : événements récents, tentatives, erreurs, lettres mortes
et rejeu explicite. Elle lit le Worker déployé, jamais une copie locale.