/**
 * Second facteur, clés d'accès, défis de connexion et appareils connectés.
 *
 * Ces tables n'ont aucun droit pour les rôles de la passerelle : tout passe
 * par ici. Les règles de calcul sont dans `lib/security/totp.ts` et
 * `lib/security/webauthn.ts`.
 */
import { createHash, randomBytes } from "node:crypto";
import { decryptValue, encryptValue } from "@/lib/github/crypto";
import { hashRecoveryCode, matchTotp, newRecoveryCodes, newTotpSecret } from "@/lib/security/totp";
import type { NewKey } from "@/lib/security/webauthn";

export type SecurityQuery = <T extends Record<string, unknown> = Record<string, unknown>>(sql: string, values?: unknown[]) => Promise<T[]>;
export type ChallengeKind = "second_facteur" | "passkey_ajout" | "passkey_connexion";
export type Challenge = { id: string; userId: string | null; challenge: string };

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const MAX_ATTEMPTS = 6;
const MAX_KEYS = 10;

/** Sans clé de chiffrement, un secret ne se range pas : la fonction est fermée. */
const vaultSecret = () => process.env.GITHUB_CRYPT_KEY?.trim() || process.env.AUTH_OAUTH_SECRET?.trim() || "";

export function createAccountSecurity(query: SecurityQuery) {
  const store = {
    async needsSecondFactor(userId: string): Promise<boolean> {
      try {
        return (await query("select 1 from public.user_second_factor where user_id = $1 and confirmed_at is not null", [userId])).length > 0;
      } catch (error) {
        // Base d'avant la migration 125 : personne n'a pu l'activer.
        if ((error as { code?: string }).code === "42P01") return false;
        throw error;
      }
    },

    async status(userId: string, sessionId: string) {
      const [[factor], keys, sessions, [password]] = await Promise.all([
        query<{ on: boolean; left: number }>(
          `select confirmed_at is not null as on,
                  (select count(*)::int from public.user_recovery_codes c where c.user_id = f.user_id and c.used_at is null) as left
             from public.user_second_factor f where user_id = $1`, [userId]),
        query("select id, label, created_at, last_used_at from public.user_passkeys where user_id = $1 order by created_at", [userId]),
        query("select id, user_agent, created_at, (id = $2) as here from public.sessions where user_id = $1 and expires_at > now() order by (id = $2) desc, created_at desc limit 30", [userId, sessionId]),
        query<{ has: boolean }>("select exists (select 1 from public.user_credentials where user_id = $1) as has", [userId]),
      ]);
      return { secondFactor: factor?.on === true, codesLeft: factor?.on ? factor.left : 0, keys, sessions, hasPassword: password?.has === true };
    },

    async startTotp(userId: string): Promise<string | null> {
      const secret = newTotpSecret();
      const sealed = await encryptValue(vaultSecret(), secret);
      const rows = await query(
        `insert into public.user_second_factor (user_id, secret_enc) values ($1, $2)
         on conflict (user_id) do update set secret_enc = excluded.secret_enc, last_step = 0, created_at = now()
           where user_second_factor.confirmed_at is null
         returning user_id`, [userId, sealed]);
      return rows.length > 0 ? secret : null;
    },

    /** Le code est-il bon ? Il est consommé dans la même écriture. */
    async takeTotp(userId: string, code: string, confirming = false): Promise<boolean> {
      const [row] = await query<{ secret_enc: string; last_step: string; confirmed: boolean }>(
        "select secret_enc, last_step, confirmed_at is not null as confirmed from public.user_second_factor where user_id = $1", [userId]);
      if (!row || row.confirmed === confirming) return false;
      const secret = await decryptValue(vaultSecret(), row.secret_enc);
      const step = secret ? matchTotp(secret, code, Number(row.last_step)) : null;
      if (step === null) return false;
      return (await query(
        `update public.user_second_factor set last_step = $2, confirmed_at = coalesce(confirmed_at, now())
          where user_id = $1 and last_step < $2 returning user_id`, [userId, step])).length > 0;
    },

    async takeRecovery(userId: string, code: string): Promise<boolean> {
      return (await query(
        "update public.user_recovery_codes set used_at = now() where user_id = $1 and code_hash = $2 and used_at is null returning user_id",
        [userId, hashRecoveryCode(userId, code)])).length > 0;
    },

    async takeAnyCode(userId: string, code: string): Promise<boolean> {
      return /^\s*\d{3}\s?\d{3}\s*$/.test(code) ? store.takeTotp(userId, code) : store.takeRecovery(userId, code);
    },

    async renewRecovery(userId: string): Promise<string[]> {
      const codes = newRecoveryCodes();
      await query(
        `with gone as (delete from public.user_recovery_codes where user_id = $1)
         insert into public.user_recovery_codes (user_id, code_hash) select $1, unnest($2::text[])`,
        [userId, codes.map((one) => hashRecoveryCode(userId, one))]);
      return codes;
    },

    async stopTotp(userId: string): Promise<void> {
      await query("with codes as (delete from public.user_recovery_codes where user_id = $1) delete from public.user_second_factor where user_id = $1", [userId]);
    },

    /** Ouvre un défi. Le jeton part dans un cookie, seule son empreinte reste. */
    async openChallenge(kind: ChallengeKind, userId: string | null, challenge: string, minutes = 10): Promise<string> {
      const token = randomBytes(32).toString("base64url");
      await query(
        `with old as (delete from public.auth_challenges where expires_at < now())
         insert into public.auth_challenges (user_id, kind, token_hash, challenge, expires_at)
         values ($1, $2, $3, $4, now() + make_interval(mins => $5))`, [userId, kind, sha256(token), challenge, minutes]);
      return token;
    },

    /** Compte un essai et rend le défi, tant qu'il en reste. */
    async tryChallenge(kind: ChallengeKind, token: string | null): Promise<Challenge | null> {
      if (!token) return null;
      const [row] = await query<{ id: string; user_id: string | null; challenge: string }>(
        `update public.auth_challenges set attempts = attempts + 1
          where token_hash = $1 and kind = $2 and expires_at > now() and attempts < $3
          returning id, user_id, challenge`, [sha256(token), kind, MAX_ATTEMPTS]);
      return row ? { id: row.id, userId: row.user_id, challenge: row.challenge } : null;
    },
    async closeChallenge(id: string): Promise<boolean> {
      return (await query("delete from public.auth_challenges where id = $1 returning id", [id])).length > 0;
    },

    async keyIds(userId: string): Promise<string[]> {
      return (await query<{ credential_id: string }>("select credential_id from public.user_passkeys where user_id = $1", [userId])).map((one) => one.credential_id);
    },
    async addKey(userId: string, key: NewKey, label: string): Promise<boolean> {
      return (await query(
        `insert into public.user_passkeys (user_id, credential_id, public_key, algorithm, counter, label)
         select $1, $2, $3, $4, $5, $6 where (select count(*) from public.user_passkeys where user_id = $1) < ${MAX_KEYS}
         on conflict (credential_id) do nothing returning id`,
        [userId, key.credentialId, key.publicKey, key.algorithm, key.counter, label.trim().slice(0, 60) || "Clé d'accès"])).length > 0;
    },
    async findKey(credentialId: string) {
      const [row] = await query<{ id: string; user_id: string; public_key: string; counter: string; email: string }>(
        `select k.id, k.user_id, k.public_key, k.counter, a.email from public.user_passkeys k join auth.users a on a.id = k.user_id where k.credential_id = $1`, [credentialId]);
      return row ? { id: row.id, userId: row.user_id, email: row.email, publicKey: row.public_key, counter: Number(row.counter) } : null;
    },
    async markKey(id: string, before: number, counter: number): Promise<boolean> {
      return (await query("update public.user_passkeys set counter = $3, last_used_at = now() where id = $1 and counter = $2 returning id", [id, before, counter])).length > 0;
    },
    async dropKey(userId: string, id: string): Promise<boolean> {
      return (await query("delete from public.user_passkeys where user_id = $1 and id::text = $2 returning id", [userId, id])).length > 0;
    },

    async emailOf(userId: string): Promise<string | null> {
      return (await query<{ email: string }>("select email from auth.users where id = $1", [userId]))[0]?.email ?? null;
    },
    /** Ferme une session, ou toutes les autres si `id` est nul. */
    async closeSessions(userId: string, here: string, id: string | null): Promise<number> {
      return (await query("delete from public.sessions where user_id = $1 and id::text <> $2 and ($3::text is null or id::text = $3) returning id", [userId, here, id])).length;
    },

    async setBirth(userId: string, date: string): Promise<void> {
      await query("insert into public.user_birth (user_id, birth_date) values ($1, $2) on conflict (user_id) do nothing", [userId, date]);
    },
    /** Ce que ces tables savent du membre, pour son export. Ni secret, ni empreinte, ni clé. */
    async accountFacts(userId: string): Promise<Record<string, unknown>> {
      const [[account], identities, keys, sessions, [factor]] = await Promise.all([
        query("select u.email, u.created_at, (select to_char(b.birth_date, 'YYYY-MM-DD') from public.user_birth b where b.user_id = u.id) as date_de_naissance from public.users u where u.id = $1", [userId]),
        query("select provider, email, created_at from public.user_identities where user_id = $1 order by created_at", [userId]),
        query("select label, created_at, last_used_at from public.user_passkeys where user_id = $1 order by created_at", [userId]),
        query("select user_agent, created_at, expires_at from public.sessions where user_id = $1 order by created_at", [userId]),
        query<{ on: boolean }>("select confirmed_at is not null as on from public.user_second_factor where user_id = $1", [userId]),
      ]);
      return { ...account, connexions_externes: identities, cles_d_acces: keys, appareils: sessions, double_verification: factor?.on === true };
    },

    async hasBirth(userId: string): Promise<boolean> {
      return (await query("select 1 from public.user_birth where user_id = $1", [userId])).length > 0;
    },
  };
  return store;
}
export type AccountSecurity = ReturnType<typeof createAccountSecurity>;
