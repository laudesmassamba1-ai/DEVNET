-- ============================================================
--  DEVNET — migration 129 : offres, équipes de hackathon, mentorat
-- ============================================================

-- ── Offres ──
create table if not exists public.job_offers (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null default auth.uid() references public.users(id) on delete cascade,
  kind        text not null check (kind in ('stage','alternance','emploi','freelance')),
  title       text not null check (char_length(trim(title)) between 3 and 90),
  company     text not null check (char_length(trim(company)) between 1 and 80),
  place       text not null default '' check (char_length(place) <= 80),
  remote      text not null default 'sur_place' check (remote in ('sur_place','hybride','distance')),
  stack       text[] not null default '{}' check (coalesce(array_length(stack, 1), 0) <= 12),
  pay         text not null default '' check (char_length(pay) <= 80),
  description text not null check (char_length(trim(description)) between 20 and 4000),
  apply_url   text check (apply_url is null or (apply_url ~ '^https://' and char_length(apply_url) <= 500)),
  closes_at   timestamptz not null default now() + interval '60 days',
  closed_at   timestamptz,
  created_at  timestamptz not null default now(),
  check (closes_at <= created_at + interval '181 days'),
  check (place <> '' or remote = 'distance')
);
create index if not exists job_offers_open_idx on public.job_offers (created_at desc) where closed_at is null;
create index if not exists job_offers_author_idx on public.job_offers (author_id);

create table if not exists public.job_applications (
  offer_id   uuid not null references public.job_offers(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.users(id) on delete cascade,
  note       text not null default '' check (char_length(note) <= 1500),
  state      text not null default 'envoyee' check (state in ('envoyee','retenue','refusee')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  primary key (offer_id, user_id)
);
create index if not exists job_applications_user_idx on public.job_applications (user_id, created_at desc);

alter table public.job_offers enable row level security;
alter table public.job_applications enable row level security;
drop policy if exists job_offers_read on public.job_offers;
create policy job_offers_read on public.job_offers for select to authenticated using (
  author_id = (select auth.uid()) or (closed_at is null and closes_at > now())
  or exists (select 1 from public.job_applications a where a.offer_id = id and a.user_id = (select auth.uid())));
drop policy if exists job_offers_insert on public.job_offers;
create policy job_offers_insert on public.job_offers for insert to authenticated with check (author_id = (select auth.uid()));
drop policy if exists job_offers_update on public.job_offers;
create policy job_offers_update on public.job_offers for update to authenticated using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
drop policy if exists job_offers_delete on public.job_offers;
create policy job_offers_delete on public.job_offers for delete to authenticated using (author_id = (select auth.uid()));

-- La lecture de l'auteur passe par une fonction : une règle croisée entre
-- les deux tables tournerait en rond.
create or replace function public.owns_offer(p_offer uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.job_offers where id = p_offer and author_id = auth.uid());
$$;
create or replace function public.offer_open(p_offer uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.job_offers where id = p_offer and closed_at is null and closes_at > now() and author_id is distinct from auth.uid());
$$;
revoke all on function public.owns_offer(uuid), public.offer_open(uuid) from public;
grant execute on function public.owns_offer(uuid), public.offer_open(uuid) to authenticated;
drop policy if exists job_applications_read on public.job_applications;
create policy job_applications_read on public.job_applications for select to authenticated using (user_id = (select auth.uid()) or public.owns_offer(offer_id));
drop policy if exists job_applications_insert on public.job_applications;
create policy job_applications_insert on public.job_applications for insert to authenticated with check (
  user_id = (select auth.uid()) and state = 'envoyee' and answered_at is null and public.offer_open(offer_id));
drop policy if exists job_applications_delete on public.job_applications;
create policy job_applications_delete on public.job_applications for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.job_applications from anon, authenticated;

create or replace function public.guard_job_offer()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select count(*) from public.job_offers where author_id = new.author_id and closed_at is null and closes_at > now()) >= 10 then
    raise exception 'dix offres ouvertes au plus' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create or replace function public.notify_application()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_offer public.job_offers;
begin
  select * into v_offer from public.job_offers where id = new.offer_id;
  perform public.notify_member(v_offer.author_id, new.user_id, 'demande', 'postule à ' || v_offer.title, '/offres/' || new.offer_id);
  return new;
end;
$$;
revoke all on function public.guard_job_offer(), public.notify_application() from public, anon, authenticated;
drop trigger if exists guard_job_offer on public.job_offers;
create trigger guard_job_offer before insert on public.job_offers for each row execute function public.guard_job_offer();
drop trigger if exists on_job_applications_notify on public.job_applications;
create trigger on_job_applications_notify after insert on public.job_applications for each row execute function public.notify_application();

create or replace function public.answer_application(p_offer uuid, p_user uuid, p_keep boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_title text;
begin
  if not public.owns_offer(p_offer) then raise exception 'réservé à l''auteur de l''offre' using errcode = '42501'; end if;
  update public.job_applications set state = case when p_keep then 'retenue' else 'refusee' end, answered_at = now()
   where offer_id = p_offer and user_id = p_user;
  if not found then raise exception 'candidature introuvable' using errcode = 'P0002'; end if;
  select title into v_title from public.job_offers where id = p_offer;
  perform public.notify_member(p_user, auth.uid(), 'reponse',
    case when p_keep then 'retient ta candidature : ' else 'ne retient pas ta candidature : ' end || v_title, '/offres/' || p_offer);
end;
$$;

-- ── Équipes de hackathon ──
create table if not exists public.event_teams (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references public.users(id) on delete cascade,
  name         text not null check (char_length(trim(name)) between 2 and 50),
  pitch        text not null default '' check (char_length(pitch) <= 400),
  seats        smallint not null default 4 check (seats between 1 and 10),
  open         boolean not null default true,
  project_id   uuid references public.projects(id) on delete set null,
  demo_url     text check (demo_url is null or (demo_url ~ '^https://' and char_length(demo_url) <= 500)),
  submitted_at timestamptz,
  rank         smallint check (rank between 1 and 3),
  created_at   timestamptz not null default now()
);
create unique index if not exists event_teams_owner_idx on public.event_teams (event_id, owner_id);
create unique index if not exists event_teams_rank_idx on public.event_teams (event_id, rank) where rank is not null;
create table if not exists public.event_team_members (
  team_id   uuid not null references public.event_teams(id) on delete cascade,
  user_id   uuid not null references public.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
alter table public.event_teams enable row level security;
alter table public.event_team_members enable row level security;
drop policy if exists event_teams_read on public.event_teams;
create policy event_teams_read on public.event_teams for select to authenticated using (exists (select 1 from public.events e where e.id = event_id));
drop policy if exists event_teams_insert on public.event_teams;
create policy event_teams_insert on public.event_teams for insert to authenticated with check (
  owner_id = (select auth.uid()) and rank is null and submitted_at is null
  and exists (select 1 from public.events e where e.id = event_id and e.kind = 'hackathon' and e.ends_at > now()));
drop policy if exists event_teams_update on public.event_teams;
create policy event_teams_update on public.event_teams for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists event_teams_delete on public.event_teams;
create policy event_teams_delete on public.event_teams for delete to authenticated using (owner_id = (select auth.uid()));
drop policy if exists event_team_members_read on public.event_team_members;
create policy event_team_members_read on public.event_team_members for select to authenticated using (exists (select 1 from public.event_teams t where t.id = team_id));
drop policy if exists event_team_members_delete on public.event_team_members;
create policy event_team_members_delete on public.event_team_members for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.event_teams t where t.id = team_id and t.owner_id = (select auth.uid())));
revoke insert, update on public.event_team_members from anon, authenticated;
-- Le rang et la date d'envoi viennent des fonctions, jamais d'une écriture directe.
revoke update on public.event_teams from anon, authenticated;
grant update (name, pitch, seats, open) on public.event_teams to authenticated;

create or replace function public.seat_team_owner()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.event_team_members m join public.event_teams t on t.id = m.team_id where t.event_id = new.event_id and m.user_id = new.owner_id) then
    raise exception 'tu es déjà dans une équipe' using errcode = 'P0001';
  end if;
  insert into public.event_team_members (team_id, user_id) values (new.id, new.owner_id);
  insert into public.event_attendees (event_id, user_id) values (new.event_id, new.owner_id) on conflict do nothing;
  return new;
end;
$$;
revoke all on function public.seat_team_owner() from public, anon, authenticated;
drop trigger if exists seat_team_owner on public.event_teams;
create trigger seat_team_owner after insert on public.event_teams for each row execute function public.seat_team_owner();

create or replace function public.join_team(p_team uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid := auth.uid(); v_team public.event_teams;
begin
  if v_me is null then raise exception 'session requise' using errcode = '42501'; end if;
  select * into v_team from public.event_teams where id = p_team for update;
  if v_team.id is null or not exists (select 1 from public.events e where e.id = v_team.event_id and e.ends_at > now() and (e.visibility = 'public' or e.host_id = v_me)) then
    raise exception 'équipe introuvable' using errcode = 'P0002';
  end if;
  if not v_team.open then raise exception 'cette équipe est complète' using errcode = 'P0001'; end if;
  if (select count(*) from public.event_team_members where team_id = p_team) >= v_team.seats then raise exception 'cette équipe est complète' using errcode = 'P0001'; end if;
  if exists (select 1 from public.event_team_members m join public.event_teams t on t.id = m.team_id where t.event_id = v_team.event_id and m.user_id = v_me) then
    raise exception 'tu es déjà dans une équipe' using errcode = 'P0001';
  end if;
  insert into public.event_team_members (team_id, user_id) values (p_team, v_me);
  insert into public.event_attendees (event_id, user_id) values (v_team.event_id, v_me) on conflict do nothing;
  perform public.notify_member(v_team.owner_id, v_me, 'reponse', 'rejoint ton équipe ' || v_team.name, '/hackathons/' || v_team.event_id);
end;
$$;

create or replace function public.submit_team(p_team uuid, p_project uuid default null, p_demo text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team public.event_teams;
begin
  select * into v_team from public.event_teams where id = p_team;
  if v_team.owner_id is distinct from auth.uid() then raise exception 'réservé à qui a créé l''équipe' using errcode = '42501'; end if;
  if not exists (select 1 from public.events where id = v_team.event_id and starts_at <= now() and ends_at > now()) then
    raise exception 'on rend son projet pendant le hackathon' using errcode = 'P0001';
  end if;
  if p_project is null and coalesce(p_demo, '') = '' then raise exception 'ajoute un projet ou un lien' using errcode = 'P0001'; end if;
  if p_project is not null and not public.can_read_project(p_project) then raise exception 'projet introuvable' using errcode = 'P0002'; end if;
  update public.event_teams set project_id = p_project, demo_url = nullif(p_demo, ''), submitted_at = now() where id = p_team;
end;
$$;

create or replace function public.award_team(p_team uuid, p_rank integer)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_team public.event_teams; v_event public.events;
begin
  select * into v_team from public.event_teams where id = p_team;
  select * into v_event from public.events where id = v_team.event_id;
  if v_event.host_id is distinct from auth.uid() then raise exception 'réservé à l''organisateur' using errcode = '42501'; end if;
  if v_team.submitted_at is null then raise exception 'cette équipe n''a rien rendu' using errcode = 'P0001'; end if;
  update public.event_teams set rank = null where event_id = v_team.event_id and rank = p_rank;
  update public.event_teams set rank = nullif(p_rank, 0) where id = p_team;
  if p_rank > 0 then
    perform public.notify_member(m.user_id, auth.uid(), 'reponse', 'classe ' || v_team.name || case p_rank when 1 then ' premier' when 2 then ' deuxième' else ' troisième' end || ' : ' || v_event.title, '/hackathons/' || v_event.id)
      from public.event_team_members m where m.team_id = p_team;
  end if;
end;
$$;

-- ── Mentorat ──
create table if not exists public.mentors (
  user_id    uuid primary key default auth.uid() references public.users(id) on delete cascade,
  topics     text[] not null check (coalesce(array_length(topics, 1), 0) between 1 and 8),
  about      text not null default '' check (char_length(about) <= 600),
  seats      smallint not null default 2 check (seats between 1 and 10),
  open       boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists public.mentor_requests (
  id          uuid primary key default gen_random_uuid(),
  mentor_id   uuid not null references public.users(id) on delete cascade,
  mentee_id   uuid not null default auth.uid() references public.users(id) on delete cascade,
  goal        text not null check (char_length(trim(goal)) between 10 and 600),
  state       text not null default 'attente' check (state in ('attente','acceptee','refusee','terminee')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  check (mentor_id <> mentee_id)
);
create unique index if not exists mentor_requests_live_idx on public.mentor_requests (mentor_id, mentee_id) where state in ('attente','acceptee');
create index if not exists mentor_requests_mentee_idx on public.mentor_requests (mentee_id, created_at desc);
alter table public.mentors enable row level security;
alter table public.mentor_requests enable row level security;
drop policy if exists mentors_read on public.mentors;
create policy mentors_read on public.mentors for select to authenticated using (true);
drop policy if exists mentors_insert on public.mentors;
create policy mentors_insert on public.mentors for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists mentors_update on public.mentors;
create policy mentors_update on public.mentors for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists mentors_delete on public.mentors;
create policy mentors_delete on public.mentors for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists mentor_requests_read on public.mentor_requests;
create policy mentor_requests_read on public.mentor_requests for select to authenticated using ((select auth.uid()) in (mentor_id, mentee_id));
drop policy if exists mentor_requests_insert on public.mentor_requests;
create policy mentor_requests_insert on public.mentor_requests for insert to authenticated with check (
  mentee_id = (select auth.uid()) and state = 'attente' and answered_at is null
  and exists (select 1 from public.mentors m where m.user_id = mentor_id and m.open)
  and not exists (select 1 from public.user_blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = mentor_id));
drop policy if exists mentor_requests_delete on public.mentor_requests;
create policy mentor_requests_delete on public.mentor_requests for delete to authenticated using (mentee_id = (select auth.uid()) and state = 'attente');
revoke update on public.mentor_requests from anon, authenticated;

create or replace function public.notify_mentor_request()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.user_blocks where blocker_id = new.mentor_id and blocked_id = new.mentee_id) then
    raise exception 'demande impossible' using errcode = '42501';
  end if;
  perform public.notify_member(new.mentor_id, new.mentee_id, 'demande', 'te demande de l''accompagner', '/mentorat?vue=demandes');
  return new;
end;
$$;
revoke all on function public.notify_mentor_request() from public, anon, authenticated;
drop trigger if exists on_mentor_requests_notify on public.mentor_requests;
create trigger on_mentor_requests_notify after insert on public.mentor_requests for each row execute function public.notify_mentor_request();

create or replace function public.answer_mentor_request(p_request uuid, p_state text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_req public.mentor_requests; v_me uuid := auth.uid(); v_seats integer;
begin
  select * into v_req from public.mentor_requests where id = p_request for update;
  if v_req.id is null or v_me is null or v_me not in (v_req.mentor_id, v_req.mentee_id) then raise exception 'demande introuvable' using errcode = 'P0002'; end if;
  if p_state in ('acceptee','refusee') and (v_req.mentor_id <> v_me or v_req.state <> 'attente') then raise exception 'réponse impossible' using errcode = '42501'; end if;
  if p_state = 'terminee' and v_req.state <> 'acceptee' then raise exception 'réponse impossible' using errcode = '42501'; end if;
  if p_state not in ('acceptee','refusee','terminee') then raise exception 'réponse inconnue' using errcode = 'P0001'; end if;
  if p_state = 'acceptee' then
    select seats into v_seats from public.mentors where user_id = v_me;
    if (select count(*) from public.mentor_requests where mentor_id = v_me and state = 'acceptee') >= coalesce(v_seats, 0) then
      raise exception 'tes places sont prises' using errcode = 'P0001';
    end if;
  end if;
  update public.mentor_requests set state = p_state, answered_at = now() where id = p_request;
  if p_state in ('acceptee','refusee') then
    perform public.notify_member(v_req.mentee_id, v_me, 'reponse', case p_state when 'acceptee' then 'accepte de t''accompagner' else 'ne peut pas t''accompagner pour le moment' end, '/mentorat?vue=demandes');
  end if;
end;
$$;

revoke all on function public.answer_application(uuid, uuid, boolean), public.join_team(uuid), public.submit_team(uuid, uuid, text),
  public.award_team(uuid, integer), public.answer_mentor_request(uuid, text) from public, anon;
grant execute on function public.answer_application(uuid, uuid, boolean), public.join_team(uuid), public.submit_team(uuid, uuid, text),
  public.award_team(uuid, integer), public.answer_mentor_request(uuid, text) to authenticated;
