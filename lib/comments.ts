import { api } from "@/lib/api/client";
import { call, plainError } from "@/lib/api/call";
import { fetchStanding, isCommunityStaff, type Flair } from "@/lib/communities";
import { fetchComments } from "@/lib/social";
import type { CommunityRole, CommentWithAuthor } from "@/lib/types";

/** Le fil d'une publication, avec ce qu'il faut pour voter, trier et modérer. */

export type CommentSort = "meilleurs" | "recents" | "anciens";
export const COMMENT_SORTS: { id: CommentSort; label: string }[] = [{ id: "meilleurs", label: "Meilleurs" }, { id: "recents", label: "Récents" }, { id: "anciens", label: "Anciens" }];

export interface Thread {
  comments: CommentWithAuthor[];
  /** Mon vote par commentaire. */
  votes: Record<string, 1 | -1>;
  author: string | null;
  community: string | null;
  locked: boolean;
  answer: string | null;
  /** Je modère cette communauté. */
  team: boolean;
  /** Rôle et étiquette de chacun dans la communauté. */
  standing: Map<string, { role: CommunityRole; flair: Flair | null }>;
}

export async function fetchThread(postId: string, me: string | null): Promise<Thread> {
  const [comments, { data }] = await Promise.all([fetchComments(postId), api.from("posts").select("id, author_id, community_id, locked, answer_id").eq("id", postId).maybeSingle()]);
  const post = data as { author_id: string | null; community_id: string | null; locked: boolean; answer_id: string | null } | null;
  const ids = comments.map((one) => one.id);
  const [votes, standing] = await Promise.all([
    me && ids.length > 0 ? api.from("comment_votes").select("comment_id, vote").eq("user_id", me).in("comment_id", ids) : { data: [] },
    post?.community_id ? fetchStanding(post.community_id, [me, ...comments.map((one) => one.author_id)]) : new Map() as Thread["standing"],
  ]);
  return {
    comments, standing, author: post?.author_id ?? null, community: post?.community_id ?? null, locked: Boolean(post?.locked), answer: post?.answer_id ?? null, team: isCommunityStaff(standing.get(me ?? "")?.role),
    votes: Object.fromEntries(((votes.data as { comment_id: string; vote: 1 | -1 }[] | null) ?? []).map((one) => [one.comment_id, one.vote])),
  };
}

/** Pose, change ou retire mon vote. Rend le sens gardé, ou `null` si l'écriture a échoué. */
export async function voteComment(id: string, me: string, was: 1 | -1 | 0, next: 1 | -1 | 0): Promise<string | null> {
  const row = api.from("comment_votes");
  const { error } = next === 0 ? await row.delete().eq("comment_id", id).eq("user_id", me)
    : was === 0 ? await row.insert({ comment_id: id, user_id: me, vote: next })
      : await row.update({ vote: next }).eq("comment_id", id).eq("user_id", me);
  return error?.message ?? null;
}
export async function editComment(id: string, text: string): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return "Écris quelque chose, ou supprime le commentaire";
  if (clean.length > 1000) return "1000 caractères maximum";
  const { error } = await api.from("comments").update({ text: clean }).eq("id", id);
  return error ? plainError(error.message, "La correction n'est pas passée, réessaie") : null;
}
export const keepAnswer = async (post: string, comment: string | null): Promise<string | null> => (await call<null>("keep_answer", { p_post: post, p_comment: comment })).error;

/** L'ordre d'affichage : l'épinglé et la réponse retenue d'abord, puis le tri choisi. */
export function rankComments(rows: CommentWithAuthor[], sort: CommentSort, answer: string | null): CommentWithAuthor[] {
  const first = (one: CommentWithAuthor) => (one.pinned ? 2 : 0) + (one.id === answer ? 1 : 0);
  const time = (one: CommentWithAuthor) => Date.parse(one.created_at) || 0;
  return [...rows].sort((a, b) => first(b) - first(a) || (sort === "meilleurs" ? (b.score ?? 0) - (a.score ?? 0) || time(a) - time(b) : sort === "recents" ? time(b) - time(a) : time(a) - time(b)));
}
