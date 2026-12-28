"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { User } from "@/lib/types";
import { challengesFor, type Challenge, type ChallengeCounters } from "@/lib/challenges";
import { dayKey, todayKey } from "@/lib/gamification";

/**
 * Les défis du jour du profil courant.
 *
 * Le moteur (`lib/challenges.ts`) est pur : on lui passe la date et
 * **des compteurs** ; il rend trois défis affichables. Ici on alimente
 * ces compteurs depuis les vraies tables — posts, messages, forks,
 * notations, snippets — datés de **ce jour local** (règle de
 * `lib/progress.ts` : le jour se rend dans le fuseau du lecteur).
 *
 * La charge échoue en un état vide, jamais en exception : l'écran de
 * progression doit toujours peindre quelque chose, même hors ligne.
 */
/**
 * Mes lignes de `table` écrites **aujourd'hui**.
 *
 * `date` est un paramètre : `project_forks` date ses lignes avec
 * `forked_at`, et demander `created_at` rendait un 400 silencieux. La borne
 * part du minuit du lecteur, puis chaque ligne est relue dans son fuseau.
 */
async function today(table: string, owner: string, me: string, flag?: string, date = "created_at"): Promise<Record<string, unknown>[]> {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  try {
    const { data } = await api
      .from(table)
      .select(flag ? `${date}, ${flag}` : date)
      .eq(owner, me)
      .gte(date, midnight.toISOString())
      .limit(200);
    const day = todayKey();
    return ((data ?? []) as unknown as Record<string, unknown>[]).filter((row) => row[date] && dayKey(String(row[date])) === day);
  } catch {
    return [];
  }
}

export function useChallenges(profile: User | null) {
  const [challenges, setChallenges] = useState<Challenge[]>([]);

  useEffect(() => {
    if (!profile) return;
    let alive = true;

    void (async () => {
      const me = profile.id;
      const [posts, messages, forks, ratings, snippets] = await Promise.all([
        today("posts", "author_id", me, "has_code"),
        today("group_messages", "author_id", me, "is_code"),
        today("project_forks", "forked_by", me, undefined, "forked_at"),
        today("project_ratings", "voter_id", me),
        today("snippets", "author_id", me),
      ]);

      const counters: ChallengeCounters = {
        post: posts.length,
        post_code: posts.filter((row) => row.has_code).length,
        group_message: messages.length,
        group_code: messages.filter((row) => row.is_code).length,
        project: forks.length, // un commit suffit, le fork est déjà à part
        fork: forks.length,
        review: 0, // géré depuis les corrections acceptées, voir ProgressPanel
        rating: ratings.length,
        snippet: snippets.length,
      };

      if (alive) setChallenges(challengesFor(todayKey(), counters));
    })();

    return () => {
      alive = false;
    };
  }, [profile]);

  return challenges;
}
