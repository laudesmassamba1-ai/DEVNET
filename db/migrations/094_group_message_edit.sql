-- ============================================================
-- 094 — Correction des messages de groupe
--
-- Les messages privés disposent déjà d'une correction bornée aux
-- colonnes de contenu. Les canaux de groupe doivent offrir le même
-- geste, sans permettre de déplacer un message, changer son auteur,
-- falsifier sa date d'origine ou modifier le rôle du membre.
-- ============================================================

alter table public.group_messages
  add column if not exists edited_at timestamptz;

drop policy if exists "gm_update" on public.group_messages;
create policy "gm_update" on public.group_messages
  for update
  using (
    auth.uid() = author_id
    and public.group_role(group_id) is not null
  )
  with check (
    auth.uid() = author_id
    and public.group_role(group_id) is not null
  );

revoke update on public.group_messages from authenticated, anon;
grant update (text, is_code, edited_at) on public.group_messages to authenticated;

comment on column public.group_messages.edited_at is
  'Instant de la dernière correction ; null pour un message d''origine.';
