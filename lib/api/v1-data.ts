/**
 * Lectures partagées par l'API publique et le serveur MCP.
 *
 * Elles s'exécutent avec l'identité du **propriétaire du jeton** : les
 * politiques RLS et les fonctions `security definer` continuent de décider,
 * comme pour une session navigateur. Aucune de ces fonctions ne contourne
 * `is_admin`.
 */
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { withUser } from "@/platform/infrastructure/postgres/with-user";

/**
 * Lectures globales réservées aux administrateurs déjà authentifiés.
 *
 * `public.sessions` n'a aucune politique de lecture : une requête sous
 * `authenticated` verrait zéro session. Les agrégats passent donc par le pool
 * propriétaire, comme les routes `/api/admin/*`, et le contrôle d'accès est
 * fait en amont par `authorizeApi`.
 */
async function adminRows<T extends Record<string, unknown>>(
  sql: string,
  values?: unknown[],
): Promise<T[]> {
  return (await getPostgresPool().query<T>(sql, values)).rows;
}

export type Overview = {
  generatedAt: string;
  totals: {
    users: number;
    posts: number;
    comments: number;
    sessions_active: number;
    reports_open: number;
  };
  activity: { dau: number; mau: number; stickiness: number | null };
  signups: { day: string; count: number }[];
  telemetry: {
    sessions: number;
    events: number;
    errors: number;
    crash_free_rate: number | null;
  };
};

export async function readOverview(actorId: string): Promise<Overview> {
  void actorId;
  const query = adminRows;
  return (async () => {
    const [totals] = await query<{
      users: number;
      posts: number;
      comments: number;
      sessions_active: number;
      reports_open: number;
    }>(`
      select
        (select count(*)::int from public.users) as users,
        (select count(*)::int from public.posts) as posts,
        (select count(*)::int from public.comments) as comments,
        (select count(*)::int from public.sessions where expires_at > now()) as sessions_active,
        (select count(*)::int from public.reports where status = 'open') as reports_open
    `);

    const [activity] = await query<{ dau: number; mau: number }>(`
      with activity as (
        select user_id, created_at from public.sessions
        union
        select author_id, created_at from public.posts where author_id is not null
        union
        select author_id, created_at from public.comments where author_id is not null
      )
      select
        count(distinct user_id) filter (where created_at > now() - interval '1 day')::int as dau,
        count(distinct user_id) filter (where created_at > now() - interval '30 days')::int as mau
        from activity
    `);

    const signups = await query<{ day: string; count: number }>(`
      select to_char(d, 'YYYY-MM-DD') as day,
             (select count(*)::int from public.users u
               where u.created_at >= d and u.created_at < d + interval '1 day') as count
        from generate_series(
               date_trunc('day', now()) - interval '13 days',
               date_trunc('day', now()),
               interval '1 day'
             ) as d
       order by d
    `);

    // La télémétrie peut manquer avant la migration 098 : un aperçu ne doit
    // pas rendre toute la réponse indisponible.
    let telemetry = { sessions: 0, events: 0, errors: 0, crash_free_rate: null as number | null };
    try {
      const [row] = await query<{
        sessions: number;
        events: number;
        errors: number;
        crash_free_sessions: number;
      }>(`
        with s as (
          select session_id, bool_or(kind = 'error') as failed
            from public.telemetry_events
           where created_at >= now() - interval '30 days'
           group by session_id
        )
        select
          (select count(*)::int from s) as sessions,
          (select count(*)::int from s where not failed) as crash_free_sessions,
          (select count(*)::int from public.telemetry_events
            where created_at >= now() - interval '30 days') as events,
          (select count(*)::int from public.telemetry_events
            where created_at >= now() - interval '30 days' and kind = 'error') as errors
      `);
      if (row) {
        telemetry = {
          sessions: row.sessions,
          events: row.events,
          errors: row.errors,
          crash_free_rate: row.sessions > 0 ? row.crash_free_sessions / row.sessions : null,
        };
      }
    } catch {
      // Table absente : on renvoie des zéros et `crash_free_rate: null`.
    }

    const dau = activity?.dau ?? 0;
    const mau = activity?.mau ?? 0;
    return {
      generatedAt: new Date().toISOString(),
      totals: totals ?? {
        users: 0,
        posts: 0,
        comments: 0,
        sessions_active: 0,
        reports_open: 0,
      },
      activity: { dau, mau, stickiness: mau > 0 ? dau / mau : null },
      signups,
      telemetry,
    };
  })();
}

export type TelemetrySummary = {
  windowDays: number;
  totals: {
    events: number;
    sessions: number;
    crash_free_sessions: number;
    errors: number;
    users: number;
    screens: number;
  };
  funnel: { started: number; screen: number; action: number; post: number };
  errors: { name: string; events: number; sessions: number; last_at: string | null }[];
  screens: { name: string; events: number; sessions: number }[];
  gestures: { name: string; events: number; sessions: number }[];
  daily: { day: string; events: number; sessions: number }[];
};

export async function readTelemetry(actorId: string): Promise<TelemetrySummary> {
  void actorId;
  const query = adminRows;
  return (async () => {
    const [totals] = await query<TelemetrySummary["totals"]>(`
      with s as (
        select session_id, bool_or(kind = 'error') as failed
          from public.telemetry_events
         where created_at >= now() - interval '30 days'
         group by session_id
      )
      select
        (select count(*)::int from public.telemetry_events
          where created_at >= now() - interval '30 days') as events,
        (select count(*)::int from s) as sessions,
        (select count(*)::int from s where not failed) as crash_free_sessions,
        (select count(*)::int from public.telemetry_events
          where created_at >= now() - interval '30 days' and kind = 'error') as errors,
        (select count(distinct user_id)::int from public.telemetry_events
          where created_at >= now() - interval '30 days' and user_id is not null) as users,
        (select count(distinct screen)::int from public.telemetry_events
          where created_at >= now() - interval '30 days' and kind = 'screen') as screens
    `);

    const [funnel] = await query<TelemetrySummary["funnel"]>(`
      with s as (
        select session_id,
               bool_or(name = 'session.start') as started,
               bool_or(kind = 'screen') as seen_screen,
               bool_or(kind = 'action') as acted,
               bool_or(name = 'post.create') as posted
          from public.telemetry_events
         where created_at >= now() - interval '30 days'
         group by session_id
      )
      select count(*) filter (where started)::int as started,
             count(*) filter (where seen_screen)::int as screen,
             count(*) filter (where acted)::int as action,
             count(*) filter (where posted)::int as post
        from s
    `);

    const errors = await query<TelemetrySummary["errors"][number]>(`
      select name, count(*)::int as events, count(distinct session_id)::int as sessions,
             max(client_at)::text as last_at
        from public.telemetry_events
       where kind = 'error' and created_at >= now() - interval '30 days'
       group by name order by events desc limit 10
    `);

    const screens = await query<TelemetrySummary["screens"][number]>(`
      select screen as name, count(*)::int as events,
             count(distinct session_id)::int as sessions
        from public.telemetry_events
       where kind = 'screen' and screen <> '' and created_at >= now() - interval '30 days'
       group by screen order by sessions desc limit 10
    `);

    const gestures = await query<TelemetrySummary["gestures"][number]>(`
      select name, count(*)::int as events, count(distinct session_id)::int as sessions
        from public.telemetry_events
       where kind = 'action' and created_at >= now() - interval '30 days'
       group by name order by sessions desc limit 10
    `);

    const daily = await query<TelemetrySummary["daily"][number]>(`
      select to_char(d, 'YYYY-MM-DD') as day,
             (select count(*)::int from public.telemetry_events e
               where e.created_at >= d and e.created_at < d + interval '1 day') as events,
             (select count(distinct e.session_id)::int from public.telemetry_events e
               where e.created_at >= d and e.created_at < d + interval '1 day') as sessions
        from generate_series(
               date_trunc('day', now()) - interval '13 days',
               date_trunc('day', now()),
               interval '1 day'
             ) as d
       order by d
    `);

    return {
      windowDays: 30,
      totals: totals ?? {
        events: 0,
        sessions: 0,
        crash_free_sessions: 0,
        errors: 0,
        users: 0,
        screens: 0,
      },
      funnel: funnel ?? { started: 0, screen: 0, action: 0, post: 0 },
      errors,
      screens,
      gestures,
      daily,
    };
  })();
}

export type AccountSummary = {
  id: string;
  prenom: string;
  pseudo: string;
  email: string;
  account_type: string;
  verified: boolean;
  is_admin: boolean;
  verification_status: string;
  created_at: string;
};

export async function searchAccounts(
  actorId: string,
  term: string,
  limit = 50,
): Promise<AccountSummary[]> {
  const clean = term.trim().slice(0, 60);
  return withUser(actorId, (query) =>
    query<AccountSummary>(
      `select id::text as id, prenom, pseudo, email, account_type,
              verified, is_admin, verification_status, created_at::text as created_at
         from public.admin_search_accounts($1)
        order by is_admin desc, pseudo asc
        limit $2`,
      [clean, Math.min(Math.max(limit, 1), 100)],
    ),
  );
}

export type AdminSummary = {
  id: string;
  prenom: string;
  pseudo: string;
  verified: boolean;
  created_at: string;
  active_sessions: number;
  posts: number;
};

export async function listAdmins(actorId: string): Promise<AdminSummary[]> {
  void actorId;
  return adminRows<AdminSummary>(`
      select u.id::text as id, u.prenom, u.pseudo, u.verified,
             u.created_at::text as created_at,
             (select count(*)::int from public.sessions s
               where s.user_id = u.id and s.expires_at > now()) as active_sessions,
             (select count(*)::int from public.posts p
               where p.author_id = u.id) as posts
        from public.users u
       where u.is_admin
       order by u.created_at asc
  `);
}

export type ReportSummary = {
  id: string;
  target_type: string;
  reason: string;
  status: string;
  created_at: string;
  reporter_pseudo: string;
  target_preview: string;
  target_user_pseudo: string | null;
};

export async function listReports(
  actorId: string,
  status: "open" | "resolved" | "dismissed" | "all" = "open",
): Promise<ReportSummary[]> {
  return withUser(actorId, (query) =>
    query<ReportSummary>(
      `select r.id::text as id, r.target_type, r.reason, r.status,
              r.created_at::text as created_at,
              reporter.pseudo as reporter_pseudo,
              coalesce(p.text, c.text, m.text, s.caption, dm.text, reported.pseudo, '') as target_preview,
              reported.pseudo as target_user_pseudo
         from public.reports r
         join public.users reporter on reporter.id = r.reporter_id
         left join public.posts p on p.id = r.post_id
         left join public.comments c on c.id = r.comment_id
         left join public.group_messages m on m.id = r.message_id
         left join public.stories s on s.id = r.story_id
         left join public.direct_messages dm on dm.id = r.direct_message_id
         left join public.users reported on reported.id = r.reported_user
        where ($1::text = 'all' or r.status = $1::text)
        order by r.created_at desc
        limit 100`,
      [status],
    ),
  );
}

export async function systemStatus(actorId: string): Promise<{
  checkedAt: string;
  database: { ok: boolean; latencyMs: number | null };
  counts: Record<string, number>;
  migration: string | null;
}> {
  const pool = getPostgresPool();
  const started = Date.now();
  await pool.query("select 1");
  const latencyMs = Date.now() - started;
  const [counts, migration] = await Promise.all([
    pool.query<Record<string, number>>(`
      select
        (select count(*)::int from public.users) as users,
        (select count(*)::int from public.posts) as posts,
        (select count(*)::int from public.sessions where expires_at > now()) as sessions_active,
        (select count(*)::int from public.reports where status = 'open') as reports_open
    `),
    pool
      .query<{ name: string }>(
        "select name from public.schema_migrations order by applied_at desc limit 1",
      )
      .catch(() => null),
  ]);
  // `actorId` est vérifié en amont par la route ; cette lecture d'état ne
  // révèle aucun contenu utilisateur.
  void actorId;
  return {
    checkedAt: new Date().toISOString(),
    database: { ok: true, latencyMs },
    counts: counts.rows[0] ?? {},
    migration: migration?.rows[0]?.name ?? null,
  };
}
