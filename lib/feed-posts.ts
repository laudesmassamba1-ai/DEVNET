import type { PostWithAuthor } from "@/lib/types";

/**
 * Fusionne une page relue avec la liste affichée, sans casser le défilement.
 *
 * `refresh()` est appelé après chaque like, réaction ou repost : remplacer
 * toute la liste par la première page repliait le fil sous les yeux du
 * lecteur. Ici, on conserve les lignes déjà affichées, on ajoute celles
 * qu'on ne connaissait pas encore, et on retrie comme le serveur — qu'un
 * post surgisse en tête ou disparaisse de la lecture ne déplace jamais ce
 * qu'on est en train de lire.
 */
export function mergePosts(
  prev: PostWithAuthor[] | null,
  incoming: PostWithAuthor[],
): PostWithAuthor[] {
  const byId = new Map((prev ?? []).map((p) => [p.id, p]));
  for (const p of incoming) if (!byId.has(p.id)) byId.set(p.id, p);
  // `feed_at` porte l'instant de lecture : la date du repost quand la
  // carte vient d'un repost, la date de publication sinon. Trier sur
  // `created_at` replacerait une reprise au fond du fil, à la date de
  // l'article — et le post qu'on vient de republier semblerait disparaître.
  const at = (post: PostWithAuthor): string => post.feed_at ?? post.created_at;
  return [...byId.values()].sort((a, b) => (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0));
}

/**
 * Les compteurs relus, posés sur les cartes déjà à l'écran.
 *
 * La fusion garde la carte affichée pour qu'elle ne change ni de place ni de
 * contenu sous les yeux ; ses compteurs, eux, doivent suivre les autres.
 */
export function withFreshCounters(
  prev: PostWithAuthor[] | null,
  incoming: PostWithAuthor[],
): PostWithAuthor[] | null {
  if (!prev) return prev;
  const fresh = new Map(incoming.map((post) => [post.id, post]));
  return prev.map((post) => {
    const read = fresh.get(post.id);
    if (!read) return post;
    return {
      ...post,
      likes: read.likes,
      comments: read.comments,
      reposts: read.reposts,
      reactions: read.reactions,
      quotes: read.quotes,
    };
  });
}
