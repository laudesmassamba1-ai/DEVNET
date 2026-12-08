# API interne d'automatisation

Base : `https://devnet-brown.vercel.app/api/internal/automation`

Ces routes ne sont jamais appelées par le navigateur. Chaque requête porte :

| En-tête | Valeur |
| --- | --- |
| `Authorization` | `Bearer $DEVNET_INTERNAL_API_TOKEN` |
| `X-DEVNET-Timestamp` | secondes Unix |
| `X-DEVNET-Signature` | `hex(hmac-sha256(secret, timestamp + "." + corps brut))` |

Fenêtre acceptée : 5 minutes. Jeton et signature sont comparés en temps
constant. Une requête sans les deux est refusée avec 401.

## Boîte d'envoi

| Méthode | Chemin | Corps / réponse |
| --- | --- | --- |
| POST | `/outbox/claim` | `{ limit?: 1..100 }` → `{ events: OutboxEvent[] }` ; réserve les événements dus, y compris les traitements périmés (`FOR UPDATE SKIP LOCKED`) |
| POST | `/outbox/ack` | `{ eventId }` → livraison `delivered` **et** événement `dispatched` ; un rejeu ne le reprend plus |
| POST | `/outbox/fail` | `{ eventId, error, attempts }` → reprogramme l'événement (1 min → 1 h) ou le clôt en lettre morte à 8 tentatives |

## Contenu et modération

| Méthode | Chemin | Comportement |
| --- | --- | --- |
| GET | `/content/:id` | post, commentaire, story, média (`media_files.path`) ou sondage : identifiant, auteur, longueur, date — jamais le texte ni les bulletins |
| POST | `/moderation/result` | règles déterministes : signalement → examen humain ; contenu supprimé → succès sans effet ; texte très long sans code → suspect |
| POST | `/reports/escalate` | retrouve le signalement via l'événement, ouvre un dossier `moderation_cases` idempotent, priorité selon le motif |

## Notifications

| Méthode | Chemin | Comportement |
| --- | --- | --- |
| POST | `/notifications/dispatch` | retrouve la ligne `notifications` écrite par le déclencheur, réserve `push_sent_at` (un rejeu ne repousse pas), pousse si abonnement réel, borné à 2,5 s |
| GET | `/messages/:id/status` | `{ read, recipientOnline: null }` ; la lecture vient de `conversation_members.last_read_at` |

`recipientOnline` vaut toujours `null` : le cœur n'expose aucune présence de
chat. Renvoyer `false` serait une affirmation que nous ne pouvons pas prouver.

## Maintenance et comptes

| Méthode | Chemin | Comportement |
| --- | --- | --- |
| POST | `/maintenance/expire-statuses` | `purge_expired_stories(0)`, idempotent |
| POST | `/maintenance/cleanup-media` | même logique que `app/api/cron/purge-media` : stories 24 h + rétention confiance & sécurité |
| POST | `/maintenance/close-polls` | clôt les sondages ouverts dont `closes_at <= now()` ; idempotent, le déclencheur émet `poll.closed` |
| POST | `/accounts/deletion-step` | étapes `retrait des notifications`, `anonymisation`, `purge finale` ; exige une demande `compliance_requests` en cours ; transactionnel |
| GET | `/digests/daily`, `/digests/weekly` | compteurs agrégés depuis la base |
| GET | `/health` | état du canal + nombre d'événements en attente |

## Worker Cloudflare

Base : `https://devnet-automation.laudesmassamba1.workers.dev`

| Méthode | Chemin | Accès |
| --- | --- | --- |
| POST | `/v1/events` | HMAC (`X-DEVNET-Timestamp`, `X-DEVNET-Signature`), 64 Ko max |
| GET | `/healthz` | public, sans secret |
| GET | `/readyz` | public, D1 indispensable |
| GET | `/internal/status` | `Bearer $AUTOMATION_ADMIN_TOKEN` |
| POST | `/internal/replay` | administrateur |
| GET | `/internal/usage` | administrateur |

## Erreurs

- `401` signature ou jeton invalide.
- `403` accès administrateur refusé.
- `404` ressource absente (traité comme « rien à faire », pas comme une panne).
- `409` demande de suppression non confirmée.
- `422` événement invalide (type ou version inconnus).
- `429`/`5xx` repris par le Worker avec délai exponentiel.
- `501` point d'intégration assumé : la fonctionnalité n'existe pas encore.
- `503` base indisponible : le Worker reprend plus tard.
