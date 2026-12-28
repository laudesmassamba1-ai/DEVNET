/**
 * Le membre au nom de qui KICHUB HQ agit, le temps d'une requête.
 *
 * Seule la porte du hub (`lib/hub/door.ts`) ouvre ce contexte, après avoir
 * vérifié le jeton et le rôle. `currentUserId()` le lit : les routes
 * d'administration gardent ainsi leurs contrôles, leurs limites et leur journal.
 */
import { AsyncLocalStorage } from "node:async_hooks";

const acting = new AsyncLocalStorage<{ userId: string }>();

export const actAs = <T>(userId: string, work: () => Promise<T>): Promise<T> => acting.run({ userId }, work);

export const hubActor = (): string | null => acting.getStore()?.userId ?? null;
