/**
 * Vote sur un sondage.
 *
 * Le comptage ne quitte jamais la transaction : `select … for update` sur le
 * sondage, vérification de l'échéance, remplacement du vote pour un choix
 * unique, puis insertion. Un Workflow ne verra que `poll.closed`, jamais des
 * votes à additionner.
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
    const result = await withUser(userId, async (query) => {
      const polls = await query<{
        id: string;
        multiple_choice: boolean;
        closes_at: string;
        closed_at: string | null;
      }>(
        `select id, multiple_choice, closes_at, closed_at
           from public.polls where id = $1 for update`,
        [id],
      );
      const poll = polls[0];
      if (!poll) return { error: "sondage introuvable", status: 404 as const };

      if (poll.closed_at !== null || Date.parse(poll.closes_at) <= Date.now()) {
        return { error: "sondage clos", status: 409 as const };
      }

      const option = await query<{ id: string }>(
        "select id from public.poll_options where id = $1 and poll_id = $2",
        [optionId, id],
      );
      if (option.length === 0) return { error: "option invalide", status: 400 as const };

      if (!poll.multiple_choice) {
        await query("delete from public.poll_votes where poll_id = $1 and user_id = $2", [id, userId]);
      }

      await query(
        `insert into public.poll_votes (poll_id, option_id, user_id)
         values ($1, $2, $3)
         on conflict do nothing`,
        [id, optionId, userId],
      );

      const counts = await query<{ option_id: string; votes: number }>(
        `select option_id, count(*)::int as votes
           from public.poll_votes where poll_id = $1
          group by option_id`,
        [id],
      );
      return { voted: optionId, counts };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status, headers: NO_STORE });
    }
    return NextResponse.json(result, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "vote impossible" }, { status: 503, headers: NO_STORE });
  }
}
