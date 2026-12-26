"use client";

import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { FeedProgress } from "@/components/flamme/FeedProgress";
import { FxIcon } from "@/components/flamme/FxIcon";
import type { Challenge } from "@/lib/challenges";
import type { Progress } from "@/lib/progress";
import type { User } from "@/lib/types";

/**
 * La progression tient dans une pastille d'en-tête : la série du jour, et
 * un point s'il reste des défis. Le détail (palier, semaine, défis) s'ouvre
 * dans une feuille, au lieu d'occuper le haut du fil.
 */
export function StreakChip({
  profile,
  progress,
  challenges,
}: {
  profile: User | null;
  progress: Progress | null;
  challenges: Challenge[];
}) {
  const [open, setOpen] = useState(false);
  if (!profile || !progress) return null;
  const days = progress.stats.streak.current;
  const left = challenges.filter((c) => !c.done).length;

  return (
    <>
      <button
        type="button"
        className={`serie${days > 0 ? "" : " serie--off"}`}
        onClick={() => setOpen(true)}
        aria-label={`Ta progression : série de ${days} jour${days > 1 ? "s" : ""}, ${left} défi${left > 1 ? "s" : ""} à relever`}
      >
        <FxIcon name="flame" size={19} />
        {days}
        {left > 0 ? <i aria-hidden="true" /> : null}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Ta progression">
        <FeedProgress
          profile={profile}
          progress={progress}
          challenges={challenges}
          onAct={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}
