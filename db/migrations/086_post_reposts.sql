-- 086 — Republier crée une publication
--
-- Avant, republier écrivait une ligne dans `reposts` : le post réapparaissait
-- dans le fil avec « republié par … », sans rien de nouveau dans la base.
-- Maintenant, republier crée une **publication** au nom de celui qui
-- republie : son texte est celui de l'original, suivi d'une mention de son
-- auteur. Elle est publique, elle a sa date, ses réactions et ses réponses.
--
-- `reposted_post_id` garde le lien vers l'original. Il sert à savoir si
-- on a déjà republié une publication (le bouton reste à l'état « republié »),
-- à retirer la republication, et à compter les republications.
--
-- Les lignes de `reposts` existantes restent lisibles : le fil les affiche
-- comme avant. Le compteur `reposts` additionne les deux sources.

alter table public.posts
  add column if not exists reposted_post_id uuid
    references public.posts(id) on delete set null;

-- Une publication ne se republie pas elle-même. La contrainte voit la
-- ligne entière, donc `id` est comparable ici (contrairement à une clé
-- étrangère, qui ne voit pas la ligne qui la porte).
alter table public.posts drop constraint if exists posts_repost_not_self;
alter table public.posts
  add constraint posts_repost_not_self
  check (reposted_post_id is null or reposted_post_id <> id);

-- Comme la citation : une republication ne se réattribue pas après coup.
revoke update (reposted_post_id) on public.posts from authenticated;

-- Une seule republication par personne et par original : la lecture de
-- `toggleRepost` ne suffit pas à elle seule face à deux clics rapprochés.
create unique index if not exists posts_one_repost_per_author
  on public.posts (author_id, reposted_post_id)
  where reposted_post_id is not null;

-- Le compteur de l'original = anciennes reprises + republications.
create or replace function public.recount_post_reposts(p uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.posts
     set reposts = (select count(*) from public.reposts r where r.post_id = p)
                 + (select count(*) from public.posts q where q.reposted_post_id = p)
   where id = p;
end;
$$;

create or replace function public.sync_post_reposts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recount_post_reposts(coalesce(new.post_id, old.post_id));
  return coalesce(new, old);
end;
$$;

create or replace function public.sync_post_repost_publications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recount_post_reposts(coalesce(new.reposted_post_id, old.reposted_post_id));
  return coalesce(new, old);
end;
$$;

drop trigger if exists on_post_repost_publication_added on public.posts;
drop trigger if exists on_post_repost_publication_removed on public.posts;
create trigger on_post_repost_publication_added
  after insert on public.posts
  for each row
  when (new.reposted_post_id is not null)
  execute function public.sync_post_repost_publications();
create trigger on_post_repost_publication_removed
  after delete on public.posts
  for each row
  when (old.reposted_post_id is not null)
  execute function public.sync_post_repost_publications();

-- Recalcul unique des compteurs existants.
update public.posts p
   set reposts = (select count(*) from public.reposts r where r.post_id = p.id)
               + (select count(*) from public.posts q where q.reposted_post_id = p.id);

comment on column public.posts.reposted_post_id is
  'Publication republiée par celle-ci (null : publication ordinaire).';
