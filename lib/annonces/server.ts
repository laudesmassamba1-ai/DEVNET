/** La lecture des annonces, en un seul aller-retour, sous l'identité du membre. */
import { withUser } from "@/platform/infrastructure/postgres/with-user";
import type { Tableau } from "@/lib/annonces/model";

/*
 * `hidden` : les personnes que le lecteur a bloquées ou masquées. Le reste des
 * droits (offre fermée, rendez-vous privé, projet privé) vient des règles des
 * tables : la requête tourne sous le rôle du membre.
 */
const READ = `
with hidden as (
  select blocked_id as id from public.user_blocks where blocker_id = $1
  union select muted_id from public.user_mutes where muter_id = $1
), rows as (
  (select 'offre' as nature, o.id, o.kind, o.title, o.company as org, o.place, o.remote, o.stack, o.pay,
          left(o.description, 220) as about, null::timestamptz as starts_at, o.closes_at as ends_at, o.created_at,
          o.author_id, 0 as people,
          exists (select 1 from public.job_applications a where a.offer_id = o.id and a.user_id = $1) as mine
     from public.job_offers o
    where o.closed_at is null and o.closes_at > now() and o.author_id not in (select id from hidden)
    order by o.created_at desc limit 60)
  union all
  (select case e.kind when 'hackathon' then 'hackathon' else 'evenement' end, e.id, e.kind, e.title, '', e.place, null, '{}'::text[], '',
          left(e.description, 220), e.starts_at, e.ends_at, e.created_at, e.host_id,
          (select count(*)::int from public.event_attendees a where a.event_id = e.id),
          exists (select 1 from public.event_attendees a where a.event_id = e.id and a.user_id = $1)
     from public.events e
    where e.visibility = 'public' and e.kind <> 'tache' and e.ends_at > now() and e.host_id not in (select id from hidden)
    order by e.starts_at limit 60)
  union all
  (select 'projet', p.id, 'projet', p.name, '', '', null, coalesce(p.demand_languages, '{}') || coalesce(p.demand_roles, '{}'), '',
          left(p.description, 220), null, null, p.created_at, p.created_by, 0, false
     from public.projects p
    where p.seeking and p.archived_at is null and p.created_by not in (select id from hidden)
    order by p.created_at desc limit 24)
)
select
  coalesce((select json_agg(json_build_object(
    'id', r.id, 'nature', r.nature, 'kind', r.kind, 'title', r.title, 'org', r.org, 'place', r.place, 'remote', r.remote,
    'stack', r.stack, 'pay', r.pay, 'about', r.about, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'created_at', r.created_at,
    'people', r.people, 'mine', r.mine,
    'followed', exists (select 1 from public.follows f where f.follower_id = $1 and f.followee_id = r.author_id),
    'author', case when u.id is null then null else json_build_object(
      'id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url,
      'account_type', u.account_type, 'verified', u.verified, 'is_admin', u.is_admin, 'filiere', u.filiere, 'niveau', u.niveau) end
  ) order by r.created_at desc) from rows r left join public.users u on u.id = r.author_id), '[]'::json) as annonces,
  coalesce((select json_agg(json_build_object('id', c.id, 'title', c.title, 'body', c.body, 'level', c.level, 'created_at', c.created_at) order by c.created_at desc)
     from (select * from public.platform_announcements
            where published and retracted_at is null and created_at > now() - interval '30 days'
            order by created_at desc limit 3) c), '[]'::json) as communiques`;

export async function readTableau(userId: string): Promise<Tableau> {
  const [row] = await withUser(userId, (query) => query<Tableau>(READ, [userId]));
  return row ?? { annonces: [], communiques: [] };
}
