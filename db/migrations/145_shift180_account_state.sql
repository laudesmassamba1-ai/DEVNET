-- ============================================================
--  DEVNET — migration 145 : ce que Shift180 a répondu
--
--  Un compte relié ne gardait que la date de liaison. Quand Shift180
--  répondait « aucun jour », ou ne répondait pas, l'écran disait que tout
--  était déjà repris. On garde maintenant la dernière réponse, pour
--  l'afficher telle quelle.
--
--  Retour arrière : alter table public.shift180_accounts drop column
--  synced_at, drop column done_count, drop column current_day,
--  drop column streak, drop column remote_at, drop column via;
-- ============================================================

alter table public.shift180_accounts
  add column if not exists synced_at   timestamptz,
  add column if not exists done_count  smallint check (done_count between 0 and 180),
  add column if not exists current_day smallint check (current_day between 1 and 181),
  add column if not exists streak      smallint check (streak >= 0),
  add column if not exists remote_at   timestamptz,
  add column if not exists via         text not null default 'code' check (via in ('code', 'enflesh'));

comment on column public.shift180_accounts.done_count is 'Jours validés d''après Shift180, à la dernière lecture.';
comment on column public.shift180_accounts.via is 'code : code à six signes ; enflesh : compte Enflesh.';
