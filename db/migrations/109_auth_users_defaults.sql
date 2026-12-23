-- ============================================================
--  109 — Valeurs par défaut des comptes sur auth.users
--
--  Sur une base PostgreSQL directe (Neon), `000_compat.sql` crée
--  `auth.users` avec `id default gen_random_uuid()` et les autres
--  valeurs par défaut. Sur Supabase, `auth.users` appartient à
--  l'authentification gérée et `id` n'a pas de valeur par défaut :
--  l'application insère `(email, raw_user_meta_data)` et le compte
--  échouait sur `null value in column "id"`.
--
--  Un déclencheur BEFORE INSERT comble ces valeurs sans modifier la
--  table de la plateforme. Il est sans effet sur une base où les
--  valeurs par défaut existent déjà.
-- ============================================================

create or replace function public.auth_users_fill_defaults()
returns trigger
language plpgsql
as $$
begin
  if new.id is null then
    new.id := gen_random_uuid();
  end if;
  if new.email is null then
    new.email := '';
  end if;
  if new.raw_user_meta_data is null then
    new.raw_user_meta_data := '{}'::jsonb;
  end if;
  if new.created_at is null then
    new.created_at := now();
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'auth_users_fill_defaults'
      and tgrelid = 'auth.users'::regclass
  ) then
    execute 'create trigger auth_users_fill_defaults before insert on auth.users for each row execute function public.auth_users_fill_defaults()';
  end if;
end
$$;
