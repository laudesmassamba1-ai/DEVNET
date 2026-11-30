-- 083 — Citation d'une publication
--
-- Citer, ce n'est pas republier : la citation est une **nouvelle**
-- publication, avec son propre texte, qui référence l'originale. Elle a
-- donc son auteur, sa date et ses réactions ; l'original garde les
-- siennes. Une ligne dans `reposts` réaffiche un post sans rien y
-- ajouter, une ligne dans `posts` avec `quoted_post_id` dit « voici ce
-- que j'en pense ».
--
-- `on delete set null` et non `cascade` : supprimer l'original ne doit
-- pas effacer le commentaire de celui qui l'a cité. La citation perd son
-- aperçu, pas sa voix.
--
-- Le compteur `quotes` est un cache, comme `likes`, `comments` et
-- `reposts` : écrit par un déclencheur, jamais par le client.

alter table public.posts
  add column if not exists quoted_post_id uuid,
  add column if not exists quotes integer not null default 0;

alter table public.posts drop constraint if exists posts_quoted_post_fkey;
alter table public.posts
  add constraint posts_quoted_post_fkey
  foreign key (quoted_post_id) references public.posts(id) on delete set null;

-- Une citation ne se réécrit pas : on change de citation en publiant, pas
-- en détournant un propos déjà publié. Le cache `quotes` suit la même
-- règle que les autres compteurs.
revoke update (quoted_post_id, quotes) on public.posts from authenticated;

create index if not exists posts_quoted_post_idx
  on public.posts (quoted_post_id)
  where quoted_post_id is not null;

-- Une publication ne se cite pas elle-même. La clé étrangère ne le voit
-- pas (une ligne peut pointer vers son propre identifiant) ; le
-- déclencheur le refuse avant l'écriture.
create or replace function public.posts_reject_self_quote()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.quoted_post_id is not null and new.quoted_post_id = new.id then
    raise exception 'une publication ne peut pas se citer elle-même'
      using errcode = '23514',
            constraint = 'posts_no_self_quote';
  end if;
  return new;
end;
$$;

drop trigger if exists on_post_self_quote on public.posts;
create trigger on_post_self_quote
  before insert or update of quoted_post_id on public.posts
  for each row execute function public.posts_reject_self_quote();

create or replace function public.sync_post_quotes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  original uuid;
begin
  original := coalesce(new.quoted_post_id, old.quoted_post_id);
  if original is null then
    return coalesce(new, old);
  end if;

  update public.posts p
     set quotes = (select count(*) from public.posts q where q.quoted_post_id = original)
   where p.id = original;

  return coalesce(new, old);
end;
$$;

-- Deux déclencheurs plutôt qu'un : PostgreSQL refuse un `WHEN` qui
-- lirait `NEW` sur un DELETE (et `OLD` sur un INSERT). Le cas UPDATE de
-- `quoted_post_id` n'existe pas — la colonne est révoquée — donc les deux
-- moments qui comptent sont l'arrivée et le départ d'une citation.
drop trigger if exists on_post_quotes_change on public.posts;
drop trigger if exists on_post_quote_added on public.posts;
drop trigger if exists on_post_quote_removed on public.posts;
create trigger on_post_quote_added
  after insert on public.posts
  for each row
  when (new.quoted_post_id is not null)
  execute function public.sync_post_quotes();
create trigger on_post_quote_removed
  after delete on public.posts
  for each row
  when (old.quoted_post_id is not null)
  execute function public.sync_post_quotes();

-- Recalcul unique pour les citations déjà présentes (aucune aujourd'hui,
-- mais la migration doit rester juste si elle est rejouée après une
-- restauration partielle).
update public.posts p
   set quotes = (select count(*) from public.posts q where q.quoted_post_id = p.id);

comment on column public.posts.quoted_post_id is
  'Publication citée par celle-ci (null : publication ordinaire).';
comment on column public.posts.quotes is
  'Nombre de citations, cache du déclencheur sync_post_quotes.';
