/**
 * Les fonctions de la base, en démonstration.
 *
 * Hors connexion il n'y a ni autres membres ni votes à compter : la lecture des
 * sondages est vide, et le reste dit qu'il a besoin du serveur plutôt que de
 * faire semblant.
 */
export async function demoCall<T>(name: string, args: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const { knowsPrivateCall, privateCall } = await import("./private");
  if (knowsPrivateCall(name)) return privateCall<T>(name, args);
  const { knowsSalonCall, salonCall } = await import("./salons");
  if (knowsSalonCall(name)) return salonCall<T>(name, args);
  const { knowsCommunityCall, communityCall } = await import("./communautes");
  if (knowsCommunityCall(name)) return communityCall<T>(name, args);
  if (name === "poll_results") return { data: [] as T, error: null };
  return { data: null, error: "Il faut être connecté au serveur pour ça" };
}
