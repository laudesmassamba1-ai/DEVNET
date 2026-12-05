import { NextResponse } from "next/server";
import { authenticateApiToken, hasScope } from "@/lib/api/token-auth";
import { rateLimit } from "@/lib/security/rate-limit";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

/**
 * Fil public en lecture, pour les intégrations.
 *
 * Le jeton identifie un compte mais ne donne accès qu'aux publications
 * publiques : une publication de communauté restreinte n'apparaît jamais,
 * même si son auteur est le propriétaire du jeton. C'est la même règle que
 * l'aperçu social, et elle est appliquée en SQL.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const auth = await authenticateApiToken(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE });
  }
  if (!hasScope(auth.identity, "read")) {
    return NextResponse.json({ error: "Portée read requise." }, { status: 403, headers: NO_STORE });
  }

  const limited = rateLimit(`api-v1-posts:${auth.identity.tokenId}`, {
    limit: 120,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Trop de requêtes." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(limited.retryAfterSeconds) } },
    );
  }

  const url = new URL(request.url);
  const requested = Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(requested)
    ? Math.min(Math.max(Math.trunc(requested), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const before = url.searchParams.get("before")?.trim() || null;
  if (before && Number.isNaN(Date.parse(before))) {
    return NextResponse.json(
      { error: "Curseur invalide (date ISO attendue)." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const { rows } = await getPostgresPool().query(
      `select p.id::text as id, p.title, p.text, p.has_code, p.code, p.lang,
              p.tags, p.created_at, p.likes, p.comments, p.reposts,
              u.id::text as author_id, u.pseudo, u.prenom, u.avatar_url
         from public.posts p
         join public.users u on u.id = p.author_id
         left join public.communities c on c.id = p.community_id
        where (p.community_id is null or c.visibility = 'public')
          and ($2::timestamptz is null or p.created_at < $2::timestamptz)
        order by p.created_at desc
        limit $1`,
      [limit, before],
    );

    const last = rows[rows.length - 1] as { created_at?: Date } | undefined;
    return NextResponse.json(
      {
        data: rows,
        nextCursor: rows.length === limit && last?.created_at ? last.created_at.toISOString() : null,
      },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Publications indisponibles." },
      { status: 503, headers: NO_STORE },
    );
  }
}
