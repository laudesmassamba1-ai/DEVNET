-- 090 — Recherche plein texte des publications
--
-- La recherche actuelle fait trois `ILIKE '%terme%'`, sans index utilisable :
-- le planificateur lit toute la table, et « dev » ne classe pas mieux un
-- post qui parle de développement qu'un post qui contient « dev » dans un
-- identifiant. Le vecteur tsvector donne un index GIN et un classement par
-- pertinence, sans changer le contrat des écrans.
--
-- La colonne est générée : elle reste alignée sur `title`, `text` et `code`
-- à chaque écriture, sans trigger à maintenir. Les poids privilégient le
-- titre, puis le texte, puis le code — le code reste cherché parce qu'un
-- message d'erreur est justement ce qu'un développeur vient retrouver.

alter table public.posts
  add column if not exists search_vector tsvector
  generated always as (
    setweight(to_tsvector('french', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('french', coalesce(text, '')), 'B') ||
    setweight(to_tsvector('french', coalesce(code, '')), 'C')
  ) stored;

create index if not exists posts_search_vector_idx
  on public.posts using gin (search_vector);

-- `websearch_to_tsquery` accepte les guillemets, `-mot` et `or` sans jamais
-- lever sur une saisie utilisateur. Le `ILIKE` reste en secours pour les
-- fragments de mot (`pyth`), que le dictionnaire ne sait pas préfixer sans
-- index trigram ; les deux chemins sont bornés par la même limite.
create or replace function public.search_posts(q text, lim integer default 20)
returns setof public.posts
language sql
stable
security invoker
set search_path = public
as $$
  with params as (
    select nullif(btrim(q), '') as term,
           websearch_to_tsquery('french', coalesce(nullif(btrim(q), ''), '')) as tsq
  )
  select p.*
    from public.posts p, params
   where params.term is not null
     and (
       p.search_vector @@ params.tsq
       or p.title ilike '%' || params.term || '%'
       or p.text ilike '%' || params.term || '%'
       or p.code ilike '%' || params.term || '%'
     )
   order by ts_rank(p.search_vector, params.tsq) desc, p.created_at desc
   limit least(greatest(coalesce(lim, 20), 1), 50)
$$;

revoke all on function public.search_posts(text, integer) from public;
grant execute on function public.search_posts(text, integer) to anon, authenticated;

comment on function public.search_posts(text, integer) is
  'Recherche classée des publications : plein texte + fragments de mot.';
