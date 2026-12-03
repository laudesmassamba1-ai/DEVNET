-- 088 — Un titre facultatif pour une publication
--
-- Le texte d'un post se lit très bien seul, mais un extrait de code, un
-- retour d'entretien ou une trouvaille gagnent à être nommés. Le titre
-- est donc **facultatif** : vide pour l'immense majorité des posts, et
-- la carte retombe alors sur sa première ligne, comme avant. La base
-- ne force aucun formulaire à le remplir.
--
-- `default ''` garde les publications existantes lisibles par un
-- `select("*")` : aucune ligne n'a de `null` à gérer côté client.

alter table public.posts
add column if not exists title text not null default '';

-- Un titre tient sur une ligne, pas dans un paragraphe. 120 caractères
-- couvrent les titres longs sans transformer le champ en second corps.
alter table public.posts drop constraint if exists posts_title_length;
alter table public.posts
add constraint posts_title_length check (length(title) <= 120);

comment on column public.posts.title is
'Titre facultatif de la publication ; vide si l''auteur n''en a pas posé.';
