# Exploitation — Worker d'automatisation DevNet

## État de production

| Élément | Valeur |
| --- | --- |
| Worker | `devnet-automation` (`https://devnet-automation.laudesmassamba1.workers.dev`) |
| D1 | `automation-db` (`1e4c43f9-9dbc-49d1-b956-3270d7316434`) |
| Modèle | Workers Free, Workers Workflows Free, D1 Free |
| Horloge | un seul Cron `*/5 * * * *` ; 03:15 UTC maintenance + digest, lundi 08:00 UTC rapport |
| Secrets | `DEVNET_EVENT_HMAC_SECRET`, `DEVNET_INTERNAL_API_TOKEN`, `AUTOMATION_ADMIN_TOKEN` |
| Console | `/admin/automation` (relais serveur vers `/internal/status` et `/internal/replay`) |

Vérification immédiate :

```bash
curl -s https://devnet-automation.laudesmassamba1.workers.dev/healthz   # {"status":"ok"}
curl -s https://devnet-automation.laudesmassamba1.workers.dev/readyz    # {"status":"ready"}
```

## Déployer une nouvelle version

```bash
cd infra/cloudflare/devnet-automation
npm test                 # 31 tests dans le runtime Workers
npx tsc --noEmit         # typage strict
npm run db:remote        # migrations D1 (idempotent)
npm run deploy
```

Puis vérifier les trois endpoints ci-dessus, et `GET /internal/status` avec le
jeton administrateur. **Ne jamais annoncer un déploiement réussi sans avoir
lu la réponse réelle.**

## Inspecter les exécutions

Les événements reçus sont dans D1 (`events`), leurs tentatives dans
`attempts`, les abandons dans `dead_letter`.

```bash
npx wrangler d1 execute automation-db --remote \
  --command "select status, count(*) from events group by status"
npx wrangler d1 execute automation-db --remote \
  --command "select id, type, status, attempts, last_error, updated_at
               from events order by updated_at desc limit 20"
npx wrangler d1 execute automation-db --remote \
  --command "select * from dead_letter order by quarantined_at desc limit 20"
```

Côté HTTP :

```bash
curl -s -H "Authorization: Bearer $AUTOMATION_ADMIN_TOKEN" \
  https://devnet-automation.laudesmassamba1.workers.dev/internal/status
```

La console d'administration `/admin/automation` relaie ces deux endpoints
côté serveur (jamais de jeton dans le navigateur). Elle exige que
`AUTOMATION_ADMIN_TOKEN` et, si le Worker n'est pas celui par défaut,
`DEVNET_AUTOMATION_URL` soient définis dans l'environnement Vercel. Sans le
jeton, l'écran affiche explicitement « non configuré » — il n'invente pas un
état vert.

Les instances Workflows se consultent dans le tableau de bord Cloudflare
(Workers → Workflows) : entrées, étapes, erreurs et durées. Le Worker ne
duplique pas cet historique ; il garde le résumé technique.

## Rejouer un événement

1. Identifier l'événement (`/internal/status` ou D1).
2. Vérifier qu'il n'a pas déjà produit son effet métier — l'idempotence
   protège, mais un rejeu manuel doit rester un geste conscient.
3. Appeler :

```bash
curl -s -X POST \
  -H "Authorization: Bearer $AUTOMATION_ADMIN_TOKEN" \
  -H "content-type: application/json" \
  -d '{"eventId":"<uuid>"}' \
  https://devnet-automation.laudesmassamba1.workers.dev/internal/replay
```

Le rejeu remet le suivi en `retrying` et retire la lettre morte. L'événement
d'origine doit être présent dans D1. Pour rejouer la livraison métier
elle-même, utiliser le mécanisme du backend (`event_outbox.available_at`) :
c'est lui qui reste la source de vérité.

## Comprendre une erreur

- `backend 500` / `backend 503` : la route interne a échoué ; vérifier les
  logs Vercel (`/api/internal/automation/*`). Le Worker retente avec un délai
  exponentiel borné.
- `backend 401` : signature ou jeton désynchronisé. Vérifier que les valeurs
  `DEVNET_EVENT_HMAC_SECRET` et `DEVNET_INTERNAL_API_TOKEN` sont identiques
  dans Cloudflare et Vercel, puis redéployer.
- `backend 409` sur `accounts/deletion-step` : aucune demande de suppression
  confirmée ; ne pas contourner.
- `backend 501` : point d'intégration assumé (voir plus bas), pas une panne.
- `dead_letter` : 8 tentatives épuisées. Corriger la cause, puis rejouer.
- Les journaux ne contiennent jamais de contenu privé : uniquement des
  identifiants, des types et des codes.

## Consommation

```bash
curl -s -H "Authorization: Bearer $AUTOMATION_ADMIN_TOKEN" \
  https://devnet-automation.laudesmassamba1.workers.dev/internal/usage
```

Les compteurs sont écrits par le Worker (`usage`). Les quotas réels restent
consultés dans le tableau de bord Cloudflare :

- Workers : 100 000 requêtes/jour, 10 ms CPU, 5 Cron/compte.
- Workflows : 3 000 étapes/jour, 100 exécutions simultanées.
- D1 : 5 M lectures/jour, 100 000 écritures/jour, 5 Go.

Le Cron a été réduit à **une** entrée pour laisser de la marge sous la limite
de cinq déclencheurs du compte.

## Modifier un workflow

1. Le code est dans `src/workflows/*.workflow.ts` ; le routage dans
   `src/schemas/events.ts`.
2. Une nouvelle étape doit rester idempotente et courte (10 ms CPU/étape).
3. Ne jamais mettre d'analyse de fichier lourd, de conversion vidéo ou d'appel
   LLM dans un Workflow gratuit.
4. Ajouter le cas au test de routage (`tests/worker.test.ts`,
   `tests/events.test.ts`) et un événement correspondant dans `EVENTS.md`.
5. `npm test && npm run deploy`, puis vérifier une exécution réelle.

## Routes internes — état réel

| Route | État |
| --- | --- |
| `outbox/claim`, `outbox/ack`, `outbox/fail` | implémentées sur `event_outbox` |
| `content/:id` | implémentée, métadonnées seulement |
| `moderation/result` | règles déterministes, aucun LLM |
| `reports/escalate` | ouvre un dossier `moderation_cases` existant |
| `notifications/dispatch` | retrouve la notification du déclencheur, réserve `push_sent_at`, push si abonnement réel |
| `messages/:id/status` | lecture réelle ; `recipientOnline: null` (aucune présence de chat) |
| `maintenance/expire-statuses` | `purge_expired_stories`, idempotent |
| `maintenance/cleanup-media` | même logique que `app/api/cron/purge-media` |
| `maintenance/close-polls` | clôt les sondages échus ; `poll.closed` émis par déclencheur |
| `accounts/deletion-step` | transactionnel, exige une demande de conformité |
| `digests/daily`, `digests/weekly` | compteurs agrégés depuis Neon |
| `health` | état du canal |

Détail des contrats : [INTERNAL_API.md](./INTERNAL_API.md).

## Production d'événements

Chaque geste réel publie dans `event_outbox` **dans la transaction de son
écriture**, par un déclencheur PostgreSQL : publication, édition, suppression,
commentaire, abonnement, statut, signalement, mention, média, sondage,
inscription, demande de suppression. Une transaction annulée ne laisse aucun
événement. La liste exhaustive et les absences assumées sont dans
[EVENTS.md](./EVENTS.md).

Un événement n'est jamais publié pour une lecture, une vue, une frappe ou une
présence temps réel.

## Sauvegarde et restauration

- **D1** : base technique reconstituable. Exporter avant migration :

```bash
npx wrangler d1 export automation-db --remote --output backup-automation.sql
```

- **Neon** : source de vérité, sauvegardes existantes
  (`scripts/backup-scheduler.ts`, `docs/ops/neon-backups.md`). Cette
  infrastructure n'y touche pas.
- En cas de perte D1 : recréer la base, appliquer `npm run db:remote`,
  redéployer. Les événements non traités restent dans `event_outbox` et seront
  repris par le drainage ; les exécutions déjà terminées ne sont pas rejouées
  par le Worker.

## MCP

État vérifié et commandes d'authentification : [MCP.md](./MCP.md).

## Limites assumées

- Aucun agent IA en production, aucun appel LLM.
- Aucun service payant, aucun Workers Paid, aucun R2.
- Pas de notification si l'abonnement push n'existe pas : on ne prétend pas
  envoyer un push sans destination réelle.
- Pas de sondages : la fonctionnalité n'existe pas encore en base.
