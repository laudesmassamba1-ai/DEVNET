/**
 * Les salons en direct (migration 110) — API publique.
 *
 * Un live est une table (`lives`), son chat une autre (`live_messages`),
 * ses gestes éphémères comptés une troisième (`live_reactions`, une
 * ligne par personne et par genre). Le temps réel passe par les mêmes
 * canaux que partout ailleurs : `postgres_changes` sur les tables,
 * `broadcast` pour les réactions qui montent à l'écran (un broadcast,
 * pas une ligne : une flamme qui jaillit n'a rien à être conservée).
 *
 * La démo rejoue les mêmes tables dans le moteur local : le code
 * applicatif est identique dans les deux modes.
 */
import { api } from "@/lib/api/client";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import type {
  LiveMessage,
  LiveReaction,
  LiveReactionKind,
  LiveWithHost,
  UserLite,
} from "@/lib/types";

/** L'auteur résolu d'un message live (colonnes minimales). */
export type LiveAuthor = Pick<UserLite, "id" | "prenom" | "pseudo"> & {
  avatar_color?: string | null;
};

/** Les lives en direct, du plus récent au plus ancien, hôte résolu. */
export async function fetchLives(): Promise<LiveWithHost[] | null> {
  const { data, error } = await api
    .from("lives")
    .select(`*, host:users(${AUTHOR_COLUMNS})`)
    .eq("state", "en_direct")
    .order("started_at", { ascending: false });
  if (error) return null;
  return (data as LiveWithHost[]) ?? [];
}

/** Un live par son identifiant, hôte résolu — `null` si absent. */
export async function fetchLive(liveId: string): Promise<LiveWithHost | null> {
  const { data, error } = await api
    .from("lives")
    .select(`*, host:users(${AUTHOR_COLUMNS})`)
    .eq("id", liveId)
    .maybeSingle();
  if (error) return null;
  return (data as LiveWithHost) ?? null;
}

/** Le chat d'un live, dans l'ordre d'arrivée (une page, comme partout). */
export async function fetchLiveMessages(
  liveId: string,
  limit = 60,
): Promise<(LiveMessage & { author: LiveAuthor | null })[] | null> {
  const { data, error } = await api
    .from("live_messages")
    .select(`*, author:users(id, prenom, pseudo, avatar_color)`)
    .eq("live_id", liveId)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) return null;
  return (data as never[]) ?? [];
}

/**
 * Pose ou recompte une réaction.
 *
 * Une ligne par (live, personne, genre) : recliquer incrémente le
 * compteur de ce genre, jamais une seconde ligne. Le total affiché se
 * lit sur les `count`.
 */
export async function pushLiveReaction(
  liveId: string,
  userId: string,
  kind: LiveReactionKind,
): Promise<{ error: string | null }> {
  const { data } = await api
    .from("live_reactions")
    .select("count")
    .eq("live_id", liveId)
    .eq("user_id", userId)
    .eq("kind", kind)
    .maybeSingle();
  const actuel = (data as { count?: number } | null)?.count ?? 0;
  const suivant = Math.min(actuel + 1, 9999);

  if (actuel === 0) {
    const { error } = await api.from("live_reactions").insert({
      live_id: liveId,
      user_id: userId,
      kind,
      count: suivant,
    });
    return { error: error?.message ?? null };
  }
  const { error } = await api
    .from("live_reactions")
    .update({ count: suivant })
    .eq("live_id", liveId)
    .eq("user_id", userId)
    .eq("kind", kind);
  return { error: error?.message ?? null };
}

/** Envoie un message dans le chat d'un live. */
export async function sendLiveMessage(
  liveId: string,
  authorId: string,
  body: string,
): Promise<{ message: LiveMessage | null; error: string | null }> {
  const propre = body.trim().slice(0, 280);
  if (!propre) return { message: null, error: "Message vide" };
  const { data, error } = await api
    .from("live_messages")
    .insert({ live_id: liveId, author_id: authorId, body: propre })
    .select("*")
    .single();
  if (error) return { message: null, error: error.message };
  return { message: (data as LiveMessage) ?? null, error: null };
}

/** Ouvre (ou referme) un live. L'hôte seul peut le faire — la RLS tranche. */
export async function startLive(
  hostId: string,
  title: string,
): Promise<{ live: { id: string } | null; error: string | null }> {
  const propre = title.trim().slice(0, 90);
  if (propre.length < 3) return { live: null, error: "Titre trop court" };
  const { data, error } = await api
    .from("lives")
    .insert({ host_id: hostId, title: propre, state: "en_direct" })
    .select("id")
    .single();
  if (error) return { live: null, error: error.message };
  return { live: (data as { id: string }) ?? null, error: null };
}

/** Referme un live : il sort du « en direct », son chat reste lisible. */
export async function endLive(liveId: string): Promise<{ error: string | null }> {
  const { error } = await api
    .from("lives")
    .update({ state: "termine", ended_at: new Date().toISOString() })
    .eq("id", liveId);
  return { error: error?.message ?? null };
}

/** Les totaux de réactions d'un live, par genre. */
export function totalsByKind(reactions: LiveReaction[]): Record<LiveReactionKind, number> {
  const out: Record<LiveReactionKind, number> = { flamme: 0, coeur: 0, eclair: 0 };
  for (const r of reactions) out[r.kind] += r.count;
  return out;
}