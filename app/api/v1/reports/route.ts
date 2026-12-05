import { NextResponse } from "next/server";
import { apiOptions, authorizeApi, API_NO_STORE } from "@/lib/api/authorize";
import { listReports } from "@/lib/api/v1-data";
import { writeAudit } from "@/lib/admin-audit";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await authorizeApi(request, "moderation:read");
  if (!auth.ok) return auth.response;

  const status = new URL(request.url).searchParams.get("status");
  const filter =
    status === "all" || status === "resolved" || status === "dismissed" ? status : "open";

  try {
    return NextResponse.json(
      { data: await listReports(auth.identity.userId, filter) },
      { headers: API_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Signalements indisponibles." },
      { status: 503, headers: API_NO_STORE },
    );
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await authorizeApi(request, "moderation:write");
  if (!auth.ok) return auth.response;

  let body: { id?: unknown; status?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Corps JSON illisible." },
      { status: 400, headers: API_NO_STORE },
    );
  }
  const id = typeof body.id === "string" ? body.id : "";
  const status =
    body.status === "resolved" || body.status === "dismissed" ? body.status : null;
  if (!UUID.test(id) || !status) {
    return NextResponse.json(
      { error: "Signalement ou statut invalide." },
      { status: 400, headers: API_NO_STORE },
    );
  }

  try {
    const result = await getPostgresPool().query<{
      id: string;
      status: string;
      resolved_at: string | null;
    }>(
      `update public.reports
          set status = $2
        where id = $1
        returning id::text as id, status, resolved_at::text as resolved_at`,
      [id, status],
    );
    if (result.rowCount !== 1) {
      return NextResponse.json(
        { error: "Signalement introuvable." },
        { status: 404, headers: API_NO_STORE },
      );
    }
    await writeAudit({
      actorId: auth.identity.userId,
      action: status === "resolved" ? "report.resolve" : "report.dismiss",
      targetType: "report",
      targetId: id,
      details: { via: "api" },
    });
    return NextResponse.json({ data: result.rows[0] }, { headers: API_NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Classement impossible." },
      { status: 503, headers: API_NO_STORE },
    );
  }
}

export const OPTIONS = apiOptions;
