-- 110 — Les salons en direct (chantier « lives » de la maquette)
--
-- `design-reference/devnet-reference.html` a un salon en direct :
-- un hôte, un écran (code partagé), un chat qui monte, des réactions
-- (flamme, cœur, éclair) et un compteur de spectateurs. DEVNET n'avait
-- ni table `lives` ni table de messages live : le salon de la maquette
-- n'avait aucun endroit où vivre.
--
-- Trois tables, la plus petite possible :
--
--   lives          un salon : hôte, titre, communauté facultative,
--                  état (`en_direct` / `termine`), fin planned optionnelle.
--   live_messages  le chat : auteur, texte, moment. Insertion seule —
--                  on ne corrige pas un message live comme un message
--                  de groupe ; il passe ou il ne passe pas.
--   live_reactions les gestes éphémères comptés : flamme / coeur / éclair.
--                  Une ligne par (live, utilisateur, genre) avec un
--                  compteur : le nombre de flammes qui montent à
--                  l'écran, pas une ligne par geste.
--
-- Le compteur de spectateurs n'est pas une colonne : il se lit sur
-- `live_viewers` (présences), ou localement tant qu'aucune présence
-- n'est branchée.

create table if not exists public.lives (
  id           uuid primary key default gen_random_uuid(),
  host_id      uuid not null references public.users(id) on delete cascade,
  community_id uuid references public.communities(id) on delete set null,
  title        text not null check (char_length(title) between 3 and 90),
  state        text not null default 'en_direct'
               check (state in ('en_direct', 'termine')),
  started_at   timestamptz not null default now(),
  ended_at     timestamptz
);

create index if not exists lives_en_direct_idx
  on public.lives (state, started_at desc);

create table if not exists public.live_messages (
  id         uuid primary key default gen_random_uuid(),
  live_id    uuid not null references public.lives(id) on delete cascade,
  author_id  uuid not null references public.users(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);

create index if not exists live_messages_live_idx
  on public.live_messages (live_id, created_at);

create table if not exists public.live_reactions (
  live_id    uuid not null references public.lives(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  kind       text not null check (kind in ('flamme', 'coeur', 'eclair')),
  count      integer not null default 0 check (count between 0 and 9999),
  updated_at timestamptz not null default now(),
  primary key (live_id, user_id, kind)
);

-- ------------------------------------------------------------
-- RLS : lecture publique des salons en direct et de leurs contenus,
-- écriture réservée à l'hôte (lives) et à toute personne connectée
-- (chat, réactions) sur un salon en direct.
-- ------------------------------------------------------------

alter table public.lives enable row level security;
alter table public.live_messages enable row level security;
alter table public.live_reactions enable row level security;

drop policy if exists "lives_read" on public.lives;
create policy "lives_read" on public.lives
  for select using (true);

drop policy if exists "lives_host_write" on public.lives;
create policy "lives_host_write" on public.lives
  for insert with check (host_id = auth.uid());

drop policy if exists "lives_host_update" on public.lives;
create policy "lives_host_update" on public.lives
  for update using (host_id = auth.uid())
  with check (host_id = auth.uid());

drop policy if exists "live_messages_read" on public.live_messages;
create policy "live_messages_read" on public.live_messages
  for select using (
    exists (select 1 from public.lives l
             where l.id = live_id and l.state = 'en_direct')
  );

drop policy if exists "live_messages_insert" on public.live_messages;
create policy "live_messages_insert" on public.live_messages
  for insert with check (
    author_id = auth.uid()
    and exists (select 1 from public.lives l
                 where l.id = live_id and l.state = 'en_direct')
  );

drop policy if exists "live_reactions_read" on public.live_reactions;
create policy "live_reactions_read" on public.live_reactions
  for select using (true);

drop policy if exists "live_reactions_upsert" on public.live_reactions;
create policy "live_reactions_upsert" on public.live_reactions
  for insert with check (
    user_id = auth.uid()
    and exists (select 1 from public.lives l
                 where l.id = live_id and l.state = 'en_direct')
  );

drop policy if exists "live_reactions_update" on public.live_reactions;
create policy "live_reactions_update" on public.live_reactions
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());