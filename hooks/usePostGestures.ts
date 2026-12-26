"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import {
  fetchMyReactions,
  fetchMyVoteDirections,
  fetchLikedPostIds,
  fetchRepostIds,
  setReaction,
  toggleRepost,
} from "@/lib/social";
import { keepVotes } from "@/lib/score-guard";
import { useVoteQueue, type Vote } from "@/hooks/useVoteQueue";
import { fetchBookmarkedPostIds, toggleBookmark } from "@/lib/signets";
import type { PostWithAuthor } from "@/lib/types";

/**
 * Les gestes d'une publication — voter, réagir, republier, garder — pour
 * tous les écrans qui rendent une `PostCard` hors du fil.
 *
 * Chaque page avait sa version : ici un like simple qui ignorait les votes
 * négatifs, là un score relu à moitié, ailleurs un bouton sans gestionnaire
 * qui ne faisait rien. Une carte se comporte maintenant pareil partout.
 *
 * Le score est `likes` : la somme des votes (+1 / −1), donc négatif quand
 * les ▼ l'emportent. On ne le borne jamais à zéro.
 */

export function usePostGestures({
  me,
  posts,
  onScore,
  onReposted,
  onBookmarked,
}: {
  me: string | null | undefined;
  posts: PostWithAuthor[] | null;
  /** Déplace le score affiché d'une publication. */
  onScore: (postId: string, delta: number) => void;
  /** Une reprise vient d'être posée ou retirée : l'écran peut se relire. */
  onReposted?: (postId: string, reposted: boolean, repostId?: string | null) => void;
  onBookmarked?: (postId: string, bookmarked: boolean) => void;
}) {
  const toast = useToast();
  const [votes, setVotes] = useState<Record<string, Vote>>({});
  const [reactions, setReactions] = useState<Record<string, string>>({});
  const [reposted, setReposted] = useState<Set<string>>(() => new Set());
  const [bookmarked, setBookmarked] = useState<Set<string>>(() => new Set());

  /* Miroirs lus par les gestes : l'identité des rappels doit rester stable,
     sinon chaque vote repeint toutes les cartes. */
  const state = useRef({ votes, reactions, reposted, bookmarked, onScore, onReposted, onBookmarked });
  useEffect(() => {
    state.current = { votes, reactions, reposted, bookmarked, onScore, onReposted, onBookmarked };
  });

  const key = (posts ?? []).map((post) => post.id).join(",");
  useEffect(() => {
    if (!me || !key) return;
    let alive = true;
    const ids = key.split(",");
    const since = Date.now();
    void Promise.all([
      fetchLikedPostIds(me, ids),
      fetchMyVoteDirections(me, ids),
      fetchMyReactions(me, ids),
      fetchRepostIds(me, ids),
      fetchBookmarkedPostIds(me, ids),
    ]).then(([liked, directions, mine, reposts, kept]) => {
      if (!alive) return;
      const next: Record<string, Vote> = {};
      for (const id of liked) next[id] = 1;
      setVotes((prev) => keepVotes({ ...next, ...directions }, prev, since));
      setReactions(mine);
      setReposted(new Set(reposts));
      setBookmarked(new Set(kept));
    });
    return () => {
      alive = false;
    };
  }, [me, key]);

  const vote = useVoteQueue(me, {
    place: (id, value) =>
      setVotes((prev) => {
        const next = { ...prev };
        if (value === null) delete next[id];
        else next[id] = value;
        return next;
      }),
    move: onScore,
    onError: (message) => toast(message.includes("hors-ligne") ? message : "Vote impossible", "err"),
  });
  const onToggleVote = useCallback(
    (id: string, direction: Vote) => void vote(id, direction, state.current.votes[id] ?? null),
    [vote],
  );

  const onReact = useCallback(
    async (id: string, emoji: string | null) => {
      if (!me) return;
      const before = state.current.reactions[id] ?? null;
      const place = (value: string | null) =>
        setReactions((prev) => {
          const next = { ...prev };
          if (value) next[id] = value;
          else delete next[id];
          return next;
        });
      place(emoji);
      const { error } = await setReaction(id, me, emoji);
      if (error) {
        place(before);
        toast("Réaction impossible", "err");
      }
    },
    [me, toast],
  );

  const onRepost = useCallback(
    async (id: string) => {
      if (!me) return;
      const was = state.current.reposted.has(id);
      const place = (value: boolean, ids: string[]) =>
        setReposted((prev) => {
          const next = new Set(prev);
          for (const entry of ids) {
            if (value) next.add(entry);
            else next.delete(entry);
          }
          return next;
        });
      place(!was, [id]);
      const { reposted: now, error, repostId } = await toggleRepost(id, me);
      if (error) {
        place(was, [id]);
        toast("Republication impossible", "err");
        return;
      }
      place(now, repostId ? [id, repostId] : [id]);
      toast(now ? "Republié dans ton fil" : "Retiré de ton fil");
      state.current.onReposted?.(id, now, repostId);
    },
    [me, toast],
  );

  const onBookmark = useCallback(
    async (id: string) => {
      if (!me) return;
      const was = state.current.bookmarked.has(id);
      const place = (value: boolean) =>
        setBookmarked((prev) => {
          const next = new Set(prev);
          if (value) next.add(id);
          else next.delete(id);
          return next;
        });
      place(!was);
      state.current.onBookmarked?.(id, !was);
      const { bookmarked: now, error } = await toggleBookmark(id, me, was);
      if (error) {
        place(was);
        state.current.onBookmarked?.(id, was);
        toast("Enregistrement impossible", "err");
        return;
      }
      place(now);
    },
    [me, toast],
  );

  /** Les props à étaler sur la carte d'une publication. */
  const propsFor = useCallback(
    (id: string) => ({
      liked: votes[id] === 1,
      voteDirection: votes[id] ?? null,
      onToggleVote,
      reaction: reactions[id] ?? null,
      onReact,
      reposted: reposted.has(id),
      onRepost,
      bookmarked: bookmarked.has(id),
      onBookmark,
    }),
    [votes, reactions, reposted, bookmarked, onToggleVote, onReact, onRepost, onBookmark],
  );

  return useMemo(() => ({ propsFor }), [propsFor]);
}

/** Déplace le score d'une publication dans une liste. */
export function movePostScore<T extends PostWithAuthor>(rows: T[], id: string, delta: number): T[] {
  return rows.map((post) => (post.id === id ? { ...post, likes: (post.likes ?? 0) + delta } : post));
}
