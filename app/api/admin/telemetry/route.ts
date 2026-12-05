/**
 * Télémétrie lue par la tour de contrôle.
 *
 * Trois vues, une seule requête HTTP : les totaux de fiabilité sur 30 jours,
 * la série quotidienne sur 14 jours, et les événements récents. Les agrégats
 * sont calculés en base : télécharger 200 000 lignes pour compter des
 * sessions serait un contresens sur mobile comme sur un serveur.
 *
 * L'accès est celui de la politique RLS de `telemetry_events` : la route
 * ouvre une session `authenticated`, et seule une personne `is_admin` peut
 * lire. Aucune donnée nominative n'est renvoyée : ni pseudo, ni adresse.
 */
import { NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireAdmin } from "@/lib/admin-server";
import { withUser } from "@/platform/infrastructure/postgres/with-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_DAYS = 30;
const SERIES_DAYS = 14;

type Totals = {
  events: number;
  sessions: number;
  crash_free_sessions: number;
  errors: number;
  users: number;
  screens: number;
};

type Daily = { day: string; events: number; sessions: number };
type Named = {
  name: string;
  events: number;
  sessions: number;
  last_at?: string;
};
type EventRow = {
  name: string;
  kind: string;
  screen: string;
  session_id: string;
  client_at: string;
  props: Record<string, unknown>;
};

export async function GET(): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }

  try {
    const data = await withUser(admin.userId, async (query) => {
      const [totals] = await query<Totals>(`
        with s as (
          select session_id, bool_or(kind = 'error') as failed
            from public.telemetry_events
           where created_at >= now() - interval '${WINDOW_DAYS} days'
           group by session_id
        )
        select
          (select count(*)::int from public.telemetry_events
            where created_at >= now() - interval '${WINDOW_DAYS} days') as events,
          (select count(*)::int from s) as sessions,
          (select count(*)::int from s where not failed) as crash_free_sessions,
          (select count(*)::int from public.telemetry_events
            where created_at >= now() - interval '${WINDOW_DAYS} days'
              and kind = 'error') as errors,
          (select count(distinct user_id)::int from public.telemetry_events
            where created_at >= now() - interval '${WINDOW_DAYS} days'
              and user_id is not null) as users,
          (select count(distinct screen)::int from public.telemetry_events
            where created_at >= now() - interval '${WINDOW_DAYS} days'
              and kind = 'screen') as screens
      `);

      const daily = await query<Daily>(`
        select to_char(d, 'YYYY-MM-DD') as day,
               (select count(*)::int from public.telemetry_events e
                 where e.created_at >= d
                   and e.created_at < d + interval '1 day') as events,
               (select count(distinct e.session_id)::int
                  from public.telemetry_events e
                 where e.created_at >= d
                   and e.created_at < d + interval '1 day') as sessions
          from generate_series(
                 date_trunc('day', now()) - interval '${SERIES_DAYS - 1} days',
                 date_trunc('day', now()),
                 interval '1 day'
               ) as d
         order by d
      `);

      const errors = await query<Named>(`
        select name,
               count(*)::int as events,
               count(distinct session_id)::int as sessions,
               max(client_at)::text as last_at
          from public.telemetry_events
         where kind = 'error'
           and created_at >= now() - interval '${WINDOW_DAYS} days'
         group by name
         order by events desc, sessions desc
         limit 8
      `);

      const screens = await query<Named>(`
        select screen as name,
               count(*)::int as events,
               count(distinct session_id)::int as sessions
          from public.telemetry_events
         where kind = 'screen'
           and screen <> ''
           and created_at >= now() - interval '${WINDOW_DAYS} days'
         group by screen
         order by sessions desc, events desc
         limit 10
      `);

      const gestures = await query<Named>(`
        select name,
               count(*)::int as events,
               count(distinct session_id)::int as sessions
          from public.telemetry_events
         where kind = 'action'
           and created_at >= now() - interval '${WINDOW_DAYS} days'
         group by name
         order by sessions desc, events desc
         limit 10
      `);

      const [funnel] = await query<{
        started: number;
        screen: number;
        action: number;
        post: number;
      }>(`
        with s as (
          select session_id,
                 bool_or(name = 'session.start') as started,
                 bool_or(kind = 'screen') as seen_screen,
                 bool_or(kind = 'action') as acted,
                 bool_or(name = 'post.create') as posted
            from public.telemetry_events
           where created_at >= now() - interval '${WINDOW_DAYS} days'
           group by session_id
        )
        select count(*) filter (where started)::int as started,
               count(*) filter (where seen_screen)::int as screen,
               count(*) filter (where acted)::int as action,
               count(*) filter (where posted)::int as post
          from s
      `);

      const recent = await query<EventRow>(`
        select name, kind, screen, session_id,
               client_at::text as client_at, props
          from public.telemetry_events
         order by created_at desc
         limit 120
      `);

      return { totals, daily, errors, screens, gestures, funnel, recent };
    });

    return NextResponse.json(
      {
        windowDays: WINDOW_DAYS,
        generatedAt: new Date().toISOString(),
        ...data,
      },
      { headers: ADMIN_NO_STORE },
    );
  } catch (error) {
    console.error(
      "[admin] télémétrie indisponible",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      {
        error:
          "télémétrie indisponible — vérifie que la migration 098 est appliquée",
      },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}
