import { createHash } from "node:crypto";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export interface ApiTokenIdentity {
  tokenId: string;
  userId: string;
  scopes: string[];
}

export type ApiTokenAuth =
  | { ok: true; identity: ApiTokenIdentity }
  | { ok: false; status: 401 | 503; error: string };

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Authentifie un jeton Bearer.
 *
 * Le jeton complet n'est comparé à rien : on hache la valeur reçue et on
 * cherche l'empreinte. Une base lue ne contient donc aucun secret
 * rejouable. Le refus est volontairement identique pour un jeton absent,
 * inconnu ou révoqué — sinon la réponse dit lequel existe.
 */
export async function authenticateApiToken(request: Request): Promise<ApiTokenAuth> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) {
    return { ok: false, status: 401, error: "Jeton Bearer requis." };
  }

  const raw = match[1];
  if (!raw.startsWith("devnet_pat_") || raw.length < 24) {
    return { ok: false, status: 401, error: "Jeton invalide." };
  }

  try {
    const { rows } = await getPostgresPool().query<{
      id: string;
      user_id: string;
      scopes: string[] | null;
    }>(
      `select id::text as id, user_id::text as user_id, scopes
         from public.api_tokens
        where token_hash = $1
          and revoked_at is null
          and (expires_at is null or expires_at > now())
        limit 1`,
      [hashApiToken(raw)],
    );

    const token = rows[0];
    if (!token) return { ok: false, status: 401, error: "Jeton invalide ou révoqué." };

    // La trace d'usage est best-effort : un échec d'écriture ne doit pas
    // refuser un appel de lecture déjà authentifié.
    void getPostgresPool()
      .query(
        `update public.api_tokens
            set last_used_at = now()
          where id = $1
            and (last_used_at is null or last_used_at < now() - interval '5 minutes')`,
        [token.id],
      )
      .catch(() => undefined);

    return {
      ok: true,
      identity: {
        tokenId: token.id,
        userId: token.user_id,
        scopes: token.scopes ?? ["read"],
      },
    };
  } catch {
    return { ok: false, status: 503, error: "Authentification indisponible." };
  }
}

export function hasScope(identity: ApiTokenIdentity, scope: string): boolean {
  return identity.scopes.includes(scope) || identity.scopes.includes("*");
}
