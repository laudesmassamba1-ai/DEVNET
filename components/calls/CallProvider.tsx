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
import { hasTurnServers, iceServers, iceTransportPolicy, loadTurnServers, lowerPlayoutDelay, mediaMessage, openMedia, sameCall } from "@/lib/calls/media";
import { setCeilings, tuned } from "@/lib/media-kit/quality";
import { haptic } from "@/lib/haptics";
import { takeAnswer } from "@/lib/calls/answer";
import { callsWork, openExternal } from "@/lib/desktop";
import { news, onNews } from "@/lib/news";
import { hold, keepAwake } from "@/lib/native";
import { loop, play } from "@/lib/sounds";
import { useCallPagehide } from "@/lib/calls/pagehide";
import { useIncomingCalls } from "@/lib/calls/useIncomingCalls";
import { createSpeakingWatcher } from "@/lib/calls/speaking";
import { Voices } from "@/lib/calls/voices";
import {
  closesForAll,
  type CallKind,
  type CallMediaState,
  type CallParticipant,
  type CallSession,
  type SignalKind,
  type StartCallInput,
} from "@/lib/calls/types";
import { CallContext, type CallPhase, type CallValue } from "./CallContext";
import { useParticipantAdmin } from "./useParticipantAdmin";
import { useScreenShare } from "./useScreenShare";
import { useCallDevices } from "./useCallDevices";
import { CallStage } from "./CallStage";

/**
 * L'empreinte DTLS distingue une renégociation d'une paire neuve.
 *
 * Une offre qui conserve la même empreinte peut être appliquée à la
 * connexion existante (redémarrage ICE, piste ajoutée). Une empreinte
 * différente vient d'un nouveau `RTCPeerConnection` : réutiliser l'ancien
 * laisserait deux transports DTLS face à face, et l’appel resterait noir.
 */
function sdpFingerprint(sdp?: string | null): string {
  const match = /a=fingerprint:([^\r\n]+)/.exec(sdp ?? "");
  return match?.[1]?.trim() ?? "";
}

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
  const [draftTitle, setDraftTitle] = useState("");
  const [addingGuest, setAddingGuest] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [selectedOut, setSelectedOut] = useState("");
  const [voices] = useState(() => new Voices(setSoundBlocked));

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
  /** Relance la boucle de l'appel sans attendre son prochain tour. */
  const wakeRef = useRef<() => void>(() => undefined);
  const wokenRef = useRef(false);
  const ringRef = useRef<number | null>(null);
  const incomingTimerRef = useRef<number | null>(null);
  const speakingRef = useRef(createSpeakingWatcher());
  const pcStartedRef = useRef(new Map<string, number>());
  const mediaStateRef = useRef<CallMediaState>({ micOn: true, camOn: true, sharing: false });
  const tickBusyRef = useRef(false);
  /** Après un premier échec, on ne tente plus que le relais : c’est le
   *  seul chemin qui traverse deux réseaux domestiques ou mobiles. */
  const forceRelayRef = useRef(false);
  const relayTriedRef = useRef(false);
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  /* Les identifiants TURN sont courts et changent d'heure en heure. Les
     charger à l'ouverture de l'application évite de découvrir tard, au
     milieu d'une négociation, qu'il n'existe encore qu'un serveur STUN. */
  useEffect(() => {
    void loadTurnServers();
  }, []);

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

  const {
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
    facing,
    flipCamera,
  } = useCallDevices({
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
  });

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
    (peerId: string, offering: boolean): RTCPeerConnection => {
      const pc = new RTCPeerConnection({
        iceServers: iceServers(),
        iceTransportPolicy: forceRelayRef.current ? "relay" : iceTransportPolicy(),
        // Huit candidats préparés d’avance : la première offre n’attend
        // plus la collecte STUN/TURN avant de partir.
        iceCandidatePoolSize: 8,
        bundlePolicy: "max-bundle",
        rtcpMuxPolicy: "require",
      });
      const local = localRef.current;
      if (local) {
        for (const track of local.getAudioTracks()) pc.addTrack(track, local);
        const image = outboundVideoRef.current ?? local.getVideoTracks()[0];
        if (image) pc.addTrack(image, local);
        // Une place pour l'image, même vide : partager son écran pendant un
        // appel audio ne redemande alors aucune négociation.
        else if (offering) pc.addTransceiver("video", { direction: "sendrecv", streams: [local] });
      }
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignal(peerId, "ice", event.candidate.toJSON());
        }
      };
      const inbound = new MediaStream();
      pc.ontrack = (event) => {
        lowerPlayoutDelay(event.receiver);
        inbound.addTrack(event.track);
        const stream = event.streams[0] ?? new MediaStream(inbound.getTracks());
        setRemoteStreams((current) => ({ ...current, [peerId]: stream }));
        speakingRef.current.watch(peerId, stream);
      };
      pc.onconnectionstatechange = () => {
        setConnectionStates((current) => ({ ...current, [peerId]: pc.connectionState }));
        if (pc.connectionState === "connected") pcStartedRef.current.set(peerId, Date.now());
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
          [signal.from]: {
            micOn: payload.micOn !== false,
            camOn: payload.camOn !== false,
            sharing: payload.sharing === true,
          },
        }));
        return;
      }
      if (signal.kind === "offer") {
        let pc = pcRef.current.get(signal.from);
        const offer = signal.payload as RTCSessionDescriptionInit;
        const previous = pc?.remoteDescription?.sdp ?? "";
        const fingerprint = sdpFingerprint(offer.sdp);
        // Même empreinte : c’est une renégociation ou un redémarrage ICE,
        // la connexion existante doit la recevoir. Empreinte différente :
        // l’autre côté a créé une paire neuve (reprise, changement de
        // réseau), l’ancienne ne peut plus lui répondre.
        const freshPair = Boolean(
          pc &&
            previous &&
            fingerprint &&
            fingerprint !== sdpFingerprint(previous),
        );
        if (pc && pc.signalingState === "have-local-offer") return;
        if (pc && (pc.signalingState === "closed" || freshPair)) {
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
        pc = pc ?? createPeer(signal.from, false);
        if (pc.signalingState !== "stable") return;
        await pc.setRemoteDescription(tuned(offer));
        await flushIce(signal.from);
        for (const line of pc.getTransceivers()) {
          if (line.receiver.track.kind !== "video" || line.direction !== "recvonly") continue;
          line.direction = "sendrecv";
          if (localRef.current) line.sender.setStreams?.(localRef.current);
          await line.sender.replaceTrack(outboundVideoRef.current).catch(() => undefined);
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        void setCeilings(pc, { peers: pcRef.current.size });
        await sendSignal(signal.from, "answer", {
          type: answer.type,
          sdp: answer.sdp,
        });
        return;
      }
      if (signal.kind === "answer") {
        const pc = pcRef.current.get(signal.from);
        if (!pc || pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription(tuned(signal.payload as RTCSessionDescriptionInit));
        await flushIce(signal.from);
        void setCeilings(pc, { peers: pcRef.current.size });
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
    async (peerId: string, iceRestart = false) => {
      const pc = pcRef.current.get(peerId);
      if (!pc || pc.signalingState !== "stable") return;
      const offer = await pc.createOffer({ iceRestart });
      await pc.setLocalDescription(offer);
      void setCeilings(pc, { peers: pcRef.current.size });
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
          createPeer(participant.userId, true);
          await negotiate(participant.userId);
          continue;
        }
        // Une offre perdue (ou un réseau qui change) ne doit pas laisser la
        // tuile sur « connexion… » indéfiniment. On redémarre ICE sur la
        // même paire : fermer la connexion pour la recréer laissait l’autre
        // côté répondre depuis un transport DTLS périmé, et les deux tuiles
        // restaient noires alors que les candidats relay circulaient.
        const started = pcStartedRef.current.get(participant.userId) ?? Date.now();
        // Huit secondes suffisent pour un établissement direct entre
        // continents ; au-delà, le relais est plus rapide que l’attente.
        // Après une première bascule, on laisse douze secondes au relais.
        const limit = relayTriedRef.current ? 12_000 : 5_000;
        const stuck =
          pc.connectionState === "failed" ||
          ((pc.connectionState === "new" || pc.connectionState === "connecting") &&
            Date.now() - started > limit);
        if (!stuck) continue;
        // Premier échec : paire neuve, relais uniquement. C’est le chemin
        // qui fonctionne entre deux réseaux différents (CGNAT, mobile,
        // continents). L’empreinte DTLS change, donc l’autre côté recrée
        // aussi sa paire au lieu de répondre depuis l’ancienne.
        if (!relayTriedRef.current && hasTurnServers()) {
          relayTriedRef.current = true;
          forceRelayRef.current = true;
          pc.close();
          pcRef.current.delete(participant.userId);
          pcStartedRef.current.delete(participant.userId);
          pendingIceRef.current.delete(participant.userId);
          speakingRef.current.forget(participant.userId);
          setRemoteStreams((streams) => {
            const next = { ...streams };
            delete next[participant.userId];
            return next;
          });
          await loadTurnServers();
          createPeer(participant.userId, true);
          await negotiate(participant.userId);
          continue;
        }
        // Ensuite, on garde la même paire et on redémarre ICE : une
        // recréation en boucle empêcherait la négociation d’aboutir.
        pcStartedRef.current.set(participant.userId, Date.now());
        pc.restartIce();
        await negotiate(participant.userId, true);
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
    if (pollRef.current) window.clearTimeout(pollRef.current);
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
    relayTriedRef.current = false;
    forceRelayRef.current = false;
    speakingRef.current.stop();
    voices.stop();
  }, [voices]);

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
    const closeForAll = closesForAll(current, me.userId);
    void endForEveryone(current, me.userId, closeForAll ? "end" : "leave");
    finish(current.scope === "vocal" ? undefined : closeForAll ? "Appel terminé." : "Tu as quitté l’appel.");
  }, [endForEveryone, finish, transport]);

  const tick = useCallback(async () => {
    const current = callRef.current;
    const me = meRef.current;
    if (!current || !me) return;
    // Un tour peut durer plus de 700 ms : sans ce verrou, deux lectures
    // concurrentes rejouent les mêmes offres et créent deux paires.
    if (tickBusyRef.current) return;
    tickBusyRef.current = true;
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
    } finally {
      tickBusyRef.current = false;
    }
  }, [finish, handleSignal, setCallBoth, setPhaseBoth, syncPeers, transport]);

  const inCall = phase === "active" || phase === "outgoing";
  useEffect(() => (inCall ? onNews("call", () => wakeRef.current()) : undefined), [inCall]);

  const startPolling = useCallback(
    (callId: string) => {
      if (pollRef.current) window.clearTimeout(pollRef.current);
      void (async () => {
        signalCursorRef.current = 0;
        await tick();
        if (callRef.current?.id !== callId) return;
        // Pendant la négociation, chaque tour de 700 ms ajoutait jusqu’à
        // une seconde au démarrage (offre, réponse, ICE). On sonde vite
        // tant que la paire n’est pas établie, puis on ralentit : une
        // conversation active n’a pas besoin de six requêtes par seconde.
        const loop = async () => {
          if (callRef.current?.id !== callId) return;
          await tick();
          if (callRef.current?.id !== callId) return;
          const connected =
            pcRef.current.size > 0 &&
            [...pcRef.current.values()].every(
              (pc) => pc.connectionState === "connected",
            );
          // Ligne ouverte : on est prévenu à chaque enveloppe, la relecture
          // n'est plus qu'un filet.
          const lined = news().wired;
          // Seul dans un canal vocal, rien ne presse : quelqu'un entrera peut-être dans une heure.
          const room = callRef.current;
          const waiting = room?.scope === "vocal" && !room.participants.some((one) => one.state === "joined" && one.userId !== meRef.current?.userId);
          const wait = waiting ? (lined ? 12_000 : 3_000) : connected ? (lined ? 12_000 : 1_500) : lined ? 1_000 : 300;
          if (pollRef.current) window.clearTimeout(pollRef.current);
          pollRef.current = window.setTimeout(loop, wokenRef.current ? 0 : wait);
          wokenRef.current = false;
        };
        wakeRef.current = () => {
          // Un tour est déjà en route : il en refera un juste après.
          if (tickBusyRef.current) {
            wokenRef.current = true;
            return;
          }
          if (pollRef.current) window.clearTimeout(pollRef.current);
          pollRef.current = window.setTimeout(loop, 0);
        };
        pollRef.current = window.setTimeout(loop, 250);
      })();
    },
    [tick],
  );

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
        mediaStateRef.current = { micOn: nextMic, camOn: nextCam, sharing: false };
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
    [refreshDevices, setPermission, setPhaseBoth],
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
      if (!callsWork()) {
        void openExternal(window.location.href);
        toastRef.current("Appelle depuis ton navigateur : la page vient de s'y ouvrir.");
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
    if (!callsWork()) {
      dismissedRef.current.add(target.id);
      incomingRef.current = null;
      setIncoming(null);
      setPhaseBoth("idle");
      void openExternal(`${window.location.origin}/messages?call=${target.id}`);
      toastRef.current("L'appel s'ouvre dans ton navigateur.");
      return;
    }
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
  }, [connect, setPhaseBoth]);

  /* « Répondre » a déjà été touché dans la notification : on décroche. */
  useEffect(() => {
    if (phase === "incoming" && incoming && takeAnswer(incoming.id)) acceptIncoming();
  }, [acceptIncoming, incoming, phase]);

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

  const { toggleShare, shareFile, picking, closePicker } = useScreenShare({
    sharing, camOn, localStream, screenRef, localRef, outboundVideoRef, pcRef, mediaStateRef,
    setScreenStream, setSharing, toastRef, broadcastMedia,
    title: call?.title ?? "", name: profile?.prenom ?? "",
  });

  /* Les voix ne dépendent pas des tuiles : réduire l'appel ne les coupe pas. */
  useEffect(() => voices.sync(remoteStreams), [remoteStreams, voices]);
  useEffect(() => () => voices.stop(), [voices]);
  const selectOutput = useCallback(
    async (deviceId: string) => {
      try {
        await voices.route(deviceId);
        setSelectedOut(deviceId);
      } catch {
        toastRef.current("Impossible de passer sur cette sortie.", "err");
      }
    },
    [voices],
  );

  /* Ce que l'appel fait entendre et sentir : l'attente, la réponse, la fin. */
  const heardRef = useRef<CallPhase>("idle");
  useEffect(() => {
    const before = heardRef.current;
    heardRef.current = phase;
    if (phase === "active" && before !== "active") {
      play("decroche");
      haptic("connect");
    }
    if (phase === "idle" && (before === "active" || before === "outgoing")) {
      play("raccroche");
      haptic("end");
    }
    if (phase !== "outgoing") return;
    const tone = loop("attente");
    tone.start();
    return () => tone.stop();
  }, [phase]);

  const talking = phase === "active" || phase === "outgoing";
  useEffect(() => {
    if (!talking) return;
    const sleep = keepAwake();
    const release = hold(kind);
    return () => {
      sleep();
      release();
    };
  }, [talking, kind]);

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
    canManageGuests: Boolean(call && me && call.scope !== "vocal" && call.createdBy === me.userId && phase !== "idle"),
    addingGuest,
    soundBlocked,
    enableSound: voices.play,
    selectedOut,
    selectOutput,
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
    shareFile,
    picking,
    closePicker,
    facing,
    flipCamera,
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
