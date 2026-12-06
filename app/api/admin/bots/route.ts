import { NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireAdmin } from "@/lib/admin-server";
import { BOT_ROSTER, runBotFleet } from "@/lib/bots/fleet";
import { rateLimit } from "@/lib/security/rate-limit";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RunRow = {
  id: string;
  trigger_kind: string;
  status: string;
  findings: number;
  critical: number;
  duration_ms: number;
  started_at: string;
  finished_at: string | null;
  actor_pseudo: string | null;
};

type FindingRow = {
  id: string;
  run_id: string;
  bot: string;
  severity: string;
  title: string;
  detail: string;
  evidence: Record<string, unknown>;
  action: string;
  created_at: string;
  active: boolean;
};

/** État de la flotte et historique récent. */
export async function GET(): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }

  try {
    const pool = getPostgresPool();
    const [runs, findings] = await Promise.all([
      pool.query<RunRow>(`
        select r.id::text as id, r.trigger_kind, r.status, r.findings, r.critical,
               r.duration_ms, r.started_at::text as started_at,
               r.finished_at::text as finished_at,
               u.pseudo as actor_pseudo
          from public.bot_runs r
          left join public.users u on u.id = r.actor_id
         order by r.started_at desc
         limit 20
      `),
      // Un constat répété n'est affiché qu'une fois ; `active` dit s'il
      // appartient encore au dernier tour, pour ne pas alerter sur du résolu.
      pool.query<FindingRow>(`
        with latest as (
          select id from public.bot_runs order by started_at desc limit 1
        ), dedup as (
          select distinct on (f.bot, f.title)
                 f.id::text as id, f.run_id::text as run_id, f.bot, f.severity,
                 f.title, f.detail, f.evidence, f.action,
                 f.created_at::text as created_at,
                 (f.run_id = (select id from latest)) as active
            from public.bot_findings f
           order by f.bot, f.title, f.created_at desc
        )
        select * from dedup order by created_at desc limit 60
      `),
    ]);
    return NextResponse.json(
      { configured: true, roster: BOT_ROSTER, runs: runs.rows, findings: findings.rows },
      { headers: ADMIN_NO_STORE },
    );
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "42P01") {
      return NextResponse.json(
        {
          configured: false,
          roster: BOT_ROSTER,
          runs: [],
          findings: [],
          message: "Migration 100 non appliquée : la flotte peut tourner, mais sans historique.",
        },
        { headers: ADMIN_NO_STORE },
      );
    }
    return NextResponse.json(
      { error: "Flotte indisponible." },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}

/** Exécution à la demande depuis la tour. */
export async function POST(): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }

  const limited = rateLimit(`bots:run:${admin.userId}`, {
    limit: 2,
    windowMs: 60_000,
    blockMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Les bots viennent de tourner. Patiente une minute." },
      {
        status: 429,
        headers: { ...ADMIN_NO_STORE, "Retry-After": String(limited.retryAfterSeconds) },
      },
    );
  }

  try {
    const run = await runBotFleet({ trigger: "manual", actorId: admin.userId });
    return NextResponse.json({ run, roster: BOT_ROSTER }, { headers: ADMIN_NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Exécution de la flotte impossible." },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}
