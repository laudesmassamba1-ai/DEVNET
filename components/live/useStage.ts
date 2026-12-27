"use client";

import { useToast } from "@/components/Toast";
import type { CrowdActions } from "@/components/live/LiveCrowd";
import { useRoom, type LiveFeed } from "@/lib/live-feed";
import { askStage, changeGuest, dropGuest, inviteGuest } from "@/lib/live-guests";
import { goOnStage } from "@/lib/live-listen";
import type { LiveGuestWithUser } from "@/lib/types";

const NOBODY: LiveGuestWithUser[] = [];

/** Qui monte sur scène, vu de l'hôte comme du spectateur. */
export function useStage(feed: LiveFeed | null, me: string | null) {
  const toast = useToast();
  const guests = useRoom(feed, (room) => room.guests, NOBODY);
  const live = feed?.liveId ?? "";

  const after = async (work: Promise<unknown>) => {
    const refused = await (feed?.did(work) ?? work);
    if (typeof refused === "string") toast(/complète/.test(refused) ? "La scène est complète." : "Ça n'a pas marché, réessaie.", "err");
  };

  const act: CrowdActions = {
    invite: (user) => void after(inviteGuest(live, user.id)),
    accept: (guest) => void after(changeGuest(live, guest.user_id, { state: "accord" })),
    drop: (guest) => void after(dropGuest(live, guest.user_id)),
    hush: (guest) => void after(changeGuest(live, guest.user_id, { hushed: !guest.hushed })),
  };

  return {
    guests,
    mine: guests.find((row) => row.user_id === me) ?? null,
    act,
    climb: goOnStage,
    ask: async (camera: boolean): Promise<string | null> => {
      if (!me || !feed) return null;
      const refused = await feed.did(askStage(live, me, camera));
      return refused ? "La demande n'est pas partie. Réessaie." : null;
    },
    /** Annuler sa demande, ou refuser une invitation. */
    drop: () => me && void after(dropGuest(live, me)),
  };
}
