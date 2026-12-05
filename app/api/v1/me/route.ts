import { NextResponse } from "next/server";
import { authenticateApiToken, hasScope } from "@/lib/api/token-auth";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** Profil public du propriétaire du jeton. */
export async function GET(request: Request): Promise<NextResponse> {
  const auth = await authenticateApiToken(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE });
  }
  if (!hasScope(auth.identity, "read")) {
    return NextResponse.json({ error: "Portée read requise." }, { status: 403, headers: NO_STORE });
  }

  try {
    const { rows } = await getPostgresPool().query(
      `select id::text as id, pseudo, prenom, bio, filiere, niveau,
              langages, avatar_color, avatar_url, ville, pays, links,
              followers, following, account_type, verified, created_at
         from public.users
        where id = $1
        limit 1`,
      [auth.identity.userId],
    );
    if (!rows[0]) {
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404, headers: NO_STORE });
    }
    return NextResponse.json({ data: rows[0] }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Profil indisponible." },
      { status: 503, headers: NO_STORE },
    );
  }
}
