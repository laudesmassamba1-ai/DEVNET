import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { rateLimit } from "@/lib/security/rate-limit";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Retire une publication du fil du lecteur.
 *
 * Ce n'est ni un blocage ni une suppression : la publication reste visible
 * sur son profil et pour tout le monde. Le filtre est appliqué côté
 * PostgreSQL, pas seulement à l'écran, pour qu'un rechargement ne la fasse
 * pas revenir et qu'elle ne consomme pas une place dans la pagination.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401, headers: NO_STORE });
  }

  const limited = rateLimit(`feed-hide:${userId}`, {
    limit: 60,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Trop de masquages. Réessaie dans un instant." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(limited.retryAfterSeconds) } },
    );
  }

  let body: { postId?: unknown } | null = null;
  try {
    body = (await request.json()) as { postId?: unknown };
  } catch {
    body = null;
  }
  const postId = typeof body?.postId === "string" ? body.postId.trim() : "";
  if (!UUID_RE.test(postId)) {
    return NextResponse.json({ error: "Publication invalide." }, { status: 400, headers: NO_STORE });
  }

  try {
    await getPostgresPool().query(
      `insert into public.feed_hidden_posts (user_id, post_id)
       values ($1, $2)
       on conflict (user_id, post_id) do nothing`,
      [userId, postId],
    );
  } catch {
    return NextResponse.json(
      { error: "Masquage impossible. Réessaie dans un instant." },
      { status: 503, headers: NO_STORE },
    );
  }

  return new NextResponse(null, { status: 204, headers: NO_STORE });
}
