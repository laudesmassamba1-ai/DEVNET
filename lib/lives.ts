/**
 * Les salons en direct (migration 110) — API publique.
 *
 * Un live est une table (`lives`), son chat une autre (`live_messages`),
 * ses gestes éphémères comptés une troisième (`live_reactions`, une
 * ligne par personne et par genre), les présences une quatrième. Tout se
 * relit à intervalle court : aucun processus ne tourne en permanence. Le
 * son et l'image, eux, passent d'appareil à appareil (`lib/live-stream.ts`).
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
  LiveStage,
  LiveWithHost,
  UserLite,
} from "@/lib/types";

/** L'auteur résolu d'un message live (colonnes minimales). */
export type LiveAuthor = Pick<UserLite, "id" | "prenom" | "pseudo"> & {
  avatar_color?: string | null;
  avatar_url?: string | null;
};

export type LiveChatLine = LiveMessage & { author: LiveAuthor | null };

/** Sans signe de vie de l'hôte depuis ce délai, un direct est abandonné. */
export const HOST_LOST_MS = 120_000;
/** Une présence plus vieille que ce délai ne compte plus. */
export const VIEWER_FRESH_MS = 75_000;

/** Les lives en direct, du plus récent au plus ancien, hôte et
 *  communauté résolus — la carte du rail a besoin des deux libellés. */
export async function fetchLives(): Promise<LiveWithHost[] | null> {
  const { data, error } = await api
    .from("lives")
    .select(`*, host:users(${AUTHOR_COLUMNS}), community:communities(name)`)
    .eq("state", "en_direct")
    .gt("host_seen_at", new Date(Date.now() - HOST_LOST_MS).toISOString())
    .order("started_at", { ascending: false });
  if (error) return null;
  const lives = (data as LiveWithHost[] | null) ?? [];
  if (lives.length === 0) return lives;
  const present = await api
    .from("live_viewers")
    .select("live_id, user_id")
    .in("live_id", lives.map((live) => live.id))
    .gt("seen_at", new Date(Date.now() - VIEWER_FRESH_MS).toISOString());
  if (present.error) return lives;
  const rows = (present.data as { live_id: string; user_id: string }[] | null) ?? [];
  return lives.map((live) => ({
    ...live,
    listeners: rows.filter((row) => row.live_id === live.id && row.user_id !== live.host_id).length,
  }));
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

/** Les derniers messages d'un live, dans l'ordre d'arrivée. */
export async function fetchLiveMessages(
  liveId: string,
  limit = 60,
): Promise<LiveChatLine[] | null> {
  const { data, error } = await api
    .from("live_messages")
    .select(`*, author:users(id, prenom, pseudo, avatar_color, avatar_url)`)
    .eq("live_id", liveId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return null;
  return ((data as LiveChatLine[] | null) ?? []).reverse();
}

/**
 * Ajoute `n` réactions d'un genre.
 *
 * Une ligne par (live, personne, genre) : le client regroupe une rafale de
 * gestes et l'écrit une fois.
 */
export async function pushLiveReaction(
  liveId: string,
  userId: string,
  kind: LiveReactionKind,
  n = 1,
): Promise<{ error: string | null }> {
  const { data } = await api
    .from("live_reactions")
    .select("count")
    .eq("live_id", liveId)
    .eq("user_id", userId)
    .eq("kind", kind)
    .maybeSingle();
  const before = (data as { count?: number } | null)?.count;
  const count = Math.min((before ?? 0) + n, 9999);
  const { error } =
    before === undefined
      ? await api.from("live_reactions").insert({ live_id: liveId, user_id: userId, kind, count })
      : await api
          .from("live_reactions")
          .update({ count })
          .eq("live_id", liveId)
          .eq("user_id", userId)
          .eq("kind", kind);
  return { error: error?.message ?? null };
}

/** Envoie un message dans le chat d'un live. L'appareil choisit son identifiant : il l'a déjà affiché. */
export async function sendLiveMessage(
  liveId: string,
  authorId: string,
  body: string,
  id?: string,
): Promise<{ message: LiveMessage | null; error: string | null }> {
  const propre = body.trim().slice(0, 280);
  if (!propre) return { message: null, error: "Message vide" };
  const { data, error } = await api
    .from("live_messages")
    .insert({ ...(id ? { id } : {}), live_id: liveId, author_id: authorId, body: propre })
    .select("*")
    .single();
  if (error) return { message: null, error: error.message };
  return { message: (data as LiveMessage) ?? null, error: null };
}

/** Ouvre (ou referme) un live. L'hôte seul peut le faire — la RLS tranche. */
export async function startLive(
  hostId: string,
  title: string,
  stage: LiveStage = "voix",
  pin: { path: string; title: string } | null = null,
): Promise<{ live: { id: string } | null; error: string | null }> {
  const propre = title.trim().slice(0, 90);
  if (propre.length < 3) return { live: null, error: "Titre trop court" };
  // Un direct à la fois : celui qu'un onglet fermé a laissé ouvert se termine.
  await api
    .from("lives")
    .update({ state: "termine", ended_at: new Date().toISOString() })
    .eq("host_id", hostId)
    .eq("state", "en_direct");
  const { data, error } = await api
    .from("lives")
    .insert({ host_id: hostId, title: propre, state: "en_direct", stage, ...(pin ? { pin_href: pin.path, pin_title: pin.title.slice(0, 140) } : {}) })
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

/** Ce que l'hôte change en cours de route, et son signe de vie. */
export async function updateLive(
  liveId: string,
  change: { stage?: LiveStage; prompt?: string; pin_href?: string; pin_title?: string; peak?: number; slow_s?: number; spot_id?: string | null; air_id?: string },
): Promise<{ error: string | null }> {
  const { error } = await api
    .from("lives")
    .update({ ...change, host_seen_at: new Date().toISOString() })
    .eq("id", liveId);
  return { error: error?.message ?? null };
}

/** « Je regarde » : rafraîchi tant que la page est ouverte. */
export async function touchViewer(liveId: string, me: string): Promise<void> {
  const seen_at = new Date().toISOString();
  const { data } = await api
    .from("live_viewers")
    .update({ seen_at })
    .eq("live_id", liveId)
    .eq("user_id", me)
    .select("user_id");
  if (((data as unknown[] | null) ?? []).length === 0) {
    await api.from("live_viewers").insert({ live_id: liveId, user_id: me, seen_at });
  }
}

export async function leaveViewer(liveId: string, me: string): Promise<void> {
  await api.from("live_viewers").delete().eq("live_id", liveId).eq("user_id", me);
}

/** Combien de personnes regardent, l'hôte exclu. */
export async function countViewers(liveId: string, hostId: string): Promise<number | null> {
  const { data, error } = await api
    .from("live_viewers")
    .select("user_id")
    .eq("live_id", liveId)
    .gt("seen_at", new Date(Date.now() - VIEWER_FRESH_MS).toISOString());
  if (error) return null;
  return ((data as { user_id: string }[] | null) ?? []).filter((v) => v.user_id !== hostId).length;
}

export async function fetchLiveReactions(liveId: string): Promise<LiveReaction[] | null> {
  const { data, error } = await api.from("live_reactions").select("*").eq("live_id", liveId);
  if (error) return null;
  return (data as LiveReaction[] | null) ?? [];
}

/** Les totaux de réactions d'un live, par genre. */
export function totalsByKind(reactions: LiveReaction[]): Record<LiveReactionKind, number> {
  const out: Record<LiveReactionKind, number> = { flamme: 0, coeur: 0, eclair: 0 };
  for (const r of reactions) out[r.kind] += r.count;
  return out;
}