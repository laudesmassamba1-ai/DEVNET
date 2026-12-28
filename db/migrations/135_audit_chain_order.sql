-- 135 — Le journal d'administration s'enchaîne dans l'ordre d'écriture.
--
-- Chaque ligne porte l'empreinte de la précédente. Deux défauts pouvaient
-- faire annoncer un journal modifié alors qu'il était intact :
--   - `created_at` valait l'heure de début de la transaction. Trancher un
--     dossier écrit plusieurs lignes d'un coup, toutes à la même heure :
--     l'ordre dépendait alors de leur identifiant, tiré au hasard ;
--   - deux gestes simultanés lisaient la même dernière ligne et s'y
--     accrochaient tous les deux.
-- Les écritures passent maintenant une par une, chacune à une heure plus
-- grande que la précédente. Les lignes existantes ne changent pas.

create or replace function public.admin_audit_chain()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  previous text;
  previous_at timestamptz;
begin
  -- Tenu jusqu'à la fin de la transaction : la suivante lit la ligne validée.
  perform pg_advisory_xact_lock(hashtext('public.admin_audit_log'));

  select hash, created_at into previous, previous_at
    from public.admin_audit_log
   where hash is not null
   order by created_at desc, id desc
   limit 1;

  new.created_at := greatest(clock_timestamp(), previous_at + interval '1 microsecond');

  -- L'identité historique est figée ici. `actor_id` peut devenir null
  -- plus tard ; `actor_ref` ne le peut pas.
  new.actor_ref := coalesce(new.actor_id::text, '');

  new.prev_hash := coalesce(previous, '');
  new.hash := encode(
    sha256(convert_to(
      coalesce(new.prev_hash, '') || '|'
      || new.id::text || '|'
      || new.actor_ref || '|'
      || new.action || '|'
      || new.target_type || '|'
      || new.target_id || '|'
      || new.details::text || '|'
      || to_char(new.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
      'UTF8'
    )),
    'hex'
  );

  return new;
end;
$$;
