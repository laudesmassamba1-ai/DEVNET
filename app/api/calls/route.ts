import { NextRequest, NextResponse, after } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { tellLine } from "@/lib/news/line";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { rateLimit } from "@/lib/security/rate-limit";
import { callsForUser, startCall } from "@/lib/calls/server";
import { CALL_KINDS, CALL_SCOPES, type CallKind, type CallScope } from "@/lib/calls/types";
import { dispatchCallPush } from "@/lib/push/notify-call";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

async function viewer(): Promise<string | null> {
  try {
    return await currentUserId();
  } catch {
    return null;
  }
}

/** Appels en cours ou en sonnerie pour le compte connecté. */
export async function GET(): Promise<NextResponse> {
  const userId = await viewer();
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }
  try {
    return NextResponse.json(
      { calls: await callsForUser(getPostgresPool(), userId) },
      { headers: NO_STORE },
    );
  } catch (error) {
    console.error(
      "[calls] lecture impossible",
      error instanceof Error ? error.message : String(error),
    );
    return NextResponse.json({ error: "appels indisponibles" }, { status: 503, headers: NO_STORE });
  }
}

/** Démarre un appel direct ou de groupe. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const userId = await viewer();
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }

  const limited = rateLimit(`calls:start:${userId}`, {
    limit: 6,
    windowMs: 60_000,
    blockMs: 30_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Trop d'appels lancés. Patiente un instant." },
      {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": String(limited.retryAfterSeconds) },
      },
    );
  }

  let body: { scope?: unknown; kind?: unknown; contextId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "corps JSON invalide" }, { status: 400, headers: NO_STORE });
  }

  const scope =
    typeof body.scope === "string" && CALL_SCOPES.includes(body.scope as CallScope)
      ? (body.scope as CallScope)
      : null;
  const kind =
    typeof body.kind === "string" && CALL_KINDS.includes(body.kind as CallKind)
      ? (body.kind as CallKind)
      : null;
  const contextId = typeof body.contextId === "string" ? body.contextId.trim() : "";
  if (!scope || !kind || !contextId) {
    return NextResponse.json(
      { error: "scope, kind et contextId sont requis" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await startCall(getPostgresPool(), { userId, scope, kind, contextId });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    // La réponse part d'abord : le lanceur doit entendre sa propre sonnerie
    // sans attendre que seize téléphones aient reçu leur bannière.
    after(() => Promise.all([tellLine(), dispatchCallPush(result.call)]));
    return NextResponse.json({ call: result.call }, { status: 201, headers: NO_STORE });
  } catch (error) {
    console.error(
      "[calls] création impossible",
      error instanceof Error ? error.message : String(error),
    );
    return NextResponse.json({ error: "appel impossible" }, { status: 503, headers: NO_STORE });
  }
}
