"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import { focusWindow, isDesktop, notifyNative } from "@/lib/desktop";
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

    /* Le rythme du sondage est **adaptatif**. Une seconde pleine par
     * utilisateur, c'est 60 millions de requêtes par minute à un million
     * d'onglets ouverts — l'inverse d'un service qui tient. La sonnerie
     * reste instantanée (1 s tant qu'un appel entre), l'onglet actif
     * reste réactif (3 s), l'onglet tranquille se détend (8 s), et un
     * onglet masqué ne sonde presque plus (15 s) — c'est aussi la part
     * « puissance » : un téléphone dont l'écran est éteint ne doit pas
     * réveiller son processeur toutes les secondes. Un léger décalage
     * aléatoire empêche un million d'onglets de frapper la porte à la
     * même milliseconde. */
    let timer: number | null = null;
    let lastActivity = Date.now();
    const noteActivity = () => {
      lastActivity = Date.now();
    };
    window.addEventListener("pointerdown", noteActivity, { passive: true });
    window.addEventListener("keydown", noteActivity, { passive: true });

    const delayFor = (): number => {
      if (incomingRef.current) return 1_000;
      if (document.visibilityState === "hidden" && !isDesktop()) return 15_000;
      return Date.now() - lastActivity < 30_000 ? 3_000 : 8_000;
    };
    const schedule = () => {
      if (cancelled) return;
      const base = delayFor();
      timer = window.setTimeout(() => {
        void look().finally(schedule);
      }, base * (1 + Math.random() * 0.2));
    };
    schedule();

    // Revenir à l'onglet : revérifier tout de suite, sans attendre le
    // cycle tranquille — un appel a pu sonner pendant l'absence.
    const onVisible = () => {
      if (document.visibilityState !== "visible" || incomingRef.current) return;
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      void look().finally(schedule);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener("pointerdown", noteActivity);
      window.removeEventListener("keydown", noteActivity);
      document.removeEventListener("visibilitychange", onVisible);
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
    const timer = window.setInterval(() => {
      void (async () => {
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
      })();
    }, 1_500);
    return () => window.clearInterval(timer);
  }, [incomingRef, phase, profile?.id, setIncoming, setPhase, transport]);
}
