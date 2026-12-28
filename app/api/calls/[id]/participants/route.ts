import { after, NextRequest, NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { tellLine } from "@/lib/news/line";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { rateLimit } from "@/lib/security/rate-limit";
import { addGuest, isUuid, removeGuest } from "@/lib/calls/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Ajout et retrait d'un participant, par le lanceur de l'appel.
 *
 * Les deux gestes passent par la même route parce qu'ils décrivent la même
 * administration de la salle : une seule vérification d'identité, un seul
 * quota, un seul format de réponse. `add` et `remove` sont explicites dans
 * le corps — jamais déduits de la forme de la requête.
 */
const NO_STORE = { "Cache-Control": "no-store" } as const;
const ACTIONS = ["add", "remove"] as const;

type GuestAction = (typeof ACTIONS)[number];
type Context = { params: Promise<{ id: string }> };

async function viewer(): Promise<string | null> {
  try {
    return await currentUserId();
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest, context: Context): Promise<NextResponse> {
  const actorId = await viewer();
  if (!actorId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "appel invalide" }, { status: 400, headers: NO_STORE });
  }

  /* Un ajout fait sonner quelqu'un : douze par minute suffisent même en
     réunion, et bornent le coût d'un script mal écrit. */
  const limited = rateLimit(`calls:guest:${actorId}`, {
    limit: 12,
    windowMs: 60_000,
    blockMs: 30_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Trop d'invitations en peu de temps. Patiente un instant." },
      {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": String(limited.retryAfterSeconds) },
      },
    );
  }

  let body: { action?: unknown; userId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "corps JSON invalide" }, { status: 400, headers: NO_STORE });
  }

  const action =
    typeof body.action === "string" && ACTIONS.includes(body.action as GuestAction)
      ? (body.action as GuestAction)
      : null;
  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  if (!action || !isUuid(userId)) {
    return NextResponse.json(
      { error: "action et userId sont requis" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const pool = getPostgresPool();
    const result =
      action === "add"
        ? await addGuest(pool, { callId: id, actorId, userId })
        : await removeGuest(pool, { callId: id, actorId, userId });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    after(tellLine);
    return NextResponse.json({ call: result.call }, { headers: NO_STORE });
  } catch (error) {
    console.error(
      "[calls] administration impossible",
      error instanceof Error ? error.message : String(error),
    );
    return NextResponse.json(
      { error: "Gestion des participants indisponible." },
      { status: 503, headers: NO_STORE },
    );
  }
}
