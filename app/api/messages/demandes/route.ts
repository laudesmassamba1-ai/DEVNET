/**
 * Demandes de message : `GET` les lit, `POST` en envoie une, `PATCH` y répond.
 *
 * Tout passe par le serveur : un expéditeur ne doit pas pouvoir lire qu'il a
 * été refusé, ce que la table dirait.
 */
import { after, NextRequest, NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { answerRequest, sendRequest, standingWith, waitingRequests } from "@/lib/message-requests-server";
import { tellLine } from "@/lib/news/line";
import { dispatchRequestPush } from "@/lib/push/notify-activity";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const say = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function guarded(run: (me: string) => Promise<NextResponse>): Promise<NextResponse> {
  try {
    const me = await currentUserId();
    if (!me) return say({ error: "Connecte-toi d’abord." }, 401);
    return await run(me);
  } catch (error) {
    console.error("[demandes] échec", error instanceof Error ? error.message : String(error));
    return say({ error: "Ça n’a pas marché, réessaie." }, 503);
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return guarded(async (me) => {
    const other = request.nextUrl.searchParams.get("avec");
    if (other === null) return say({ received: await waitingRequests(me) });
    if (!UUID.test(other)) return say({ error: "Compte introuvable." }, 400);
    return say({ standing: await standingWith(me, other) });
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return guarded(async (me) => {
    if (!rateLimit(`demandes:${me}`, { limit: 20, windowMs: 60_000, blockMs: 60_000 }).allowed) return say({ error: "Attends une minute avant de réessayer." }, 429);
    const body = (await request.json().catch(() => null)) as { to?: unknown; text?: unknown } | null;
    if (typeof body?.to !== "string" || !UUID.test(body.to) || typeof body.text !== "string") return say({ error: "Demande illisible." }, 400);
    const refused = await sendRequest(me, body.to, body.text);
    if (refused) return say({ error: refused.error }, refused.status);
    after(async () => {
      await Promise.all([dispatchRequestPush(me, "message_requests"), tellLine()]);
    });
    return say({ ok: true }, 201);
  });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  return guarded(async (me) => {
    const body = (await request.json().catch(() => null)) as { id?: unknown; accept?: unknown } | null;
    if (typeof body?.id !== "string" || !UUID.test(body.id) || typeof body.accept !== "boolean") return say({ error: "Réponse illisible." }, 400);
    const answer = await answerRequest(me, body.id, body.accept);
    if ("error" in answer) return say({ error: answer.error }, answer.status);
    after(async () => {
      await Promise.all([dispatchRequestPush(me, "message_requests"), tellLine()]);
    });
    return say(answer);
  });
}
