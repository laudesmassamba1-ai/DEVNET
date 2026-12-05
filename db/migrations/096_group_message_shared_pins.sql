-- ============================================================
-- 096 — Épingles partagées des canaux de groupe
--
-- message_pins (018) reste un signet privé. Cette table est distincte :
-- l'épingle de salon est visible par tous les membres et gérée uniquement
-- par owner/moderator. Le message doit appartenir au groupe et au canal.
-- ============================================================

create table if not exists public.group_message_pins (
  group_id   uuid not null references public.groups(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  message_id uuid not null references public.group_messages(id) on delete cascade,
  pinned_by  uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (group_id, message_id)
);

create index if not exists group_message_pins_channel_order_idx
  on public.group_message_pins (channel_id, created_at desc);

alter table public.group_message_pins enable row level security;

drop policy if exists group_message_pins_read on public.group_message_pins;
create policy group_message_pins_read
  on public.group_message_pins
  for select
  using (public.group_role(group_id) is not null);

drop policy if exists group_message_pins_insert on public.group_message_pins;
create policy group_message_pins_insert
  on public.group_message_pins
  for insert
  with check (
    public.group_role(group_id) in ('owner', 'moderator')
    and pinned_by = auth.uid()
    and exists (
      select 1
        from public.group_messages gm
       where gm.id = message_id
         and gm.group_id = group_message_pins.group_id
         and gm.channel_id = group_message_pins.channel_id
    )
  );

drop policy if exists group_message_pins_delete on public.group_message_pins;
create policy group_message_pins_delete
  on public.group_message_pins
  for delete
  using (public.group_role(group_id) in ('owner', 'moderator'));

revoke all on public.group_message_pins from anon, authenticated;
grant select, insert, delete on public.group_message_pins to authenticated;

comment on table public.group_message_pins is
  'Épingles partagées d''un canal : visibles aux membres, gérées par owner/moderator. Les signets personnels restent dans message_pins.';
