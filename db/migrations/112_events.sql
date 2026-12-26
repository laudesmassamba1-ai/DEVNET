-- 112 — L'agenda : les rendez-vous de la communauté
--
-- Un direct, un atelier, une rencontre ou un hackathon a une date avant
-- d'avoir lieu. DevNet savait dire « en direct maintenant » (110), pas
-- « samedi à 15 h » : rien ne permettait d'annoncer, ni de s'inscrire.
--
-- Deux tables :
--
--   events           le rendez-vous : hôte, titre, genre, début, fin,
--                    lieu ou lien, description.
--   event_attendees  les inscriptions, une par personne et par rendez-vous.

create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  host_id     uuid not null references public.users(id) on delete cascade,
  title       text not null check (char_length(title) between 3 and 90),
  kind        text not null check (kind in ('direct', 'atelier', 'rencontre', 'hackathon')),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  place       text not null default '' check (char_length(place) <= 120),
  url         text check (url is null or (url ~ '^https://' and char_length(url) <= 500)),
  description text not null default '' check (char_length(description) <= 1000),
  created_at  timestamptz not null default now(),
  constraint events_order check (ends_at > starts_at)
);

create index if not exists events_starts_idx on public.events (starts_at);

create table if not exists public.event_attendees (
  event_id   uuid not null references public.events(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index if not exists event_attendees_user_idx on public.event_attendees (user_id);

-- RLS : tout le monde lit ; on n'annonce qu'en son nom, on ne s'inscrit que
-- soi-même et tant que le rendez-vous n'est pas passé ; l'hôte annule le sien.
alter table public.events enable row level security;
alter table public.event_attendees enable row level security;

drop policy if exists "events_read" on public.events;
create policy "events_read" on public.events for select using (true);

drop policy if exists "events_insert" on public.events;
create policy "events_insert" on public.events
  for insert with check (host_id = auth.uid());

drop policy if exists "events_delete" on public.events;
create policy "events_delete" on public.events
  for delete using (host_id = auth.uid());

drop policy if exists "event_attendees_read" on public.event_attendees;
create policy "event_attendees_read" on public.event_attendees for select using (true);

drop policy if exists "event_attendees_insert" on public.event_attendees;
create policy "event_attendees_insert" on public.event_attendees
  for insert with check (
    user_id = auth.uid()
    and exists (select 1 from public.events e where e.id = event_id and e.ends_at > now())
  );

drop policy if exists "event_attendees_delete" on public.event_attendees;
create policy "event_attendees_delete" on public.event_attendees
  for delete using (user_id = auth.uid());
