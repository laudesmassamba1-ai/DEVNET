"use client";

import { createContext, useContext } from "react";
import type {
  CallKind,
  CallMediaState,
  CallParticipant,
  CallPhase,
  CallSession,
  StartCallInput,
} from "@/lib/calls/types";

export type { CallPhase } from "@/lib/calls/types";

export type PermissionState = "unknown" | "prompt" | "granted" | "denied";

export type CallValue = {
  phase: CallPhase;
  call: CallSession | null;
  incoming: CallSession | null;
  kind: CallKind;
  me: CallParticipant | null;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  remoteMedia: Record<string, CallMediaState>;
  connectionStates: Record<string, RTCPeerConnectionState>;
  speaking: string[];
  /** Niveau de voix lissé par participant (0–1), pour les barres. */
  levels: Record<string, number>;
  micOn: boolean;
  camOn: boolean;
  sharing: boolean;
  minimized: boolean;
  startedAt: number | null;
  mediaError: string;
  draftTitle: string;
  devices: MediaDeviceInfo[];
  selectedMic: string;
  selectedCam: string;
  permission: PermissionState;
  cameraPermission: PermissionState;
  /** L'appelant a lancé cet appel : il peut ajouter et retirer des gens. */
  canManageGuests: boolean;
  /** Un ajout ou un retrait est en vol : les boutons se désactivent. */
  addingGuest: boolean;
  /** Le navigateur attend un geste avant de laisser sortir les voix. */
  soundBlocked: boolean;
  enableSound: () => Promise<void>;
  /** Sortie choisie ; vide tant que c'est celle du système. */
  selectedOut: string;
  selectOutput: (deviceId: string) => Promise<void>;

  begin: (input: StartCallInput) => void;
  allowAndStart: () => void;
  acceptIncoming: () => void;
  declineIncoming: () => void;
  retryMedia: () => void;
  hangUp: () => void;
  dismiss: () => void;
  toggleMic: () => void;
  toggleCam: () => void;
  toggleShare: () => Promise<void>;
  /** Montre une photo ou une vidéo de l'appareil à la place de l'écran. */
  shareFile: (file: File) => Promise<void>;
  /** Ce téléphone ne filme pas son écran : la feuille propose autre chose. */
  picking: boolean;
  closePicker: () => void;
  facing: "user" | "environment";
  flipCamera: () => Promise<void>;
  minimize: () => void;
  restore: () => void;
  selectDevice: (kind: "mic" | "cam", deviceId: string) => Promise<void>;
  /**
   * Invite quelqu'un dans l'appel en cours. Rend `false` quand le serveur
   * a refusé : la phrase du refus est déjà affichée en notification.
   */
  addParticipant: (guest: Omit<CallParticipant, "state" | "joinedAt">) => Promise<boolean>;
  /** Retire un participant de la salle. Même contrat que l'ajout. */
  removeParticipant: (userId: string) => Promise<boolean>;
};

export const CallContext = createContext<CallValue | null>(null);

export function useCall(): CallValue {
  const value = useContext(CallContext);
  if (!value) throw new Error("useCall doit vivre sous CallProvider");
  return value;
}
