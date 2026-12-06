"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSession } from "@/hooks/useSession";
import { useToast } from "@/components/Toast";
import { callTransport, participantFrom, type CallTransport } from "@/lib/calls/transport";
import { iceServers, iceTransportPolicy, loadTurnServers, mediaMessage, openMedia, sameCall } from "@/lib/calls/media";
import { useCallPagehide } from "@/lib/calls/pagehide";
import { useIncomingCalls } from "@/lib/calls/useIncomingCalls";
import { createSpeakingWatcher } from "@/lib/calls/speaking";
import type {
  CallKind,
  CallMediaState,
  CallParticipant,
  CallSession,
  SignalKind,
  StartCallInput,
} from "@/lib/calls/types";
import { CallContext, type CallPhase, type CallValue, type PermissionState } from "./CallContext";
import { useParticipantAdmin } from "./useParticipantAdmin";
import { useScreenShare } from "./useScreenShare";
import { CallStage } from "./CallStage";

export function CallProvider({ children }: { children: ReactNode }) {
  const { profile } = useSession();
  const toast = useToast();

  const [phase, setPhase] = useState<CallPhase>("idle");
  const [call, setCall] = useState<CallSession | null>(null);
  const [incoming, setIncoming] = useState<CallSession | null>(null);
  const [kind, setKind] = useState<CallKind>("audio");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [remoteMedia, setRemoteMedia] = useState<Record<string, CallMediaState>>({});
  const [connectionStates, setConnectionStates] = useState<
    Record<string, RTCPeerConnectionState>
  >({});
  const [speaking, setSpeaking] = useState<string[]>([]);
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [mediaError, setMediaError] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMic, setSelectedMic] = useState("");
  const [selectedCam, setSelectedCam] = useState("");
  const [permission, setPermission] = useState<PermissionState>("unknown");
  const [cameraPermission, setCameraPermission] = useState<PermissionState>("unknown");
  const [draftTitle, setDraftTitle] = useState("");
  const [addingGuest, setAddingGuest] = useState(false);

  const transportRef = useRef<CallTransport | null>(null);
  const callRef = useRef<CallSession | null>(null);
  const phaseRef = useRef<CallPhase>("idle");
  const meRef = useRef<CallParticipant | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStream | null>(null);
  const outboundVideoRef = useRef<MediaStreamTrack | null>(null);
  const startInputRef = useRef<StartCallInput | null>(null);
  const incomingRef = useRef<CallSession | null>(null);
  const dismissedRef = useRef(new Set<string>());
  const pcRef = useRef(new Map<string, RTCPeerConnection>());
  const pendingIceRef = useRef(new Map<string, RTCIceCandidateInit[]>());
  const signalCursorRef = useRef(0);
  const pollRef = useRef<number | null>(null);
  const ringRef = useRef<number | null>(null);
  const incomingTimerRef = useRef<number | null>(null);
  const speakingRef = useRef(createSpeakingWatcher());
  const pcStartedRef = useRef(new Map<string, number>());
  const mediaStateRef = useRef<CallMediaState>({ micOn: true, camOn: true });
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const transport = useCallback((): CallTransport => {
    if (!transportRef.current) transportRef.current = callTransport();
    return transportRef.current;
  }, []);

  const setPhaseBoth = useCallback((next: CallPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const setCallBoth = useCallback((next: CallSession | null) => {
    callRef.current = next;
    setCall(next);
  }, []);

  const sendSignal = useCallback(
    async (to: string, signal: SignalKind, payload: unknown) => {
      const current = callRef.current;
      const me = meRef.current;
      if (!current || !me) return;
      try {
        await transport().signal(current.id, me.userId, to, signal, payload);
      } catch {
        /* un candidat perdu se rattrape à la renégociation suivante */
      }
    },
    [transport],
  );

  const broadcastMedia = useCallback(() => {
    for (const peerId of pcRef.current.keys()) {
      void sendSignal(peerId, "media", mediaStateRef.current);
    }
  }, [sendSignal]);

  const flushIce = useCallback(async (peerId: string) => {
    const pc = pcRef.current.get(peerId);
    if (!pc) return;
    const queued = pendingIceRef.current.get(peerId) ?? [];
    pendingIceRef.current.delete(peerId);
    for (const candidate of queued) {
      await pc.addIceCandidate(candidate).catch(() => undefined);
    }
  }, []);

  const createPeer = useCallback(
    (peerId: string): RTCPeerConnection => {
      const pc = new RTCPeerConnection({ iceServers: iceServers(), iceTransportPolicy: iceTransportPolicy() });
      const local = localRef.current;
      if (local) {
        for (const track of local.getTracks()) {
          if (track.kind === "video" && outboundVideoRef.current) {
            pc.addTrack(outboundVideoRef.current, local);
          } else {
            pc.addTrack(track, local);
          }
        }
      }
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignal(peerId, "ice", event.candidate.toJSON());
        }
      };
      pc.ontrack = (event) => {
        const stream = event.streams[0] ?? new MediaStream([event.track]);
        setRemoteStreams((current) => ({ ...current, [peerId]: stream }));
        speakingRef.current.watch(peerId, stream);
      };
      pc.onconnectionstatechange = () => {
        setConnectionStates((current) => ({ ...current, [peerId]: pc.connectionState }));
      };
      pcRef.current.set(peerId, pc);
      pcStartedRef.current.set(peerId, Date.now());
      void sendSignal(peerId, "media", mediaStateRef.current);
      return pc;
    },
    [sendSignal],
  );

  const handleSignal = useCallback(
    async (signal: { from: string; kind: SignalKind; payload: unknown }) => {
      if (signal.kind === "media") {
        const payload = signal.payload as Partial<CallMediaState>;
        setRemoteMedia((current) => ({
          ...current,
          [signal.from]: { micOn: payload.micOn !== false, camOn: payload.camOn !== false },
        }));
        return;
      }
      if (signal.kind === "offer") {
        let pc = pcRef.current.get(signal.from);
        // Une offre reçue sur une connexion déjà engagée (glare, ou reprise
        // après un échec) repart d'une connexion neuve : empiler deux
        // négociations sur la même paire laisse la seconde sans réponse.
        if (pc && (pc.signalingState !== "stable" || pc.connectionState === "failed")) {
          pc.close();
          pcRef.current.delete(signal.from);
          pcStartedRef.current.delete(signal.from);
          speakingRef.current.forget(signal.from);
          setRemoteStreams((streams) => {
            const next = { ...streams };
            delete next[signal.from];
            return next;
          });
          pc = undefined;
        }
        await loadTurnServers();
        pc = pc ?? createPeer(signal.from);
        if (pc.signalingState !== "stable") return;
        await pc.setRemoteDescription(signal.payload as RTCSessionDescriptionInit);
        await flushIce(signal.from);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSignal(signal.from, "answer", {
          type: answer.type,
          sdp: answer.sdp,
        });
        return;
      }
      if (signal.kind === "answer") {
        const pc = pcRef.current.get(signal.from);
        if (!pc || pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription(signal.payload as RTCSessionDescriptionInit);
        await flushIce(signal.from);
        return;
      }
      if (signal.kind === "ice") {
        const pc = pcRef.current.get(signal.from);
        const candidate = signal.payload as RTCIceCandidateInit;
        if (!pc || !candidate?.candidate) return;
        if (!pc.remoteDescription) {
          const queued = pendingIceRef.current.get(signal.from) ?? [];
          queued.push(candidate);
          pendingIceRef.current.set(signal.from, queued);
          return;
        }
        await pc.addIceCandidate(candidate).catch(() => undefined);
      }
    },
    [createPeer, flushIce, sendSignal],
  );

  const negotiate = useCallback(
    async (peerId: string) => {
      const pc = pcRef.current.get(peerId);
      if (!pc || pc.signalingState !== "stable") return;
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal(peerId, "offer", { type: offer.type, sdp: offer.sdp });
    },
    [sendSignal],
  );

  const syncPeers = useCallback(
    async (current: CallSession) => {
      const me = meRef.current;
      if (!me) return;
      const joined = current.participants.filter(
        (participant) => participant.state === "joined" && participant.userId !== me.userId,
      );
      for (const participant of joined) {
        if (me.userId >= participant.userId) continue;
        const pc = pcRef.current.get(participant.userId);
        if (!pc) {
          await loadTurnServers();
          createPeer(participant.userId);
          await negotiate(participant.userId);
          continue;
        }
        // Une offre perdue (ou un réseau qui change) ne doit pas laisser la
        // tuile sur « connexion… » indéfiniment : l'initiateur rejoue.
        const started = pcStartedRef.current.get(participant.userId) ?? Date.now();
        const stuck =
          pc.connectionState === "failed" ||
          ((pc.connectionState === "new" || pc.connectionState === "connecting") &&
            Date.now() - started > 12_000);
        if (!stuck) continue;
        pc.close();
        pcRef.current.delete(participant.userId);
        pcStartedRef.current.delete(participant.userId);
        speakingRef.current.forget(participant.userId);
        setRemoteStreams((streams) => {
          const next = { ...streams };
          delete next[participant.userId];
          return next;
        });
        await loadTurnServers();
        createPeer(participant.userId);
        await negotiate(participant.userId);
      }
      for (const [peerId, pc] of [...pcRef.current]) {
        if (!joined.some((participant) => participant.userId === peerId)) {
          pc.close();
          pcRef.current.delete(peerId);
          pcStartedRef.current.delete(peerId);
          speakingRef.current.forget(peerId);
          setRemoteStreams((streams) => {
            const next = { ...streams };
            delete next[peerId];
            return next;
          });
        }
      }
    },
    [createPeer, negotiate],
  );

  const stopEverything = useCallback(() => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    if (ringRef.current) window.clearTimeout(ringRef.current);
    if (incomingTimerRef.current) window.clearTimeout(incomingTimerRef.current);
    pollRef.current = null;
    ringRef.current = null;
    incomingTimerRef.current = null;
    for (const pc of pcRef.current.values()) pc.close();
    pcRef.current.clear();
    pcStartedRef.current.clear();
    pendingIceRef.current.clear();
    localRef.current?.getTracks().forEach((track) => track.stop());
    screenRef.current?.getTracks().forEach((track) => track.stop());
    localRef.current = null;
    screenRef.current = null;
    outboundVideoRef.current = null;
    signalCursorRef.current = 0;
    speakingRef.current.stop();
  }, []);

  const finish = useCallback(
    (message?: string) => {
      stopEverything();
      setCallBoth(null);
      incomingRef.current = null;
      setIncoming(null);
      setLocalStream(null);
      setScreenStream(null);
      setRemoteStreams({});
      setRemoteMedia({});
      setConnectionStates({});
      setSpeaking([]);
      setLevels({});
      setMicOn(true);
      setCamOn(true);
      setSharing(false);
      setMinimized(false);
      setStartedAt(null);
      setMediaError("");
      setDraftTitle("");
      startInputRef.current = null;
      setPhaseBoth("idle");
      if (message) toastRef.current(message);
    },
    [setCallBoth, setPhaseBoth, stopEverything],
  );

  const endForEveryone = useCallback(
    async (current: CallSession, me: string, action: "leave" | "end") => {
      try {
        await transport().action(current.id, action, me);
      } catch {
        /* le pair constatera le silence ; on ne bloque pas l'interface */
      }
    },
    [transport],
  );

  const hangUp = useCallback(() => {
    const current = callRef.current;
    const me = meRef.current;
    if (!current || !me) {
      const pending = incomingRef.current;
      if (pending && me) void transport().action(pending.id, "decline", me.userId).catch(() => undefined);
      if (pending) dismissedRef.current.add(pending.id);
      finish();
      return;
    }
    const closeForAll =
      current.scope === "direct" || (current.scope === "group" && current.createdBy === me.userId);
    void endForEveryone(current, me.userId, closeForAll ? "end" : "leave");
    finish(current.scope === "group" && !closeForAll ? "Tu as quitté l’appel." : "Appel terminé.");
  }, [endForEveryone, finish, transport]);

  const tick = useCallback(async () => {
    const current = callRef.current;
    const me = meRef.current;
    if (!current || !me) return;
    try {
      const fresh = await transport().get(current.id);
      if (!fresh) {
        finish("Appel terminé.");
        return;
      }
      if (fresh.status === "ended") {
        finish("Appel terminé.");
        return;
      }
      if (!sameCall(callRef.current, fresh)) {
        setCallBoth(fresh);
      }
      if (phaseRef.current === "outgoing" && fresh.participants.some((p) => p.userId !== me.userId && p.state === "joined")) {
        setPhaseBoth("active");
        setStartedAt(Date.now());
        if (ringRef.current) {
          window.clearTimeout(ringRef.current);
          ringRef.current = null;
        }
      }
      const signals = await transport().signals(current.id, me.userId, signalCursorRef.current);
      for (const signal of signals) {
        try {
          await handleSignal(signal);
        } catch {
          /* une enveloppe illisible ne bloque pas les suivantes */
        }
        signalCursorRef.current = Math.max(signalCursorRef.current, signal.id);
      }
      await syncPeers(fresh);
    } catch {
      /* réseau instable : le prochain tour réessaie */
    }
  }, [finish, handleSignal, setCallBoth, setPhaseBoth, syncPeers, transport]);

  const startPolling = useCallback(
    (callId: string) => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      void (async () => {
        signalCursorRef.current = 0;
        await tick();
        if (callRef.current?.id !== callId) return;
        pollRef.current = window.setInterval(() => {
          if (callRef.current?.id === callId) void tick();
        }, 700);
      })();
    },
    [tick],
  );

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
      // ne doit pas effacer l'état du micro, déjà lisible.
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

  const requestMedia = useCallback(
    async (wanted: CallKind): Promise<MediaStream | null> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError(mediaMessage(new Error("unsupported"), wanted));
        setPhaseBoth("denied");
        return null;
      }
      localRef.current?.getTracks().forEach((track) => track.stop());
      try {
        const opened = await openMedia(wanted);
        const stream = opened.stream;
        if (opened.withoutCamera) {
          setCamOn(false);
          toastRef.current("Aucune caméra trouvée : l’appel continue en audio.", "err");
        }
        localRef.current = stream;
        const nextMic = stream.getAudioTracks().some((track) => track.enabled);
        const nextCam = stream.getVideoTracks().some((track) => track.enabled);
        mediaStateRef.current = { micOn: nextMic, camOn: nextCam };
        setLocalStream(stream);
        setMicOn(nextMic);
        setCamOn(nextCam);
        setPermission("granted");
        setMediaError("");
        await refreshDevices();
        if (stream.getAudioTracks().length) {
          speakingRef.current.watch(meRef.current?.userId ?? "me", stream);
        }
        speakingRef.current.start((ids, snapshot) => {
          setSpeaking(ids);
          setLevels(snapshot);
        });
        return stream;
      } catch (error) {
        setMediaError(mediaMessage(error, wanted));
        setPermission((current) => (current === "unknown" ? "prompt" : current));
        setPhaseBoth("denied");
        return null;
      }
    },
    [refreshDevices, setPhaseBoth],
  );

  const connect = useCallback(
    async (input: StartCallInput, incomingCall: CallSession | null) => {
      const me = meRef.current;
      if (!me) return;
      const stream = await requestMedia(input.kind);
      if (!stream) return;
      try {
        const session = incomingCall
          ? await transport().action(incomingCall.id, "join", me.userId)
          : await transport().start({
              ...input,
              me: me.userId,
              meName: me.name,
              mePseudo: me.pseudo,
              meAvatarColor: me.avatarColor,
            });
        if (!session) {
          finish("Appel introuvable.");
          return;
        }
        setCallBoth(session);
        setMinimized(false);
        const alreadyActive = session.status === "active" || incomingCall !== null;
        setPhaseBoth(alreadyActive ? "active" : "outgoing");
        if (alreadyActive) setStartedAt(Date.now());
        incomingRef.current = null;
        setIncoming(null);
        startPolling(session.id);
        if (!alreadyActive) {
          ringRef.current = window.setTimeout(() => {
            if (phaseRef.current === "outgoing") {
              const current = callRef.current;
              if (current) void transport().action(current.id, "end", me.userId);
              finish("Sans réponse.");
            }
          }, 60_000);
        }
      } catch (error) {
        finish();
        toastRef.current(error instanceof Error ? error.message : "Appel impossible.", "err");
      }
    },
    [finish, requestMedia, setCallBoth, setPhaseBoth, startPolling, transport],
  );

  const begin = useCallback(
    (input: StartCallInput) => {
      if (!profile?.id) {
        toastRef.current("Connecte-toi pour appeler.", "err");
        return;
      }
      if (phaseRef.current !== "idle") {
        toastRef.current("Un appel est déjà en cours.", "err");
        return;
      }
      const me = participantFrom(profile);
      if (!me) return;
      meRef.current = me;
      startInputRef.current = input;
      setDraftTitle(input.title);
      setKind(input.kind);
      setMediaError("");
      setMinimized(false);
      void queryPermission();
      setPhaseBoth("lobby");
    },
    [profile, queryPermission, setPhaseBoth],
  );

  const allowAndStart = useCallback(() => {
    const input = startInputRef.current;
    if (!input) return;
    void connect(input, null);
  }, [connect]);

  const acceptIncoming = useCallback(() => {
    const target = incomingRef.current;
    const me = meRef.current;
    if (!target || !me) return;
    setKind(target.kind);
    startInputRef.current = {
      scope: target.scope,
      kind: target.kind,
      contextId: target.contextId,
      title: target.title,
    };
    void connect(
      {
        scope: target.scope,
        kind: target.kind,
        contextId: target.contextId,
        title: target.title,
      },
      target,
    );
  }, [connect]);

  const declineIncoming = useCallback(() => {
    const target = incomingRef.current;
    const me = meRef.current;
    if (target) {
      dismissedRef.current.add(target.id);
      if (me) void transport().action(target.id, "decline", me.userId).catch(() => undefined);
    }
    if (incomingTimerRef.current) window.clearTimeout(incomingTimerRef.current);
    incomingRef.current = null;
    setIncoming(null);
    setPhaseBoth("idle");
    toastRef.current("Appel refusé.");
  }, [setPhaseBoth, transport]);

  const retryMedia = useCallback(() => {
    const input = startInputRef.current;
    const target = incomingRef.current;
    if (target) {
      void connect(
        {
          scope: target.scope,
          kind: target.kind,
          contextId: target.contextId,
          title: target.title,
        },
        target,
      );
    } else if (input) {
      void connect(input, null);
    }
  }, [connect]);

  const dismiss = useCallback(() => {
    if (phaseRef.current === "denied" || phaseRef.current === "error") {
      finish();
    }
  }, [finish]);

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
  }, [broadcastMedia, micOn]);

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
  }, [broadcastMedia, camOn]);

  const { toggleShare } = useScreenShare({
    kind, sharing, screenRef, localRef, outboundVideoRef, pcRef,
    setScreenStream, setSharing, toastRef,
  });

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
    [sharing],
  );

  const minimize = useCallback(() => {
    if (phaseRef.current === "active" || phaseRef.current === "outgoing") setMinimized(true);
  }, []);
  const restore = useCallback(() => setMinimized(false), []);

  const { addParticipant, removeParticipant } = useParticipantAdmin({
    callRef, meRef, toastRef, pcRef, pcStartedRef, pendingIceRef, speakingRef,
    setRemoteStreams, setRemoteMedia, setConnectionStates, setAddingGuest,
    setCallBoth, transport,
  });

  useIncomingCalls({
    profile,
    phase,
    transport,
    setPhase: setPhaseBoth,
    setIncoming,
    setKind,
    incomingRef,
    meRef,
    dismissedRef,
    timerRef: incomingTimerRef,
  });

  useCallPagehide(callRef, meRef);

  useEffect(() => () => stopEverything(), [stopEverything]);

  const me = participantFrom(profile);
  const value: CallValue = {
    phase,
    call,
    incoming,
    kind,
    me,
    localStream,
    screenStream,
    remoteStreams,
    remoteMedia,
    connectionStates,
    speaking,
    levels,
    micOn,
    camOn,
    sharing,
    minimized,
    startedAt,
    mediaError,
    draftTitle,
    devices,
    selectedMic,
    selectedCam,
    permission,
    cameraPermission,
    canManageGuests: Boolean(call && me && call.createdBy === me.userId && phase !== "idle"),
    addingGuest,
    begin,
    allowAndStart,
    acceptIncoming,
    declineIncoming,
    retryMedia,
    hangUp,
    dismiss,
    toggleMic,
    toggleCam,
    toggleShare,
    minimize,
    restore,
    selectDevice,
    addParticipant,
    removeParticipant,
  };

  return (
    <CallContext.Provider value={value}>
      {children}
      <CallStage />
    </CallContext.Provider>
  );
}
