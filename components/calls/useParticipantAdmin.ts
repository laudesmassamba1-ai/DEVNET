"use client";

import {
  useCallback,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { CallTransport } from "@/lib/calls/transport";
import type { CallMediaState, CallParticipant, CallSession } from "@/lib/calls/types";

type Ref<T> = { current: T };

type ParticipantAdminDeps = {
  callRef: Ref<CallSession | null>;
  meRef: Ref<CallParticipant | null>;
  toastRef: Ref<(message: string, kind?: "ok" | "err") => void>;
  pcRef: Ref<Map<string, RTCPeerConnection>>;
  pcStartedRef: Ref<Map<string, number>>;
  pendingIceRef: Ref<Map<string, RTCIceCandidateInit[]>>;
  speakingRef: Ref<{ forget(userId: string): void }>;
  setRemoteStreams: Dispatch<SetStateAction<Record<string, MediaStream>>>;
  setRemoteMedia: Dispatch<SetStateAction<Record<string, CallMediaState>>>;
  setConnectionStates: Dispatch<SetStateAction<Record<string, RTCPeerConnectionState>>>;
  setAddingGuest: Dispatch<SetStateAction<boolean>>;
  setCallBoth: (next: CallSession | null) => void;
  transport: () => CallTransport;
};

/**
 * Ajout et retrait d'un participant par l'hôte.
 *
 * Le serveur tranche — il vérifie que l'appelant est bien l'hôte. Ici on
 * ne fait que porter la demande et refléter le résultat : un ajout refusé
 * doit laisser la salle telle qu'elle était, pas à moitié mise à jour par
 * optimisme. Le retrait ferme aussi la connexion pair-à-pair tout de
 * suite, pour que le son ne continue pas chez la personne retirée.
 */
export function useParticipantAdmin({
  callRef,
  meRef,
  toastRef,
  pcRef,
  pcStartedRef,
  pendingIceRef,
  speakingRef,
  setRemoteStreams,
  setRemoteMedia,
  setConnectionStates,
  setAddingGuest,
  setCallBoth,
  transport,
}: ParticipantAdminDeps) {
  /**
   * Invitation d'un participant par le lanceur de l'appel.
   *
   * Le serveur tranche — il vérifie que l'appelant est bien l'hôte. Ici on
   * ne fait que porter la demande et refléter le résultat : un ajout
   * refusé doit laisser la salle telle qu'elle était, pas à moitié mise à
   * jour par optimisme.
   */
  const addParticipant = useCallback(
    async (guest: Omit<CallParticipant, "state" | "joinedAt">) => {
      const current = callRef.current;
      const me = meRef.current;
      if (!current || !me) {
        toastRef.current("Aucun appel en cours.", "err");
        return false;
      }
      if (guest.userId === me.userId) {
        toastRef.current("Tu es déjà dans l'appel.", "err");
        return false;
      }
      const existing = current.participants.find(
        (participant) => participant.userId === guest.userId,
      );
      if (existing && existing.state !== "declined" && existing.state !== "left") {
        toastRef.current(`${guest.name} est déjà dans l'appel.`, "err");
        return false;
      }
      if (current.createdBy !== me.userId) {
        toastRef.current("Seul le lanceur de l'appel peut ajouter quelqu'un.", "err");
        return false;
      }
      setAddingGuest(true);
      try {
        const fresh = await transport().add(current.id, guest.userId, guest);
        if (!fresh) {
          toastRef.current("L'appel est terminé.", "err");
          return false;
        }
        setCallBoth(fresh);
        toastRef.current(`${guest.name} reçoit l'invitation.`, "ok");
        return true;
      } catch (error) {
        toastRef.current(
          error instanceof Error ? error.message : "Invitation impossible.",
          "err",
        );
        return false;
      } finally {
        setAddingGuest(false);
      }
    },
    [callRef, meRef, setAddingGuest, setCallBoth, toastRef, transport],
  );

  /**
   * Retrait d'un participant, par le lanceur de l'appel.
   *
   * La connexion pair-à-pair vers cette personne est fermée tout de
   * suite : son client reçoit un 404 au tour suivant et raccroche de son
   * côté, mais laisser un `RTCPeerConnection` ouvert en attendant ferait
   * continuer le son chez celui qui vient d'être retiré.
   */
  const removeParticipant = useCallback(
    async (userId: string) => {
      const current = callRef.current;
      const me = meRef.current;
      if (!current || !me) {
        toastRef.current("Aucun appel en cours.", "err");
        return false;
      }
      if (userId === me.userId) {
        toastRef.current("Pour sortir, utilise « quitter l'appel ».", "err");
        return false;
      }
      if (current.createdBy !== me.userId) {
        toastRef.current("Seul le lanceur de l'appel peut retirer quelqu'un.", "err");
        return false;
      }
      const target = current.participants.find((participant) => participant.userId === userId);
      setAddingGuest(true);
      try {
        const fresh = await transport().remove(current.id, userId);
        if (!fresh) {
          toastRef.current("L'appel est terminé.", "err");
          return false;
        }
        const pc = pcRef.current.get(userId);
        if (pc) {
          pc.close();
          pcRef.current.delete(userId);
          pcStartedRef.current.delete(userId);
          pendingIceRef.current.delete(userId);
          speakingRef.current.forget(userId);
        }
        setRemoteStreams((streams) => {
          const next = { ...streams };
          delete next[userId];
          return next;
        });
        setRemoteMedia((media) => {
          const next = { ...media };
          delete next[userId];
          return next;
        });
        setConnectionStates((states) => {
          const next = { ...states };
          delete next[userId];
          return next;
        });
        setCallBoth(fresh);
        toastRef.current(
          `${target?.name ?? "Le participant"} a été retiré de l'appel.`,
          "ok",
        );
        return true;
      } catch (error) {
        toastRef.current(
          error instanceof Error ? error.message : "Retrait impossible.",
          "err",
        );
        return false;
      } finally {
        setAddingGuest(false);
      }
    },
    [
      callRef,
      meRef,
      pcRef,
      pcStartedRef,
      pendingIceRef,
      setAddingGuest,
      setCallBoth,
      setConnectionStates,
      setRemoteMedia,
      setRemoteStreams,
      speakingRef,
      toastRef,
      transport,
    ],
  );

  return { addParticipant, removeParticipant };
}
