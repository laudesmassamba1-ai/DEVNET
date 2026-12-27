import { api } from "@/lib/api/client";
import { withQuotedPosts } from "@/lib/quoted-posts";
import type { Bookmark, PostWithAuthor } from "@/lib/types";
import {
  enqueueOfflineBookmark,
  isRetryableOfflineError,
} from "@/lib/offline-queue";

/**
 * Les signets.
 *
 * Un signet est une ligne dans `bookmarks`, rien de plus — exactement
 * comme le like. Deux propriétés en découlent, et toutes deux sont
 * voulues :
 *
 * - **la lecture est privée**. Un like est public parce que son
 *   compteur s'affiche sur la carte ; un signet n'a aucun compteur à
 *   afficher, et publier la liste de lecture de quelqu'un reviendrait à
 *   exposer son historique. La RLS et la politique de démonstration
 *   restreignent donc la lecture à la ligne du lecteur.
 *
 * - **pas de compteur sur `posts`**. Contrairement aux likes et aux
 *   réactions, on n'ajoute pas `bookmarks` comme colonne du post : le
 *   nombre de signets d'une publication n'intéresse que son auteur,
 *   qui peut le compter, et personne d'autre ne l'affiche. Une colonne
 *   de plus à maintenir par déclencheur pour une information que
 *   l'interface ne montre pas, ce serait du travail sans contrepartie.
 */

const POST_AUTHOR = "id, prenom, pseudo, avatar_color, account_type, verified, filiere, niveau";

/**
 * Enregistre ou retire le signet d'une publication.
 *
 * Comme le like, l'état se **déduit** de l'échec d'insertion : on
 * tente d'insérer, et le refus de clé primaire est le signal de
 * retirer. C'est atomique sans fenêtre entre lecture et écriture.
 */
export async function toggleBookmark(
  postId: string,
  me: string,
  current?: boolean,
): Promise<{ bookmarked: boolean; error: string | null }> {
  if (!me) return { bookmarked: false, error: "Non connecté" };
  const wanted = typeof current === "boolean" ? !current : null;

  if (wanted !== null && typeof navigator !== "undefined" && !navigator.onLine) {
    const queued = await enqueueOfflineBookmark(postId, me, wanted);
    return queued
      ? { bookmarked: wanted, error: null }
      : { bookmarked: current ?? false, error: "Stockage hors-ligne indisponible" };
  }

  const { error: insertError } = await api
    .from("bookmarks")
    .insert({ post_id: postId, user_id: me });

  if (!insertError) return { bookmarked: true, error: null };

  const isDuplicate = /duplicate key|23505/i.test(insertError.message);
  if (!isDuplicate) {
    if (wanted !== null && isRetryableOfflineError(insertError)) {
      const queued = await enqueueOfflineBookmark(postId, me, wanted);
      if (queued) return { bookmarked: wanted, error: null };
    }
    return { bookmarked: false, error: insertError.message };
  }

  const { error: deleteError } = await api
    .from("bookmarks")
    .delete()
    .eq("post_id", postId)
    .eq("user_id", me);

  if (deleteError) {
    if (wanted !== null && isRetryableOfflineError(deleteError)) {
      const queued = await enqueueOfflineBookmark(postId, me, wanted);
      if (queued) return { bookmarked: wanted, error: null };
    }
    return { bookmarked: true, error: deleteError.message };
  }
  return { bookmarked: false, error: null };
}

/** Les publications signetées par `me`, dans une requête. */
export async function fetchBookmarkedPostIds(
  me: string,
  postIds: string[],
): Promise<string[]> {
  if (!me || postIds.length === 0) return [];

  const { data, error } = await api
    .from("bookmarks")
    .select("post_id")
    .eq("user_id", me)
    .in("post_id", postIds);

  if (error) return [];
  return ((data as { post_id: string }[]) ?? []).map((r) => String(r.post_id));
}

/**
 * La liste de lecture, du plus récent signet au plus ancien.
 *
 * La jointure passe par `bookmarks` puis par `posts`, en deux requêtes,
 * et non par une jointure PostgREST à travers la table de jonction.
 * Même raison que pour les listes de suivi : nommer la jointure exige
 * de connaître le nom exact de la contrainte de clé étrangère, et ce
 * nom casse dès qu'on renomme une contrainte.
 */
export async function fetchBookmarks(
  me: string,
): Promise<{ rows: PostWithAuthor[]; error: string | null }> {
  if (!me) return { rows: [], error: null };

  const { data: links, error } = await api
    .from("bookmarks")
    .select("post_id, created_at")
    .eq("user_id", me)
    .order("created_at", { ascending: false });

  // Un échec de lecture n'est pas une liste vide. Les confondre affichait
  // « Aucun signet » à quelqu'un qui en avait : l'écran lui disait que sa
  // collection n'existait pas, alors que la requête avait échoué.
  if (error) return { rows: [], error: error.message };

  const rows = (links as Bookmark[] | null) ?? [];
  if (rows.length === 0) return { rows: [], error: null };

  const { data: posts, error: postsError } = await api
    .from("posts")
    .select(`*, author:users!posts_author_id_fkey(${POST_AUTHOR})`)
    .in(
      "id",
      rows.map((r) => r.post_id),
    );

  // L'ordre vient des signets, pas des publications : une liste de
  // lecture se lit dans l'ordre où on a choisi de garder les choses, et
  // non dans celui où elles ont été publiées. Un post vieux qu'on
  // vient de retrouver doit remonter.
  const lire = await withQuotedPosts((posts as PostWithAuthor[] | null) ?? []);
  const parDate = new Map(lire.map((p) => [p.id, p]));

  return {
    rows: rows
      .map((r) => parDate.get(r.post_id))
      .filter((p): p is PostWithAuthor => p !== undefined),
    error: postsError?.message ?? null,
  };
}

/** Le nombre de signets d'une publication — pour son auteur uniquement. */
export async function fetchBookmarkCount(postId: string): Promise<number> {
  if (!postId) return 0;

  const { count } = await api
    .from("bookmarks")
    .select("post_id", { count: "exact", head: true })
    .eq("post_id", postId);

  return count ?? 0;
}

/* ── Dossiers (migration 124) ── */
export type BookmarkFolder = { id: string; name: string };
/** Les dossiers, et celui de chaque publication gardée. */
export async function fetchFolders(me: string): Promise<{ folders: BookmarkFolder[]; of: Record<string, string> }> {
  const [folders, links] = await Promise.all([
    api.from("bookmark_folders").select("id, name").eq("user_id", me).order("name", { ascending: true }),
    api.from("bookmarks").select("post_id, folder_id").eq("user_id", me),
  ]);
  const of: Record<string, string> = {};
  for (const link of (links.data as { post_id: string; folder_id: string | null }[] | null) ?? []) if (link.folder_id) of[link.post_id] = link.folder_id;
  return { folders: (folders.data as BookmarkFolder[] | null) ?? [], of };
}
export async function addFolder(me: string, name: string): Promise<string | null> {
  const { error } = await api.from("bookmark_folders").insert({ user_id: me, name: name.trim() });
  return error ? (/duplicate|23505/i.test(error.message) ? "Tu as déjà un dossier à ce nom" : "Dossier non créé, réessaie") : null;
}
export async function dropFolder(id: string): Promise<string | null> {
  const { error } = await api.from("bookmark_folders").delete().eq("id", id);
  return error?.message ?? null;
}
export async function fileBookmark(me: string, post: string, folder: string | null): Promise<string | null> {
  const { error } = await api.from("bookmarks").update({ folder_id: folder }).eq("post_id", post).eq("user_id", me);
  return error?.message ?? null;
}
