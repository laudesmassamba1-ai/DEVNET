import { NextResponse } from "next/server";
import { authenticateApiToken, hasScope, type ApiTokenIdentity } from "@/lib/api/token-auth";
import { scopeRequiresAdmin } from "@/lib/api/scopes";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const API_NO_STORE = {
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
};

export async function isAdminAccount(userId: string): Promise<boolean> {
  const { rows } = await getPostgresPool().query<{ is_admin: boolean }>(
    "select is_admin from public.users where id = $1 limit 1",
    [userId],
  );
  return rows[0]?.is_admin === true;
}

export type ApiAuthorization =
  | { ok: true; identity: ApiTokenIdentity }
  | { ok: false; response: NextResponse };

/**
 * Vérifie le jeton, la portée, puis — pour les portées sensibles — que le
 * propriétaire est toujours administrateur. Le rôle est relu à chaque appel :
 * révoquer un compte coupe aussi ses jetons d'administration.
 */
export async function authorizeApi(
  request: Request,
  scope: string,
): Promise<ApiAuthorization> {
  const auth = await authenticateApiToken(request);
  if (!auth.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: API_NO_STORE },
      ),
    };
  }
  if (!hasScope(auth.identity, scope)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Portée ${scope} requise.` },
        { status: 403, headers: API_NO_STORE },
      ),
    };
  }
  if (scopeRequiresAdmin(scope) || auth.identity.scopes.some(scopeRequiresAdmin)) {
    try {
      if (!(await isAdminAccount(auth.identity.userId))) {
        return {
          ok: false,
          response: NextResponse.json(
            { error: "Le propriétaire du jeton n'est plus administrateur." },
            { status: 403, headers: API_NO_STORE },
          ),
        };
      }
    } catch {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Autorisation indisponible." },
          { status: 503, headers: API_NO_STORE },
        ),
      };
    }
  }
  return { ok: true, identity: auth.identity };
}

export function apiOptions(): NextResponse {
  return new NextResponse(null, { status: 204, headers: API_NO_STORE });
}
