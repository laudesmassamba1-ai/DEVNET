import { api } from "@/lib/api/client";
import type { PostWithAuthor } from "@/lib/types";
import { POST_AUTHOR_COLUMNS } from "@/lib/post-projections";
import type {
  FeedPage,
  FeedPageRequest,
  FeedRepository,
  FeedVoteDirection,
} from "../../ports/feed-repository";
import {
  FeedRepositoryError,
  hasNoFollowedAuthors,
} from "../../ports/feed-repository";

export class RestFeedRepository implements FeedRepository {
  async addLike(
    postId: string,
    userId: string,
  ): Promise<"created" | "already-exists"> {
    const { error } = await api.from("post_likes").insert({
      post_id: postId,
      user_id: userId,
    });
    if (!error) return "created";
    if (error.code === "23505") return "already-exists";
    throw new FeedRepositoryError("add-like", error.code ?? "unknown");
  }

  async removeLike(postId: string, userId: string): Promise<void> {
    const { error } = await api
      .from("post_likes")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId);
    if (error) {
      throw new FeedRepositoryError("remove-like", error.code ?? "unknown");
    }
  }

  /**
   * Vote a deux sens (migration 111) : un seul geste par personne.
   * On lit le vote existant puis on bascule, on pose ou on retire —
   * la clé primaire interdit deux lignes pour le même vote.
   */
  async setVote(
    postId: string,
    userId: string,
    direction: FeedVoteDirection,
  ): Promise<"created" | "removed" | "flipped"> {
    const { data: actuel, error: lectureErreur } = await api
      .from("post_likes")
      .select("vote")
      .eq("post_id", postId)
      .eq("user_id", userId)
      .maybeSingle();
    if (lectureErreur) {
      throw new FeedRepositoryError("add-like", lectureErreur.code ?? "unknown");
    }
    // Une ligne sans sens est un « j'aime » d'avant la migration 111 : +1.
    const existant = actuel ? ((actuel as { vote?: number | null }).vote ?? 1) : null;

    if (existant === direction) {
      const { error } = await api
        .from("post_likes")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", userId);
      if (error) throw new FeedRepositoryError("remove-like", error.code ?? "unknown");
      return "removed";
    }
    if (existant !== null) {
      await this.turnVote(postId, userId, direction);
      return "flipped";
    }
    const { error } = await api.from("post_likes").insert({
      post_id: postId,
      user_id: userId,
      vote: direction,
    });
    if (!error) return "created";
    if (error.code === "23505") {
      // Vote posé entre-temps depuis un autre appareil : on impose le sens
      // demandé au lieu d'annoncer un changement qui n'a pas eu lieu.
      await this.turnVote(postId, userId, direction);
      return "flipped";
    }
    throw new FeedRepositoryError("add-like", error.code ?? "unknown");
  }

  /**
   * Retourne un vote existant, et vérifie qu'il a bien tourné.
   *
   * Une base sans la migration 114 ne modifie aucune ligne et n'en dit
   * rien : on relit donc ce qui a changé. Zéro ligne, on retire le vote et
   * on le repose, deux gestes que toutes les versions autorisent.
   */
  private async turnVote(postId: string, userId: string, direction: FeedVoteDirection): Promise<void> {
    const { data, error } = await api
      .from("post_likes")
      .update({ vote: direction })
      .eq("post_id", postId)
      .eq("user_id", userId)
      .select("vote");
    if (!error && (data as unknown[] | null)?.length) return;

    const removed = await api.from("post_likes").delete().eq("post_id", postId).eq("user_id", userId);
    if (removed.error) throw new FeedRepositoryError("add-like", removed.error.code ?? "unknown");
    const placed = await api
      .from("post_likes")
      .insert({ post_id: postId, user_id: userId, vote: direction });
    if (placed.error) throw new FeedRepositoryError("add-like", placed.error.code ?? "unknown");
  }

  async fetchPage(request: FeedPageRequest): Promise<FeedPage> {
    const followedIds = await this.getFollowedIds(request);
    if (hasNoFollowedAuthors(followedIds)) {
      return { rows: [], more: false, emptyScope: true };
    }

    let query = api
      .from("posts")
      .select(`*, author:${POST_AUTHOR_COLUMNS}`)
      .order("created_at", { ascending: false })
      .limit(request.pageSize + 1);

    if (request.before) query = query.lt("created_at", request.before);
    if (followedIds) query = query.in("author_id", followedIds);

    const { data, error } = await query;
    if (error) {
      throw new FeedRepositoryError("list-feed", error.code ?? "unknown");
    }

    const rows = (data as PostWithAuthor[] | null) ?? [];
    return {
      rows: rows.slice(0, request.pageSize),
      more: rows.length > request.pageSize,
      emptyScope: false,
    };
  }

  private async getFollowedIds(request: FeedPageRequest): Promise<string[] | null> {
    if (request.scope !== "followed") return null;

    const { data, error } = await api
      .from("follows")
      .select("followee_id")
      .eq("follower_id", request.readerId ?? "");

    if (error) {
      throw new FeedRepositoryError("list-followed-authors", error.code ?? "unknown");
    }

    return ((data as { followee_id: string }[] | null) ?? []).map((row) =>
      String(row.followee_id),
    );
  }
}
