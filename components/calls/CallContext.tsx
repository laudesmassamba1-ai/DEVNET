"use client";

import { createContext, useContext } from "react";
import type {
  CallKind,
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
  connectionStates: Record<string, RTCPeerConnectionState>;
  speaking: string[];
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
  minimize: () => void;
  restore: () => void;
  selectDevice: (kind: "mic" | "cam", deviceId: string) => Promise<void>;
};

export const CallContext = createContext<CallValue | null>(null);

export function useCall(): CallValue {
  const value = useContext(CallContext);
  if (!value) throw new Error("useCall doit vivre sous CallProvider");
  return value;
}
