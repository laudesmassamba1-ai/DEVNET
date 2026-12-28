import { after, NextRequest, NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { tellLine } from "@/lib/news/line";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { rateLimit } from "@/lib/security/rate-limit";
import { appendSignal, isUuid, participantOf, signalsFor } from "@/lib/calls/server";
import type { SignalKind } from "@/lib/calls/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const KINDS: SignalKind[] = ["offer", "answer", "ice", "join", "leave", "media"];
const MAX_PAYLOAD = 24_000;

type Context = { params: Promise<{ id: string }> };

async function viewer(): Promise<string | null> {
  try {
    return await currentUserId();
  } catch {
    return null;
  }
}

/** Enveloppes SDP/ICE adressées à ce participant depuis un curseur. */
export async function GET(request: NextRequest, context: Context): Promise<NextResponse> {
  const userId = await viewer();
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "appel invalide" }, { status: 400, headers: NO_STORE });
  }
  const since = Number(request.nextUrl.searchParams.get("since") ?? "0");
  try {
    const signals = await signalsFor(
      getPostgresPool(),
      id,
      userId,
      Number.isFinite(since) && since > 0 ? Math.trunc(since) : 0,
    );
    return NextResponse.json({ signals }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "signalisation indisponible" }, { status: 503, headers: NO_STORE });
  }
}

/** Dépose une offre, une réponse ou un candidat pour un pair de l'appel. */
export async function POST(request: NextRequest, context: Context): Promise<NextResponse> {
  const userId = await viewer();
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "appel invalide" }, { status: 400, headers: NO_STORE });
  }

  const limited = rateLimit(`calls:signal:${userId}`, {
    limit: 180,
    windowMs: 60_000,
    blockMs: 15_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "signalisation trop dense" },
      {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": String(limited.retryAfterSeconds) },
      },
    );
  }

  const pool = getPostgresPool();
  try {
    if (!(await participantOf(pool, id, userId))) {
      return NextResponse.json({ error: "appel introuvable" }, { status: 404, headers: NO_STORE });
    }
    let body: { to?: unknown; kind?: unknown; payload?: unknown };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return NextResponse.json({ error: "corps JSON invalide" }, { status: 400, headers: NO_STORE });
    }
    const to = typeof body.to === "string" ? body.to.trim() : "";
    const kind =
      typeof body.kind === "string" && KINDS.includes(body.kind as SignalKind)
        ? (body.kind as SignalKind)
        : null;
    if (!isUuid(to) || !kind) {
      return NextResponse.json({ error: "destinataire et type requis" }, { status: 400, headers: NO_STORE });
    }
    const payload = body.payload ?? {};
    if (JSON.stringify(payload).length > MAX_PAYLOAD) {
      return NextResponse.json({ error: "enveloppe trop volumineuse" }, { status: 413, headers: NO_STORE });
    }
    const ok = await appendSignal(pool, { callId: id, from: userId, to, kind, payload });
    if (!ok) {
      return NextResponse.json({ error: "pair invalide" }, { status: 400, headers: NO_STORE });
    }
    after(tellLine);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "signalisation indisponible" }, { status: 503, headers: NO_STORE });
  }
}
