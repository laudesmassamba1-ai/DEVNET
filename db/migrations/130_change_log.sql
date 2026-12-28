-- ============================================================
--  DEVNET — migration 130 : le journal des changements
-- ============================================================
-- Les écrans relisaient des tables entières toutes les 2,5 secondes pour y
-- chercher une différence. La base note désormais ce qui bouge : l'application
-- demande « quoi de neuf après ce point ? » et ne lit plus que ces lignes.
--
-- Le journal ne contient aucun contenu, seulement la table, la clé de la ligne
-- et son cadre (conversation, groupe, communauté…). Personne ne le lit
-- directement : le serveur s'en sert pour savoir quoi relire, puis relit avec
-- l'identité du membre, donc avec les mêmes règles que le reste.
--
-- `xid` est la transaction d'origine. Un numéro d'ordre seul ne suffit pas :
-- deux écritures simultanées peuvent être validées dans le désordre, et la
-- plus lente serait sautée pour toujours.

create table if not exists public.change_log (
  id      bigint generated always as identity primary key,
  xid     xid8        not null default pg_current_xact_id(),
  tbl     text        not null,
  op      "char"      not null,
  row_key jsonb       not null,
  scopes  text[]      not null default '{}',
  told    boolean     not null default false,
  at      timestamptz not null default now()
);
create index if not exists change_log_xid_idx on public.change_log (xid);
create index if not exists change_log_untold_idx on public.change_log (id) where not told;
create index if not exists change_log_at_idx on public.change_log (at);

alter table public.change_log enable row level security;
revoke all on public.change_log from public, anon, authenticated;

-- Le déclencheur ne lit que la clé et le cadre : convertir la ligne entière
-- ferait relire le contenu d'un fichier à chaque enregistrement.
create or replace function public.note_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  k jsonb;
  s text[];
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if tg_table_name = 'posts' then
    k := jsonb_build_object('id', r.id); s := array[r.community_id::text];
  elsif tg_table_name = 'direct_messages' then
    k := jsonb_build_object('id', r.id); s := array[r.conversation_id];
  elsif tg_table_name = 'conversations' then
    k := jsonb_build_object('id', r.id); s := r.participants::text[];
  elsif tg_table_name = 'group_messages' then
    k := jsonb_build_object('id', r.id); s := array[r.group_id::text, r.channel_id::text];
  elsif tg_table_name = 'group_message_pins' then
    k := jsonb_build_object('channel_id', r.channel_id, 'message_id', r.message_id);
    s := array[r.group_id::text, r.channel_id::text];
  elsif tg_table_name = 'stories' then
    k := jsonb_build_object('id', r.id); s := array[r.author_id::text];
  elsif tg_table_name = 'community_members' then
    k := jsonb_build_object('community_id', r.community_id, 'user_id', r.user_id); s := array[r.community_id::text];
  elsif tg_table_name = 'community_pinned_posts' then
    k := jsonb_build_object('community_id', r.community_id, 'post_id', r.post_id); s := array[r.community_id::text];
  elsif tg_table_name = 'project_sessions' then
    k := jsonb_build_object('project_id', r.project_id, 'user_id', r.user_id); s := array[r.project_id::text];
  elsif tg_table_name = 'git_files' then
    k := jsonb_build_object('project_id', r.project_id, 'branch', r.branch, 'path', r.path); s := array[r.project_id::text];
  elsif tg_table_name = 'call_participants' then
    k := jsonb_build_object('call_id', r.call_id, 'user_id', r.user_id); s := array[r.call_id::text];
  elsif tg_table_name = 'calls' then
    k := jsonb_build_object('id', r.id); s := array[r.id::text];
  elsif tg_table_name = 'call_signals' then
    k := jsonb_build_object('id', r.id); s := array[r.to_user::text];
  else
    return null;
  end if;
  insert into public.change_log (tbl, op, row_key, scopes)
  values (tg_table_name, left(tg_op, 1)::"char", k, array_remove(s, null));
  return null;
end;
$$;
revoke all on function public.note_change() from public, anon, authenticated;

-- Tout marquer comme lu touche des centaines de lignes : une seule note par
-- destinataire suffit à dire que sa cloche a bougé.
create or replace function public.note_bell()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.change_log (tbl, op, row_key, scopes)
  select 'notifications', left(tg_op, 1)::"char", '{}'::jsonb, array[recipient_id::text]
    from (select distinct recipient_id from touched) t;
  return null;
end;
$$;
revoke all on function public.note_bell() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['direct_messages','group_messages','group_message_pins','stories','community_members',
                           'community_pinned_posts','project_sessions','call_participants'] loop
    execute format('drop trigger if exists zz_note_change on public.%I', t);
    execute format('create trigger zz_note_change after insert or update or delete on public.%I for each row execute function public.note_change()', t);
  end loop;
  -- Ces lignes sont réécrites sans rien changer de visible : on ne note que
  -- les vraies différences.
  foreach t in array array['posts','conversations','git_files','calls'] loop
    execute format('drop trigger if exists zz_note_change on public.%I', t);
    execute format('drop trigger if exists zz_note_edit on public.%I', t);
    execute format('create trigger zz_note_change after insert or delete on public.%I for each row execute function public.note_change()', t);
    execute format('create trigger zz_note_edit after update on public.%I for each row when (old.* is distinct from new.*) execute function public.note_change()', t);
  end loop;
end $$;

-- Une enveloppe d'appel n'est jamais corrigée, et son effacement n'apprend rien.
drop trigger if exists zz_note_change on public.call_signals;
create trigger zz_note_change after insert on public.call_signals for each row execute function public.note_change();

drop trigger if exists zz_note_bell_in on public.notifications;
create trigger zz_note_bell_in after insert on public.notifications
  referencing new table as touched for each statement execute function public.note_bell();
drop trigger if exists zz_note_bell_up on public.notifications;
create trigger zz_note_bell_up after update on public.notifications
  referencing new table as touched for each statement execute function public.note_bell();
drop trigger if exists zz_note_bell_out on public.notifications;
create trigger zz_note_bell_out after delete on public.notifications
  referencing old table as touched for each statement execute function public.note_bell();

-- Vingt-quatre heures suffisent : au-delà, l'écran se recharge.
create or replace function public.purge_change_log()
returns integer language sql security definer set search_path = public, pg_temp as $$
  with gone as (delete from public.change_log where at < now() - interval '24 hours' returning 1)
  select count(*)::int from gone;
$$;
revoke all on function public.purge_change_log() from public, anon, authenticated;
