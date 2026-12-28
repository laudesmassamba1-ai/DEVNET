/**
 * Configuration Enflesh API Standard v1 (OAuth 2.1 / OIDC).
 *
 * Vérifié le 28/12/2026 : Enflesh Account est en ligne (page d'autorisation,
 * échange de code en JSON, clés ES384), mais il répond « Application inconnue »
 * à DevNet. Il manque donc l'inscription de DevNet chez Enflesh : identifiant,
 * secret, adresse de retour et émetteur (`iss`). Tant qu'ils sont absents,
 * `enfleshConfigured()` est faux, les routes répondent 503 et l'écran n'offre
 * que le code à 6 signes.
 *
 * Les variables sont lues depuis l'environnement **serveur** uniquement.
 */

/** Les adresses réelles d'Enflesh Account : celles des PDF ne répondent plus. */
export const ENFLESH_ACCOUNT_URL = "https://enflesh-account-a9j.pages.dev";
export const ENFLESH_ACCOUNT_API = "https://zixdpsvtytkyprzzixha.supabase.co/functions/v1/account";
export const ENFLESH_DEFAULT_BASE_URL = "https://enflesh-api.pages.dev";
export const ENFLESH_SANDBOX_BASE_URL = "https://enflesh-api-sandbox.pages.dev";

/** Scopes demandés par DevNet : identité, profil et lecture de la progression. */
export const ENFLESH_SCOPES = [
  "openid",
  "profile",
  "offline_access",
  "shift180.progress.read",
] as const;

export type EnfleshConfig = {
  /** Base de la passerelle, sans `/v1` (par défaut production). */
  baseUrl: string;
  /** Identifiant du client OAuth DevNet (WorkOS/AuthKit). */
  clientId: string;
  /** Secret du client OAuth DevNet — serveur uniquement. */
  clientSecret: string;
  /** URL d'autorisation (WorkOS AuthKit, domaine client spécifique). */
  authorizeUrl: string;
  /** URL d'échange de code et de refresh token. */
  tokenUrl: string;
  /** URL JWKS du fournisseur OIDC. */
  jwksUrl: string;
  /** URI de retour, enregistrée côté Enflesh. */
  redirectUri: string;
  /** `iss` attendu dans le jeton d'accès (vérification OIDC). */
  issuer: string;
  /** Clé de chiffrement des enveloppes (état + jetons). Réutilise le coffre GitHub. */
  cryptSecret: string;
};

export function enfleshConfig(
  env: Record<string, string | undefined> = process.env,
): EnfleshConfig {
  const baseUrl = (env.ENFLESH_API_BASE_URL ?? ENFLESH_DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  return {
    baseUrl,
    clientId: (env.ENFLESH_CLIENT_ID ?? "").trim(),
    clientSecret: env.ENFLESH_CLIENT_SECRET ?? "",
    authorizeUrl: (env.ENFLESH_AUTHORIZE_URL ?? "").trim() || `${ENFLESH_ACCOUNT_URL}/authorize`,
    tokenUrl: (env.ENFLESH_TOKEN_URL ?? "").trim() || `${ENFLESH_ACCOUNT_API}/auth/token`,
    jwksUrl: (env.ENFLESH_JWKS_URL ?? "").trim() || `${ENFLESH_ACCOUNT_API}/auth/jwks`,
    redirectUri: (env.ENFLESH_REDIRECT_URI ?? "").trim(),
    issuer: (env.ENFLESH_ISSUER ?? "").trim(),
    cryptSecret: env.ENFLESH_CRYPT_KEY ?? env.GITHUB_CRYPT_KEY ?? "",
  };
}

/** L'intégration est-elle utilisable ? Sans client OAuth, non. */
export function enfleshConfigured(
  config: EnfleshConfig = enfleshConfig(),
): boolean {
  return Boolean(
    config.clientId &&
      config.clientSecret &&
      config.authorizeUrl &&
      config.tokenUrl &&
      config.jwksUrl &&
      config.redirectUri &&
      config.issuer &&
      config.cryptSecret.length >= 32,
  );
}
