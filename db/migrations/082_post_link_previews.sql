-- 082 — Aperçu d'un article partagé
--
-- Une publication peut désormais porter un **lien d'article** : le texte
-- reste le commentaire de l'auteur, et la carte affiche le titre, la
-- description et l'image que le site source déclare (Open Graph).
--
-- Ces cinq colonnes sont recopiées au moment de la publication, comme
-- `gif_url` ou `media_url`. Pourquoi recopier plutôt que déduire à
-- l'affichage : un aperçu se lit chez un tiers, et un tiers peut changer
-- son Open Graph, retirer son image ou tomber. Une carte qui se
-- reconstruirait à chaque lecture afficherait un post différent selon
-- l'heure — et une requête vers un site externe par carte du fil, ce que
-- le contrat d'expérience interdit (une page = une requête de fil + une
-- d'hydratation).
--
-- L'image est une **adresse distante** : on ne recopie aucun binaire.
-- `link_image` reste vide quand le site n'en déclare pas, et la carte se
-- rabat sur une présentation sans visuel.

alter table public.posts
  add column if not exists link_url         text not null default '',
  add column if not exists link_title       text not null default '',
  add column if not exists link_description text not null default '',
  add column if not exists link_image       text not null default '',
  add column if not exists link_site        text not null default '';

-- Une adresse de publication est absolue. Le schéma `javascript:` ou
-- `data:` n'a rien à faire dans un `href` : la contrainte l'écarte avant
-- que l'écran ait à y penser.
alter table public.posts drop constraint if exists posts_link_url_http;
alter table public.posts
  add constraint posts_link_url_http
  check (link_url = '' or link_url ~* '^https?://');

alter table public.posts drop constraint if exists posts_link_image_http;
alter table public.posts
  add constraint posts_link_image_http
  check (link_image = '' or link_image ~* '^https?://');

alter table public.posts drop constraint if exists posts_link_url_len;
alter table public.posts
  add constraint posts_link_url_len check (char_length(link_url) <= 2048);

alter table public.posts drop constraint if exists posts_link_title_len;
alter table public.posts
  add constraint posts_link_title_len check (char_length(link_title) <= 300);

alter table public.posts drop constraint if exists posts_link_description_len;
alter table public.posts
  add constraint posts_link_description_len check (char_length(link_description) <= 500);

alter table public.posts drop constraint if exists posts_link_image_len;
alter table public.posts
  add constraint posts_link_image_len check (char_length(link_image) <= 2048);

alter table public.posts drop constraint if exists posts_link_site_len;
alter table public.posts
  add constraint posts_link_site_len check (char_length(link_site) <= 120);

-- La carte d'article s'affiche dans le fil : on retrouve les publications
-- qui portent un lien sans parcourir toute la table.
create index if not exists posts_link_url_idx
  on public.posts (created_at desc)
  where link_url <> '';

comment on column public.posts.link_url is
  'Adresse absolue de l''article partagé (vide : publication sans lien).';
comment on column public.posts.link_image is
  'Image Open Graph distante — aucun binaire recopié.';
