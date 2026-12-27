/**
 * Les fonctions de la base, en démonstration.
 *
 * Hors connexion il n'y a ni autres membres ni votes à compter : la lecture des
 * sondages est vide, et le reste dit qu'il a besoin du serveur plutôt que de
 * faire semblant.
 */
export async function demoCall<T>(name: string, _args: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  if (name === "poll_results") return { data: [] as T, error: null };
  return { data: null, error: "Il faut être connecté au serveur pour ça" };
}
