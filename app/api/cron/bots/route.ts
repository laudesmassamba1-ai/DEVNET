/**
 * Déclenchement planifié de la flotte.
 *
 * Vercel Cron appelle cette route avec `Authorization: Bearer $CRON_SECRET`,
 * au rythme quotidien que le forfait Hobby autorise (un cron par jour au plus).
 * Un administrateur peut aussi la déclencher à la main. Sans secret et sans
 * session admin, la route refuse : elle lit des agrégats et peut ouvrir des
 * incidents.
 */
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api/server";
import { publishDueDrafts } from "@/lib/feed/scheduled";
import { runBotFleet } from "@/lib/bots/fleet";
import { withUser } from "@/platform/infrastructure/postgres/with-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

async function isAdmin(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  try {
    const rows = await withUser(userId, (query) =>
      query<{ is_admin: boolean }>(
        "select is_admin from public.users where id = $1 limit 1",
        [userId],
      ),
    );
    return rows[0]?.is_admin === true;
  } catch {
    return false;
  }
}

async function run(request: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET?.trim();
  const authorization = request.headers.get("authorization");
  const cronAllowed = Boolean(secret) && authorization === `Bearer ${secret}`;
  const adminAllowed = await isAdmin(await currentUserId().catch(() => null));

  if (!cronAllowed && !adminAllowed) {
    return NextResponse.json(
      {
        error: secret
          ? "non autorisé"
          : "flotte non configurée : CRON_SECRET absent et session non administratrice",
      },
      { status: secret ? 401 : 503, headers: NO_STORE },
    );
  }

  await publishDueDrafts(true).catch(() => 0);

  try {
    const report = await runBotFleet({
      trigger: "cron",
      actorId: adminAllowed ? await currentUserId().catch(() => null) : null,
    });
    return NextResponse.json(
      {
        ok: true,
        status: report.status,
        findings: report.findings,
        critical: report.critical,
        persisted: report.persisted,
        durationMs: report.durationMs,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    console.error(
      "[bots] exécution impossible",
      error instanceof Error ? error.message : String(error),
    );
    return NextResponse.json(
      { error: "flotte indisponible" },
      { status: 503, headers: NO_STORE },
    );
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  return run(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return run(request);
}
