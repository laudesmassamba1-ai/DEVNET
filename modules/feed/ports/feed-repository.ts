import type { PostWithAuthor } from "@/lib/types";

export type FeedScope = "all" | "recent" | "popular" | "followed" | "for-you";

export function hasNoFollowedAuthors(followedIds: string[] | null): boolean {
  return followedIds !== null && followedIds.length === 0;
}

export interface FeedPageRequest {
  scope: FeedScope;
  readerId: string | null;
  before: string | null;
  pageSize: number;
}

export interface FeedPage {
  rows: PostWithAuthor[];
  more: boolean;
  emptyScope: boolean;
}

/** Le sens d'un vote : +1 (haut) ou −1 (bas), comme la maquette. */
export type FeedVoteDirection = 1 | -1;

export interface FeedRepository {
  fetchPage(request: FeedPageRequest): Promise<FeedPage>;
  addLike(postId: string, userId: string): Promise<"created" | "already-exists">;
  removeLike(postId: string, userId: string): Promise<void>;
  /**
   * Bascule le vote de `userId` sur `postId` vers `direction`.
   *
   * Un seul geste par personne (clé primaire) : poser le même sens
   * qu'un vote existant le retire ; changer de sens met à jour ; un
   * vote absent est inséré. La colonne `vote` arrive avec la
   * migration 111 ; tant qu'elle n'est pas appliquée, l'insertion
   * avec `vote` échoue et l'appelant retombe sur `addLike`.
   */
  setVote?(postId: string, userId: string, direction: FeedVoteDirection): Promise<"created" | "removed" | "flipped">;
}

export class FeedRepositoryError extends Error {
  constructor(
    readonly operation:
      | "list-feed"
      | "list-followed-authors"
      | "add-like"
      | "remove-like",
    readonly code: string,
    options?: ErrorOptions,
  ) {
    super(
      operation === "add-like" || operation === "remove-like"
        ? "Impossible de mettre à jour le J’aime. Réessaie dans un instant."
        : "Impossible de charger le fil. Réessaie dans un instant.",
      options,
    );
    this.name = "FeedRepositoryError";
  }
}
