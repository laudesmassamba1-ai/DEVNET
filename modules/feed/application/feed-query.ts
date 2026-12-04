/**
 * Paramètres d'une page de fil, validés avant d'atteindre la base.
 *
 * Les bornes vivent ici, pas dans l'écran : un `pageSize=9999` venu d'un
 * client ne doit pas devenir une requête qui ramène la table entière.
 */
export const DEFAULT_FEED_PAGE_SIZE = 12;
export const MAX_FEED_PAGE_SIZE = 30;

export interface FeedQuery {
  scope: "all" | "recent" | "popular" | "followed" | "for-you";
  pageSize: number;
  before: string | null;
}

export function readFeedQuery(params: URLSearchParams): FeedQuery {
  const requestedScope = params.get("scope");
  const scope: FeedQuery["scope"] =
    requestedScope === "followed"
      ? "followed"
      : requestedScope === "for-you"
        ? "for-you"
        : requestedScope === "popular"
          ? "popular"
          : requestedScope === "recent"
            ? "recent"
            : "all";

  const requested = Number(params.get("pageSize") ?? DEFAULT_FEED_PAGE_SIZE);
  const pageSize =
    Number.isFinite(requested) && requested >= 1
      ? Math.min(Math.floor(requested), MAX_FEED_PAGE_SIZE)
      : DEFAULT_FEED_PAGE_SIZE;

  const before = params.get("before");
  return { scope, pageSize, before: before && before.trim() ? before : null };
}
