# Migrer vers Kestra ou Windmill

L'infrastructure est volontairement portable : les workflows ne contiennent
aucune logique métier propre, ils orchestrent des routes internes stables.

## Ce qui se transpose tel quel

| Élément actuel | Équivalent Kestra / Windmill |
| --- | --- |
| `POST /api/internal/automation/*` | mêmes appels HTTP, mêmes signatures HMAC |
| 7 classes de workflows | 7 flows / scripts nommés |
| `step.do` | tâche avec reprise |
| `step.sleep` | `Sleep` / `sleep` durable |
| Cron toutes les 5 min | trigger schedule |
| D1 (idempotence, journal) | base de l'orchestrateur, ou conserver D1 via HTTP |
| Priorités P0–P3 | files ou labels de concurrence |

## Ce qu'il faut recréer

1. **Le canal signé** : un petit adaptateur qui calcule
   `HMAC-SHA256(timestamp + "." + corps)` et pose les deux en-têtes. Les
   secrets restent les mêmes.
2. **L'idempotence** : clé `event:<uuid>` dans le stockage de l'orchestrateur.
   Ne jamais remplacer par « l'événement ne sera livré qu'une fois » — la
   livraison est au moins une fois par construction.
3. **La boîte d'envoi** : continuer à vider `public.event_outbox`. Un trigger
   planifié de l'orchestrateur appelle `/outbox/claim`, puis `/outbox/ack` ou
   `/outbox/fail`. Ne pas supprimer l'outbox : elle protège contre les pannes
   de l'orchestrateur lui-même.
4. **Les limites** : le forfait gratuit Cloudflare disparaît, mais les quotas
   de l'orchestrateur apparaissent. Vérifier les prix avant toute migration.

## Ordre de bascule

1. Déployer les flows en mode observation (lecture seule, aucun POST).
2. Comparer les décisions avec celles du Worker sur 24 h.
3. Basculer le drainage de l'outbox vers le nouvel orchestrateur.
4. Désactiver le Cron Cloudflare, garder le Worker en secours une semaine.
5. Supprimer le Worker seulement après une semaine sans écart.

## Ce qu'il ne faut pas migrer

- La base métier (Neon) : elle reste la source de vérité.
- Les règles de modération humaines : elles appartiennent à la console
  existante, pas à l'orchestrateur.
- Les notifications temps réel : elles restent dans le backend.
