import { isDemoMode } from "@/lib/backend";
import { withAuthorXp } from "@/lib/author-xp";
import {
  createFeedService,
  type FetchFeedPageOptions,
  type FeedPage,
} from "@/modules/feed";
import { HttpFeedRepository } from "@/modules/feed/infrastructure/http/http-feed-repository";
import { MemoryFeedRepository } from "@/modules/feed/infrastructure/memory/memory-feed-repository";
import { RestFeedRepository } from "@/modules/feed/infrastructure/rest/rest-feed-repository";
import type { FeedRepository } from "@/modules/feed/ports/feed-repository";
import { createReportService } from "@/modules/moderation";
import { RestReportRepository } from "@/modules/moderation/infrastructure/rest/rest-report-repository";
import { createMessageExtrasService } from "@/modules/messages";
import { RestMessageExtrasRepository } from "@/modules/messages/infrastructure/rest/rest-message-extras-repository";

/**
 * Deux services, un par sens de lecture.
 *
 * Lire le fil passe par `/api/feed` : le navigateur n'ouvre plus de
 * connexion applicative vers Supabase pour la lecture, et la RLS s'applique
 * dans le processus serveur avec l'identité de la session. Aimer une
 * publication reste sur l'adaptateur d'écriture : la route d'écriture
 * n'existe pas encore, et un adaptateur de lecture ne doit pas prétendre
 * enregistrer quoi que ce soit.
 */
const feedReader = createFeedService(getReadFeedRepository, withAuthorXp);
const feedWriter = createFeedService(getFeedRepository, withAuthorXp);

/**
 * Les signalements n'ont qu'un adaptateur : le client maison bascule lui-même
 * sur le backend de démonstration quand le vrai est absent. Le conteneur n'a
 * donc rien à choisir — mais la composition reste ici, au même endroit que
 * celle du fil, pour qu'un futur adaptateur PostgreSQL n'ait qu'un fichier à
 * toucher.
 */
export const reportService = createReportService(
  () => new RestReportRepository(),
);

/**
 * Le domaine messages suit la même règle : un seul adaptateur, composé ici.
 * Les réactions, les épingles et la suppression passent par lui, que le
 * backend soit réel ou démontré.
 */
export const messageExtrasService = createMessageExtrasService(
  () => new RestMessageExtrasRepository(),
);

export function fetchFeedPage(options: FetchFeedPageOptions = {}): Promise<FeedPage> {
  return feedReader.fetchPage(options);
}

export function toggleFeedLike(
  postId: string,
  userId: string,
): Promise<{ liked: boolean; error: string | null }> {
  return feedWriter.toggleLike(postId, userId);
}

/** Le vote a deux sens de la maquette : ▲ +1, ▼ −1. */
export function toggleFeedVote(
  postId: string,
  userId: string,
  direction: 1 | -1,
  current?: 1 | -1 | null,
): Promise<{ direction: 1 | -1 | null; error: string | null }> {
  return feedWriter.toggleVote(postId, userId, direction, current);
}

/** Lecture : `/api/feed` en production, backend de démonstration sans base. */
export function getReadFeedRepository(): FeedRepository {
  if (shouldUseMemoryFeed()) return new MemoryFeedRepository();
  return new HttpFeedRepository();
}

/** Écriture : l'adaptateur d'écriture existant, en attendant sa route. */
export function getFeedRepository(): FeedRepository {
  if (shouldUseMemoryFeed()) return new MemoryFeedRepository();
  return new RestFeedRepository();
}

function shouldUseMemoryFeed(): boolean {
  return isDemoMode();
}
