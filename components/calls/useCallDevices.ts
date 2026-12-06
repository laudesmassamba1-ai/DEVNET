"use client";

import {
  useCallback,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type { CallMediaState } from "@/lib/calls/types";
import type { PermissionState } from "./CallContext";

type Toast = (message: string, tone?: "ok" | "err") => void;

interface DeviceArgs {
  micOn: boolean;
  camOn: boolean;
  sharing: boolean;
  localRef: MutableRefObject<MediaStream | null>;
  outboundVideoRef: MutableRefObject<MediaStreamTrack | null>;
  pcRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  mediaStateRef: MutableRefObject<CallMediaState>;
  speakingRef: { current: { watch: (id: string, stream: MediaStream) => void } };
  meRef: { current: { userId: string } | null };
  toastRef: MutableRefObject<Toast>;
  setLocalStream: Dispatch<SetStateAction<MediaStream | null>>;
  setMicOn: Dispatch<SetStateAction<boolean>>;
  setCamOn: Dispatch<SetStateAction<boolean>>;
  broadcastMedia: () => void;
}

/**
 * Périphériques, permissions et bascule micro/caméra, séparés du cycle de
 * l’appel. Les connexions sont modifiées par `replaceTrack` pour éviter une
 * renégociation à chaque changement de matériel.
 */
export function useCallDevices({
  micOn,
  camOn,
  sharing,
  localRef,
  outboundVideoRef,
  pcRef,
  mediaStateRef,
  speakingRef,
  meRef,
  toastRef,
  setLocalStream,
  setMicOn,
  setCamOn,
  broadcastMedia,
}: DeviceArgs) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMic, setSelectedMic] = useState("");
  const [selectedCam, setSelectedCam] = useState("");
  const [permission, setPermission] = useState<PermissionState>("unknown");
  const [cameraPermission, setCameraPermission] = useState<PermissionState>("unknown");

  const refreshDevices = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list);
      const mic = list.find((device) => device.kind === "audioinput" && device.deviceId);
      const cam = list.find((device) => device.kind === "videoinput" && device.deviceId);
      setSelectedMic((value) => value || mic?.deviceId || "");
      setSelectedCam((value) => value || cam?.deviceId || "");
    } catch {
      /* énumération indisponible : la feuille appareils reste vide */
    }
  }, []);

  const queryPermission = useCallback(async () => {
    try {
      const permissionApi = navigator.permissions;
      if (!permissionApi?.query) return;
      // Safari ne connaît pas toujours `camera` : une requête qui échoue
      // ne doit pas effacer l’état du micro, déjà lisible.
      const [mic, camera] = await Promise.allSettled([
        permissionApi.query({ name: "microphone" as PermissionName }),
        permissionApi.query({ name: "camera" as PermissionName }),
      ]);
      if (mic.status === "fulfilled") setPermission(mic.value.state as PermissionState);
      if (camera.status === "fulfilled") {
        setCameraPermission(camera.value.state as PermissionState);
      }
    } catch {
      setPermission("unknown");
    }
  }, []);

  const toggleMic = useCallback(() => {
    const stream = localRef.current;
    if (!stream) return;
    const next = !micOn;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    mediaStateRef.current = { ...mediaStateRef.current, micOn: next };
    setMicOn(next);
    broadcastMedia();
  }, [broadcastMedia, localRef, mediaStateRef, micOn, setMicOn]);

  const toggleCam = useCallback(() => {
    const stream = localRef.current;
    if (!stream) return;
    const tracks = stream.getVideoTracks();
    if (tracks.length === 0) {
      toastRef.current("Aucune caméra n’est active sur cet appel.", "err");
      return;
    }
    const next = !camOn;
    tracks.forEach((track) => {
      track.enabled = next;
    });
    mediaStateRef.current = { ...mediaStateRef.current, camOn: next };
    setCamOn(next);
    broadcastMedia();
  }, [broadcastMedia, camOn, localRef, mediaStateRef, setCamOn, toastRef]);

  const selectDevice = useCallback(
    async (target: "mic" | "cam", deviceId: string) => {
      if (!deviceId) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: target === "mic" ? { deviceId: { exact: deviceId } } : false,
          video:
            target === "cam"
              ? { deviceId: { exact: deviceId }, width: { ideal: 1280 } }
              : false,
        });
        const track = target === "mic" ? stream.getAudioTracks()[0] : stream.getVideoTracks()[0];
        if (!track) return;
        const current = localRef.current;
        if (!current) return;
        const old = target === "mic" ? current.getAudioTracks()[0] : current.getVideoTracks()[0];
        if (old) {
          current.removeTrack(old);
          old.stop();
        }
        current.addTrack(track);
        for (const pc of pcRef.current.values()) {
          const sender = pc.getSenders().find((item) => item.track?.kind === track.kind);
          if (sender) await sender.replaceTrack(track).catch(() => undefined);
          else if (target === "cam" && !sharing) pc.addTrack(track, current);
        }
        if (target === "cam" && !sharing) outboundVideoRef.current = track;
        if (target === "mic") speakingRef.current.watch(meRef.current?.userId ?? "me", current);
        setLocalStream(new MediaStream(current.getTracks()));
        if (target === "mic") setSelectedMic(deviceId);
        else setSelectedCam(deviceId);
      } catch {
        toastRef.current("Impossible de basculer sur cet appareil.", "err");
      }
    },
    [localRef, meRef, outboundVideoRef, pcRef, setLocalStream, sharing, speakingRef, toastRef],
  );

  return {
    devices,
    selectedMic,
    selectedCam,
    permission,
    cameraPermission,
    refreshDevices,
    queryPermission,
    setPermission,
    toggleMic,
    toggleCam,
    selectDevice,
  };
}