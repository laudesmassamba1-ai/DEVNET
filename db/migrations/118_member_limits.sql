-- 118 · Ce qu'un membre ne peut ni lire ni écrire.
--
-- La migration 062 a redonné à `anon` et `authenticated` tous les droits de
-- table. Elle annulait ainsi les limites posées avant elle (005, 010, 016,
-- 017, 030, 040, 041), et les `revoke update (colonne)` venus ensuite n'ont
-- aucun effet tant que le droit de table existe. Vérifié sur une copie : un
-- membre lisait l'e-mail de tous les autres et les billets de connexion du
-- bureau, fixait lui-même ses votes, ses reposts et ses abonnés, et changeait
-- la date d'un message envoyé.

-- ── L'e-mail ───────────────────────────────────────────────
-- Le droit de lecture revient colonne par colonne, sauf `email`. Une colonne
-- ajoutée plus tard à `users` devra recevoir son propre `grant select`.
do $$
declare
  readable text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum) into readable
    from pg_attribute
   where attrelid = 'public.users'::regclass
     and attnum > 0 and not attisdropped and attname <> 'email';
  execute 'revoke select on public.users from anon, authenticated';
  execute format('grant select (%s) on public.users to anon, authenticated', readable);
end
$$;

-- L'adresse affichée est celle du compte, jamais celle qu'un navigateur envoie.
create or replace function public.users_email_from_account()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  account_email text;
begin
  select a.email into account_email from auth.users a where a.id = new.id;
  if found then
    new.email := coalesce(account_email, '');
  end if;
  return new;
end;
$$;

revoke all on function public.users_email_from_account() from public, anon, authenticated;

drop trigger if exists users_email_from_account on public.users;
create trigger users_email_from_account
  before insert or update of email on public.users
  for each row execute function public.users_email_from_account();

-- ── Les compteurs et l'origine d'une ligne ─────────────────
-- Seuls les déclencheurs de la base, qui s'exécutent au nom de son
-- propriétaire, tiennent les compteurs. Une valeur envoyée par un membre est
-- ignorée plutôt que refusée : les écrans envoient déjà des zéros à la création.
--   argument 1 : compteurs, remis à zéro à la création, figés ensuite ;
--   argument 2 : colonnes figées après la création.
create or replace function public.keep_server_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  col text;
  kept jsonb := '{}'::jsonb;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    foreach col in array string_to_array(tg_argv[0], ',') loop
      kept := kept || jsonb_build_object(col,
        case jsonb_typeof(to_jsonb(new) -> col) when 'object' then '{}'::jsonb else '0'::jsonb end);
    end loop;
  else
    foreach col in array string_to_array(tg_argv[0] || ',' || tg_argv[1], ',') loop
      kept := kept || jsonb_build_object(col, to_jsonb(old) -> col);
    end loop;
  end if;
  return jsonb_populate_record(new, kept);
end;
$$;

drop trigger if exists keep_server_columns on public.users;
create trigger keep_server_columns before insert or update on public.users
  for each row execute function public.keep_server_columns('followers,following', 'created_at');

drop trigger if exists keep_server_columns on public.posts;
create trigger keep_server_columns before insert or update on public.posts
  for each row execute function public.keep_server_columns(
    'likes,comments,reposts,quotes,reactions',
    'author_id,created_at,community_id,quoted_post_id,reposted_post_id,liked_by');

drop trigger if exists keep_server_columns on public.groups;
create trigger keep_server_columns before insert or update on public.groups
  for each row execute function public.keep_server_columns('member_count', 'created_by,created_at');

drop trigger if exists keep_server_columns on public.communities;
create trigger keep_server_columns before insert or update on public.communities
  for each row execute function public.keep_server_columns('member_count', 'created_by,created_at');

-- ── Les tables où une seule action modifie une ligne ───────
revoke update on public.direct_messages from anon, authenticated;
grant update (text, is_code, edited_at) on public.direct_messages to authenticated;

revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

revoke update on public.conversation_members from anon, authenticated;
grant update (last_read_at) on public.conversation_members to authenticated;

revoke update on public.channel_members from anon, authenticated;
grant update (last_read_at) on public.channel_members to authenticated;

-- ── Les tables du serveur ──────────────────────────────────
-- Aucune politique : seul le propriétaire de la base, donc le serveur, y accède.
alter table public.auth_handoffs enable row level security;
revoke all on public.auth_handoffs from anon, authenticated;

alter table if exists public.schema_migrations enable row level security;
do $$
begin
  if to_regclass('public.schema_migrations') is not null then
    execute 'revoke all on public.schema_migrations from anon, authenticated';
  end if;
end
$$;
