-- 137 — La modération complète, telle que KICHUB HQ la pilote.
--
--  1. `admin_delete_content` couvre aussi les directs, l'agenda, les offres, les
--     communautés et les salons. Rien d'autre ne tombe avec : le code des
--     projets d'un salon reste à ses créateurs, et les publications d'une
--     communauté fermée ne deviennent pas publiques.
--  2. `admin_withdraw_content` retire de la vue sans rien effacer : direct
--     arrêté, projet dépublié, sticker retiré, profil remis à vide.
--  3. `set_moderation_role` accepte un rôle vide : il n'y avait aucun moyen de
--     retirer un modérateur.

create or replace function public.admin_delete_content(
  p_target_type text,
  p_target_id   uuid,
  p_reason      text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  source  record;
  removed integer := 0;
  preview text;
  author  uuid;
begin
  if not public.is_admin() then
    raise exception 'réservé à l''administration' using errcode = '42501';
  end if;

  -- Liste fermée : un nom de table ne vient jamais de l'appelant.
  select * into source from (values
    ('post',           'posts',           'author_id',  'text'),
    ('comment',        'comments',        'author_id',  'text'),
    ('story',          'stories',         'author_id',  'caption'),
    ('group_message',  'group_messages',  'author_id',  'text'),
    ('direct_message', 'direct_messages', 'author_id',  'text'),
    ('live',           'lives',           'host_id',    'title'),
    ('event',          'events',          'host_id',    'title'),
    ('job_offer',      'job_offers',      'author_id',  'title'),
    ('community',      'communities',     'created_by', 'name'),
    ('group',          'groups',          'created_by', 'name')
  ) as t(kind, tbl, owner, label) where t.kind = p_target_type;
  if not found then
    raise exception 'type de contenu inconnu' using errcode = '22023';
  end if;

  if p_target_type = 'community' then
    update public.posts p set visibility = 'prive'
      from public.communities c
     where c.id = p_target_id and c.visibility <> 'public' and p.community_id = c.id;
  elsif p_target_type = 'group' then
    update public.projects set group_id = null where group_id = p_target_id;
  end if;

  execute format(
    'delete from public.%I where id = $1 returning left(coalesce(%I, ''''), 120), %I',
    source.tbl, source.label, source.owner
  ) into preview, author using p_target_id;
  get diagnostics removed = row_count;
  if removed = 0 then
    raise exception 'contenu introuvable' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (actor_id, action, target_type, target_id, details)
  values (
    auth.uid(), 'moderation.delete', p_target_type, p_target_id::text,
    jsonb_build_object('reason', p_reason, 'author_id', author, 'preview', preview)
  );
  return jsonb_build_object('deleted', true, 'target_type', p_target_type, 'target_id', p_target_id);
end;
$$;

create or replace function public.admin_withdraw_content(
  p_target_type text,
  p_target_id   text,
  p_reason      text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  touched integer := 0;
begin
  if not public.is_admin() then
    raise exception 'réservé à l''administration' using errcode = '42501';
  end if;

  if p_target_type = 'live' then
    update public.lives set state = 'termine', ended_at = now() where id = p_target_id::uuid and state = 'en_direct';
  elsif p_target_type = 'project' then
    update public.projects set visibility = 'group' where id = p_target_id::uuid and visibility = 'public';
  elsif p_target_type = 'sticker' then
    update public.stickers set status = 'retire' where id = p_target_id and status = 'actif';
  elsif p_target_type = 'profile' then
    update public.users set avatar_url = '', banner_url = '', bio = '', links = '[]'::jsonb where id = p_target_id::uuid;
  else
    raise exception 'type de contenu inconnu' using errcode = '22023';
  end if;
  get diagnostics touched = row_count;
  if touched = 0 then
    raise exception 'contenu introuvable ou déjà retiré' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (actor_id, action, target_type, target_id, details)
  values (auth.uid(), 'moderation.withdraw', p_target_type, p_target_id, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('withdrawn', true, 'target_type', p_target_type, 'target_id', p_target_id);
end;
$$;

create or replace function public.set_moderation_role(p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_manage_roles() then
    raise exception 'réservé à l''administration' using errcode = '42501';
  end if;
  if p_role is null then
    delete from public.moderation_roles where user_id = p_user;
  elsif p_role in ('owner', 'admin', 'lead_moderator', 'moderator', 'analyst') then
    insert into public.moderation_roles (user_id, role, granted_by)
    values (p_user, p_role, auth.uid())
    on conflict (user_id) do update
      set role = excluded.role, granted_by = auth.uid(), updated_at = now();
  else
    raise exception 'rôle inconnu' using errcode = '22023';
  end if;

  insert into public.admin_audit_log (actor_id, action, target_type, target_id, details)
  values (auth.uid(), 'moderation.role.set', 'user', p_user::text, jsonb_build_object('role', p_role));
end;
$$;

revoke all on function public.admin_withdraw_content(text, text, text) from public, anon;
grant execute on function public.admin_withdraw_content(text, text, text) to authenticated;
