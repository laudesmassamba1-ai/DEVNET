"use client";

import { useCallback, type Dispatch, type SetStateAction } from "react";

type Ref<T> = { current: T };

type ScreenShareDeps = {
  kind: "audio" | "video";
  sharing: boolean;
  screenRef: Ref<MediaStream | null>;
  localRef: Ref<MediaStream | null>;
  outboundVideoRef: Ref<MediaStreamTrack | null>;
  pcRef: Ref<Map<string, RTCPeerConnection>>;
  setScreenStream: Dispatch<SetStateAction<MediaStream | null>>;
  setSharing: Dispatch<SetStateAction<boolean>>;
  toastRef: Ref<(message: string, kind?: "ok" | "err") => void>;
};

/** Partage d'écran : remplace la caméra sortante, puis la restaure. */
export function useScreenShare({
  kind,
  sharing,
  screenRef,
  localRef,
  outboundVideoRef,
  pcRef,
  setScreenStream,
  setSharing,
  toastRef,
}: ScreenShareDeps) {
  const stopShare = useCallback(async () => {
    const display = screenRef.current;
    screenRef.current = null;
    setScreenStream(null);
    setSharing(false);
    if (display) display.getTracks().forEach((track) => track.stop());
    const camera = localRef.current?.getVideoTracks()[0] ?? null;
    outboundVideoRef.current = camera;
    for (const pc of pcRef.current.values()) {
      const sender = pc.getSenders().find((item) => item.track?.kind === "video");
      if (sender && camera) await sender.replaceTrack(camera).catch(() => undefined);
    }
  }, [localRef, outboundVideoRef, pcRef, screenRef, setScreenStream, setSharing]);

  const toggleShare = useCallback(async () => {
    if (sharing) {
      await stopShare();
      return;
    }
    if (kind !== "video") return;
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = display.getVideoTracks()[0];
      if (!track) return;
      screenRef.current = display;
      outboundVideoRef.current = track;
      setScreenStream(display);
      setSharing(true);
      track.onended = () => {
        void stopShare();
      };
      for (const pc of pcRef.current.values()) {
        const sender = pc.getSenders().find((item) => item.track?.kind === "video");
        if (sender) await sender.replaceTrack(track).catch(() => undefined);
      }
    } catch {
      toastRef.current("Le partage d’écran a été annulé.", "err");
    }
  }, [kind, outboundVideoRef, pcRef, screenRef, setScreenStream, setSharing, sharing, stopShare, toastRef]);

  return { toggleShare };
}
