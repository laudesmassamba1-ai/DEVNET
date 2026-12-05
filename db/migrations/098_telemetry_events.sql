-- ============================================================
--  DEVNET — migration 98 : télémétrie produit persistée
--
--  Jusqu'ici, `/api/telemetry` n'écrivait qu'une ligne de journal
--  `[telemetry] …`. On pouvait compter les lots, pas répondre à la
--  question qui compte : « combien de sessions se terminent sans
--  erreur, et où les gens décrochent ? »
--
--  Une ligne par événement, pas un blob par lot : les agrégats
--  (taux sans erreur, entonnoirs par geste, écrans qui échouent) sont
--  alors des requêtes SQL ordinaires, indexables, et non un parseur
--  de journaux à maintenir.
--
--  ## Ce qui est stocké
--
--  Le schéma de `lib/telemetry-schema.ts` s'applique en amont ; la
--  base le refait ici parce qu'une fonction `security definer` est
--  appelable directement. Aucun texte saisi, aucun pseudo, aucun
--  e-mail : uniquement `kind`, `name`, `screen` normalisé, une
--  session pseudonyme et des propriétés primitives bornées.
--
--  ## Rétention
--
--  180 jours. Au-delà, l'utilité d'un événement isolé est nulle et la
--  table devient un passif. La purge est laissée à l'exploitant
--  (`delete … where created_at < now() - interval '180 days'`), pas
--  à un cron implicite que personne ne surveille.
-- ============================================================

create table if not exists public.telemetry_events (
  id         bigint generated always as identity primary key,
  -- Identifiant de l'événement côté navigateur : un renvoi de lot après
  -- une coupure réseau ne doit pas compter deux fois le même geste.
  event_id   text not null,
  user_id    uuid references public.users(id) on delete set null,
  session_id text not null,
  device_id  text not null default '',
  kind       text not null,
  name       text not null,
  screen     text not null default '',
  props      jsonb not null default '{}'::jsonb,
  client_at  timestamptz not null,
  created_at timestamptz not null default now(),
  constraint telemetry_events_kind_allowed check (
    kind in ('session', 'screen', 'action', 'error', 'performance', 'network', 'consent')
  ),
  constraint telemetry_events_name_safe check (
    name ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,59}$'
  ),
  constraint telemetry_events_session_safe check (
    session_id ~ '^[A-Za-z0-9_-]{1,64}$'
  ),
  constraint telemetry_events_device_safe check (
    device_id ~ '^[A-Za-z0-9_-]{0,64}$'
  ),
  constraint telemetry_events_event_id_safe check (
    event_id ~ '^[A-Za-z0-9_-]{8,64}$'
  ),
  constraint telemetry_events_screen_len check (char_length(screen) <= 120),
  constraint telemetry_events_props_object check (jsonb_typeof(props) = 'object'),
  constraint telemetry_events_props_size check (pg_column_size(props) <= 2048)
);

create unique index if not exists telemetry_events_event_id_idx
  on public.telemetry_events (event_id);

create index if not exists telemetry_events_created_idx
  on public.telemetry_events (created_at desc);

-- Le taux sans erreur se calcule par session : cet index évite de
-- balayer toute la fenêtre pour chaque agrégat.
create index if not exists telemetry_events_session_idx
  on public.telemetry_events (session_id, created_at desc);

create index if not exists telemetry_events_name_idx
  on public.telemetry_events (name, created_at desc);

create index if not exists telemetry_events_user_idx
  on public.telemetry_events (user_id, created_at desc)
  where user_id is not null;

alter table public.telemetry_events enable row level security;

-- Aucun client ne lit la télémétrie, même la sienne : elle sert à
-- décider du produit, pas à raconter sa journée à l'utilisateur. Seule
-- l'administration agrège.
drop policy if exists "telemetry_events_admin_read" on public.telemetry_events;
create policy "telemetry_events_admin_read" on public.telemetry_events
  for select to authenticated using (public.is_admin());

-- La politique filtre les lignes ; le privilège ouvre la table. Aucun
-- client n'écrit directement : l'ingestion passe par la fonction bornée.
grant select on public.telemetry_events to authenticated;
revoke insert, update, delete on public.telemetry_events from anon, authenticated;

-- ── L'ingestion ──────────────────────────────────────────────────
--  `security definer` parce que l'écriture se fait sans session (un
--  visiteur non connecté produit aussi de la télémétrie) et que la
--  table n'a aucune politique d'insertion. La fonction revalide tout :
--  liste fermée des types, noms, session, taille des propriétés,
--  horodatage plausible. Un appel direct à la base ne peut donc pas
--  déposer autre chose qu'un événement conforme.
create or replace function public.record_telemetry_batch(
  p_user    uuid,
  p_device  text,
  p_session text,
  p_events  jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted integer;
  owner uuid;
begin
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    return 0;
  end if;
  if jsonb_array_length(p_events) = 0 or jsonb_array_length(p_events) > 50 then
    return 0;
  end if;
  if p_session is null or p_session !~ '^[A-Za-z0-9_-]{1,64}$' then
    return 0;
  end if;

  -- Un compte supprimé entre l'émission et l'ingestion ne doit pas
  -- faire échouer le lot : l'événement reste, sans identité.
  if p_user is not null
     and exists (select 1 from public.users u where u.id = p_user) then
    owner := p_user;
  else
    owner := null;
  end if;

  insert into public.telemetry_events
    (event_id, user_id, session_id, device_id, kind, name, screen, props, client_at)
  select
    e ->> 'id',
    owner,
    left(p_session, 64),
    left(coalesce(p_device, ''), 64),
    e ->> 'kind',
    e ->> 'name',
    left(coalesce(e ->> 'screen', ''), 120),
    case
      when jsonb_typeof(e -> 'props') = 'object'
       and pg_column_size(e -> 'props') <= 2048
      then e -> 'props'
      else '{}'::jsonb
    end,
    to_timestamp(((e ->> 'at')::bigint) / 1000.0)
  from jsonb_array_elements(p_events) as e
  where e ->> 'kind' in
        ('session', 'screen', 'action', 'error', 'performance', 'network', 'consent')
    and (e ->> 'id') ~ '^[A-Za-z0-9_-]{8,64}$'
    and (e ->> 'name') ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,59}$'
    and (e ->> 'at') ~ '^[0-9]{10,13}$'
    and to_timestamp(((e ->> 'at')::bigint) / 1000.0)
        between now() - interval '7 days' and now() + interval '1 day'
  on conflict (event_id) do nothing;

  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

revoke all on function public.record_telemetry_batch(uuid, text, text, jsonb) from public;
grant execute on function public.record_telemetry_batch(uuid, text, text, jsonb)
  to anon, authenticated;

comment on table public.telemetry_events is
  'Événements produit pseudonymes (session, écran, action, erreur), 180 jours de rétention.';
comment on function public.record_telemetry_batch(uuid, text, text, jsonb) is
  'Ingestion bornée d''un lot de télémétrie ; revalide types, noms, session et propriétés.';
