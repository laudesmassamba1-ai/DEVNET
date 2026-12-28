import { toggleFollowRequest } from "@/lib/profile-extras";
import { api } from "@/lib/api/client";
import type { CommentWithAuthor, PostWithAuthor, PublicProfile, UserLite } from "@/lib/types";
import { invalidateCache } from "@/lib/queryCache";
import {
  enqueueOfflineLike,
  isRetryableOfflineError,
} from "@/lib/offline-queue";
import { withAuthorXp } from "@/lib/author-xp";
import { withQuotedPosts } from "@/lib/quoted-posts";
import {
  attachmentColumns,
  canSendMessage,
  type MessageAttachment,
} from "@/lib/message-media";
import {
  AUTHOR_COLUMNS,
  POST_AUTHOR_COLUMNS,
  PROFILE_COLUMNS,
} from "@/lib/post-projections";
import {
  fetchFeedPage as fetchFeedPageFromContainer,
  toggleFeedLike,
  toggleFeedVote,
} from "@/platform/container";
import {
  DEFAULT_FEED_PAGE_SIZE,
  emptyHydration,
  type FeedHydration,
  type FeedPage,
  type FeedScope,
  type FetchFeedPageOptions,
} from "@/modules/feed";

export type { PublicProfile };
export { AUTHOR_COLUMNS, PROFILE_COLUMNS } from "@/lib/post-projections";
export type { FeedPage, FeedScope } from "@/modules/feed";

/**
 * Actions du graphe social.
 *
 * Toutes passent par des **lignes** — `post_likes`, `follows`,
 * `comments` — et jamais par un compteur. Ce n'est pas une préférence de
 * style : un compteur est une donnée que le client écrit, donc une
 * donnée que la RLS ne peut pas protéger, puisque la RLS raisonne en
 * lignes et non en colonnes. Tant que le like était un `int` sur le post,
 * n'importe quel utilisateur authentifié pouvait écrire `likes = 9999`
 * — et, avant que `posts_update` ne soit durcie, sur n'importe quel post.
 *
 * Chaque fonction est écrite pour donner le même résultat avec le vrai
 * client et avec le moteur de démonstration : le code de l'écran ne doit
 * pas pouvoir distinguer les deux.
 */

/**
 * Colonnes d'auteur reprises par jointure.
 *
 * Une seule liste pour tous les écrans : dès qu'on lit un auteur, on lit
 * cette liste. `filiere` et `niveau` y figurent parce que la carte de
 * post les affiche — les lire sur une colonne recopiée dans le post les
 * figerait au moment de la publication.
 */
/**
 * Colonnes d'un profil public, en plus de celles d'une carte de post.
 *
 * Le profil est la seule page où l'on parle de la personne **et** de ce
 * qu'elle fait. On ne veut pas de ces colonnes sur chaque carte du fil :
 * un post n'a pas à transporter la biographie de son auteur, et le fil
 * charge une trentaine de jointures.
 */
const COMMENT_AUTHOR_COLUMNS = AUTHOR_COLUMNS;

/**
 * L'auteur d'une **publication**, joint par sa contrainte nommée.
 *
 * PostgREST refuse une jointure ambiguë (`PGRST201`, HTTP 300) : entre
 * `posts` et `users` il n'y a pas un chemin mais cinq — `author_id`, puis
 * `post_likes`, `bookmarks`, `reactions` et `reposts`, qui font chacun un
 * many-à-many. Nommer la contrainte dit lequel on veut.
 *
 * Ce n'est pas une préférence de style : sans le nom, le fil ne rend
 * **rien** contre une vraie base — la requête entière échoue, pas
 * seulement la jointure. Le mode démonstration, lui, ignorait les clés
 * étrangères : l'écart ne se voyait donc qu'en mode réel, et il se
 * présentait comme un fil vide, c'est-à-dire comme une absence de
 * données.
 */
/* ── Modification et suppression ────────────────────────────────────── */

/**
 * Corrige le texte — et le snippet — d'un post.
 *
 * Le client n'écrit que les colonnes qu'il possède : `likes`,
 * `liked_by` et `comments` ont été retirées du droit de mise à jour
 * (migration 005, section 7), donc les nommer ici ferait échouer
 * l'écriture entière. Le compteur se recalculera de lui-même.
 *
 * `created_at` n'est pas touchée : un post modifié n'est pas un post
 * plus récent, et le remonter dans le fil ferait perdre l'ordre réel
 * des publications.
 */
export async function updatePost(
  postId: string,
  patch: { text: string; code?: string; lang?: string; has_code?: boolean },
): Promise<{ error: string | null }> {
  const { error } = await api
    .from("posts")
    .update({
      text: patch.text,
      ...(patch.has_code !== undefined
        ? { has_code: patch.has_code, code: patch.code ?? "", lang: patch.lang ?? "" }
        : {}),
    })
    .eq("id", postId);

  return { error: error?.message ?? null };
}

/**
 * Supprime un post. La RLS (`posts_delete`) n'autorise que son auteur,
 * donc un échec ici signifie « pas le vôtre », pas « le réseau est tombé ».
 *
 * Postgres cache les lignes que la RLS refuse au lieu de lever une
 * erreur : la requête peut donc réussir en supprimant zéro ligne. On
 * demande la représentation et on traite ce cas comme un refus — sinon
 * l'écran affiche « Post supprimé » sur une publication toujours en base.
 */
export async function deletePost(postId: string): Promise<{ error: string | null }> {
  const { data, error } = await api.from("posts").delete().eq("id", postId);
  if (error) return { error: error.message };
  if (Array.isArray(data) && data.length === 0) {
    return { error: "Suppression impossible : cette publication ne t'appartient pas ou n'existe plus." };
  }
  return { error: null };
}

/* ── Likes ───────────────────────────────────────────────────────── */

/**
 * Ajoute ou retire le like de `me` sur le post `postId`.
 *
 * On tente l'insertion et on traite le refus de clé primaire comme « déjà
 * liké », donc comme le signal de retirer. C'est ce qui rend l'action
 * atomique : on ne lit pas la liste des likers pour la recalculer, ce
 * qui ouvrirait une fenêtre entre la lecture et l'écriture.
 */
export async function toggleLike(
  postId: string,
  me: string,
  current?: boolean,
): Promise<{ liked: boolean; error: string | null }> {
  const wanted = typeof current === "boolean" ? !current : null;

  // Hors-ligne, on n'attend pas un aller-retour qui ne viendra pas : on
  // retient l'état voulu et on le rejoue. La file est absolue, donc deux
  // clics ne produisent pas deux likes.
  if (wanted !== null && typeof navigator !== "undefined" && !navigator.onLine) {
    const queued = await enqueueOfflineLike(postId, me, wanted);
    return queued
      ? { liked: wanted, error: null }
      : { liked: current ?? false, error: "Stockage hors-ligne indisponible" };
  }

  const result = await toggleFeedLike(postId, me);
  if (wanted !== null && result.error && isRetryableOfflineError(result.error)) {
    const queued = await enqueueOfflineLike(postId, me, wanted);
    if (queued) return { liked: wanted, error: null };
  }
  return result;
}

/* ── Votes a deux sens (maquette : ▲ +1, ▼ −1) ──────────────────────── */

/**
 * Bascule le vote de `me` sur le post `postId` vers `direction`.
 *
 * `current` dit ce que l'écran croit (null si inconnu) : recliquer sur
 * son propre sens retire le vote, changer de sens le retourne. La file
 * hors-ligne du like simple ne porte pas de sens : hors-ligne, le ▼
 * est refusé proprement plutot que d'envoyer un +1 par erreur.
 */
export async function toggleVote(
  postId: string,
  me: string,
  direction: 1 | -1,
  current?: 1 | -1 | null,
): Promise<{ direction: 1 | -1 | null; error: string | null }> {
  if (!me) return { direction: current ?? null, error: "Non connecté" };
  if (
    typeof navigator !== "undefined" &&
    !navigator.onLine &&
    direction === -1 &&
    current !== 1
  ) {
    return { direction: current ?? null, error: "Vote négatif indisponible hors-ligne" };
  }
  return toggleFeedVote(postId, me, direction, current);
}

/* ── Réactions ────────────────────────────────────────────────────── */

/**
 * Pose ou remplace la réaction de `me` sur le post `postId`.
 *
 * Le remplacement se fait par delete+insert, car la clé `(post_id, user_id)`
 * interdit deux lignes pour le même auteur. Sur le vrai client le RE5RT
 * renvoie une erreur de clé dupliquée ; le démo la simule via
 * `COMPOSITE_KEYS`.
 *
 * Si `emoji` est null/empty, la réaction existante est retirée sans en
 * poser une nouvelle.
 */
export async function setReaction(
  postId: string,
  me: string,
  emoji: string | null,
): Promise<{ reaction: string | null; error: string | null }> {
  if (!me) return { reaction: null, error: "Non connecté" };

  // On retire d'abord : cela couvre le remplacement (changer d'emoji)
  // et le retrait pur avec le même chemin. L'erreur du retrait n'est pas
  // remontée telle quelle quand une nouvelle réaction suit — une
  // réaction de remplacement qui échoue se voit tout de suite, alors
  // qu'un retrait qui échoue ne se verrait qu'en relisant le fil.
  const { error: delError } = await api
    .from("reactions")
    .delete()
    .eq("post_id", postId)
    .eq("user_id", me);

  if (!emoji) return { reaction: null, error: delError?.message ?? null };

  const { error: insError } = await api
    .from("reactions")
    .insert({ post_id: postId, user_id: me, emoji });

  if (!insError) return { reaction: emoji, error: null };

  const isDuplicate = /duplicate key|23505/i.test(insError.message);
  if (!isDuplicate) return { reaction: null, error: insError.message };

  // Un doublon ici ne devrait pas arriver après le delete, mais si ça
  // arrive (ex: race), on renvoie l'emoji demandé comme provisoire et
  // l'écran se resynchronise au prochain flux.
  return { reaction: emoji, error: null };
}

/**
 * L'emoji réagissant par `me`, ou null.
 *
 * Une seule ligne par `user_id` sur le post, donc `.maybeSingle()`.
 */
export async function fetchMyReaction(
  postId: string,
  me: string,
): Promise<string | null> {
  if (!me) return null;

  const { data } = await api
    .from("reactions")
    .select("emoji")
    .eq("post_id", postId)
    .eq("user_id", me)
    .maybeSingle();

  return (data as { emoji: string } | null)?.emoji ?? null;
}

/**
 * Les réactions du lecteur sur plusieurs posts, en une requête.
 *
 * Un fil affiche douze cartes : appeler `fetchMyReaction` sur chacune
 * ferait douze requêtes pour une information qui tient dans un `in`.
 * On renvoie donc un index `post_id → emoji`, ce qu'est l'état du fil.
 */
export async function fetchMyReactions(
  me: string,
  postIds: string[],
): Promise<Record<string, string>> {
  if (!me || postIds.length === 0) return {};

  const { data, error } = await api
    .from("reactions")
    .select("post_id, emoji")
    .eq("user_id", me)
    .in("post_id", postIds);

  if (error) return {};

  const out: Record<string, string> = {};
  for (const row of (data as { post_id: string; emoji: string }[]) ?? []) {
    out[String(row.post_id)] = row.emoji;
  }
  return out;
}

/**
 * Les réactions d'un post, groupées par emoji.
 *
 * Réservé au sélecteur : la ligne de réactions affichée au-dessus de la
 * barre d'actions a besoin du détail, pas seulement du total.
 */
export async function fetchReactionCounts(
  postId: string,
): Promise<Record<string, number>> {
  if (!postId) return {};

  const { data, error } = await api
    .from("reactions")
    .select("emoji")
    .eq("post_id", postId);

  if (error) return {};

  const out: Record<string, number> = {};
  for (const row of (data as { emoji: string }[]) ?? []) {
    out[row.emoji] = (out[row.emoji] ?? 0) + 1;
  }
  return out;
}

type ReactionRow = { post_id: string; user_id: string; emoji: string };
type ReactionQueue = Map<string, ((rows: ReactionRow[]) => void)[]>;
let reactionQueue: ReactionQueue | null = null;

/**
 * Les réactions d'une publication, qui les a posées comprises.
 *
 * Chaque carte du fil demande les siennes ; les demandes d'un même rendu
 * partent ensemble, en une seule requête `in`.
 */
export function fetchReactionsOf(postId: string): Promise<ReactionRow[]> {
  return new Promise((resolve) => {
    let queue = reactionQueue;
    if (!queue) {
      const batch: ReactionQueue = new Map();
      queue = batch;
      reactionQueue = batch;
      setTimeout(async () => {
        reactionQueue = null;
        const { data } = await api
          .from("reactions")
          .select("post_id, user_id, emoji")
          .in("post_id", [...batch.keys()]);
        const rows = (data as ReactionRow[] | null) ?? [];
        for (const [id, waiting] of batch) {
          const mine = rows.filter((row) => String(row.post_id) === id);
          for (const done of waiting) done(mine);
        }
      }, 20);
    }
    queue.set(postId, [...(queue.get(postId) ?? []), resolve]);
  });
}

/* ── Citations ────────────────────────────────────────────────────── */

/**
 * Publie une citation : un nouveau post, avec un commentaire, qui
 * référence l'original.
 *
 * La différence avec `toggleRepost` est la raison d'être du geste : un
 * repost réaffiche sans rien dire, une citation dit quelque chose **à
 * propos** d'une publication. Le texte est donc obligatoire — une
 * citation vide serait un repost qui coûte une ligne de plus.
 *
 * L'original n'est pas modifié, et son auteur n'est pas recopié : la
 * carte de citation lit l'auteur par jointure, comme partout ailleurs.
 * `quoted_post_id` est refusé à la mise à jour par la migration 083 :
 * une citation ne se détourne pas après coup.
 */
export async function quotePost(
  quotedPostId: string,
  me: string,
  text: string,
): Promise<{ id: string | null; error: string | null }> {
  if (!me) return { id: null, error: "Non connecté" };
  const clean = text.trim();
  if (!clean) return { id: null, error: "Écris un commentaire pour citer" };
  if (clean.length > 4000) return { id: null, error: "4000 caractères maximum" };
  if (!quotedPostId) return { id: null, error: "Publication à citer introuvable" };

  const { data, error } = await api
    .from("posts")
    .insert({
      author_id: me,
      text: clean,
      quoted_post_id: quotedPostId,
    })
    .select("id")
    .single();

  if (error) return { id: null, error: error.message };
  return { id: (data as { id: string } | null)?.id ?? null, error: null };
}

/* ── Reposts ──────────────────────────────────────────────────────── */

/** Longueur maximale d'une publication, mention comprise. */
const POST_MAX_LENGTH = 4000;

/** Colonnes de contenu recopiées dans la publication de reprise. */
const REPOST_SOURCE_COLUMNS =
  "id, text, author_id, reposted_post_id, community_id, has_code, code, lang, " +
  "gif_url, gif_alt, media_url, media_type, link_url, link_title, " +
  "link_description, link_image, link_site, quoted_post_id";

interface RepostSource {
  id: string;
  text: string;
  author_id: string;
  reposted_post_id?: string | null;
  community_id?: string | null;
  has_code?: boolean;
  code?: string;
  lang?: string;
  gif_url?: string;
  gif_alt?: string;
  media_url?: string;
  media_type?: string;
  link_url?: string;
  link_title?: string;
  link_description?: string;
  link_image?: string;
  link_site?: string;
  quoted_post_id?: string | null;
}

/**
 * Republie `postId` sous le nom de `me`.
 *
 * Republier crée une **publication** : elle reprend le contenu de
 * l'original — texte, code, GIF, média, article et citation — suivi d'une
 * mention de son auteur, et elle est visible de tous. Elle garde
 * `reposted_post_id` pour savoir qu'elle existe déjà et pour pouvoir la
 * retirer (migration 086).
 *
 * Une republication d'une republication remonte à l'original : on ne
 * chaîne pas les reprises, sinon la mention pointerait vers un intermédiaire.
 *
 * Une publication d'une communauté privée n'est pas republiable : la
 * copie publique exposerait un contenu que la communauté garde fermé.
 * Les communautés publiques et restreintes restent republiables, leur
 * contenu étant déjà lisible par tous.
 */
export async function toggleRepost(
  postId: string,
  me: string,
): Promise<{ reposted: boolean; error: string | null; repostId?: string | null }> {
  if (!me) return { reposted: false, error: "Non connecté" };

  // Lire l'original d'abord : une reprise remonte à sa racine, et c'est
  // sur la racine qu'on teste « déjà republié ».
  const { data: target, error: targetError } = await api
    .from("posts")
    .select(REPOST_SOURCE_COLUMNS)
    .eq("id", postId)
    .maybeSingle();

  if (targetError) return { reposted: false, error: targetError.message };
  if (!target) return { reposted: false, error: "Publication introuvable" };

  let source = target as RepostSource;
  if (source.reposted_post_id) {
    const { data: root, error: rootError } = await api
      .from("posts")
      .select(REPOST_SOURCE_COLUMNS)
      .eq("id", source.reposted_post_id)
      .maybeSingle();
    if (rootError) return { reposted: false, error: rootError.message };
    if (!root) return { reposted: false, error: "Publication introuvable" };
    source = root as RepostSource;
  }
  const rootId = source.id;

  if (source.community_id) {
    const { data: community, error: communityError } = await api
      .from("communities")
      .select("visibility")
      .eq("id", source.community_id)
      .maybeSingle();
    if (communityError) return { reposted: false, error: communityError.message };
    const visibility = (community as { visibility?: string } | null)?.visibility;
    if (visibility !== "public" && visibility !== "restricted") {
      return {
        reposted: false,
        error: "Publication d'une communauté privée : republication impossible",
      };
    }
  }

  // On **lit** avant d'écrire : un « toggle » doit savoir dans quel état il
  // est pour être réversible. Supprimer puis insérer reviendrait toujours à
  // « republié », et le retrait deviendrait impossible.
  const { data: existing, error: readError } = await api
    .from("posts")
    .select("id")
    .eq("author_id", me)
    .eq("reposted_post_id", rootId)
    .maybeSingle();

  if (readError) return { reposted: false, error: readError.message };

  if (existing) {
    const existingId = (existing as { id: string }).id;
    const { error } = await api.from("posts").delete().eq("id", existingId);

    return error
      ? { reposted: true, error: error.message, repostId: existingId }
      : { reposted: false, error: null, repostId: existingId };
  }

  // Les reprises antérieures à la migration 086 vivent encore dans
  // `reposts`. Le bouton les affiche comme « republié » ; le premier clic
  // doit donc les retirer, pas créer une seconde reprise sous forme de
  // publication.
  const { data: legacy, error: legacyError } = await api
    .from("reposts")
    .select("post_id")
    .eq("user_id", me)
    .eq("post_id", rootId)
    .maybeSingle();
  if (legacyError) return { reposted: false, error: legacyError.message };

  if (legacy) {
    const { error } = await api
      .from("reposts")
      .delete()
      .eq("user_id", me)
      .eq("post_id", rootId);
    return error
      ? { reposted: true, error: error.message, repostId: null }
      : { reposted: false, error: null, repostId: null };
  }

  // Lecture séparée du pseudo : la jointure implicite n'est pas fiable
  // sur tous les adaptateurs, et la mention ne doit jamais partir vide.
  const { data: author, error: authorError } = await api
    .from("users")
    .select("pseudo")
    .eq("id", source.author_id)
    .maybeSingle();
  if (authorError) return { reposted: false, error: authorError.message };
  const pseudo = (author as { pseudo?: string } | null)?.pseudo ?? "";
  const mention = pseudo ? `@${pseudo}` : "";
  const suffix = mention ? `\n\n${mention}` : "";
  const body = source.text.slice(0, Math.max(0, POST_MAX_LENGTH - suffix.length)).trimEnd();
  const text = `${body}${suffix}`;

  const { data: created, error } = await api
    .from("posts")
    .insert({
      author_id: me,
      text,
      reposted_post_id: rootId,
      has_code: source.has_code ?? false,
      code: source.code ?? "",
      lang: source.lang ?? "",
      gif_url: source.gif_url ?? "",
      gif_alt: source.gif_alt ?? "",
      media_url: source.media_url ?? "",
      media_type: source.media_type ?? "",
      link_url: source.link_url ?? "",
      link_title: source.link_title ?? "",
      link_description: source.link_description ?? "",
      link_image: source.link_image ?? "",
      link_site: source.link_site ?? "",
      quoted_post_id: source.quoted_post_id ?? null,
    })
    .select("id")
    .single();

  // Une republication déjà faite entre la lecture et l'écriture (index
  // unique de la migration 086) : l'état demandé est atteint.
  if (error && /duplicate key|23505/i.test(error.message)) {
    const { data: raced } = await api
      .from("posts")
      .select("id")
      .eq("author_id", me)
      .eq("reposted_post_id", rootId)
      .maybeSingle();
    return {
      reposted: true,
      error: null,
      repostId: (raced as { id?: string } | null)?.id ?? null,
    };
  }
  if (error) return { reposted: false, error: error.message };

  return {
    reposted: true,
    error: null,
    repostId: (created as { id?: string } | null)?.id ?? null,
  };
}

/**
 * Les identifiants des posts aimés par `me`.
 *
 * Une seule requête, quel que soit le nombre de posts : on ne veut pas
 * une requête par carte du fil. Le `in` est donc construit à partir des
 * identifiants présents, et une liste vide court-circuite — un `in ()`
 * est une erreur de syntaxe dans PostgREST, pas un résultat vide.
 */
export async function fetchLikedPostIds(me: string, postIds: string[]): Promise<string[]> {
  if (postIds.length === 0 || !me) return [];

  const { data, error } = await api
    .from("post_likes")
    .select("post_id,vote")
    .eq("user_id", me)
    .in("post_id", postIds);

  // Une base sans la migration 111 n'a pas la colonne `vote` : chaque ligne
  // y est un like.
  if (error) {
    const legacy = await api
      .from("post_likes")
      .select("post_id")
      .eq("user_id", me)
      .in("post_id", postIds);
    if (legacy.error) return [];
    return ((legacy.data as { post_id: string }[]) ?? []).map((r) => String(r.post_id));
  }
  // Une ligne à −1 est un vote négatif, pas un like.
  return ((data as { post_id: string; vote?: number }[]) ?? [])
    .filter((r) => r.vote !== -1)
    .map((r) => String(r.post_id));
}

/**
 * Le sens du vote de `me`, par publication (migration 111).
 *
 * La colonne `vote` peut manquer si la migration n'est pas encore
 * appliquée : la requête qui la nomme échoue alors, et on rend un objet
 * vide — l'écran retombe sur `likedPostIds` sans erreur visible.
 */
export async function fetchMyVoteDirections(
  me: string,
  postIds: string[],
): Promise<Record<string, 1 | -1>> {
  if (postIds.length === 0 || !me) return {};

  const { data, error } = await api
    .from("post_likes")
    .select("post_id,vote")
    .eq("user_id", me)
    .in("post_id", postIds);

  if (error) return {};
  const out: Record<string, 1 | -1> = {};
  for (const row of (data as { post_id: string; vote?: number }[]) ?? []) {
    if (row.vote === 1 || row.vote === -1) out[String(row.post_id)] = row.vote;
  }
  return out;
}

/**
 * Identifiants des posts que `me` a republiés.
 *
 * Deux sources depuis la migration 086 : les lignes historiques de
 * `reposts`, et les publications de reprise (`posts.reposted_post_id`).
 * Une publication de reprise passée en argument est ramenée à son
 * original : le bouton de la carte doit refléter le geste sur la racine,
 * pas seulement sur la copie affichée.
 */
export async function fetchRepostIds(me: string, postIds: string[]): Promise<string[]> {
  if (postIds.length === 0 || !me) return [];

  const ids = new Set<string>();

  const { data: legacy, error: legacyError } = await api
    .from("reposts")
    .select("post_id")
    .eq("user_id", me)
    .in("post_id", postIds);

  if (!legacyError) {
    for (const row of (legacy as { post_id: string }[]) ?? []) {
      ids.add(String(row.post_id));
    }
  }

  const { data: requested, error: requestedError } = await api
    .from("posts")
    .select("id, reposted_post_id")
    .in("id", postIds);

  if (requestedError) return [...ids];

  const roots = new Map<string, string>();
  for (const row of (requested as { id: string; reposted_post_id?: string | null }[]) ?? []) {
    roots.set(String(row.id), String(row.reposted_post_id ?? row.id));
  }

  const rootIds = [...new Set(roots.values())];
  if (rootIds.length === 0) return [...ids];

  const { data: mine, error: mineError } = await api
    .from("posts")
    .select("reposted_post_id")
    .eq("author_id", me)
    .in("reposted_post_id", rootIds);

  if (mineError) return [...ids];

  const repostedRoots = new Set(
    ((mine as { reposted_post_id?: string | null }[]) ?? [])
      .map((row) => String(row.reposted_post_id ?? ""))
      .filter(Boolean),
  );
  for (const [id, root] of roots) {
    if (repostedRoots.has(root)) ids.add(id);
  }

  return [...ids];
}

/**
 * État d'interaction du lecteur pour une page du fil.
 *
 * Quatre lectures dans une seule requête serveur : likes, reposts, réactions
 * et signets. Le navigateur ne filtre plus sur l'identifiant qu'il croit
 * être le sien — la route lit la session et la RLS décide.
 *
 * Un échec rend `null` : l'écran garde l'état qu'il avait au lieu de croire
 * que plus rien n'est aimé.
 */
export async function fetchFeedHydration(postIds: string[]): Promise<FeedHydration | null> {
  if (postIds.length === 0) return emptyHydration();

  const parameters = new URLSearchParams({ ids: postIds.join(",") });
  try {
    const response = await fetch(`/api/feed/hydration?${parameters.toString()}`, {
      cache: "no-store",
      credentials: "same-origin",
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return (await response.json()) as FeedHydration;
  } catch {
    return null;
  }
}

/* ── Suivi ───────────────────────────────────────────────────────── */

/** Vrai si `me` suit `target`. Un seul `.maybeSingle()` : la clé primaire le garantit. */
export async function isFollowing(me: string, target: string): Promise<boolean> {
  if (!me || !target || me === target) return false;

  const { data } = await api
    .from("follows")
    .select("follower_id")
    .eq("follower_id", me)
    .eq("followee_id", target)
    .maybeSingle();

  return Boolean(data);
}

/** Ajoute ou retire le suivi, comme `toggleLike`. */
export async function toggleFollow(
  me: string,
  target: string,
): Promise<{ following: boolean; error: string | null; asked?: boolean }> {
  // La base interdit de se suivre soi-même (`follows_no_self`). On évite
  // l'aller-retour inutile, et surtout on n'affiche jamais un bouton qui
  // ne pourrait pas fonctionner.
  if (!me || !target || me === target) {
    return { following: false, error: "Impossible de se suivre soi-même" };
  }

  const { error: insertError } = await api
    .from("follows")
    .insert({ follower_id: me, followee_id: target });

  if (!insertError) return { following: true, error: null };

  // La base refuse le lien direct vers un compte privé : soit on le suit
  // déjà et on arrête, soit on lui adresse une demande.
  const refused = /row-level security|42501/i.test(`${insertError.message} ${insertError.code ?? ""}`);
  if (refused && !(await isFollowing(me, target))) {
    const { asked, error } = await toggleFollowRequest(me, target);
    return { following: false, asked, error };
  }
  if (!refused && !/duplicate key|23505/i.test(insertError.message)) {
    return { following: false, error: insertError.message };
  }

  const { error: deleteError } = await api
    .from("follows")
    .delete()
    .eq("follower_id", me)
    .eq("followee_id", target);

  if (deleteError) return { following: true, error: deleteError.message };
  return { following: false, error: null };
}

/**
 * Quelques personnes à suivre, hors celles qu'on suit déjà.
 *
 * Le filtre est fait ici, pas en SQL : `follows` est petit à cette
 * échelle, et un `not.in` construit à partir d'une première requête
 * ferait deux allers-retours séquentiels. Une lecture groupée des
 * abonnements, puis une lecture des personnes les plus suivies, suffit
 * pour proposer quatre noms qui ne soient jamais des doublons.
 */
export async function fetchFollowSuggestions(
  me: string,
  limit = 4,
): Promise<UserLite[]> {
  if (!me) return [];

  const [{ data: follows }, { data: people }] = await Promise.all([
    api.from("follows").select("followee_id").eq("follower_id", me),
    api
      .from("users")
      .select(AUTHOR_COLUMNS)
      .order("followers", { ascending: false })
      .limit(30),
  ]);

  const followed = new Set(
    ((follows as { followee_id: string }[] | null) ?? []).map((f) => f.followee_id),
  );

  return ((people as UserLite[] | null) ?? [])
    .filter((person) => person.id !== me && !followed.has(person.id))
    .slice(0, limit);
}


/* ── Commentaires ────────────────────────────────────────────────── */

/**
 * Les commentaires d'un post, du plus ancien au plus récent.
 *
 * La liste est **plate** : `parent_id` est renvoyé, mais c'est l'écran qui
 * reconstitue le fil. On ne demande pas à la base de rendre un arbre —
 * PostgREST ne le sait pas, et un arbre calculé ici serait une seconde
 * vérité à maintenir en phase avec la clé étrangère. Le tri par
 * `created_at` est celui de la conversation ; l'imbrication est un
 * habillage qui s'y superpose.
 */
export async function fetchComments(postId: string): Promise<CommentWithAuthor[]> {
  const { data } = await api
    .from("comments")
    .select(`*, author:users(${COMMENT_AUTHOR_COLUMNS})`)
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  return withAuthorXp((data as CommentWithAuthor[]) ?? []);
}

/**
 * Poste un commentaire, éventuellement en réponse à un autre.
 *
 * `parentId` désigne **toujours un commentaire racine** : répondre à une
 * réponse s'affiche sous la réponse, mais s'attache au commentaire racine
 * du fil. C'est la règle de la migration 018 — au-delà d'un niveau, un fil
 * devient illisible sur un téléphone et la notification n'a plus de forme
 * lisible. C'est l'appelant qui remonte à la racine (voir
 * `CommentsPanel`) : la couche données ne fait que transporter la valeur.
 *
 * La longueur est bornée par la base (1 à 1000).
 */
export async function addComment(
  postId: string,
  author: string,
  text: string,
  parentId?: string | null,
  attachment?: MessageAttachment,
): Promise<{ error: string | null }> {
  const clean = text.trim();
  // Un sticker ou un GIF tient lieu de texte : la contrainte 054 accepte un
  // commentaire sans mots s'il porte un média. Le filtre d'URL vient de la
  // même fonction que la messagerie — deux règles divergeraient.
  if (!canSendMessage(clean, attachment)) {
    return { error: "Le commentaire est vide" };
  }
  if (clean.length > 1000) return { error: "1000 caractères maximum" };
  const media = attachmentColumns(attachment);

  const { error } = await api
    .from("comments")
    .insert({
      post_id: postId,
      author_id: author,
      text: clean,
      parent_id: parentId ?? null,
      gif_url: media.gif_url,
      gif_alt: media.gif_alt,
      sticker_id: media.sticker_id,
    });

  return { error: error?.message ?? null };
}

/** Supprime un commentaire — le sien, ou l'un de son post. */
export async function deleteComment(commentId: string): Promise<{ error: string | null }> {
  const { error } = await api.from("comments").delete().eq("id", commentId);
  return { error: error?.message ?? null };
}

/* ── Lecture du fil ──────────────────────────────────────────────── */

/**
 * Posts par page.
 *
 * Douze, pas quarante : c'est ce qui remplit un écran de téléphone sans
 * le faire déborder, et surtout ce qui garde le bouton « charger plus »
 * présent dans une démonstration au lieu d'être un code mort qu'on ne
 * voit jamais.
 */
export const PAGE_SIZE = DEFAULT_FEED_PAGE_SIZE;

/**
 * Une page du fil, du plus récent au plus ancien.
 *
 * Pagination par **curseur** sur `created_at`, et non par `offset` : avec
 * un décalage, publier un post pendant que le lecteur parcourt la liste
 * décale toutes les lignes d'un cran — il saute une publication ou en
 * voit une deux fois. Un curseur ne bouge jamais : « plus ancien que le
 * dernier post que j'ai vu » reste vrai quoi qu'il arrive entre-temps.
 *
 * Deux `created_at` identiques sont le seul cas limite : la page suivante
 * commence alors sur la même seconde. Ça n saute rien — au pire, la
 * lecture s'arrête sur deux publications partageant leur horodatage —
 * et cela reste plus rare qu'une publication pendant qu'on lit.
 */
export function fetchFeedPage(options: FetchFeedPageOptions = {}): Promise<FeedPage> {
  return fetchFeedPageFromContainer(options);
}

/**
 * Une publication par son identifiant.
 *
 * C'est ce que permet le lien permanent : une notification de like ou
 * de mention mène à **la publication**, pas au fil où elle se trouve
 * peut-être trois pages plus bas. Une notification qui mène à un
 * endroit sans l'objet oblige à chercher — elle n'est alors qu'un
 * pense-bête qui donne soif d'information.
 */
export async function fetchPostById(id: string): Promise<PostWithAuthor | null> {
  if (!id) return null;

  const { data } = await api
    .from("posts")
    .select(`*, author:${POST_AUTHOR_COLUMNS}, community:communities(id, slug, name, visibility), flair:community_flairs(id, name, tone)`)
    .eq("id", id)
    .maybeSingle();

  const row = (data as PostWithAuthor) ?? null;
  if (!row) return null;
  const [enriched] = await withAuthorXp([row]);
  const [hydrated] = await withQuotedPosts([enriched ?? row]);
  return hydrated ?? row;
}

/** Le profil public d'un pseudo, et une première page de ses posts. */
export async function fetchProfileByPseudo(
  pseudo: string,
): Promise<{ user: PublicProfile | null; posts: PostWithAuthor[]; more: boolean }> {
  const { data: user } = await api
    .from("users")
    .select(PROFILE_COLUMNS)
    .ilike("pseudo", pseudo)
    .maybeSingle();

  if (!user) return { user: null, posts: [], more: false };

  const { data: posts } = await api
    .from("posts")
    .select(`*, author:${POST_AUTHOR_COLUMNS}`)
    .eq("author_id", (user as PublicProfile).id)
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE + 1);

  const rows = await withQuotedPosts(
    await withAuthorXp((posts as PostWithAuthor[]) ?? []),
  );

  return {
    user: user as PublicProfile,
    posts: rows.slice(0, PAGE_SIZE),
    more: rows.length > PAGE_SIZE,
  };
}

/** L'en-tête d'un profil seul : une liste d'abonnés n'a pas besoin des publications. */
export async function fetchPublicProfile(pseudo: string): Promise<PublicProfile | null> {
  const { data } = await api.from("users").select(PROFILE_COLUMNS).ilike("pseudo", pseudo).maybeSingle();
  return (data as PublicProfile | null) ?? null;
}

/** Parmi ces comptes, ceux que je suis : une lecture pour toute la liste. */
export async function followedAmong(me: string, ids: string[]): Promise<Set<string>> {
  if (!me || ids.length === 0) return new Set();
  const { data } = await api.from("follows").select("followee_id").eq("follower_id", me).in("followee_id", ids);
  return new Set(((data as { followee_id: string }[] | null) ?? []).map((row) => row.followee_id));
}

/** Sens de lecture d'une liste de suivi. */
export type FollowListKind = "followers" | "following";

/**
 * Les personnes qu'un compte suit, ou celles qui le suivent.
 *
 * **Deux requêtes, volontairement.** PostgREST ne sait pas parcourir
 * `follows` vers `users` par une jointure de many-à-many qu'on puisse
 * nommer sans connaître le nom exact des contraintes de clé étrangère —
 * et ce nom change dès qu'on renomme une contrainte. On lit donc les liens
 * (une seule requête, déjà indexée sur les deux colonnes), puis les profils
 * par `.in("id", …)`.
 *
 * C'est plus lent qu'une jointure en théorie. En pratique, une liste
 * d'abonnés se compte par dizaines, pas par milliers : si un jour elle
 * dépasse la page, il faudra une pagination par curseur — mais ce jour-là,
 * les deux requêtes tiendront largement.
 *
 * L'ordre suit `follows.created_at` — le plus récent suivi en tête, donc
 * une liste qui change au même endroit que la page d'accueil. On ne trie
 * pas par nombre d'abonnés : ce serait un classement, et un classement
 * pousse à suivre les gros comptes. Ce que la page montre, c'est l'ordre
 * dans lequel les liens ont été noués.
 */
export async function fetchFollowList(
  targetId: string,
  kind: FollowListKind,
): Promise<PublicProfile[]> {
  if (!targetId) return [];

  // La colonne filtrée est celle qui vaut pour *ce* profil ; l'autre est
  // celle dont on veut les valeurs.
  const filter = kind === "followers" ? "followee_id" : "follower_id";
  const wanted = kind === "followers" ? "follower_id" : "followee_id";

  const { data: links } = await api
    .from("follows")
    .select(`created_at, ${wanted}`)
    .eq(filter, targetId)
    .order("created_at", { ascending: false });

  const rows = (links ?? []) as { created_at: string; follower_id: string; followee_id: string }[];
  const ids = rows.map((r) => r[wanted]).filter(Boolean);
  if (ids.length === 0) return [];

  const { data: profiles } = await api
    .from("users")
    .select(PROFILE_COLUMNS)
    .in("id", ids);

  const byId = new Map(
    ((profiles ?? []) as PublicProfile[]).map((u) => [u.id, u]),
  );

  // Le tri se fait ici, pas en base : `.in()` ne garantit aucun ordre, et
  // une liste de suivi rangée par ordre alphabétique perdrait le seul
  // indice qu'elle porte — la date du lien.
  return ids
    .map((id) => byId.get(id))
    .filter((u): u is PublicProfile => u !== undefined);
}

/* ── Versions en cache pour la navigation ────────────────────────── */

import { cachedQuery } from "@/lib/queryCache";

/** Version en cache de `fetchFeedPage` (TTL 30s). */
export async function fetchFeedPageCached(options: {
  scope?: FeedScope;
  me?: string | null;
  before?: string | null;
  pageSize?: number;
}): Promise<FeedPage> {
  return cachedQuery("feedPage", [options], () => fetchFeedPage(options));
}

/** Version en cache de `fetchFeedHydration` (TTL 30s). */
export function fetchFeedHydrationCached(
  postIds: string[],
): Promise<FeedHydration | null> {
  if (postIds.length === 0) return Promise.resolve(emptyHydration());
  return cachedQuery("feedHydration", [[...postIds].sort()], () => fetchFeedHydration(postIds));
}

/** Invalide le cache lié aux posts (likes, reactions, etc.). */
export function invalidatePostCache() {
  invalidateCache("feedHydration");
  invalidateCache("feedPage");
}