"use client";

import { useCallback, useEffect, useRef } from "react";
import { holdScore, releaseScore } from "@/lib/score-guard";
import { toggleVote } from "@/lib/social";

export type Vote = 1 | -1;

/** Ce qu'un vote change au score affiché. */
export function voteDelta(current: Vote | null, wanted: Vote | null): number {
  return (wanted ?? 0) - (current ?? 0);
}

/**
 * Voter, sans perdre ni doubler un appui.
 *
 * L'écran suit le doigt tout de suite. L'écriture, elle, avance une à la
 * fois par publication : tant que la base n'a pas la dernière intention, on
 * lui envoie le geste suivant. Sans cette file, deux appuis rapides partent
 * du même état périmé et le score finit faux.
 */
export function useVoteQueue(
  me: string | null | undefined,
  handlers: {
    /** Le vote du lecteur, tel que l'écran doit le montrer. */
    place: (postId: string, vote: Vote | null) => void;
    /** Déplace le score affiché. */
    move: (postId: string, delta: number) => void;
    onError: (message: string) => void;
    /** La base a enregistré la dernière intention. */
    onSettled?: (postId: string) => void;
  },
) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const wanted = useRef(new Map<string, Vote | null>());

  return useCallback(
    async (postId: string, direction: Vote, current: Vote | null) => {
      if (!me) return;
      const running = wanted.current.has(postId);
      const shown = running ? (wanted.current.get(postId) ?? null) : current;
      const next = shown === direction ? null : direction;
      wanted.current.set(postId, next);
      holdScore(postId);
      latest.current.place(postId, next);
      latest.current.move(postId, voteDelta(shown, next));
      if (running) return;

      let saved = current;
      try {
        for (;;) {
          const goal: Vote | null = wanted.current.get(postId) ?? null;
          if (goal === saved) break;
          const { direction: result, error } = await toggleVote(postId, me, (goal ?? saved) as Vote, saved).catch(
            () => ({ direction: saved, error: "Vote impossible" }),
          );
          if (error || result !== goal) {
            // Refus, ou la base a tranché autrement (vote posé depuis un
            // autre appareil) : l'écran revient à ce qu'elle dit.
            const truth = error ? saved : result;
            const display = wanted.current.get(postId) ?? null;
            latest.current.place(postId, truth);
            latest.current.move(postId, voteDelta(display, truth));
            if (error) latest.current.onError(error);
            break;
          }
          saved = result;
        }
      } finally {
        wanted.current.delete(postId);
        releaseScore(postId);
      }
      latest.current.onSettled?.(postId);
    },
    [me],
  );
}
