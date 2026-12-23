-- 036 — Le vote négatif sur les publications du fil (chantier « votes négatifs »)
--
-- La maquette de référence (design-reference/devnet-reference.html) donne
-- chaque publication de fil un bloc de vote à deux sens : ▲ (+1) et
-- ▼ (−1), mutuellement exclusifs — `vote.classList.add(act); n=base+(act==='up'?1:-1)`.
-- Le fil de DEVNET n'avait que le like (+1) : la table `post_likes` ne
-- porte qu'une présence, sans sens.
--
-- Plutôt qu'une nouvelle table, `post_likes` gagne une colonne `vote`
-- (1 par défaut, donc −1 pour le négatif). La clé primaire (post_id,
-- user_id) garantit déjà l'exclusivité : un seul geste par personne,
-- comme dans la maquette. Basculer de ▲ à ▼ fait un update ; retirer
-- fait un delete — le chemin atomique du feed-service reste intact.
--
-- `posts.likes` devient le **score** affiché (hauts bas moins bas) :
-- le trigger de la migration 005 comptait les lignes, il compte
-- désormais les votes à deux sens, et il se déclenche aussi sur
-- update (bascule ▲ ⇄ ▼).

alter table public.post_likes
  add column if not exists vote smallint not null default 1
  check (vote in (-1, 1));

-- Le score par publication, pour les tris et les compteurs à deux sens.
create or replace view public.post_vote_scores as
select
  post_id,
  count(*) filter (where vote = 1)  as ups,
  count(*) filter (where vote = -1) as downs,
  coalesce(sum(vote), 0)            as score
from public.post_likes
group by post_id;
-- Le compteur affiché suit desormais le score a deux sens : le trigger
-- de 005 comptait `count(*)` ; il compte hauts moins bas, et il
-- redemarre aussi sur update (bascule d'un vote).
create or replace function public.sync_post_likes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.posts p
     set likes = (
       select count(*) filter (where l.vote = 1)
            - count(*) filter (where l.vote = -1)
       from public.post_likes l where l.post_id = p.id
     )
   where p.id = coalesce(new.post_id, old.post_id);
  return coalesce(new, old);
end;
$$;

drop trigger if exists on_post_likes_change on public.post_likes;
create trigger on_post_likes_change
  after insert or update or delete on public.post_likes
  for each row execute function public.sync_post_likes();
