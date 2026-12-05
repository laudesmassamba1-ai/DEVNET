import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { hashApiToken } from "@/lib/api/token-auth";
import { cleanScopes, scopeRequiresAdmin } from "@/lib/api/scopes";
import { rateLimit } from "@/lib/security/rate-limit";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_ACTIVE_TOKENS = 10;

function cleanName(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 80) : "";
}

/** Liste les jetons actifs, sans jamais renvoyer leur empreinte. */
export async function GET(): Promise<NextResponse> {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401, headers: NO_STORE });
  }

  try {
    const { rows } = await getPostgresPool().query(
      `select id::text as id, name, prefix, scopes,
              created_at, last_used_at, expires_at
         from public.api_tokens
        where user_id = $1 and revoked_at is null
        order by created_at desc`,
      [userId],
    );
    return NextResponse.json({ tokens: rows }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Jetons indisponibles." },
      { status: 503, headers: NO_STORE },
    );
  }
}

/**
 * Crée un jeton. Le secret en clair n'est renvoyé qu'ici : il n'est stocké
 * nulle part ailleurs, et ne peut donc pas être réaffiché plus tard.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401, headers: NO_STORE });
  }

  const limited = rateLimit(`api-token-create:${userId}`, {
    limit: 5,
    windowMs: 60 * 60_000,
    blockMs: 60 * 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Trop de créations de jeton. Réessaie plus tard." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(limited.retryAfterSeconds) } },
    );
  }

  let body: { name?: unknown; scopes?: unknown } | null = null;
  try {
    body = (await request.json()) as { name?: unknown; scopes?: unknown };
  } catch {
    body = null;
  }
  const name = cleanName(body?.name);
  if (name.length < 1) {
    return NextResponse.json({ error: "Nom du jeton requis." }, { status: 400, headers: NO_STORE });
  }
  const scopes = cleanScopes(body?.scopes);

  const raw = `devnet_pat_${randomBytes(24).toString("base64url")}`;
  const prefix = raw.slice(0, 19);

  try {
    const pool = getPostgresPool();
    if (scopes.some(scopeRequiresAdmin)) {
      const owner = await pool.query<{ is_admin: boolean }>(
        "select is_admin from public.users where id = $1 limit 1",
        [userId],
      );
      if (owner.rows[0]?.is_admin !== true) {
        return NextResponse.json(
          { error: "Ces portées demandent un compte administrateur." },
          { status: 403, headers: NO_STORE },
        );
      }
    }

    const active = await pool.query<{ count: string }>(
      "select count(*)::text as count from public.api_tokens where user_id = $1 and revoked_at is null",
      [userId],
    );
    if (Number(active.rows[0]?.count ?? 0) >= MAX_ACTIVE_TOKENS) {
      return NextResponse.json(
        { error: "Révoque un ancien jeton avant d'en créer un autre." },
        { status: 409, headers: NO_STORE },
      );
    }

    const { rows } = await pool.query<{
      id: string;
      name: string;
      prefix: string;
      created_at: Date;
      scopes: string[];
    }>(
      `insert into public.api_tokens (user_id, name, prefix, token_hash, scopes)
       values ($1, $2, $3, $4, $5)
       returning id::text as id, name, prefix, scopes, created_at`,
      [userId, name, prefix, hashApiToken(raw), scopes],
    );

    return NextResponse.json(
      { token: raw, record: rows[0] },
      { status: 201, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Création du jeton impossible." },
      { status: 503, headers: NO_STORE },
    );
  }
}

/** Révoque définitivement un jeton possédé par la session courante. */
export async function DELETE(request: Request): Promise<NextResponse> {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401, headers: NO_STORE });
  }

  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Jeton invalide." }, { status: 400, headers: NO_STORE });
  }

  try {
    const result = await getPostgresPool().query(
      `update public.api_tokens
          set revoked_at = now()
        where id = $1 and user_id = $2 and revoked_at is null`,
      [id, userId],
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Jeton introuvable." }, { status: 404, headers: NO_STORE });
    }
    return new NextResponse(null, { status: 204, headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Révocation impossible." },
      { status: 503, headers: NO_STORE },
    );
  }
}
