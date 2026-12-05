-- 093 — La contrainte GIF acceptait zéro adresse
--
-- 052 et 053 bornaient une adresse GIF avec `{8,900}`. PostgreSQL
-- n'accepte pas une répétition dont la borne dépasse 255 : la contrainte
-- ne filtrait donc rien, elle **échouait** à chaque insertion d'un GIF.
-- Le message « invalid regular expression: invalid repetition count(s) »
-- remontait en 500 sur la publication, alors que le GIF était valide.
--
-- On sépare ce qui doit être vérifié :
--   * la forme (https, sans espace) par l'expression ;
--   * la longueur par `char_length`, qui n'a pas de limite interne.
-- Le minimum de 8 caractères reste celui de 052.

alter table public.posts
  drop constraint if exists posts_gif_url_https;
alter table public.posts
  add constraint posts_gif_url_https
  check (
    gif_url = ''
    or (
      gif_url ~ '^https://[^[:space:]]+$'
      and char_length(gif_url) between 8 and 900
    )
  );

alter table public.group_messages
  drop constraint if exists group_messages_gif_url_https;
alter table public.group_messages
  add constraint group_messages_gif_url_https
  check (
    gif_url = ''
    or (
      gif_url ~ '^https://[^[:space:]]+$'
      and char_length(gif_url) between 8 and 900
    )
  );

alter table public.direct_messages
  drop constraint if exists direct_messages_gif_url_https;
alter table public.direct_messages
  add constraint direct_messages_gif_url_https
  check (
    gif_url = ''
    or (
      gif_url ~ '^https://[^[:space:]]+$'
      and char_length(gif_url) between 8 and 900
    )
  );
