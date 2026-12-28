import { NextResponse } from "next/server";
import { ADMIN_NO_STORE, requireAdmin } from "@/lib/admin-server";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Analytique — les chiffres que le module « Analytique » n'affichait pas.
 *
 * Il montrait trois comptes (profils, publications, projets) et une série
 * de publications sur huit semaines. Ce ne sont pas des analytics : il
 * manquait la croissance, l'engagement, la rétention et la fraîcheur.
 *
 * Trois principes, parce qu'un tableau de bord est l'endroit le plus
 * facile pour mentir sans le vouloir :
 *
 *  1. **Chaque chiffre est daté.** Un total sans fenêtre ne dit rien :
 *     « 43 comptes » est vrai et inutile si les 43 sont arrivés le même
 *     jour. La réponse porte donc la fenêtre et la date de calcul.
 *  2. **Une série ne s'invente pas.** Les jours sans événement sont
 *     renvoyés à zéro par `generate_series`, pas omis : une courbe qui
 *     saute les jours creux exagère les pics.
 *  3. **Ce qui n'est pas mesurable est dit.** La rétention réelle exige
 *     des cohortes sur plusieurs semaines ; avec un import d'un seul
 *     jour, on ne peut mesurer qu'une activité récente. Le champ
 *     `caveats` le déclare au lieu de laisser croire à une courbe.
 */

const DAYS = 14;

type Daily = { jour: string; count: number };

/*
 * Lecture avec les droits du serveur, une fois l'administrateur vérifié.
 * Sous le rôle d'un membre, les règles de la base cachent toutes les
 * connexions et les messages des autres : les membres actifs, l'entonnoir et
 * la rétention restaient à zéro. Seuls des nombres sortent d'ici.
 */
async function query<Row extends object>(sql: string, values: unknown[] = []): Promise<Row[]> {
  return (await getPostgresPool().query<Row>(sql, values)).rows;
}

export async function GET(): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json(
      { error: admin.error },
      { status: admin.status, headers: ADMIN_NO_STORE },
    );
  }

  try {
    const data = await (async () => {
      const [totals] = await query<{
        users: number;
        posts: number;
        comments: number;
        stories_live: number;
        projects: number;
        follows: number;
        direct_messages: number;
        story_views: number;
        sessions_active: number;
        users_7d: number;
        posts_7d: number;
        users_30d: number;
      }>(`
        select
          (select count(*)::int from public.users) as users,
          (select count(*)::int from public.posts) as posts,
          (select count(*)::int from public.comments) as comments,
          (select count(*)::int from public.stories where expires_at > now()) as stories_live,
          (select count(*)::int from public.projects) as projects,
          (select count(*)::int from public.follows) as follows,
          (select count(*)::int from public.direct_messages) as direct_messages,
          (select count(*)::int from public.story_views) as story_views,
          (select count(*)::int from public.sessions where expires_at > now()) as sessions_active,
          (select count(distinct user_id)::int from public.sessions
            where created_at > now() - interval '7 days') as users_7d,
          (select count(*)::int from public.posts
            where created_at > now() - interval '7 days') as posts_7d,
          (select count(distinct user_id)::int from public.sessions
            where created_at > now() - interval '30 days') as users_30d
      `);

      // Série des inscriptions : `generate_series` garantit un point par
      // jour, y compris les jours à zéro. Sans lui, une courbe à deux
      // points passerait pour une tendance.
      const signups = await query<Daily>(`
        with days as (
          select generate_series(
            (current_date - ($1::int - 1)),
            current_date,
            interval '1 day'
          )::date as jour
        )
        select to_char(d.jour, 'YYYY-MM-DD') as jour,
               count(u.id)::int as count
          from days d
          left join public.users u
            on u.created_at::date = d.jour
         group by d.jour
         order by d.jour
      `, [DAYS]);

      const posts = await query<Daily>(`
        with days as (
          select generate_series(
            (current_date - ($1::int - 1)),
            current_date,
            interval '1 day'
          )::date as jour
        )
        select to_char(d.jour, 'YYYY-MM-DD') as jour,
               count(p.id)::int as count
          from days d
          left join public.posts p
            on p.created_at::date = d.jour
         group by d.jour
         order by d.jour
      `, [DAYS]);

      // Les jours où des comptes ont été créés, pour repérer un import en
      // masse : 40 comptes sur une journée n'est pas une croissance.
      const cohorts = await query<{ jour: string; count: number }>(`
        select to_char(created_at::date, 'YYYY-MM-DD') as jour, count(*)::int as count
          from public.users
         group by created_at::date
         order by created_at::date desc
         limit 10
      `);

      const topAuthors = await query<{ pseudo: string; posts: number }>(`
        select u.pseudo, count(p.id)::int as posts
          from public.users u
          join public.posts p on p.author_id = u.id
         group by u.pseudo
         order by count(p.id) desc
         limit 5
      `);

      /*
       * Rétention D1/D7, par cohorte d'inscription.
       *
       * L'activité est l'union de trois gestes réels — ouvrir une session,
       * publier, commenter — et non la seule connexion. Un compte qui revient
       * publier sans se reconnecter (session longue) compte quand même : le
       * mesurer par les sessions seules sous-estimerait la rétention.
       */
      const retention = await query<{
        cohort: string;
        size: number;
        d1: number;
        d7: number;
        d30: number;
        d30_eligible: boolean;
      }>(`
        with new_users as (
          select id, created_at::date as day
            from public.users
           where created_at::date > current_date - 31
        ),
        activity as (
          select user_id, created_at::date as day from public.sessions
          union
          select author_id, created_at::date from public.posts where author_id is not null
          union
          select author_id, created_at::date from public.comments where author_id is not null
        )
        select to_char(n.day, 'YYYY-MM-DD') as cohort,
               count(*)::int as size,
               count(*) filter (
                 where exists (select 1 from activity a where a.user_id = n.id and a.day = n.day + 1)
               )::int as d1,
               count(*) filter (
                 where exists (select 1 from activity a where a.user_id = n.id and a.day = n.day + 7)
               )::int as d7,
               count(*) filter (
                 where n.day <= current_date - 30
                   and exists (select 1 from activity a where a.user_id = n.id and a.day = n.day + 30)
               )::int as d30,
               (n.day <= current_date - 30) as d30_eligible
          from new_users n
         group by n.day
         order by n.day desc
      `);

      /*
       * Régularité : DAU, MAU et leur rapport.
       *
       * L'activité est l'union des gestes réels (session, publication,
       * commentaire) et non la seule ouverture de session : un membre qui
       * publie depuis une session longue reste actif, et le compter par les
       * sessions seules sous-estimerait la rétention.
       */
      const [engagement] = await query<{ dau: number; mau: number }>(`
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

      /*
       * Activation : les comptes de moins de 30 jours qui, dans leurs sept
       * premiers jours, ont suivi au moins cinq personnes **et** publié au
       * moins une fois. C'est la définition demandée : deux gestes qui disent
       * « j'ai trouvé un fil à lire et j'y ai ma place ».
       */
      const [activation] = await query<{ cohort: number; activated: number }>(`
        with cohort as (
          select id, created_at from public.users
           where created_at > now() - interval '30 days'
        ),
        firsts as (
          select c.id,
            (select count(*) from public.follows f
              where f.follower_id = c.id
                and f.created_at <= c.created_at + interval '7 days') as follows_7d,
            (select count(*) from public.posts p
              where p.author_id = c.id
                and p.created_at <= c.created_at + interval '7 days') as posts_7d
            from cohort c
        )
        select count(*)::int as cohort,
               count(*) filter (where follows_7d >= 5 and posts_7d >= 1)::int as activated
          from firsts
      `);

      /*
       * Entonnoir d'activation, sur les inscriptions de 30 jours :
       * compte créé → première session → première publication → premier
       * commentaire. Les étapes ne sont pas ordonnées dans le temps : elles
       * disent « a fait au moins une fois », pas « dans cet ordre ».
       */
      const [funnel] = await query<{
        signups: number;
        session_opened: number;
        posted: number;
        commented: number;
      }>(`
        with cohort as (
          select id from public.users where created_at > now() - interval '30 days'
        ),
        steps as (
          select c.id,
            exists(select 1 from public.sessions s where s.user_id = c.id) as session_opened,
            exists(select 1 from public.posts p where p.author_id = c.id) as posted,
            exists(select 1 from public.comments cm where cm.author_id = c.id) as commented
          from cohort c
        )
        select count(*)::int as signups,
               count(*) filter (where session_opened)::int as session_opened,
               count(*) filter (where posted)::int as posted,
               count(*) filter (where commented)::int as commented
          from steps
      `);

      /*
       * Télémétrie persistée (migration 098) : le taux sans erreur est une
       * propriété de **session**, pas d'événement. Une session qui a vu une
       * erreur reste comptée comme « avec erreur », même si elle a continué.
       */
      const [telemetry] = await query<{
        sessions: number;
        crash_free_sessions: number;
        events: number;
        errors: number;
        users: number;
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
            where created_at >= now() - interval '30 days' and kind = 'error') as errors,
          (select count(distinct user_id)::int from public.telemetry_events
            where created_at >= now() - interval '30 days' and user_id is not null) as users
      `);

      /*
       * Entonnoir par geste, à l'échelle de la flotte : ouverture → écran
       * vu → action → publication. Chaque étape est « la session a fait au
       * moins une fois », pas un ordre strict : un utilisateur qui publie
       * directement sans cliquer reste dans la dernière marche.
       */
      const [gestureFunnel] = await query<{
        start: number;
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
           where created_at >= now() - interval '30 days'
           group by session_id
        )
        select count(*) filter (where started)::int as start,
               count(*) filter (where seen_screen)::int as screen,
               count(*) filter (where acted)::int as action,
               count(*) filter (where posted)::int as post
          from s
      `);

      const gestures = await query<{ name: string; sessions: number; events: number }>(`
        select name,
               count(distinct session_id)::int as sessions,
               count(*)::int as events
          from public.telemetry_events
         where created_at >= now() - interval '30 days'
           and kind = 'action'
         group by name
         order by sessions desc, events desc
         limit 8
      `);

      const [freshness] = await query<{
        newest_user: string | null;
        newest_post: string | null;
        newest_session: string | null;
      }>(`
        select
          (select max(created_at)::text from public.users) as newest_user,
          (select max(created_at)::text from public.posts) as newest_post,
          (select max(created_at)::text from public.sessions) as newest_session
      `);

      return {
        totals,
        signups,
        posts: posts,
        cohorts,
        topAuthors,
        freshness,
        retention,
        engagement,
        activation,
        funnel,
        telemetry,
        gestureFunnel,
        gestures,
      };
    })();

    /*
     * Les réserves sont calculées, pas rédigées d'avance : elles ne
     * s'affichent que si la donnée les justifie. Une réserve permanente
     * deviendrait du décor.
     */
    const caveats: string[] = [];
    const biggestCohort = data.cohorts[0];
    if (biggestCohort && data.totals.users > 0) {
      const share = Math.round((biggestCohort.count / data.totals.users) * 100);
      if (share >= 50) {
        caveats.push(
          `${share} % des comptes (${biggestCohort.count}) ont été créés le ${biggestCohort.jour}. ` +
            "C'est un import, pas une croissance : la courbe des inscriptions ne mesure pas l'acquisition.",
        );
      }
    }
    if (data.totals.posts < 10) {
      caveats.push(
        `Seulement ${data.totals.posts} publication(s) en base : les ratios d'engagement ` +
          "portent sur un échantillon trop petit pour conclure quoi que ce soit.",
      );
    }
    if (data.totals.users_7d === 0) {
      caveats.push(
        "Aucune session ouverte sur les sept derniers jours : la rétention n'est pas mesurable.",
      );
    }
    if (!data.retention.some((row) => row.d30_eligible)) {
      caveats.push(
        "Aucune cohorte n'a encore 30 jours de recul : la rétention J+30 s'affiche « — », pas 0 %.",
      );
    }
    if ((data.engagement?.mau ?? 0) === 0) {
      caveats.push(
        "Aucun utilisateur actif sur 30 jours : le ratio DAU/MAU n'a pas de dénominateur.",
      );
    }
    if ((data.activation?.cohort ?? 0) === 0) {
      caveats.push(
        "Aucun compte créé sur 30 jours : le taux d'activation n'est pas mesurable.",
      );
    }
    if ((data.telemetry?.sessions ?? 0) === 0) {
      caveats.push(
        "Aucune session instrumentée sur 30 jours : le taux sans erreur et " +
          "l'entonnoir par geste restent vides tant que la télémétrie n'arrive pas.",
      );
    } else if ((data.telemetry?.events ?? 0) < 100) {
      caveats.push(
        `Seulement ${data.telemetry.events} événement(s) sur 30 jours : le taux sans ` +
          "erreur porte sur un échantillon trop petit pour conclure.",
      );
    }

    return NextResponse.json(
      {
        window: { days: DAYS, computedAt: new Date().toISOString() },
        totals: data.totals,
        series: { signups: data.signups, posts: data.posts },
        cohorts: data.cohorts,
        retention: data.retention,
        product: {
          activity: {
            dau: data.engagement?.dau ?? 0,
            mau: data.engagement?.mau ?? 0,
            stickiness:
              (data.engagement?.mau ?? 0) > 0
                ? (data.engagement?.dau ?? 0) / (data.engagement?.mau ?? 1)
                : null,
          },
          activation: {
            cohort: data.activation?.cohort ?? 0,
            activated: data.activation?.activated ?? 0,
            rate:
              (data.activation?.cohort ?? 0) > 0
                ? (data.activation?.activated ?? 0) / (data.activation?.cohort ?? 1)
                : null,
            rule: "suivre 5 comptes et publier 1 fois dans les 7 premiers jours",
          },
          funnel: data.funnel ?? {
            signups: 0,
            session_opened: 0,
            posted: 0,
            commented: 0,
          },
        },
        telemetry: {
          sessions: data.telemetry?.sessions ?? 0,
          crash_free_sessions: data.telemetry?.crash_free_sessions ?? 0,
          events: data.telemetry?.events ?? 0,
          errors: data.telemetry?.errors ?? 0,
          users: data.telemetry?.users ?? 0,
          crash_free_rate:
            (data.telemetry?.sessions ?? 0) > 0
              ? (data.telemetry?.crash_free_sessions ?? 0) / (data.telemetry?.sessions ?? 1)
              : null,
          funnel: data.gestureFunnel ?? { start: 0, screen: 0, action: 0, post: 0 },
          gestures: data.gestures ?? [],
        },
        topAuthors: data.topAuthors,
        freshness: data.freshness,
        caveats,
      },
      { headers: ADMIN_NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "analytique indisponible" },
      { status: 503, headers: ADMIN_NO_STORE },
    );
  }
}
