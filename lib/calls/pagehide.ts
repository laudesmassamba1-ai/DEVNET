"use client";

import { useEffect, type RefObject } from "react";
import type { CallParticipant, CallSession } from "./types";

/**
 * Quitter l'onglet libère la salle.
 *
 * `pagehide` couvre le vrai déchargement (fermeture, navigation, mise en
 * arrière-plan mobile) alors que `beforeunload` n'est pas fiable sur mobile.
 * `sendBeacon` n'attend pas la réponse : c'est justement ce qu'il faut au
 * moment où la page disparaît.
 */
export function useCallPagehide(
  callRef: RefObject<CallSession | null>,
  meRef: RefObject<CallParticipant | null>,
): void {
  useEffect(() => {
    const leave = () => {
      const current = callRef.current;
      const me = meRef.current;
      if (!current || !me) return;
      const action = current.scope === "direct" || current.createdBy === me.userId ? "end" : "leave";
      try {
        if (!navigator.sendBeacon) return;
        navigator.sendBeacon(
          `/api/calls/${current.id}`,
          new Blob([JSON.stringify({ action })], { type: "application/json" }),
        );
      } catch {
        /* rien de plus à faire au déchargement */
      }
    };
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, [callRef, meRef]);
}
