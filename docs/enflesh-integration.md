# Intégration Enflesh API Standard v1 dans DevNet

DevNet lit la progression Shift180 (180 jours) via la passerelle
Enflesh API Standard v1 (OAuth 2.1 / OIDC). Sources : les cinq
documents de `docs_integration_shift180/` (API-Shift180, Guide-API-Shift180,
Enflesh API Standard v1, phase 3, OpenAPI 3.1).

## État

- **Passerelles vivantes** : `https://enflesh-api.pages.dev/v1/health`
  → 200, sandbox idem, API Shift180 directe (`yivntxzdlnsakbxwbzta`)
  → 200.
- **Pas de client OAuth DevNet** : l'identité est WorkOS AuthKit, dont
  le domaine d'autorisation réel n'est pas dans les documents
  (`enflesh-account.pages.dev` ne résout pas). Sans client, les routes
  répondent 503 propre, la page `/shift180` affiche l'état vide.
- **API Shift180 à clé `sh180_live_…` non intégrée** : la doc annonce
  l'arrêt de ces clés à la bascule vers le standard.

## Architecture

- `lib/enflesh/config.ts` — variables serveur, `configured()` pour le
  mode dégradé.
- `lib/enflesh/oauth.ts` — PKCE S256, `state` scellé (enveloppe AES-GCM
  de `lib/github/crypto.ts`), `authorizeUrl`, `publicOrigin`.
- `lib/enflesh/jwt.ts` — vérification RS256 via JWKS (WebCrypto natif,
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
- `app/shift180/page.tsx` — connexion, code `lnk_…`, progression, fermé,
  hors ligne. L'entrée des réglages (`components/Shift180Entry.tsx`) ne
  s'affiche que si `/api/enflesh/status` répond `available: true`.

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

1. Créer le client OAuth DevNet (WorkOS AuthKit) : client ID, secret,
   redirect URI, scopes ci-dessus.
2. Donner les URLs réelles d'autorisation, de token et de JWKS, et
   l'`iss` attendu.
3. Enregistrer l'abonnement webhook `io.enflesh.shift180.progress.completed`
   sur `https://<origine>/api/enflesh/webhooks` et donner le secret
   `whsec_…` une seule fois.

Sans ces éléments, l'intégration reste livrée en mode « non configuré ».
