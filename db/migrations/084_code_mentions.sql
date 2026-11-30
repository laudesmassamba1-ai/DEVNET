-- 084 — Mentionner quelqu’un sur une ligne de code
--
-- Une mention de code n’est ni une publication ni un commentaire : elle
-- vise une personne **et** un endroit précis du dépôt (`projet`, `chemin`,
-- `ligne`), avec un message court qui explique pourquoi on l’appelle.
--
-- La ligne source vit dans `code_mentions` ; le centre de notifications
-- reçoit une copie des champs d’affichage (`mention_message`, `project_id`,
-- `code_path`, `code_line`) pour que la liste puisse dire de quoi il
-- s’agit et ouvrir le dépôt sans jointure supplémentaire. La copie est
-- sûre : une mention ne se réécrit pas.
--
-- L’insertion est ouverte au client, mais uniquement pour **son propre**
-- geste (`author_id = auth.uid()`), et la notification reste produite par
-- un déclencheur — un client ne déclare jamais un fait adressé à autrui.

create table if not exists public.code_mentions (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  path          text not null check (char_length(btrim(path)) between 1 and 300),
  line          integer not null check (line > 0),
  message       text not null check (char_length(btrim(message)) between 1 and 1000),
  author_id     uuid not null references public.users(id) on delete cascade,
  recipient_id  uuid not null references public.users(id) on delete cascade,
  created_at    timestamptz not null default now(),

  constraint code_mentions_not_self check (author_id <> recipient_id)
);

create index if not exists code_mentions_recipient_idx
  on public.code_mentions (recipient_id, created_at desc);

create index if not exists code_mentions_project_line_idx
  on public.code_mentions (project_id, path, line);

comment on table public.code_mentions is
  'Mention d’une personne sur une ligne de dépôt, avec le message qui l’accompagne.';

alter table public.code_mentions enable row level security;

drop policy if exists "code_mentions_read" on public.code_mentions;
create policy "code_mentions_read" on public.code_mentions
  for select using (
    auth.uid() = author_id or auth.uid() = recipient_id
  );

drop policy if exists "code_mentions_insert" on public.code_mentions;
create policy "code_mentions_insert" on public.code_mentions
  for insert with check (auth.uid() = author_id);

drop policy if exists "code_mentions_delete" on public.code_mentions;
create policy "code_mentions_delete" on public.code_mentions
  for delete using (auth.uid() = author_id);

revoke update on public.code_mentions from authenticated, anon;

-- Les champs nécessaires à l’écran de notifications. `code_mention_id`
-- porte l’identité de l’événement ; les autres sont la copie d’affichage.
alter table public.notifications
  add column if not exists code_mention_id uuid
    references public.code_mentions(id) on delete cascade,
  add column if not exists mention_message text,
  add column if not exists project_id uuid
    references public.projects(id) on delete cascade,
  add column if not exists code_path text,
  add column if not exists code_line integer;

-- Une notification de mention de code n’a pas de publication : elle vise
-- une ligne de dépôt. La forme historique (post_id) reste valable pour
-- les mentions de publications et de commentaires.
alter table public.notifications drop constraint if exists notifications_shape;
alter table public.notifications
  add constraint notifications_shape
    check (
      (kind in ('like', 'mention') and post_id is not null)
      or (kind = 'follow')
      or (kind = 'message' and conversation_id is not null)
      or (kind in ('moderation', 'appeal') and sanction_id is not null)
      or (
        kind = 'mention'
        and code_mention_id is not null
        and project_id is not null
        and mention_message is not null
      )
    );

-- L’unicité porte désormais aussi sur la mention de code : deux
-- messages différents sur la même ligne sont deux événements.
drop index if exists public.notifications_event_uidx;
create unique index notifications_event_uidx
  on public.notifications (
    recipient_id,
    kind,
    coalesce(actor_id::text, ''),
    coalesce(post_id::text, ''),
    coalesce(comment_id::text, ''),
    coalesce(conversation_id, ''),
    coalesce(sanction_id::text, ''),
    coalesce(code_mention_id::text, '')
  );

-- Un client ne réécrit pas les champs de la mention : ils décrivent un
-- fait déjà arrivé. Seul `read_at` reste accessible (migration 010).
revoke update (code_mention_id, mention_message, project_id, code_path, code_line)
  on public.notifications from authenticated;

create or replace function public.notify_code_mention()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Le `check` de la table interdit déjà l’auto-mention ; on le répète
  -- ici parce qu’une restauration partielle ou un import pourrait
  -- contourner la contrainte si elle est rejouée.
  if new.recipient_id = new.author_id then
    return new;
  end if;

  insert into public.notifications
    (recipient_id, actor_id, kind, code_mention_id, mention_message,
     project_id, code_path, code_line, created_at)
  values
    (new.recipient_id, new.author_id, 'mention', new.id, new.message,
     new.project_id, new.path, new.line, new.created_at)
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_code_mentions_notify on public.code_mentions;
create trigger on_code_mentions_notify
  after insert on public.code_mentions
  for each row execute function public.notify_code_mention();

comment on column public.notifications.code_mention_id is
  'Mention de code à l’origine de la notification ; null pour les autres mentions.';
comment on column public.notifications.mention_message is
  'Message écrit avec une mention de code, copié pour l’affichage.';
