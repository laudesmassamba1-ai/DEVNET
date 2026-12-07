/**
 * Résultats d'un sondage.
 *
 * Les compteurs sont agrégés par le serveur : la table `poll_votes` ne
 * laisse jamais un lecteur voir **qui** a voté. Un lecteur anonyme peut
 * consulter les totaux, pas les bulletins.
 */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "identifiant invalide" }, { status: 400, headers: NO_STORE });
  }

  let userId: string | null = null;
  try {
    userId = await currentUserId();
  } catch {
    userId = null;
  }

  try {
    const pool = getPostgresPool();
    const poll = await pool.query<{
      id: string;
      post_id: string;
      author_id: string;
      question: string;
      multiple_choice: boolean;
      closes_at: string;
      closed_at: string | null;
    }>(
      `select id, post_id, author_id, question, multiple_choice, closes_at, closed_at
         from public.polls where id = $1`,
      [id],
    );
    if (poll.rows.length === 0) {
      return NextResponse.json({ error: "sondage introuvable" }, { status: 404, headers: NO_STORE });
    }

    const options = await pool.query<{ id: string; label: string; position: number; votes: number }>(
      `select o.id, o.label, o.position, count(v.user_id)::int as votes
         from public.poll_options o
         left join public.poll_votes v on v.option_id = o.id
        where o.poll_id = $1
        group by o.id, o.label, o.position
        order by o.position asc`,
      [id],
    );

    const mine = userId
      ? await pool.query<{ option_id: string }>(
          "select option_id from public.poll_votes where poll_id = $1 and user_id = $2",
          [id, userId],
        )
      : { rows: [] as { option_id: string }[] };

    const total = options.rows.reduce((sum, option) => sum + option.votes, 0);
    return NextResponse.json(
      {
        poll: poll.rows[0],
        options: options.rows,
        totalVotes: total,
        myVotes: mine.rows.map((row) => row.option_id),
        open: poll.rows[0].closed_at === null && Date.parse(poll.rows[0].closes_at) > Date.now(),
      },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json({ error: "résultats indisponibles" }, { status: 503, headers: NO_STORE });
  }
}
