/**
 * Résultats d'un sondage.
 *
 * Les compteurs sont agrégés par le serveur : la table `poll_votes` ne
 * laisse jamais un lecteur voir **qui** a voté. Un lecteur anonyme peut
 * consulter les totaux, pas les bulletins.
 */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { withAnon, withUser, type UserQuery } from "@/platform/infrastructure/postgres/with-user";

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
    /* `poll_results` obéit aux règles de lecture de la publication : un
       sondage d'abonnés ou d'un compte privé reste introuvable pour les autres. */
    const read = async (query: UserQuery) => {
      const [poll] = await query<{ post_id: string }>("select post_id from public.polls where id = $1", [id]);
      if (!poll) return null;
      const [row] = await query<{ found: unknown[] }>("select public.poll_results(array[$1::uuid]) as found", [poll.post_id]);
      return row?.found[0] ?? null;
    };
    const poll = userId ? await withUser(userId, read) : await withAnon(read);
    if (!poll) {
      return NextResponse.json({ error: "sondage introuvable" }, { status: 404, headers: NO_STORE });
    }
    return NextResponse.json({ poll }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "résultats indisponibles" }, { status: 503, headers: NO_STORE });
  }
}
