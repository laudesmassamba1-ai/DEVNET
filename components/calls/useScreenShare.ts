"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { CallMediaState } from "@/lib/calls/types";
import { captureProblem, closeFile, openFile, openScreen, screenSupport } from "@/lib/media-kit/capture";
import { Mixer } from "@/lib/media-kit/mixer";
import { senderOf, setCeilings } from "@/lib/media-kit/quality";
import { cardColors } from "@/lib/media-kit/card";

type Ref<T> = { current: T };

type ScreenShareDeps = {
  sharing: boolean;
  camOn: boolean;
  localStream: MediaStream | null;
  title: string;
  name: string;
  screenRef: Ref<MediaStream | null>;
  localRef: Ref<MediaStream | null>;
  outboundVideoRef: Ref<MediaStreamTrack | null>;
  pcRef: Ref<Map<string, RTCPeerConnection>>;
  mediaStateRef: Ref<CallMediaState>;
  setScreenStream: Dispatch<SetStateAction<MediaStream | null>>;
  setSharing: Dispatch<SetStateAction<boolean>>;
  toastRef: Ref<(message: string, kind?: "ok" | "err") => void>;
  broadcastMedia: () => void;
};

/**
 * Montrer son écran ou un fichier pendant un appel, audio compris.
 *
 * La caméra ne disparaît pas : elle passe dans un coin de l'image partagée.
 * Tout passe par la piste vidéo déjà négociée, donc sans coupure.
 */
export function useScreenShare({
  sharing,
  camOn,
  localStream,
  title,
  name,
  screenRef,
  localRef,
  outboundVideoRef,
  pcRef,
  mediaStateRef,
  setScreenStream,
  setSharing,
  toastRef,
  broadcastMedia,
}: ScreenShareDeps) {
  const [picking, setPicking] = useState(false);
  const mixer = useRef<Mixer | null>(null);
  const file = useRef<HTMLImageElement | HTMLVideoElement | null>(null);

  const replace = useCallback(
    async (kind: "audio" | "video", track: MediaStreamTrack | null) => {
      for (const pc of pcRef.current.values()) {
        await senderOf(pc, kind)?.replaceTrack(track).catch(() => undefined);
        void setCeilings(pc, { peers: pcRef.current.size });
      }
    },
    [pcRef],
  );

  const tell = useCallback(
    (on: boolean) => {
      setSharing(on);
      mediaStateRef.current = { ...mediaStateRef.current, sharing: on };
      broadcastMedia();
    },
    [broadcastMedia, mediaStateRef, setSharing],
  );

  const release = useCallback(() => {
    mixer.current?.close();
    mixer.current = null;
    if (file.current) closeFile(file.current);
    file.current = null;
    screenRef.current?.getTracks().forEach((track) => track.stop());
    screenRef.current = null;
  }, [screenRef]);

  const stopShare = useCallback(async () => {
    if (!mixer.current) return;
    release();
    setScreenStream(null);
    tell(false);
    const camera = localRef.current?.getVideoTracks()[0] ?? null;
    outboundVideoRef.current = camera;
    await replace("video", camera);
    await replace("audio", localRef.current?.getAudioTracks()[0] ?? null);
  }, [localRef, outboundVideoRef, release, replace, setScreenStream, tell]);

  const show = useCallback(
    (source: MediaStream | HTMLImageElement | HTMLVideoElement) => {
      release();
      const local = localRef.current;
      const camera = mediaStateRef.current.camOn ? (local?.getVideoTracks()[0] ?? null) : null;
      const next = new Mixer(
        { title, name, ...cardColors() },
        {
          video: (track) => {
            if (!track || mixer.current !== next) return;
            outboundVideoRef.current = track;
            setScreenStream(new MediaStream([track]));
            void replace("video", track);
          },
          audio: (track) => {
            if (mixer.current === next) void replace("audio", track);
          },
        },
      );
      mixer.current = next;
      if (source instanceof MediaStream) {
        screenRef.current = source;
        const [image] = source.getVideoTracks();
        image.addEventListener("ended", () => void stopShare());
        next.setMain(image);
        if (source.getAudioTracks().length > 0) next.setExtra(source);
      } else {
        file.current = source;
        next.setMain(source);
        if (source instanceof HTMLVideoElement) next.setExtra(source);
      }
      next.setCamera(camera);
      next.setMic(local?.getAudioTracks()[0] ?? null);
      next.setScene("duo");
      tell(true);
    },
    [localRef, mediaStateRef, name, outboundVideoRef, release, replace, screenRef, setScreenStream, stopShare, tell, title],
  );

  const toggleShare = useCallback(async () => {
    if (sharing) return stopShare();
    if (screenSupport() !== "oui") return setPicking(true);
    try {
      show(await openScreen());
    } catch (error) {
      toastRef.current(captureProblem(error, "ecran"), "err");
    }
  }, [sharing, show, stopShare, toastRef]);

  const shareFile = useCallback(
    async (chosen: File) => {
      setPicking(false);
      try {
        show(await openFile(chosen));
      } catch (error) {
        toastRef.current(captureProblem(error, "fichier"), "err");
      }
    },
    [show, toastRef],
  );

  // La caméra coupée, rouverte ou changée se met à jour dans l'incrustation.
  useEffect(() => {
    if (sharing) mixer.current?.setCamera(camOn ? (localStream?.getVideoTracks()[0] ?? null) : null);
  }, [sharing, camOn, localStream]);

  // L'appel s'est terminé pendant un partage : la régie se ferme avec lui.
  useEffect(() => {
    if (!localStream) release();
  }, [localStream, release]);

  const closePicker = useCallback(() => setPicking(false), []);
  return { toggleShare, shareFile, picking, closePicker };
}
