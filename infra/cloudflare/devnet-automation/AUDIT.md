# Audit DEVNET — point de départ de l'automatisation Cloudflare

Livrable d'ouverture de la mission (section 27 : « Commence par l'audit »).
État réel du dépôt au moment de l'audit — rien n'est supposé.

## 1. Application

- Next.js (App Router), rendu serveur + client, TypeScript strict.
- Déploiements : Vercel (`devnet-brown.vercel.app`) et Cloudflare Worker
  (`devnet.laudesmassamba1.workers.dev`) servent **la même application**.
- Base de vérité : Neon Postgres (`public` schema), migrations numérotées
  dans `db/migrations/` (107 à ce jour), exécution simulée puis `--apply`.
- Stockage médias : dépôt objet via `BLOB_READ_WRITE_TOKEN` (R2 compatible),
  téléversement fragmenté pour les vidéos.
- Notifications natives : Web Push (VAPID) via `lib/push/*` et
  `lib/device-notify.ts`.
- Appel en direct : Cloudflare Realtime (TURN), route `app/api/calls/turn`.
- Mode démo local (`NEXT_PUBLIC_FORCE_DEMO`) : mémoire persistée, sans serveur.

## 2. Architecture backend

- Hexagonale par module : `modules/{auth,events,feed,messages,moderation,
  stickers,stories}` — ports + infrastructure (postgres/memory) + application.
- `shared/plugin-sdk/` : contrat public du cœur — enveloppe d'événement
  versionnée (`EventEnvelope`), catalogue `EVENT_VERSIONS` (clé `type@version`),
  slots d'interface, capacités.

## 3. Événements et boîte d'envoi — DÉJÀ EN PLACE

- Table `public.event_outbox` (migration `043_event_outbox.sql`) avec index
  d'échéance et de type.
- Port `modules/events/ports/event-outbox-repository.ts` : `enqueue`,
  `claimDue`, `ensureDelivery`, `markDelivered`, `recordFailure` (avec mise en
  quarantaine = dead letter).
- Adaptateurs : Postgres et mémoire.
- `modules/events/application/dispatcher.ts` : drainage par lots, délai borné
  par gestionnaire, reprise des traitements périmés, retraits exponentiels.
- Catalogue courant : `post.created@1`, `proof.verified@1`,
  `user.registered@1`. **Ajouter une entrée est rétro-compatible** (règle
  écrite dans `catalog.ts`) — la mission étend ce catalogue, elle ne le
  remplace pas.

## 4. Décision de correspondance des événements

La mission nomme les événements `devnet.post.published` etc. La convention du
projet est `type@version` sans préfixe. La section 15 de la mission impose
d'« adapter aux conventions du projet » et interdit une deuxième architecture
parallèle : **les clés du catalogue font foi**, la table ci-dessous documente
la correspondance.

| Événement (mission)                 | Clé projet            |
| ----------------------------------- | --------------------- |
| devnet.user.registered              | user.registered@1     |
| devnet.user.profile_completed       | user.profile_completed@1 |
| devnet.user.profile_updated         | user.profile_updated@1 |
| devnet.user.deletion_requested      | user.deletion_requested@1 |
| devnet.user.deletion_completed      | user.deletion_completed@1 |
| devnet.post.published               | post.created@1        |
| devnet.post.edited                  | post.edited@1         |
| devnet.post.deleted                 | post.deleted@1        |
| devnet.comment.created              | comment.created@1     |
| devnet.comment.deleted              | comment.deleted@1     |
| devnet.follow.created               | follow.created@1      |
| devnet.follow.removed               | follow.removed@1      |
| devnet.mention.created              | mention.created@1     |
| devnet.reaction.summary_ready       | reaction.summary_ready@1 |
| devnet.status.created               | status.created@1      |
| devnet.status.expired               | status.expired@1      |
| devnet.media.uploaded               | media.uploaded@1      |
| devnet.media.ready                  | media.ready@1         |
| devnet.media.failed                 | media.failed@1        |
| devnet.poll.created                 | poll.created@1        |
| devnet.poll.closed                  | poll.closed@1         |
| devnet.message.offline_notification_requested | message.offline_notification_requested@1 |
| devnet.report.created               | report.created@1      |
| devnet.moderation.decision_recorded | moderation.decision_recorded@1 |
| devnet.security.suspicious_activity | security.suspicious_activity@1 |
| devnet.digest.requested             | digest.requested@1    |
| devnet.maintenance.requested        | maintenance.requested@1 |

## 5. Automatisations déjà présentes à réutiliser

- `app/api/cron/bots` + `lib/bots/fleet.ts` : flotte de comptes (Vercel Cron,
  **une seule planification possible** sur le forfait Hobby).
- `app/api/cron/purge-media` : nettoyage des médias.
- `app/api/cron/sentinels` : veille.
- `cloudflare/cron/` : Worker de planification déjà déployé côté Cloudflare
  (Cron Triggers), candidat naturel pour les trois déclencheurs de la mission.
- `cloudflare/devnet-proxy/` : proxy Worker existant.

## 6. Ce qui n'existe pas encore (points d'intégration préparés)

- Aucune route `app/api/internal/automation/*` — à créer (section 15).
- Aucun Worker d'automatisation — `infra/cloudflare/devnet-automation/` le
  crée, sans toucher aux Workers existants.
- Aucune table technique D1 (idempotence, suivi, dead letter) — la mission la
  réserve explicitement ; la base métier reste Neon.
- Aucun digest, ni workflows de modération asynchrones : les écrans
  d'administration (`app/admin`, `app/moderation`) existent et restent la
  source des décisions humaines ; l'automatisation n'exécute que le
  déterministe.

## 7. Contraintes en vigueur

- Budget 0 : forfaits gratuits uniquement, aucun abonnement, aucun service
  facturé, aucune vérification tarifaire contournée.
- Aucun agent IA en production : workflows déterministes.
- Ne jamais perdre un événement : la boîte d'envoi est transactionnelle, la
  livraison est « au moins une fois », les traitements sont idempotents.
- Les notifications ne doivent jamais ralentir la publication ni la
  messagerie (qualité n°2).
