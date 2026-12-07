-- ============================================================
--  DEVNET — migration 105 : collection de stickers
--
--  Un sticker de la maison n'appartient à personne : on ne peut donc
--  pas le « retirer », et l'app le disait en refusant l'action. Ce
--  qu'on peut faire, c'est le **garder** : une collection personnelle,
--  qu'on retrouve d'un écran à l'autre.
--
--  La collection est une table à part, et non une colonne de
--  `stickers` : un sticker de la maison n'a pas de ligne dans
--  `stickers` — c'est le point de la migration 047 — et on ne peut
--  donc pas lui ajouter une colonne « garder ». La table référence un
--  identifiant **libre**, pas une clé étrangère : la collection
--  survit à la disparition d'un sticker, elle est simplement muette.
--
--  Elle est personnelle par construction : la RLS ne laisse lire que
--  ses propres lignes, et l'écriture exige d'être son propriétaire.
-- ============================================================

create table if not exists public.sticker_collections (
  owner_id   uuid not null references public.users(id) on delete cascade,
  sticker_id text not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, sticker_id)
);

create index if not exists sticker_collections_owner_idx
  on public.sticker_collections (owner_id, created_at desc);

alter table public.sticker_collections enable row level security;

drop policy if exists "sticker_collections_read" on public.sticker_collections;
create policy "sticker_collections_read" on public.sticker_collections
  for select using (owner_id = auth.uid());

drop policy if exists "sticker_collections_insert" on public.sticker_collections;
create policy "sticker_collections_insert" on public.sticker_collections
  for insert with check (owner_id = auth.uid());

drop policy if exists "sticker_collections_delete" on public.sticker_collections;
create policy "sticker_collections_delete" on public.sticker_collections
  for delete using (owner_id = auth.uid());

grant select, insert, delete on public.sticker_collections to authenticated;

comment on table public.sticker_collections is
  'Collection personnelle de stickers : les stickers que l''on garde, tous auteurs confondus.';
