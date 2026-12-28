# Ce qui tourne gratuitement

Relevé le 2026-12-28 sur les pages officielles. Un quota change sans prévenir :
relire la page avant de compter dessus.

Chaque service a un rôle différent. On n'ouvre pas plusieurs comptes chez le
même hébergeur pour additionner ses quotas : les comptes seraient fermés
ensemble, au pire moment.

| Service | Rôle dans DevNet | Limite gratuite | Quand on la dépasse |
|---|---|---|---|
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) | le site et ses routes | 4 h de processeur, 1 M d'appels, 100 Go par mois | le site est mis en pause |
| [Supabase Free](https://supabase.com/docs/guides/platform/billing-on-supabase) | la base | 500 Mo, 5 Go sortants par mois | la base est restreinte |
| Cloudflare R2 | médias | voir la page R2 | facturé |
| [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) | la ligne ouverte (`devnet-ligne`) | 100 000 demandes par jour | le site revient à l'appel espacé |
| [Cloudflare TURN et SFU](https://developers.cloudflare.com/realtime/sfu/platform/pricing/) | relais des appels ; grands directs plus tard | 1 000 Go par mois, ensemble | 0,05 $ le Go |
| [Neon Free](https://neon.com/pricing) | la copie de secours | 1 Go par projet, 100 h de calcul par mois | la copie s'arrête |
| [Neon Free, projet de KICHUB HQ](https://neon.com/docs/introduction/plans) | les sauvegardes chiffrées | 5 Go de fichiers, 5 Go de sortie par mois | l'envoi échoue, l'archive locale reste |
| GitHub Actions | tests, sauvegarde de nuit, application Mac | gratuit pour un dépôt public | sans objet |

Repérés mais pas branchés : [Upstash Redis](https://upstash.com/pricing/redis)
(500 000 commandes par mois), utile seulement si un compteur partagé devient
nécessaire.

## Ce qui allège le site

- **Un seul appel, `/api/nouveau`.** Il remplace la relecture entière des tables
  toutes les 2,5 s. 10 s sur le fil, 4 s dans une conversation, plus rare quand
  la personne ne touche plus à rien, arrêté quand l'onglet est caché.
- **La ligne ouverte.** Elle prévient l'appareil au lieu de le laisser demander.
  Elle ne transporte aucun texte. Mise en route : `scripts/set-live-line.sh`.
- **Le cache commun.** Seuls les médias visibles par tous et les recherches de
  GIF y passent. Un message, un groupe, une story ou un compte privé n'y passent
  jamais (`media_file_is_private`, migration 132).

## Mesurer

`scripts/test-news-load.ts` rejoue les deux façons de lire, avec les mêmes
membres et les mêmes écritures, sur une base et un serveur locaux. Il refuse une
base distante.
