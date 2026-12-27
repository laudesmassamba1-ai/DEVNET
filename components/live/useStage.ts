"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import type { CrowdActions } from "@/components/live/LiveCrowd";
import { haptic } from "@/lib/haptics";
import { askStage, changeGuest, dropGuest, fetchGuests, inviteGuest } from "@/lib/live-guests";
import { goOnStage, leaveStage, type OnStage } from "@/lib/live-listen";
import type { LiveStudio } from "@/lib/live-studio";
import { play } from "@/lib/sounds";
import type { LiveGuestWithUser } from "@/lib/types";

const READ_MS = 2500;

/** Qui monte sur scène, vu de l'hôte comme du spectateur. */
export function useStage({ liveId, me, isHost, running, studio, stage }: {
  liveId: string;
  me: string | null;
  isHost: boolean;
  running: boolean;
  studio: LiveStudio | null;
  /** Mon propre passage à l'antenne. */
  stage: OnStage | null;
}) {
  const toast = useToast();
  const [guests, setGuests] = useState<LiveGuestWithUser[]>([]);
  const climbing = useRef(false);
  const first = useRef(true);
  const waiting = useRef(0);
  const onStage = useRef(stage !== null);
  useEffect(() => {
    onStage.current = stage !== null;
  }, [stage]);

  const climb = useCallback(
    async (camera: boolean): Promise<string | null> => {
      if (climbing.current) return null;
      climbing.current = true;
      const refused = await goOnStage(camera);
      climbing.current = false;
      if (!refused) {
        haptic("connect");
        play("antenne");
      }
      return refused;
    },
    [],
  );

  const read = useCallback(async () => {
    const wasOn = onStage.current;
    const rows = await fetchGuests(liveId);
    if (!rows) return;
    setGuests((prev) => (JSON.stringify(prev) === JSON.stringify(rows) ? prev : rows));
    if (isHost) {
      studio?.setGuests(rows);
      studio?.sweep();
      const asking = rows.filter((row) => row.state === "demande").length;
      if (asking > waiting.current) {
        haptic("medium");
        play("message");
      }
      waiting.current = asking;
      return;
    }
    const mine = me ? rows.find((row) => row.user_id === me) : undefined;
    // Une page rechargée a perdu son micro : la place se libère.
    if (first.current && mine?.state === "scene" && !onStage.current) await dropGuest(liveId, mine.user_id);
    first.current = false;
    // L'état d'avant la lecture compte aussi : on a pu monter pendant qu'elle courait.
    if (!mine && wasOn && onStage.current) {
      leaveStage();
      toast("L'hôte t'a fait descendre. Tu continues à regarder.");
    }
    if (mine?.state === "accord" && !onStage.current && !climbing.current) {
      const refused = await climb(mine.cam_on);
      if (refused) {
        toast(refused, "err");
        await dropGuest(liveId, mine.user_id);
      }
    }
  }, [liveId, me, isHost, studio, climb, toast]);

  useEffect(() => {
    if (!running || !me) return;
    void read();
    // Même cachée, la page doit suivre : l'hôte partage souvent un autre onglet.
    const timer = setInterval(() => void read(), READ_MS);
    return () => clearInterval(timer);
  }, [running, me, read]);

  const after = async (work: Promise<unknown>) => {
    const refused = await work;
    if (typeof refused === "string") toast(/complète/.test(refused) ? "La scène est complète." : "Ça n'a pas marché, réessaie.", "err");
    await read();
  };

  const act: CrowdActions = {
    invite: (user) => void after(inviteGuest(liveId, user.id)),
    accept: (guest) => void after(changeGuest(liveId, guest.user_id, { state: "accord" })),
    drop: (guest) => void after(dropGuest(liveId, guest.user_id)),
    hush: (guest) => void after(changeGuest(liveId, guest.user_id, { hushed: !guest.hushed })),
  };

  return {
    guests,
    mine: guests.find((row) => row.user_id === me) ?? null,
    act,
    climb,
    ask: async (camera: boolean): Promise<string | null> => {
      if (!me) return null;
      const refused = await askStage(liveId, me, camera);
      await read();
      return refused ? "La demande n'est pas partie. Réessaie." : null;
    },
    /** Annuler sa demande, ou refuser une invitation. */
    drop: () => me && void after(dropGuest(liveId, me)),
  };
}
