# Exploitation — Worker d'automatisation DevNet

## Déploiement

```bash
cd infra/cloudflare/devnet-automation
npx wrangler login               # une fois
npx wrangler d1 create automation-db
# → reporter l'identifiant dans wrangler.jsonc (champ database_id)
npm run db:remote                # tables D1
npx wrangler secret put DEVNET_EVENT_HMAC_SECRET
npx wrangler secret put DEVNET_INTERNAL_API_TOKEN
npx wrangler secret put AUTOMATION_ADMIN_TOKEN
npm run deploy
```

Côté application, définir les mêmes valeurs côté serveur uniquement :
`DEVNET_EVENT_HMAC_SECRET`, `DEVNET_INTERNAL_API_TOKEN`, et autoriser l'origine
du Worker. **Ne jamais exposer ces secrets avec un préfixe `NEXT_PUBLIC_`.**

## Vérification après déploiement

```bash
curl -s https://devnet-automation.<compte>.workers.dev/healthz     # {"status":"ok"}
curl -s https://devnet-automation.<compte>.workers.dev/readyz      # {"status":"ready"}
curl -s -H "Authorization: Bearer $AUTOMATION_ADMIN_TOKEN" \
     https://devnet-automation.<compte>.workers.dev/internal/status
```

Un **test de bout en bout** : publier un post de test sur DevNet, puis
`/internal/status` doit montrer l'événement `post.created@1` reçu, puis traité.

## Tableau de bord et alertes

- `GET /internal/status` — état des événements, lettres mortes.
- `GET /internal/usage` — consommation par jour (30 derniers jours).
- `POST /internal/replay` — rejeu d'un événement (`{"eventId": "…"}`).
- Le bot sentinelle de Discord (`scripts/discord/bot-sentinels`) et les
  métriques existantes (`scripts/check-cron-uptime.ts`) restent la porte
  d'entrée humaine.

## Coût

Forfaits gratuits uniquement : 3 déclencheurs Cron (limite : 5), 7 workflows,
D1 technique. Aucune base de production n'est doublée : les tables D1 ne
portent que l'idempotence, le journal et les compteurs.

## Absences assumées

- **Récupération programmée de la boîte d'envoi** : le drainage toutes les
  cinq minutes joue ce rôle. Si le produit accepte des webhooks entrants plus
  tard, un endpoint `/v1/events` signé est déjà prêt.
- **Infrastructure de webhooks sortants** : préparer le point d'intégration
  sans l'activer — la mission ne l'ouvre pas.

## Points d'intégration (routes internes en 501)

| Route | Module à brancher | Contrat |
| --- | --- | --- |
| `notifications/dispatch` | `lib/push/*`, `lib/device-notify.ts` | respecter les préférences et désabonnements |
| `messages/:id/status` | `modules/messages` | retourner `{ read, recipientOnline }` |
| `reports/escalate` | `modules/moderation` | créer une affaire sans journaliser le contenu |
| `maintenance/expire-statuses` | `modules/stories` | idempotent |
| `maintenance/close-polls` | `modules/feed` | idempotent |
| `maintenance/cleanup-media` | `app/api/cron/purge-media` | réutiliser, ne pas dupliquer |
| `accounts/deletion-step` | `modules/auth` | étapes ordonnées, idempotentes |

## Sauvegarde et réversibilité

La base D1 technique est reconstituable (journaux, compteurs). La réversibilité
complète du produit reste assurée par la sauvegarde Neon quotidienne existante
(`scripts/backup-scheduler.ts`, `docs/ops/neon-backups.md`) : cet ajout
d'infrastructure n'y touche pas.