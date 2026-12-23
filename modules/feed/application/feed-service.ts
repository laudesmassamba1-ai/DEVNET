import type { PostWithAuthor } from "@/lib/types";
import type {
  FeedPage,
  FeedPageRequest,
  FeedRepository,
  FeedScope,
  FeedVoteDirection,
} from "../ports/feed-repository";
import { FeedRepositoryError } from "../ports/feed-repository";

export const DEFAULT_FEED_PAGE_SIZE = 12;

export interface FetchFeedPageOptions {
  scope?: FeedScope;
  me?: string | null;
  before?: string | null;
  pageSize?: number;
}

export function createFeedService(
  getRepository: () => FeedRepository,
  enrichAuthors: (rows: PostWithAuthor[]) => Promise<PostWithAuthor[]>,
) {
  return {
    async fetchPage(options: FetchFeedPageOptions = {}): Promise<FeedPage> {
      const request: FeedPageRequest = {
        scope: options.scope ?? "all",
        readerId: options.me ?? null,
        before: options.before ?? null,
        pageSize: options.pageSize ?? DEFAULT_FEED_PAGE_SIZE,
      };
      const page = await getRepository().fetchPage(request);
      return { ...page, rows: await enrichAuthors(page.rows) };
    },
    async toggleLike(
      postId: string,
      userId: string,
    ): Promise<{ liked: boolean; error: string | null }> {
      const repository = getRepository();
      let result: "created" | "already-exists";

      try {
        result = await repository.addLike(postId, userId);
      } catch (error) {
        if (!(error instanceof FeedRepositoryError)) throw error;
        return { liked: false, error: error.message };
      }

      if (result === "created") return { liked: true, error: null };

      try {
        await repository.removeLike(postId, userId);
        return { liked: false, error: null };
      } catch (error) {
        if (!(error instanceof FeedRepositoryError)) throw error;
        return { liked: true, error: error.message };
      }
    },
    /**
     * Le vote a deux sens de la maquette : ▲ +1, ▼ −1, mutuellement
     * exclusifs. `current` dit ce que l'écran croit (null si inconnu) :
     * recliquer sur son propre sens retire le vote.
     *
     * Tant que la migration 036 n'est pas appliquée, le dépôt n'expose
     * pas `setVote` et on retombe sur le like simple — le ▼ reste
     * disponible partout sans casser le déploiement.
     */
    async toggleVote(
      postId: string,
      userId: string,
      direction: FeedVoteDirection,
      current?: 1 | -1 | null,
    ): Promise<{ direction: 1 | -1 | null; error: string | null }> {
      const repository = getRepository();
      const wanted: FeedVoteDirection | null =
        current === direction ? null : direction;

      if (!repository.setVote) {
        // Déploiement sans la migration 036 : le like simple reste la
        // vérité ; un ▼ se traduit par un retrait de like.
        if (wanted === null) {
          try {
            await repository.removeLike(postId, userId);
            return { direction: null, error: null };
          } catch (error) {
            if (!(error instanceof FeedRepositoryError)) throw error;
            return { direction: current ?? null, error: error.message };
          }
        }
        try {
          const result = await repository.addLike(postId, userId);
          return { direction: result === "created" ? wanted : (current ?? wanted), error: null };
        } catch (error) {
          if (!(error instanceof FeedRepositoryError)) throw error;
          return { direction: current ?? null, error: error.message };
        }
      }

      if (wanted === null) {
        try {
          const outcome = await repository.setVote(postId, userId, direction);
          return { direction: outcome === "removed" ? null : (current ?? direction), error: null };
        } catch (error) {
          if (!(error instanceof FeedRepositoryError)) throw error;
          return { direction: current ?? null, error: error.message };
        }
      }
      try {
        const outcome = await repository.setVote(postId, userId, wanted);
        return { direction: outcome === "removed" ? null : wanted, error: null };
      } catch (error) {
        if (!(error instanceof FeedRepositoryError)) throw error;
        return { direction: current ?? null, error: error.message };
      }
    },
  };
}
