import { createAuthService, type AuthService } from "@/modules/auth/application/auth-service";
import { PostgresAuthRepository } from "@/modules/auth/infrastructure/postgres/postgres-auth-repository";
import {
  exchangeOAuthCode,
  fetchOAuthProfile,
  readOAuthConfig,
  readOAuthStateSecret,
} from "@/modules/auth/infrastructure/oauth/oauth-client";
import {
  cancelHandoff,
  depositSession,
  handoffAwaits,
  openHandoff,
  pruneHandoffs,
  redeemSession,
} from "@/modules/auth/infrastructure/postgres/handoff-store";
import { createAccountSecurity } from "@/modules/auth/infrastructure/postgres/account-security-store";
import type { AuthRepository } from "@/modules/auth/ports/auth-repository";
import { getPostgresPool } from "./infrastructure/postgres/pool";

export function getServerAuthRepository(): AuthRepository {
  return new PostgresAuthRepository({
    query: async (sql, values) => (await getPostgresPool().query(sql, values)).rows,
  });
}

export function getServerAuthService(): AuthService {
  return createAuthService({ repository: getServerAuthRepository(), needsSecondFactor: serverSecurity.needsSecondFactor });
}

/** Réseau et configuration OAuth, composés hors des routes. */
export const serverOAuthClient = {
  config: readOAuthConfig,
  stateSecret: readOAuthStateSecret,
  exchangeCode: exchangeOAuthCode,
  fetchProfile: fetchOAuthProfile,
};
/**
 * Une requête SQL nue, pour les adaptateurs qui n'ont pas de service.
 *
 * Les billets de dépôt de session n'ont ni règle métier ni port : une
 * écriture, une lecture, rien à abstraire. Le pool reste le même que
 * celui du dépôt d'authentification — une seule connexion par instance.
 */
export function getAuthDatabase() {
  return async <T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    values?: unknown[],
  ): Promise<T[]> => (await getPostgresPool().query(sql, values)).rows as T[];
}

/**
 * Les billets de dépôt de session, composés ici comme le reste.
 *
 * L'adaptateur reçoit sa requête au lieu de la chercher : c'est ce conteneur
 * qui sait quel pool sert l'authentification, et une route n'a besoin que du
 * contrat. Sans ce point d'entrée, trois routes importaient l'adaptateur
 * Postgres directement — la frontière d'architecture tombait, et l'adaptateur
 * ne se testait qu'avec une base montée.
 */
export const serverHandoff = {
  open: () => openHandoff(getAuthDatabase()),
  deposit: (id: string, token: string, expiresAt: Date, secret: string) =>
    depositSession(getAuthDatabase(), id, token, expiresAt, secret),
  redeem: (id: string, verifier: string, secret: string) =>
    redeemSession(getAuthDatabase(), id, verifier, secret),
  awaits: (id: string, verifier: string) => handoffAwaits(getAuthDatabase(), id, verifier),
  cancel: (id: string) => cancelHandoff(getAuthDatabase(), id),
  prune: () => pruneHandoffs(getAuthDatabase()),
};

/** Second facteur, clés d'accès et appareils connectés. */
export const serverSecurity = createAccountSecurity((sql, values) => getAuthDatabase()(sql, values));
