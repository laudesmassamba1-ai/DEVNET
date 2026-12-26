/**
 * Cache mémoire des résumés Enflesh, côté serveur.
 *
 * TTL 5 minutes (le standard recommande 5 à 15 minutes), plafond LRU
 * de 200 entrées : un cache sans plafond est une fuite. Invalidé sur
 * webhook `io.enflesh.shift180.progress.completed` et sur déconnexion.
 * Le quota passerelle par défaut (600 requêtes/heure par client) n'est
 * jamais consommé par un récap affiché.
 */

import type { EnfleshShift180Summary } from "./client";

const MAX_ENTRIES = 200;
const DEFAULT_TTL_MS = 5 * 60 * 1000;

interface Entry {
  data: EnfleshShift180Summary;
  at: number;
}

const cache = new Map<string, Entry>();

export function getCachedSummary(userId: string, ttlMs = DEFAULT_TTL_MS): EnfleshShift180Summary | null {
  const entry = cache.get(userId);
  if (!entry) return null;
  if (Date.now() - entry.at > ttlMs) {
    cache.delete(userId);
    return null;
  }
  // Renvoie la clé en fin de Map : la plus récemment utilisée.
  cache.delete(userId);
  cache.set(userId, entry);
  return entry.data;
}

export function setCachedSummary(userId: string, data: EnfleshShift180Summary): void {
  cache.delete(userId);
  cache.set(userId, { data, at: Date.now() });
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export function invalidateCachedSummary(userId: string): void {
  cache.delete(userId);
}

export function clearCachedSummaries(): void {
  cache.clear();
}

export function cachedSummaryCount(): number {
  return cache.size;
}
