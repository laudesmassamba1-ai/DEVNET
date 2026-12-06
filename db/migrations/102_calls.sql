-- 102 — Appels audio et vidéo.
--
-- La signalisation WebRTC (offre, réponse, candidats ICE) vit en base pour
-- que deux instances sans état puissent se parler : chaque participant
-- interroge les messages qui lui sont adressés, et les médias restent en
-- pair-à-pair. Aucune table ne contient de flux, seulement des enveloppes
-- SDP/ICE de courte durée.
--
-- Les tables sont fermées par RLS sans politique : seul le pool de service
-- (routes autorisées, après contrôle d'appartenance) les lit ou les écrit.
-- Un client REST authentifié ne peut donc ni lister les appels d'autrui ni
-- injecter une offre dans une conversation qui n'est pas la sienne.

create table if not exists public.calls (
  id          uuid primary key default gen_random_uuid(),
  scope       text not null check (scope in ('direct', 'group')),
  context_id  text not null,
  kind        text not null check (kind in ('audio', 'video')),
  created_by  uuid not null references public.users(id) on delete cascade,
  status      text not null default 'ringing' check (status in ('ringing', 'active', 'ended')),
  created_at  timestamptz not null default now(),
  ended_at    timestamptz,
  ended_by    uuid references public.users(id) on delete set null
);

create index if not exists calls_status_created_idx
  on public.calls (status, created_at desc);

create table if not exists public.call_participants (
  call_id   uuid not null references public.calls(id) on delete cascade,
  user_id   uuid not null references public.users(id) on delete cascade,
  state     text not null default 'invited'
            check (state in ('invited', 'joined', 'declined', 'left')),
  joined_at timestamptz,
  left_at   timestamptz,
  primary key (call_id, user_id)
);

create index if not exists call_participants_user_idx
  on public.call_participants (user_id, call_id);

create table if not exists public.call_signals (
  id         bigserial primary key,
  call_id    uuid not null references public.calls(id) on delete cascade,
  from_user  uuid not null references public.users(id) on delete cascade,
  to_user    uuid not null references public.users(id) on delete cascade,
  kind       text not null check (kind in ('offer', 'answer', 'ice', 'join', 'leave')),
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists call_signals_inbox_idx
  on public.call_signals (call_id, to_user, id);

create index if not exists call_signals_created_idx
  on public.call_signals (created_at);

alter table public.calls enable row level security;
alter table public.call_participants enable row level security;
alter table public.call_signals enable row level security;
revoke all on public.calls, public.call_participants, public.call_signals from anon, authenticated;

comment on table public.calls is
  'Appels audio/vidéo : enveloppe seulement, les médias restent en pair-à-pair.';
comment on table public.call_signals is
  'Offres, réponses et candidats ICE adressés à un participant ; purgeables après quelques minutes.';
