import { after, NextRequest, NextResponse } from "next/server";
import { tellLine } from "@/lib/news/line";
import { currentUserId } from "@/lib/api/server";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { actOnCall, isUuid, loadOne } from "@/lib/calls/server";
import type { CallAction } from "@/lib/calls/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const ACTIONS: CallAction[] = ["join", "decline", "leave", "end"];

type Context = { params: Promise<{ id: string }> };

async function viewer(): Promise<string | null> {
  try {
    return await currentUserId();
  } catch {
    return null;
  }
}

/** État de l'appel et de ses participants. */
export async function GET(_request: NextRequest, context: Context): Promise<NextResponse> {
  const userId = await viewer();
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "appel invalide" }, { status: 400, headers: NO_STORE });
  }
  try {
    const call = await loadOne(getPostgresPool(), id, userId);
    if (!call) {
      return NextResponse.json({ error: "appel introuvable" }, { status: 404, headers: NO_STORE });
    }
    return NextResponse.json({ call }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "appel indisponible" }, { status: 503, headers: NO_STORE });
  }
}

/** Rejoindre, refuser, quitter ou terminer. */
export async function POST(request: NextRequest, context: Context): Promise<NextResponse> {
  const userId = await viewer();
  if (!userId) {
    return NextResponse.json({ error: "session requise" }, { status: 401, headers: NO_STORE });
  }
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "appel invalide" }, { status: 400, headers: NO_STORE });
  }

  let body: { action?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "corps JSON invalide" }, { status: 400, headers: NO_STORE });
  }
  const action =
    typeof body.action === "string" && ACTIONS.includes(body.action as CallAction)
      ? (body.action as CallAction)
      : null;
  if (!action) {
    return NextResponse.json({ error: "action inconnue" }, { status: 400, headers: NO_STORE });
  }

  try {
    const call = await actOnCall(getPostgresPool(), id, userId, action);
    if (!call) {
      return NextResponse.json({ error: "appel introuvable" }, { status: 404, headers: NO_STORE });
    }
    after(tellLine);
    return NextResponse.json({ call }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "action impossible" }, { status: 503, headers: NO_STORE });
  }
}
