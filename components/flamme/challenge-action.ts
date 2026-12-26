"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback } from "react";
import type { ChallengeKind } from "@/lib/challenges";
import { OPEN_POST_COMPOSER_EVENT } from "@/lib/ui-events";

/** L'écran où un défi se relève vraiment. `null` : le composeur du fil. */
const WHERE: Record<ChallengeKind, string | null> = {
  post: null,
  post_code: null,
  snippet: "/profile",
  group_message: "/groups",
  group_code: "/groups",
  project: "/projects",
  fork: "/projects",
  review: "/decouvrir",
  rating: "/projects",
};

/** « Relever » un défi : ouvre l'endroit où il s'accomplit. */
export function useChallengeAction(before?: () => void) {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (kind: ChallengeKind) => {
      before?.();
      const to = WHERE[kind];
      if (to) router.push(to);
      else if (pathname === "/feed") window.dispatchEvent(new Event(OPEN_POST_COMPOSER_EVENT));
      else router.push("/feed?compose=1");
    },
    [before, pathname, router],
  );
}
