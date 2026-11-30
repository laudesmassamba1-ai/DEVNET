/**
 * Hydratation des publications citées.
 *
 * Une carte de publication peut porter une citation. Le fil lu par le
 * serveur joint l'aperçu dans sa requête ; les autres écrans (profil,
 * recherche, signets, communautés, détail) lisent leurs posts par le
 * client REST, et la carte imbriquée y manquerait.
 *
 * Une seule requête `in`, et **seulement** si la page contient une
 * citation. Une page sans citation ne paie donc rien : c'est la règle du
 * contrat d'expérience — une page, une lecture — appliquée au cas où
 * elle pourrait coûter cher.
 */
import { api } from "@/lib/api/client";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import type { PostWithAuthor, QuotedPost } from "@/lib/types";

export async function withQuotedPosts<T extends PostWithAuthor>(
  posts: T[],
): Promise<T[]> {
  if (posts.length === 0) return posts;

  const ids = [
    ...new Set(
      posts
        .map((post) => post.quoted_post_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];
  if (ids.length === 0) return posts;

  const { data, error } = await api
    .from("posts")
    .select(`*, author:users!posts_author_id_fkey(${AUTHOR_COLUMNS})`)
    .in("id", ids);

  // Un échec laisse la carte sans aperçu : mieux vaut une citation sans
  // contenu qu'un fil qui ne s'affiche pas.
  if (error) return posts;

  const quotedById = new Map(
    ((data as QuotedPost[] | null) ?? []).map((post) => [String(post.id), post]),
  );

  return posts.map((post) =>
    post.quoted_post_id
      ? { ...post, quoted: quotedById.get(String(post.quoted_post_id)) ?? null }
      : post,
  );
}
