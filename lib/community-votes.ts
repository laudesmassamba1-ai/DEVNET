import { api } from "@/lib/api/client";

export type CommunityVoteValue = -1 | 0 | 1;

export interface CommunityVoteState {
  score: number;
  ownVote: CommunityVoteValue;
}

export type CommunityVoteMap = Record<string, CommunityVoteState>;

/**
 * Charge les votes des publications actuellement visibles.
 * Le score est la somme des votes enregistrés ; aucun compteur client
 * ou champ posts.score n'est utilisé comme source de vérité.
 */
export async function fetchCommunityVotes(
  communityId: string,
  postIds: string[],
  userId: string | null,
): Promise<CommunityVoteMap> {
  if (postIds.length === 0) return {};
  const { data, error } = await api
    .from("community_post_votes")
    .select("post_id, user_id, vote")
    .eq("community_id", communityId)
    .in("post_id", postIds);

  if (error) return {};
  const state: CommunityVoteMap = {};
  for (const row of (data as { post_id: string; user_id: string; vote: number }[] | null) ?? []) {
    const current = state[row.post_id] ?? { score: 0, ownVote: 0 as CommunityVoteValue };
    current.score += row.vote;
    if (userId && row.user_id === userId) current.ownVote = row.vote as CommunityVoteValue;
    state[row.post_id] = current;
  }
  return state;
}

/**
 * Pose, change ou retire le vote de l'utilisateur courant.
 * Une lecture préalable décide si le même bouton retire le vote ou si
 * l'autre bouton le remplace ; la clé primaire (post_id, user_id) garde
 * une seule voix par personne, même en cas de clics concurrents.
 */
export async function setCommunityVote(
  communityId: string,
  postId: string,
  userId: string,
  requested: Exclude<CommunityVoteValue, 0>,
): Promise<{ vote: CommunityVoteValue; error: string | null }> {
  const { data: existing, error: readError } = await api
    .from("community_post_votes")
    .select("vote")
    .eq("community_id", communityId)
    .eq("post_id", postId)
    .eq("user_id", userId)
    .maybeSingle();

  if (readError) return { vote: 0, error: readError.message };
  const current = Number((existing as { vote?: number } | null)?.vote ?? 0);
  const next: CommunityVoteValue = current === requested ? 0 : requested;

  if (next === 0) {
    const { error } = await api
      .from("community_post_votes")
      .delete()
      .eq("community_id", communityId)
      .eq("post_id", postId)
      .eq("user_id", userId);
    return { vote: error ? current as CommunityVoteValue : 0, error: error?.message ?? null };
  }

  if (current !== 0) {
    const { error } = await api
      .from("community_post_votes")
      .update({ vote: next })
      .eq("community_id", communityId)
      .eq("post_id", postId)
      .eq("user_id", userId);
    return { vote: error ? current as CommunityVoteValue : next, error: error?.message ?? null };
  }

  const { error } = await api.from("community_post_votes").insert({
    community_id: communityId,
    post_id: postId,
    user_id: userId,
    vote: next,
  });
  return { vote: error ? 0 : next, error: error?.message ?? null };
}
