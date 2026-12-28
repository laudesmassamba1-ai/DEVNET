# Intégration Enflesh API Standard v1 dans DevNet

DevNet lit la progression Shift180 (180 jours) via la passerelle
Enflesh API Standard v1 (OAuth 2.1 / OIDC). Sources : les cinq
documents de `docs_integration_shift180/` (API-Shift180, Guide-API-Shift180,
Enflesh API Standard v1, phase 3, OpenAPI 3.1).

## Ce que voit le membre

Un membre **ne configure rien** : `/shift180` propose les six mois, il suit ceux
qu'il veut, coche les points d'un jour, le valide, et partage s'il le souhaite.

- Tout se passe dans DevNet, on ne quitte jamais le site pour apprendre :
  - `/shift180` : **Aujourd'hui**, **Programme**, **Progression**, **Diplômes**, **Lexique** ;
  - `/shift180/jour/N` : la leçon, ses schémas, ses vidéos, l'atelier et
    son exercice corrigé, puis les points à cocher et la validation ;
  - `/shift180/examen/N` et `/shift180/examen/final` : les examens ;
  - `/diplome/CODE` : un certificat, public et vérifiable par son code ;
  - `/shift180/cours/N` : le cours facultatif « Architecture des ordinateurs ».
- **Les leçons** sont dans `public/cours/shift180/`, reprises du dépôt
  ENFLESHHQ/Shift180 par `scripts/import-shift180.ts`. L'import transforme le HTML
  en arbre de balises connues et s'arrête sur toute balise inattendue ; l'écran
  n'injecte jamais de HTML.
- ⚠️ **Droit de reprise.** La licence de Shift180 interdit la publication sans
  autorisation écrite. Cette reprise repose sur l'accord écrit d'Enflesh, déclaré
  par le responsable de DevNet le 27/12/2026. Garder ce document avec les papiers
  du projet. Le crédit et la licence sont affichés sous le programme.
- **Qui a écrit quoi.** Shift180 n'a rédigé que les jours 1 à 60 ; du 61 au 180,
  son site répète un même texte vide. DevNet a écrit ces 120 leçons, les
  180 exercices et les 108 questions d'examen, dans `content/cours/mois-*.md` et
  `lib/cours/examens/questions.ts`. `npm run cours` les publie dans
  `public/cours/devnet/` ; `npm run test:cours` joue la solution de chaque jour et
  vérifie que le code de départ échoue.
- **L'atelier** tourne dans un cadre isolé du navigateur : page, JavaScript, React,
  un terminal avec Git et npm, Node, Express et MongoDB. Ces trois derniers et le
  terminal sont simulés : rien ne s'exécute sur le serveur.
- **Un exercice réussi est déclaré par le navigateur** (`shift180_exercises`), donc
  un membre habile peut le forcer. **Les examens, eux, sont tirés, notés et
  délivrés par le serveur** (`app/api/shift180/examen`) : la bonne réponse et
  l'ordre des choix ne quittent jamais la base (migration 120).
- **Le diplôme** est une certification de DevNet : ni diplôme d'État, ni diplôme
  d'Enflesh, et la page l'écrit. En démonstration il porte « sans valeur ».
- **Inscription** : Shift180 demande nom, e-mail et mot de passe ; le compte
  DevNet les a déjà, on ne les redemande pas. Son API ne crée pas de compte.
- **Relier un compte Shift180** (facultatif) : le membre crée un code dans
  Shift180, DevNet l'échange (`POST /v1/links`, droit `links:write`) et reprend
  les jours validés et les points cochés (`progress:read`).
  `app/api/shift180/account`, rangé par `lib/shift180/sync.ts`. DevNet relit le
  compte tout seul quand le membre ouvre ses cours, et l'écran montre ce que
  Shift180 répond (jours, jour en cours, série), y compris quand c'est zéro.
- **Deux codes existent dans Shift180** (Paramètres, Connexions) : celui à 6
  signes, pour les applications tierces, que DevNet échange lui-même ; et
  `lnk_…`, pour Enflesh Account, que seule l'autorisation OAuth peut échanger. Le
  champ de DevNet reconnaît les deux ; le second marchera dès qu'Enflesh aura
  inscrit DevNet (voir « Ce qu'il faut à Enflesh »).
- **Renvoyer un jour à Shift180** demande `progress:write`, pas encore accordé :
  l'appel est prêt et reste sans effet d'ici là.
- **Accès** : `SHIFT180_API_KEY` sert à la liaison. `SHIFT180_CLIENT_ID` et
  `SHIFT180_CLIENT_SECRET` (`efap…` et `efs_…`) ouvrent la passerelle Enflesh. Elle
  prend le relais pour lire les jours si la clé s'arrête, mais sans leurs points à
  cocher (vérifié le 27/12/2026). `scripts/set-shift180-vercel.sh` pose les trois.
  `npm run shift180:check` dit si l'accès répond, sans afficher de secret.
- `shift180.users.read` donne les profils et e-mails de tous les membres de
  Shift180 : DevNet n'en a pas besoin et ne l'appelle pas.
- L'avancement est à DevNet : `shift180_courses` et `shift180_days`
  (migration 117), `shift180_chapters` et `shift180_accounts` (migration 119),
  `shift180_exercises`, `shift180_exams` et `shift180_certificates` (migration 120).
  Chacun ne lit que les siens.
- Les règles sont celles de Shift180 (`lib/shift180/course.ts`) : les jours dans
  l'ordre, le suivant le lendemain, au fuseau de Brazzaville.
- ⚠️ La documentation annonce l'arrêt des clés `sh180_live_…` à la bascule vers
  Enflesh. La liaison par code s'arrêtera avec elles : il faudra alors passer par
  l'autorisation OAuth décrite plus bas.

La liaison OAuth décrite ci-dessous s'ouvre depuis le même écran, une fois DevNet
inscrit chez Enflesh.

## État

- **Passerelles vivantes** : `https://enflesh-api.pages.dev/v1/health`
  → 200, sandbox idem, API Shift180 directe (`yivntxzdlnsakbxwbzta`)
  → 200.
- **Enflesh Account est en ligne** (vérifié le 28/12/2026) : page
  d'autorisation `https://enflesh-account-a9j.pages.dev/authorize`, échange de
  code et clés sur `https://zixdpsvtytkyprzzixha.supabase.co/functions/v1/account`
  (`/auth/token`, corps JSON ; `/auth/jwks`, clés ES384). Ce sont les valeurs par
  défaut de `lib/enflesh/config.ts`.
- **DevNet n'y est pas inscrit** : son identifiant d'application y reçoit
  `invalid_client`. Tant que c'est le cas, les routes répondent 503 et l'écran
  n'offre que le code à 6 signes.

## Architecture

- `lib/enflesh/config.ts` — variables serveur, `configured()` pour le
  mode dégradé.
- `lib/enflesh/oauth.ts` — PKCE S256, `state` scellé (enveloppe AES-GCM
  de `lib/github/crypto.ts`), `authorizeUrl`, `publicOrigin`.
- `lib/enflesh/jwt.ts` — vérification ES384 et RS256 via JWKS (WebCrypto natif,
  aucun import), `iss`/`aud`/`exp`/`iat`/`nonce`.
- `lib/enflesh/client.ts` — passerelle : `/v1/me`, `/v1/me/profile`,
  `/v1/products/shift180/me/summary`, `PUT .../me/progress/{day}`,
  `POST .../me/link`, `DELETE /v1/me/connections/{client_id}`, échange
  de code et refresh rotatif.
- `lib/enflesh/cache.ts` — cache mémoire LRU plafonné (200 entrées,
  TTL 5 min) sur le résumé.
- `lib/enflesh/session.ts` — jetons chiffrés dans le cookie `httpOnly`
  `devnet_enflesh` (path `/api/enflesh`, 30 jours max).
- `lib/enflesh/webhook.ts` — CloudEvents + Standard Webhooks : HMAC sur
  `${webhook-id}.${webhook-timestamp}.${corps brut}`, tolérance 5 min.
- `app/api/enflesh/` — `authorize`, `callback` (échange, vérification
  JWT, `GET /v1/me`, écriture de la liaison sous `withUser`),
  `status`, `summary`, `link` (ticket `lnk_…`), `unlink`, `progress`,
  `progress/[day]`, `webhooks` (204 immédiat, invalidation de cache).
- `db/migrations/116_enflesh_links.sql` — liaison par personne
  (`user_id`, `enflesh_user_id` `usr_…`, `scopes`, `status`), RLS
  `enflesh_self_*`, **aucun jeton en table**.

## Règles à garder

- Les jetons portent le membre DevNet (`u`) et ne servent qu'à lui : le
  cookie survit à un changement de compte sur le même navigateur.
- Un jeton renouvelé est toujours réécrit (`persistRefreshed`), même quand la
  passerelle refuse la suite : réutiliser l'ancien révoque la famille.
- « Non lié » arrive en `404` ou en `409 account_not_linked`
  (`isUnlinked`) ; `consent_required` et `connection_revoked` renvoient à la
  connexion (`needsConsent`).
- ⚠️ Non vérifié contre le vrai service, faute de client OAuth : la présence
  du `nonce` dans le jeton d'accès et `aud` égal au `client_id`.

## Variables requises (serveur uniquement)

```
ENFLESH_API_BASE_URL=https://enflesh-api.pages.dev
ENFLESH_CLIENT_ID=...
ENFLESH_CLIENT_SECRET=...
ENFLESH_AUTHORIZE_URL=...
ENFLESH_TOKEN_URL=...
ENFLESH_JWKS_URL=...
ENFLESH_REDIRECT_URI=https://<origine>/api/enflesh/callback
ENFLESH_ISSUER=...
ENFLESH_CRYPT_KEY=<32 caractères minimum, sinon GITHUB_CRYPT_KEY>
ENFLESH_WEBHOOK_SECRET=whsec_…
```

Scopes demandés : `openid profile offline_access shift180.progress.read`.

## Ce qu'il faut à Enflesh

1. Inscrire DevNet dans Enflesh Account : identifiant et secret de client, avec
   l'adresse de retour `https://devnet-brown.vercel.app/api/enflesh/callback` et
   les droits ci-dessus.
2. Donner l'émetteur (`iss`) attendu dans les jetons.
3. Enregistrer l'abonnement webhook `io.enflesh.shift180.progress.completed`
   sur `https://<origine>/api/enflesh/webhooks` et donner le secret
   `whsec_…` une seule fois.

Poser ensuite `ENFLESH_CLIENT_ID`, `ENFLESH_CLIENT_SECRET`, `ENFLESH_REDIRECT_URI`
et `ENFLESH_ISSUER` : l'écran propose alors aussi le code Enflesh.
