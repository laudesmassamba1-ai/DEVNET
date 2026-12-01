-- 087 — Sortie de terminal et diff Git dans une publication
--
-- La maquette de la barre d'outils du composeur demande quatre portes :
-- bloc de code, sortie de terminal, diff Git, média. Les deux premières
-- existaient (texte, code exécutable) ; les deux autres n'avaient aucun
-- endroit où être stockées, donc elles n'existaient pas — un bouton qui
-- n'écrit rien est un mensonge.
--
-- `output` : le texte brut rendu par la console après une exécution. Il
-- est **recopié** au moment de publier, comme le code : la sortie d'une
-- exécution antérieure ne peut pas être rejouée plus tard (le moteur,
-- les dépendances et les données ont changé). Elle porte donc la date de
-- son exécution dans le texte lui-même, pas une hypothèse.
--
-- `diff` : un patch au format unifié, collé ou produit depuis un dépôt.
-- Il est stocké en texte, jamais en HTML : un diff se relit, se copie et
-- se applique. Le rendu reste une vue.
--
-- Les deux colonnes ont un `default ''` : les publications existantes
-- n'en avaient pas, et `select("*")` des anciens clients ne doit pas
-- casser.

alter table public.posts
  add column if not exists output text not null default '';

alter table public.posts
  add column if not exists diff text not null default '';

-- Un texte trop long n'est pas une sortie de terminal, c'est un fichier.
-- On borne : 20 000 caractères de sortie, 40 000 de patch.
alter table public.posts drop constraint if exists posts_output_length;
alter table public.posts
  add constraint posts_output_length check (length(output) <= 20000);

alter table public.posts drop constraint if exists posts_diff_length;
alter table public.posts
  add constraint posts_diff_length check (length(diff) <= 40000);

comment on column public.posts.output is
  'Sortie de console recopiée à la publication ; vide si la publication n''a pas de terminal.';
comment on column public.posts.diff is
  'Patch au format unifié ; vide si la publication n''a pas de diff.';
