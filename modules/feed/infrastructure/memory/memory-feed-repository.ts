import { POST_AUTHOR_COLUMNS } from "@/lib/post-projections";
import type { PostWithAuthor } from "@/lib/types";
import { demoFrom } from "@/lib/demo/query";
import type { FeedPage, FeedPageRequest, FeedRepository } from "../../ports/feed-repository";
import {
  FeedRepositoryError,
  hasNoFollowedAuthors,
} from "../../ports/feed-repository";

export class MemoryFeedRepository implements FeedRepository {
  async addLike(
    postId: string,
    userId: string,
  ): Promise<"created" | "already-exists"> {
    const { error } = await demoFrom("post_likes").insert({
      post_id: postId,
      user_id: userId,
    });
    if (!error) return "created";
    if (/duplicate key|23505/i.test(error.message)) return "already-exists";
    throw new FeedRepositoryError("add-like", "memory-write-failed", {
      cause: new Error(error.message),
    });
  }

  async removeLike(postId: string, userId: string): Promise<void> {
    const { error } = await demoFrom("post_likes")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId);
    if (error) {
      throw new FeedRepositoryError("remove-like", "memory-write-failed", {
        cause: new Error(error.message),
      });
    }
  }

  /** Vote a deux sens en demo : même grammaire que le dépôt REST. */
  async setVote(
    postId: string,
    userId: string,
    direction: 1 | -1,
  ): Promise<"created" | "removed" | "flipped"> {
    const { data: actuel } = await demoFrom("post_likes")
      .select("vote")
      .eq("post_id", postId)
      .eq("user_id", userId)
      .maybeSingle();
    // Une ligne sans sens est un « j'aime » d'avant les votes : +1.
    const existant = actuel ? ((actuel as { vote?: number | null }).vote ?? 1) : null;

    if (existant === direction) {
      const { error } = await demoFrom("post_likes")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", userId);
      if (error) {
        throw new FeedRepositoryError("remove-like", "memory-write-failed", {
          cause: new Error(error.message),
        });
      }
      return "removed";
    }
    if (existant !== null) {
      const { error } = await demoFrom("post_likes")
        .update({ vote: direction })
        .eq("post_id", postId)
        .eq("user_id", userId);
      if (error) {
        throw new FeedRepositoryError("add-like", "memory-write-failed", {
          cause: new Error(error.message),
        });
      }
      return "flipped";
    }
    const { error } = await demoFrom("post_likes").insert({
      post_id: postId,
      user_id: userId,
      vote: direction,
    });
    if (!error) return "created";
    if (/duplicate key|23505/i.test(error.message)) return "flipped";
    throw new FeedRepositoryError("add-like", "memory-write-failed", {
      cause: new Error(error.message),
    });
  }

  async fetchPage(request: FeedPageRequest): Promise<FeedPage> {
    const followedIds = await this.getFollowedIds(request);
    if (followedIds === null) return this.fetchAllPosts(request);
    if (hasNoFollowedAuthors(followedIds)) {
      return { rows: [], more: false, emptyScope: true };
    }
    return this.fetchAllPosts(request, followedIds);
  }

  private async getFollowedIds(request: FeedPageRequest): Promise<string[] | null> {
    if (request.scope !== "followed") return null;

    const { data, error } = await demoFrom("follows")
      .select("followee_id")
      .eq("follower_id", request.readerId ?? "");
    if (error) {
      throw new FeedRepositoryError("list-followed-authors", "memory-query-failed");
    }

    return ((data as { followee_id: string }[] | null) ?? []).map((row) =>
      String(row.followee_id),
    );
  }

  private async fetchAllPosts(
    request: FeedPageRequest,
    followedIds?: string[],
  ): Promise<FeedPage> {
    // Plafond de sécurité : le jeu de démonstration tient en quelques
    // dizaines de lignes, mais une liste non bornée est un défaut en soi
    // (règle 6 du contrat d'expérience).
    let query = demoFrom("posts")
      .select(`*, author:${POST_AUTHOR_COLUMNS}`)
      .order("created_at", { ascending: false })
      .limit(200);

    if (followedIds) query = query.in("author_id", followedIds);

    const { data, error } = await query;
    if (error) {
      throw new FeedRepositoryError("list-feed", "memory-query-failed");
    }

    const rows = (data as PostWithAuthor[] | null) ?? [];

    // Mes republications entrent dans « Abonnements », comme dans le fil
    // Postgres : ce sont des publications de mon compte. Mes autres
    // publications restent hors de ce fil.
    if (followedIds && request.readerId) {
      const { data: own } = await demoFrom("posts")
        .select(`*, author:${POST_AUTHOR_COLUMNS}`)
        .eq("author_id", request.readerId)
        .limit(200);
      for (const post of (own as PostWithAuthor[] | null) ?? []) {
        if (post.reposted_post_id && !rows.some((row) => row.id === post.id)) {
          rows.push(post);
        }
      }
    }

    // Les lignes visibles : les posts d'origine, moins ceux qu'on a
    // republiés soi-même, plus les reprises. Déclaré ici parce que la
    // branche ci-dessous est optionnelle.
    let visibleRows = rows;

    /*
     * Les reposts des comptes suivis. En Postgres, la branche est dans la
     * requête du fil ; ici, le moteur de démonstration ne fait pas de
     * `union`, donc on lit les deux tables et on fusionne. Le résultat
     * doit être le même : une publication reprise par quelqu'un qu'on
     * suit entre dans le fil, avec son attribution.
     */
    if (followedIds || request.readerId) {
      const { data: repostData } = await demoFrom("reposts")
        .select("post_id, user_id, created_at")
        .order("created_at", { ascending: false });

      const followed = new Set((followedIds ?? []).map(String));
      const reposts = ((repostData as
        | { post_id: string; user_id: string; created_at: string }[]
        | null) ?? []).filter(
        (row) => followed.has(String(row.user_id)) || String(row.user_id) === request.readerId,
      );

      /*
       * Un repost personnel replace la publication à l'instant du geste.
       * On retire donc la ligne d'origine — sinon elle apparaîtrait deux
       * fois — et on garde la reprise même si son post est déjà visible.
       */
      const ownRepostIds = new Set(
        reposts
          .filter((row) => String(row.user_id) === request.readerId)
          .map((row) => String(row.post_id)),
      );
      visibleRows = rows.filter((row) => !ownRepostIds.has(String(row.id)));
      const shown = new Set(visibleRows.map((row) => String(row.id)));
      const newestRepost = new Map<string, { user_id: string; created_at: string }>();
      for (const repost of reposts) {
        const postId = String(repost.post_id);
        if (shown.has(postId)) continue;
        const previous = newestRepost.get(postId);
        if (!previous || previous.created_at < repost.created_at) {
          newestRepost.set(postId, {
            user_id: String(repost.user_id),
            created_at: String(repost.created_at),
          });
        }
      }

      const missingIds = [...newestRepost.keys()];
      if (missingIds.length > 0) {
        const { data: extraPosts } = await demoFrom("posts")
          .select(`*, author:${POST_AUTHOR_COLUMNS}`)
          .in("id", missingIds);

        const reposterIds = [...new Set([...newestRepost.values()].map((r) => r.user_id))];
        const { data: reposters } = await demoFrom("users")
          .select("id, prenom, pseudo")
          .in("id", reposterIds);

        const people = new Map(
          ((reposters as { id: string; prenom: string; pseudo: string }[] | null) ?? []).map(
            (person) => [String(person.id), person],
          ),
        );

        for (const post of (extraPosts as PostWithAuthor[] | null) ?? []) {
          const repost = newestRepost.get(String(post.id));
          if (!repost) continue;
          const person = people.get(repost.user_id);
          visibleRows.push({
            ...post,
            feed_at: repost.created_at,
            reposted_by: person
              ? {
                  id: repost.user_id,
                  prenom: person.prenom,
                  pseudo: person.pseudo,
                  created_at: repost.created_at,
                }
              : null,
          });
        }
      }
    }

    // L'aperçu des publications citées, en une lecture pour toute la
    // page — et aucune requête si le fil n'en contient pas.
    const hydrated = await this.attachQuoted(visibleRows);

    // `feed_at` est l'instant de lecture : la date du repost quand la
    // carte vient d'un repost. Trier sur `created_at` replacerait une
    // reprise à la date de l'article — donc au fond du fil.
    const at = (post: PostWithAuthor): string => post.feed_at ?? post.created_at;
    hydrated.sort((a, b) => (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0));

    // Le curseur porte sur `feed_at` : une page suivante ne doit ni
    // répéter une reprise déjà lue, ni sauter une carte plus ancienne.
    const afterCursor = request.before
      ? hydrated.filter((row) => at(row) < request.before!)
      : hydrated;

    return {
      rows: afterCursor.slice(0, request.pageSize),
      more: afterCursor.length > request.pageSize,
      emptyScope: false,
    };
  }

  /**
   * Joint l'aperçu des publications citées.
   *
   * Le moteur de démonstration ne fait pas de jointure imbriquée : on lit
   * les originaux par identifiant, en une requête, puis on les repose sur
   * les cartes. Seules les citations présentes dans la page sont lues.
   */
  private async attachQuoted(rows: PostWithAuthor[]): Promise<PostWithAuthor[]> {
    const ids = [
      ...new Set(
        rows
          .map((row) => row.quoted_post_id)
          .filter((id): id is string => typeof id === "string" && id.length > 0),
      ),
    ];
    if (ids.length === 0) return rows;

    const { data, error } = await demoFrom("posts")
      .select(`*, author:${POST_AUTHOR_COLUMNS}`)
      .in("id", ids);
    if (error) return rows;

    const quotedById = new Map(
      ((data as PostWithAuthor[] | null) ?? []).map((post) => [String(post.id), post]),
    );

    return rows.map((row) =>
      row.quoted_post_id
        ? { ...row, quoted: quotedById.get(String(row.quoted_post_id)) ?? null }
        : row,
    );
  }
}