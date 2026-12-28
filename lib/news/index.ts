/** Le veilleur de l'application, branché sur la bonne origine. */
import { isDemoMode } from "@/lib/backend";
import { apiUrl } from "@/lib/rest/client";
import { newsWatcher, type Signal, type Watcher } from "./watcher";

export const news = (): Watcher => newsWatcher(apiUrl);

/** Écoute la cloche, la sonnerie ou l'appel en cours. Sans serveur, rien à écouter. */
export function onNews(signal: Signal, listener: (value: string | null) => void): () => void {
  return isDemoMode() ? () => undefined : news().on(signal, listener);
}
