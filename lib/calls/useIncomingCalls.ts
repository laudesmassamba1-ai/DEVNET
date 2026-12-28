"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import { focusWindow, isDesktop, notifyNative } from "@/lib/desktop";
import { isDemoMode } from "@/lib/backend";
import { news, onNews } from "@/lib/news";
import { loop } from "@/lib/sounds";
import { participantFrom, type CallTransport } from "./transport";
import type { CallKind, CallParticipant, CallPhase, CallSession } from "./types";

type IncomingProfile = {
  id: string;
  prenom?: string | null;
  pseudo?: string | null;
  avatar_color?: string | null;
};

/**
 * La sonnerie entrante : un seul intervalle, uniquement quand rien n'est
 * ouvert, et un second contrôle pendant qu'elle sonne pour que l'annulation
 * côté appelant éteigne l'écran tout de suite (et non après soixante
 * secondes).
 */
export function useIncomingCalls({
  profile,
  phase,
  transport,
  setPhase,
  setIncoming,
  setKind,
  incomingRef,
  meRef,
  dismissedRef,
  timerRef,
}: {
  profile: IncomingProfile | null;
  phase: CallPhase;
  transport: () => CallTransport;
  setPhase: (next: CallPhase) => void;
  setIncoming: (next: CallSession | null) => void;
  setKind: (next: CallKind) => void;
  incomingRef: MutableRefObject<CallSession | null>;
  meRef: MutableRefObject<CallParticipant | null>;
  dismissedRef: MutableRefObject<Set<string>>;
  timerRef: MutableRefObject<number | null>;
}): void {
  const ringtoneRef = useRef(loop("appel"));

  useEffect(() => {
    if (phase !== "incoming") return;
    const ringtone = ringtoneRef.current;
    ringtone.start();
    return () => ringtone.stop();
  }, [phase]);

  useEffect(() => {
    if (!profile?.id || phase !== "idle") return;
    const me = participantFrom(profile);
    if (!me) return;
    meRef.current = me;
    let cancelled = false;

    const look = async () => {
      // Fenêtre fermée sur l'ordinateur : l'application reste là pour sonner.
      if (document.visibilityState === "hidden" && !isDesktop()) return;
      try {
        const calls = await transport().incoming(me.userId);
        if (cancelled) return;
        const ringing = calls.find(
          (entry) =>
            entry.status === "ringing" &&
            !dismissedRef.current.has(entry.id) &&
            entry.createdBy !== me.userId &&
            entry.participants.some(
              (participant) =>
                participant.userId === me.userId && participant.state === "invited",
            ),
        );
        if (!ringing) return;
        incomingRef.current = ringing;
        setIncoming(ringing);
        setKind(ringing.kind);
        setPhase("incoming");
        if (isDesktop()) {
          const caller = ringing.participants.find((one) => one.userId === ringing.createdBy);
          void notifyNative(caller?.name ?? ringing.title ?? "DevNet", ringing.kind === "video" ? "Appel vidéo entrant" : "Appel audio entrant");
          void focusWindow();
        }
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          if (incomingRef.current?.id !== ringing.id) return;
          dismissedRef.current.add(ringing.id);
          void transport().action(ringing.id, "decline", me.userId).catch(() => undefined);
          incomingRef.current = null;
          setIncoming(null);
          setPhase("idle");
        }, 60_000);
      } catch {
        /* pas de backend : le mode démo répond, le reste se tait */
      }
    };

    void look();
    // Le veilleur sait si un appel sonne : on ne lit l'appel qu'à ce moment-là.
    const stop = onNews("ring", (id) => {
      if (id) void look();
    });
    // La démonstration n'a pas de serveur à écouter.
    const timer = isDemoMode() ? window.setInterval(() => void look(), 3_000) : null;
    return () => {
      cancelled = true;
      stop();
      if (timer !== null) window.clearInterval(timer);
    };
  }, [
    dismissedRef,
    incomingRef,
    meRef,
    phase,
    profile,
    setIncoming,
    setKind,
    setPhase,
    timerRef,
    transport,
  ]);

  // L'appelant a raccroché, un autre appareil a répondu, ou la sonnerie a
  // expiré : l'écran entrant ne doit pas rester seul.
  useEffect(() => {
    if (phase !== "incoming" || !profile?.id) return;
    const callId = incomingRef.current?.id;
    if (!callId) return;
    const check = async () => {
      try {
        const fresh = await transport().get(callId);
        const mine = fresh?.participants.find(
          (participant) => participant.userId === profile.id,
        );
        const over =
          !fresh ||
          fresh.status === "ended" ||
          (!mine || mine.state !== "invited");
        if (!over || incomingRef.current?.id !== callId) return;
        incomingRef.current = null;
        setIncoming(null);
        setPhase("idle");
      } catch {
        /* le prochain tour réessaie */
      }
    };
    const stop = onNews("call", () => void check());
    const timer = window.setInterval(() => void check(), news().wired ? 8_000 : 1_500);
    return () => {
      stop();
      window.clearInterval(timer);
    };
  }, [incomingRef, phase, profile?.id, setIncoming, setPhase, transport]);
}
