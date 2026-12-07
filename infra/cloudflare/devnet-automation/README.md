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
                                       └─ 3 déclencheurs Cron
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

## Points d'intégration

Les opérations qui touchent à une logique métier dont le service exact doit
être branché répondent **501** avec le nom du module concerné et la marche à
suivre — une absence se documente, elle ne se simule pas. La liste est tenue à
jour dans [OPERATIONS.md](./OPERATIONS.md).