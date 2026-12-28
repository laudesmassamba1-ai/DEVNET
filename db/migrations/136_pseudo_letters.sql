-- 136 — Le pseudo garde ses majuscules et ses accents, ramenés en minuscules.
--
-- Le nettoyage retirait tout ce qui n'est pas a-z avant de passer en
-- minuscules : « Nadia » devenait « adia », « LaudesM » (connexion GitHub)
-- devenait « audes », « Élodie » en capitales ne laissait rien. L'inscription
-- par formulaire nettoyait déjà de son côté ; les comptes créés par
-- l'administration ou par GitHub, non. Aucun pseudo existant ne change.

create or replace function public.pseudo_simple(p_text text)
returns text
language sql
immutable
set search_path = public
as $$
  select regexp_replace(
    translate(
      replace(replace(lower(coalesce(p_text, '')), 'œ', 'oe'), 'æ', 'ae'),
      'àáâãäåçèéêëìíîïñòóôõöùúûüýÿÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝ',
      'aaaaaaceeeeiiiinooooouuuuyyaaaaaaceeeeiiiinooooouuuuy'
    ),
    '[^a-z0-9_]', '', 'g'
  );
$$;

create or replace FUNCTION public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
declare
  v_prenom text;
  v_pseudo text;
  v_base   text;
  v_count  int := 0;
begin
  v_prenom := coalesce(
    nullif(trim(new.raw_user_meta_data->>'prenom'), ''),
    split_part(coalesce(new.raw_user_meta_data->>'full_name', ''), ' ', 1),
    split_part(new.email, '@', 1)
  );
  -- Un nom écrit dans un autre alphabet ne laisse rien : l'adresse prend le relais.
  v_base := coalesce(
    nullif(public.pseudo_simple(new.raw_user_meta_data->>'pseudo'), ''),
    nullif(public.pseudo_simple(split_part(new.email, '@', 1)), ''),
    'membre'
  );
  v_pseudo := v_base;

  loop
    exit when not exists (select 1 from public.users where pseudo = v_pseudo);
    v_count := v_count + 1;
    v_pseudo := v_base || v_count::text;
  end loop;

  insert into public.users (id, prenom, pseudo, email, filiere, niveau, langages, avatar_color, bio)
  values (
    new.id, v_prenom, v_pseudo, new.email,
    coalesce(new.raw_user_meta_data->>'filiere', ''),
    coalesce(new.raw_user_meta_data->>'niveau', ''),
    coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data->'langages')), '{}'),
    (array['av-lime','av-sage','av-pink','av-orange','av-violet'])[floor(random()*5+1)::int],
    ''
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
