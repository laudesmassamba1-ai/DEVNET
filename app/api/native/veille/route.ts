/**
 * Ce que l'application Android demande quand son écran est fermé.
 *
 * Une page dans une application ne reçoit pas les notifications du web : son
 * service de veille lit donc cette route, qui rend le strict nécessaire en une
 * requête. Un appel qui sonne, le nombre de non-lus, et la dernière nouvelle.
 */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { callsForUser } from "@/lib/calls/server";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

const SAYS: Record<string, string> = {
  message: "t'a envoyé un message.",
  like: "a aimé ta publication.",
  comment: "a commenté ta publication.",
  mention: "t'a mentionné.",
  follow: "te suit.",
};

type News = { id: string; kind: string; actor: string | null; unread: string };

export async function GET(): Promise<NextResponse> {
  const userId = await currentUserId().catch(() => null);
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }
  try {
    const pool = getPostgresPool();
    const [calls, { rows }] = await Promise.all([
      callsForUser(pool, userId),
      pool.query<News>(
        `select n.id::text as id, n.kind, u.prenom as actor, count(*) over () as unread
           from public.notifications n
           left join public.users u on u.id = n.actor_id
          where n.recipient_id = $1 and n.read_at is null
          order by n.created_at desc
          limit 1`,
        [userId],
      ),
    ]);
    const ringing = calls.find((call) =>
      call.createdBy !== userId && call.participants.some((one) => one.userId === userId && one.state === "invited"),
    );
    const caller = ringing?.participants.find((one) => one.userId === ringing.createdBy);
    const [last] = rows;
    return NextResponse.json(
      {
        call: ringing
          ? {
              id: ringing.id,
              video: ringing.kind === "video",
              title: ringing.scope === "group" ? ringing.title || "Appel de groupe" : (caller?.name ?? "DevNet"),
              url: ringing.scope === "group" ? `/groups/${ringing.contextId}?call=${ringing.id}` : `/messages?call=${ringing.id}`,
            }
          : null,
        unread: Number(last?.unread ?? 0),
        news: last
          ? {
              id: last.id,
              title: last.actor ?? "DevNet",
              body: SAYS[last.kind] ?? "Tu as une nouvelle notification.",
              message: last.kind === "message",
              url: last.kind === "message" ? "/messages" : "/notifications",
            }
          : null,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    console.error("[veille] lecture impossible", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "veille indisponible" }, { status: 503, headers: NO_STORE });
  }
}
