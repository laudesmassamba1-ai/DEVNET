# Contrat d'événements — DevNet

Les événements vivent dans `public.event_outbox` (migration 043) et suivent la
convention du dépôt : une clé `type@version`, une enveloppe minimale, aucun
contenu privé.

```json
{
  "id": "uuid",
  "type": "post.created",
  "version": 1,
  "occurredAt": "2026-12-08T10:00:00.000Z",
  "actor": "uuid | null",
  "subject": { "post": "uuid" },
  "data": { "postId": "uuid", "authorId": "uuid" },
  "correlationId": "uuid | null"
}
```

`data` ne porte que des identifiants et des signaux techniques. Jamais de
texte de publication, de message privé, de mot de passe, de token, d'adresse
ou de fichier binaire.

## Garanties

- **Transactionnel** : chaque événement est écrit par un déclencheur
  PostgreSQL (`AFTER INSERT/UPDATE/DELETE`), dans la transaction de l'écriture
  métier. Une transaction annulée ne laisse aucun événement ; une transaction
  validée en laisse exactement un par fait.
- **Au moins une fois** : la boîte d'envoi conserve l'événement jusqu'à
  accusé de réception. Le drainage de secours revient toutes les 5 minutes.
- **Idempotence** : le Worker refuse un `id` déjà vu (D1), la boîte d'envoi
  reconnaît la livraison, les notifications ont une contrainte d'unicité et
  `notifications.push_sent_at` empêche une bannière d'être poussée deux fois.
- **Aucun événement artificiel** : aucun code applicatif ne publie après coup.
  La base est le seul producteur ; un rejeu applicatif ne peut pas dupliquer un
  fait déjà validé.

## Qui produit quoi

| Écriture réelle | Événement | Déclencheur |
| --- | --- | --- |
| `INSERT public.posts` | `post.created@1` | `event_post_created` (043) |
| `UPDATE public.posts` (texte, code, média) | `post.edited@1` | `automation_post_edited` (108) |
| `DELETE public.posts` | `post.deleted@1` | `automation_post_deleted` (108) |
| `INSERT public.comments` | `comment.created@1` | `automation_comment_created` (108) |
| `DELETE public.comments` | `comment.deleted@1` | `automation_comment_deleted` (108) |
| `INSERT public.follows` | `follow.created@1` | `automation_follow_created` (108) |
| `DELETE public.follows` | `follow.removed@1` | `automation_follow_removed` (108) |
| `INSERT public.stories` | `status.created@1` | `automation_status_created` (108) |
| `INSERT public.reports` | `report.created@1` | `automation_report_created` (108) |
| Mention réelle dans un post/commentaire | `mention.created@1` | `automation_mentions_from_*` (108) |
| `INSERT public.media_files` | `media.uploaded@1` | `automation_media_uploaded` (108) |
| `UPDATE media_files.status → ready` | `media.ready@1` | `automation_media_status_changed` (108) |
| `UPDATE media_files.status → failed` | `media.failed@1` | `automation_media_status_changed` (108) |
| `INSERT public.polls` | `poll.created@1` | `automation_poll_created` (108) |
| `UPDATE polls.closed_at` | `poll.closed@1` | `automation_poll_closed` (108) |
| `INSERT public.users` | `user.registered@1` | `event_user_registered` (043) |
| `INSERT public.compliance_requests` (`deletion`) | `user.deletion_requested@1` | `automation_deletion_requested` (108) |
| `compliance_requests.status → done` | `user.deletion_completed@1` | `automation_deletion_completed` (108) |
| Vérification d'une preuve | `proof.verified@1` | `event_proof_verified` (043) |

Les notifications persistantes de like, abonnement, mention, commentaire et
message sont elles aussi écrites par des déclencheurs. Le Worker ne fait que
le push, après avoir réservé `push_sent_at`.

## Correspondance avec la mission

| Mission | Clé projet | État |
| --- | --- | --- |
| `devnet.user.registered` | `user.registered@1` | produit à l'inscription (043) |
| `devnet.user.deletion_requested` | `user.deletion_requested@1` | produit à la demande (108) |
| `devnet.user.deletion_completed` | `user.deletion_completed@1` | produit à la clôture de la demande (108) |
| `devnet.post.published` | `post.created@1` | produit à la publication (043) |
| `devnet.post.edited` / `deleted` | `post.edited@1` / `post.deleted@1` | produits (108) |
| `devnet.comment.created` / `deleted` | `comment.created@1` / `comment.deleted@1` | produits (108) |
| `devnet.follow.created` / `removed` | `follow.created@1` / `follow.removed@1` | produits (108) |
| `devnet.mention.created` | `mention.created@1` | produit (108) |
| `devnet.status.created` | `status.created@1` | produit (108) |
| `devnet.report.created` | `report.created@1` | produit (108) |
| `devnet.media.uploaded` / `ready` / `failed` | `media.uploaded@1` / `media.ready@1` / `media.failed@1` | produits (108) |
| `devnet.poll.created` / `closed` | `poll.created@1` / `poll.closed@1` | produits (108) |
| `devnet.user.profile_completed` / `updated` | — | pas d'écriture dédiée identifiable ; point d'intégration |
| `devnet.reaction.summary_ready` | — | **non produit** : aucun résumé groupé n'est calculé ; le like unitaire est déjà notifié par déclencheur |
| `devnet.status.expired` | — | **non produit** : l'expiration est un balayage serveur (`purge_expired_stories`), pas un geste utilisateur |
| `devnet.message.offline_notification_requested` | — | **non produit** : aucune présence de chat exposée ; on ne prétend pas savoir qui est hors ligne |
| `devnet.moderation.decision_recorded` | — | **non produit** : la décision humaine passe par `lib/trust-safety/cases` ; événement à brancher quand la console l'émettra |
| `devnet.security.suspicious_activity` | — | produit par les modules de sécurité existants, pas par cette passerelle |

Les absences sont volontaires : elles correspondent à des fonctionnalités qui
n'existent pas encore, ou qui ne sont pas des écritures de cette passerelle.
Elles sont documentées, jamais simulées.

## Versionnement

- Ajouter une version : nouvelle clé `type@2`, l'ancienne reste acceptée
  pendant la période de dépréciation.
- Retirer une clé casse les consommateurs : elle n'est retirée qu'avec la
  version majeure du SDK (`shared/plugin-sdk/catalog.ts`).
- Le Worker refuse une version inconnue avec HTTP 422, avant tout traitement.
