/**
 * Création d'un sondage.
 *
 * Un sondage est attaché à une publication : c'est elle qui porte le texte,
 * l'auteur et la visibilité dans le fil. Sans publication fournie, la route
 * en crée une avec la question — le sondage n'est jamais orphelin.
 *
 * Le vote et le comptage restent transactionnels dans le backend : aucun
 * Workflow ne compte de voix.
 */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { withUser } from "@/platform/infrastructure/postgres/with-user";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Body = {
  question?: unknown;
  options?: unknown;
  multiple?: unknown;
  closesAt?: unknown;
  postId?: unknown;
};

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(request: Request): Promise<NextResponse> {
  let userId: string | null;
  try {
    userId = await currentUserId();
  } catch {
    return NextResponse.json({ error: "session indisponible" }, { status: 503, headers: NO_STORE });
  }
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }

  const limit = rateLimit(`polls:create:${userId}`, {
    limit: 10,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limit.allowed) {
    return NextResponse.json({ error: "trop de sondages en peu de temps" }, { status: 429, headers: NO_STORE });
  }

  const body = (await request.json().catch(() => null)) as Body | null;
  const question = text(body?.question, 300);
  const rawOptions = Array.isArray(body?.options) ? body.options : [];
  const options = rawOptions.map((entry) => text(entry, 120)).filter(Boolean);

  if (question.length < 1 || options.length < 2 || options.length > 10) {
    return NextResponse.json(
      { error: "question requise, entre 2 et 10 options" },
      { status: 400, headers: NO_STORE },
    );
  }
  if (new Set(options.map((entry) => entry.toLowerCase())).size !== options.length) {
    return NextResponse.json({ error: "options en double" }, { status: 400, headers: NO_STORE });
  }

  const now = Date.now();
  const requestedClose = typeof body?.closesAt === "string" ? Date.parse(body.closesAt) : NaN;
  const closesAt = Number.isFinite(requestedClose)
    ? new Date(Math.min(Math.max(requestedClose, now + 3_600_000), now + 30 * 24 * 3_600_000))
    : new Date(now + 7 * 24 * 3_600_000);

  const multiple = body?.multiple === true;
  const requestedPost = text(body?.postId, 40);

  try {
    const result = await withUser(userId, async (query) => {
      let postId = requestedPost;
      if (postId) {
        if (!UUID.test(postId)) return { error: "publication invalide", status: 400 as const };
        const owned = await query<{ id: string }>(
          "select id from public.posts where id = $1 and author_id = $2",
          [postId, userId],
        );
        if (owned.length === 0) return { error: "publication introuvable", status: 404 as const };
      } else {
        const post = await query<{ id: string }>(
          "insert into public.posts (author_id, text) values ($1, $2) returning id",
          [userId, question],
        );
        postId = post[0]?.id ?? "";
        if (!postId) return { error: "publication non créée", status: 500 as const };
      }

      const poll = await query<{ id: string }>(
        `insert into public.polls (post_id, author_id, question, multiple_choice, closes_at)
         values ($1, $2, $3, $4, $5) returning id`,
        [postId, userId, question, multiple, closesAt.toISOString()],
      );
      const pollId = poll[0]?.id;
      if (!pollId) return { error: "sondage non créé", status: 500 as const };

      for (const [index, label] of options.entries()) {
        await query(
          "insert into public.poll_options (poll_id, label, position) values ($1, $2, $3)",
          [pollId, label, index],
        );
      }

      return { pollId, postId };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status, headers: NO_STORE });
    }
    return NextResponse.json(result, { status: 201, headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "création impossible" }, { status: 503, headers: NO_STORE });
  }
}
