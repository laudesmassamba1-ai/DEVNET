/**
 * Vote sur un sondage.
 *
 * La base décide (`vote_poll`, migration 124) : droit de lire, échéance,
 * choix unique ou multiple. Revoter la même réponse la retire.
 */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { withUser } from "@/platform/infrastructure/postgres/with-user";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  let userId: string | null;
  try {
    userId = await currentUserId();
  } catch {
    return NextResponse.json({ error: "session indisponible" }, { status: 503, headers: NO_STORE });
  }
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as { optionId?: unknown } | null;
  const optionId = typeof body?.optionId === "string" ? body.optionId : "";
  if (!UUID.test(id) || !UUID.test(optionId)) {
    return NextResponse.json({ error: "identifiant invalide" }, { status: 400, headers: NO_STORE });
  }

  const limit = rateLimit(`polls:vote:${userId}`, {
    limit: 30,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limit.allowed) {
    return NextResponse.json({ error: "trop de votes en peu de temps" }, { status: 429, headers: NO_STORE });
  }

  try {
    const [row] = await withUser(userId, (query) =>
      query<{ poll: unknown }>("select public.vote_poll($1::uuid, $2::uuid) as poll", [id, optionId]),
    );
    return NextResponse.json({ poll: row?.poll ?? null }, { headers: NO_STORE });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "P0002") return NextResponse.json({ error: "sondage introuvable" }, { status: 404, headers: NO_STORE });
    if (code === "P0001") return NextResponse.json({ error: (error as Error).message }, { status: 409, headers: NO_STORE });
    return NextResponse.json({ error: "vote impossible" }, { status: 503, headers: NO_STORE });
  }
}
