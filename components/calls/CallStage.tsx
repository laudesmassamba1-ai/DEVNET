"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { PresentSheet } from "@/components/PresentSheet";
import { goDark, native } from "@/lib/native";
import type { CallParticipant, CallSession } from "@/lib/calls/types";
import { ParticipantsSheet, useDialogEscape } from "./ParticipantsSheet";
import { useCall } from "./CallContext";
import { canPickOutput } from "@/lib/calls/voices";

function clock(startedAt: number | null): string {
  if (!startedAt) return "En attente";
  const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

const subscribeNoop = () => () => undefined;
const getMounted = () => true;
const getServerMounted = () => false;

function useMounted(): boolean {
  return useSyncExternalStore(subscribeNoop, getMounted, getServerMounted);
}

function useElapsed(startedAt: number | null): string {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!startedAt) return () => undefined;
      const timer = window.setInterval(notify, 1000);
      return () => window.clearInterval(timer);
    },
    [startedAt],
  );
  const snapshot = useCallback(() => clock(startedAt), [startedAt]);
  return useSyncExternalStore(subscribe, snapshot, () => clock(null));
}

function otherParticipants(call: CallSession | null, meId: string | undefined): CallParticipant[] {
  return (call?.participants ?? []).filter((participant) => participant.userId !== meId);
}

/** Un anneau à douze lobes : il tourne lentement tant que ça sonne. */
const RING = Array.from({ length: 145 }, (_, i) => {
  const angle = (i / 144) * Math.PI * 2;
  const reach = 90 + Math.cos(angle * 12) * 5;
  return `${i ? "L" : "M"}${(100 + Math.cos(angle) * reach).toFixed(2)} ${(100 + Math.sin(angle) * reach).toFixed(2)}`;
}).join("") + "Z";

function Control({
  label,
  icon,
  onClick,
  pressed,
  off,
  danger,
  good,
}: {
  label: string;
  icon: Parameters<typeof Icon>[0]["name"];
  onClick: () => void;
  pressed?: boolean;
  off?: boolean;
  danger?: boolean;
  good?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`call-control ${danger ? "call-control--danger" : ""} ${good ? "call-control--good" : ""} ${off ? "call-control--off" : ""}`}
    >
      <span className="call-control__rond"><Icon name={icon} size={24} strokeWidth={1.9} /></span>
      <span className="call-control__label">{label}</span>
    </button>
  );
}

function Tile({
  participant,
  stream,
  local,
  video,
  micOn,
  camOn,
  sharing,
  mirror,
  speaking,
  connection,
  awaiting,
  onFlip,
}: {
  participant: CallParticipant;
  stream: MediaStream | null;
  local: boolean;
  video: boolean;
  micOn: boolean;
  camOn: boolean;
  /** Un écran ou un fichier : l'image se montre entière. */
  sharing: boolean;
  mirror: boolean;
  speaking: boolean;
  connection?: RTCPeerConnectionState;
  awaiting?: boolean;
  onFlip?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [hasVideo, setHasVideo] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const track = stream?.getVideoTracks()[0];
    // L'image seule : la voix sort de `lib/calls/voices.ts`.
    element.srcObject = track ? new MediaStream([track]) : null;
    element.muted = true;
    const update = () => setHasVideo(Boolean(track && !track.muted));
    const play = () => void element.play().catch(() => undefined);
    update();
    if (track) play();
    track?.addEventListener("mute", update);
    track?.addEventListener("unmute", update);
    element.addEventListener("loadedmetadata", play);
    return () => {
      element.removeEventListener("loadedmetadata", play);
      track?.removeEventListener("mute", update);
      track?.removeEventListener("unmute", update);
    };
  }, [stream]);

  const showVideo = Boolean(stream) && hasVideo && (sharing || (video && camOn));

  return (
    <div
      className="call-tile"
      data-audio={!video && !sharing}
      data-sharing={sharing}
      data-speaking={speaking}
      data-local={local}
    >
      <video
        ref={ref}
        autoPlay
        playsInline
        muted
        className={`call-tile__video ${
          local && video && mirror ? "call-tile__video--mirror" : ""
        }`}
        style={showVideo ? undefined : { visibility: "hidden" }}
      />
      {!showVideo ? (
        <div className="call-tile__fallback">
          <span className={awaiting ? "call-ringing" : undefined}>
            {awaiting ? <svg viewBox="0 0 200 200" aria-hidden="true"><path d={RING} /></svg> : null}
            <Avatar name={participant.name} handle={participant.pseudo} color={participant.avatarColor} src={participant.avatarUrl} px={awaiting ? 128 : 104} />
          </span>
          {awaiting ? <span className="call-tile__status">Appel en cours…</span> : null}
        </div>
      ) : null}
      {onFlip && showVideo ? (
        <button type="button" className="call-flip" aria-label="Changer de caméra" data-haptic="medium" onClick={onFlip}>
          <Icon name="refresh" size={17} />
        </button>
      ) : null}
      <div className="call-tile__shade">
        <span className="call-tile__name">
          {participant.name}
          {sharing ? " · partage" : local ? " (toi)" : ""}
        </span>
        <span className={`call-tile__status ${micOn ? "" : "call-warn"}`}>
          {local ? (
            <>
              {!micOn ? <Icon name="mic-off" size={12} /> : null}
              {micOn ? "micro ouvert" : "micro coupé"}
            </>
          ) : !micOn ? (
            <>
              <Icon name="mic-off" size={12} />
              micro coupé
            </>
          ) : (
            <>
              {connection === "connected" ? (
                <span className="call-mini__dot" aria-hidden="true" />
              ) : null}
              {connection === "failed"
                ? "connexion instable"
                : connection === "disconnected"
                  ? "reconnexion…"
                  : connection === "connected"
                    ? "en ligne"
                    : "connexion…"}
            </>
          )}
        </span>
      </div>
    </div>
  );
}

function Incoming({ call, kind }: { call: CallSession; kind: "audio" | "video" }) {
  const { acceptIncoming, declineIncoming, me } = useCall();
  const peer = otherParticipants(call, me?.userId)[0];
  const group = call.scope !== "direct";
  return (
    <div className="call-screen flex min-h-0 flex-1 flex-col items-center justify-center gap-6">
      <p className="call-eyebrow call-muted text-11">
        {group ? "Appel de groupe entrant" : kind === "video" ? "Appel vidéo entrant" : "Appel audio entrant"}
      </p>
      <div className="call-ringing">
        <svg viewBox="0 0 200 200" aria-hidden="true"><path d={RING} /></svg>
        <Avatar
          name={group ? call.title : peer?.name ?? call.title} handle={group ? undefined : peer?.pseudo}
          color={peer?.avatarColor}
          src={peer?.avatarUrl}
          px={128}
        />
      </div>
      <div className="text-center">
        <h1 className="call-card__title" tabIndex={-1}>
          {group ? call.title : peer?.name ?? call.title}
        </h1>
        <p className="call-muted mt-2 text-sm">
          {group
            ? `${call.participants.filter((participant) => participant.state === "invited").length} personne(s) invitée(s)`
            : `@${peer?.pseudo ?? "devnet"}`}
        </p>
      </div>
      <p className="call-muted max-w-sm text-center text-12 leading-relaxed">
        Ton micro {kind === "video" ? "et ta caméra seront demandés" : "sera demandé"} après
        avoir répondu. Rien n’est enregistré.
      </p>
      <div className="flex items-start justify-center gap-20">
        <Control label="Refuser" icon="phone-off" onClick={declineIncoming} danger />
        <Control label="Répondre" icon={kind === "video" ? "video" : "phone"} onClick={acceptIncoming} good />
      </div>
    </div>
  );
}

function PermissionRow({
  icon,
  title,
  state,
}: {
  icon: "mic" | "video";
  title: string;
  state: "granted" | "prompt" | "denied" | "unknown";
}) {
  const label =
    state === "granted"
      ? "autorisé"
      : state === "denied"
        ? "refusé dans le navigateur"
        : "demandé par le navigateur";
  return (
    <div className="call-perm">
      <span className="call-perm__icon">
        <Icon name={icon} size={15} />
      </span>
      <div className="min-w-0">
        <p className="text-13 font-semibold">
          {title} <span className="call-muted text-11">· {label}</span>
        </p>
        <p className="call-muted mt-0.5 text-12 leading-relaxed">
          {state === "granted"
            ? "Prêt. Tu peux couper le micro ou la caméra à tout moment."
            : "Le navigateur affichera une fenêtre d’autorisation au démarrage."}
        </p>
      </div>
    </div>
  );
}

function Lobby() {
  const { call, kind, permission, cameraPermission, allowAndStart, hangUp, localStream, draftTitle } =
    useCall();
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = localStream;
  }, [localStream]);
  const title = (call?.title ?? draftTitle) || "Appel";
  return (
    <div className="call-screen flex min-h-0 flex-1 items-center justify-center overflow-y-auto">
      <div className="call-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="call-eyebrow call-muted text-11">
              {kind === "video" ? "Appel vidéo" : "Appel audio"}
            </p>
            <h1 className="call-card__title mt-2">{title}</h1>
          </div>
          <button type="button" onClick={hangUp} className="call-iconbtn" aria-label="Annuler l’appel">
            <Icon name="close" size={16} />
          </button>
        </div>

        {kind === "video" ? (
          <div className="call-panel-2 mt-4 overflow-hidden rounded-[20px]">
            {localStream ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="call-tile__video call-tile__video--mirror"
              />
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center gap-2">
                <Icon name="video-off" size={26} />
                <p className="call-muted text-12">L’aperçu apparaît après l’autorisation.</p>
              </div>
            )}
          </div>
        ) : null}

        <div className="mt-4">
          <PermissionRow icon="mic" title="Micro" state={permission} />
          {kind === "video" ? (
            <PermissionRow icon="video" title="Caméra" state={cameraPermission} />
          ) : null}
        </div>

        <p className="call-muted mt-4 text-12 leading-relaxed">
          L’appel n’est pas enregistré.
        </p>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={hangUp} className="call-ghost">
            Annuler
          </button>
          <button type="button" onClick={allowAndStart} className="call-primary">
            <Icon name={kind === "video" ? "video" : "phone"} size={16} />
            Autoriser et appeler
          </button>
        </div>
      </div>
    </div>
  );
}

function Denied() {
  const { mediaError, retryMedia, hangUp, incoming, kind } = useCall();
  return (
    <div className="call-screen flex min-h-0 flex-1 items-center justify-center">
      <div className="call-card">
        <span className="call-perm__icon">
          <Icon name="lock" size={16} />
        </span>
        <h1 className="call-card__title mt-3">Autorisation nécessaire</h1>
        <p className="call-muted mt-2 text-13 leading-relaxed">{mediaError}</p>
        <ol className="call-muted mt-4 space-y-2 text-12 leading-relaxed">
          <li>1. Ouvre l’icône cadenas ou le menu du site dans la barre d’adresse.</li>
          <li>
            2. Autorise le micro{kind === "video" || incoming?.kind === "video" ? " et la caméra" : ""},
            puis recharge si besoin.
          </li>
          <li>3. Reviens ici et réessaie : aucun réglage n’est perdu.</li>
        </ol>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={hangUp} className="call-ghost">
            Fermer
          </button>
          <button type="button" onClick={retryMedia} className="call-primary">
            <Icon name="refresh" size={16} />
            Réessayer
          </button>
        </div>
      </div>
    </div>
  );
}

function DevicesSheet({ onClose }: { onClose: () => void }) {
  const { devices, selectedMic, selectedCam, selectDevice, selectedOut, selectOutput, kind } = useCall();
  const outputs = canPickOutput() ? devices.filter((device) => device.kind === "audiooutput" && device.deviceId) : [];
  useDialogEscape(onClose);
  const mics = devices.filter((device) => device.kind === "audioinput");
  const cameras = devices.filter((device) => device.kind === "videoinput");
  return (
    <div className="call-sheet" role="presentation" onClick={onClose}>
      <div
        className="call-sheet__panel"
        role="dialog"
        aria-modal="true"
        aria-label="Appareils de l’appel"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">Appareils</h2>
          <button type="button" onClick={onClose} className="call-iconbtn" aria-label="Fermer">
            <Icon name="close" size={15} />
          </button>
        </div>
        <label className="call-muted mt-4 block text-11">
          Microphone
          <select
            className="call-select mt-2"
            value={selectedMic}
            onChange={(event) => void selectDevice("mic", event.target.value)}
          >
            {mics.length === 0 ? <option value="">Aucun micro détecté</option> : null}
            {mics.map((device, index) => (
              <option key={device.deviceId || index} value={device.deviceId}>
                {device.label || `Micro ${index + 1}`}
              </option>
            ))}
          </select>
        </label>
        {outputs.length > 0 ? (
          <label className="call-muted mt-4 block text-11">
            Sortie du son
            <select
              className="call-select mt-2"
              value={selectedOut || outputs[0].deviceId}
              onChange={(event) => void selectOutput(event.target.value)}
            >
              {outputs.map((device, index) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label || `Sortie ${index + 1}`}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {kind === "video" ? (
          <label className="call-muted mt-4 block text-11">
            Caméra
            <select
              className="call-select mt-2"
              value={selectedCam}
              onChange={(event) => void selectDevice("cam", event.target.value)}
            >
              {cameras.length === 0 ? <option value="">Aucune caméra détectée</option> : null}
              {cameras.map((device, index) => (
                <option key={device.deviceId || index} value={device.deviceId}>
                  {device.label || `Caméra ${index + 1}`}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <p className="call-muted mt-4 text-12 leading-relaxed">
          Le changement est appliqué aux autres participants sans couper l’appel.
        </p>
      </div>
    </div>
  );
}

function ActiveCall() {
  const {
    call,
    kind,
    me,
    localStream,
    screenStream,
    remoteStreams,
    remoteMedia,
    connectionStates,
    speaking,
    micOn,
    camOn,
    sharing,
    startedAt,
    toggleMic,
    toggleCam,
    toggleShare,
    facing,
    flipCamera,
    hangUp,
    minimize,
    soundBlocked,
    enableSound,
  } = useCall();
  const [speaker, setSpeaker] = useState(kind === "video");
  const app = native();
  const elapsed = useElapsed(startedAt);
  const [sheet, setSheet] = useState<"participants" | "devices" | null>(null);
  const others = otherParticipants(call, me?.userId).filter(
    (participant) => participant.state === "joined" || participant.state === "invited",
  );
  const tiles =
    call && call.scope !== "direct"
      ? [...(me ? [me] : []), ...others]
      : [...others, ...(me ? [me] : [])];
  const video = kind === "video";
  // Un écran partagé prend la place, les visages passent en bande.
  const shown = others.find((participant) => remoteMedia[participant.userId]?.sharing)?.userId;
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const activeCount = others.filter((participant) => participant.state === "joined").length + (me ? 1 : 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="call-stage__head">
        <button type="button" onClick={minimize} className="call-iconbtn" aria-label="Réduire l’appel">
          <Icon name="chevron-down" size={16} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-14 font-semibold">{call?.title ?? "Appel"}</p>
          <p className="call-stage__meta call-muted flex items-center gap-2 text-11">
            <span>{elapsed}</span>
            <span className="call-meta-optional" aria-hidden="true">·</span>
            <span className="call-meta-optional inline-flex items-center gap-1">
              <Icon name="lock" size={10} /> pair-à-pair
            </span>
            <span className="call-meta-optional" aria-hidden="true">·</span>
            <span className="call-meta-optional">{activeCount} en ligne</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSheet("participants")}
          className="call-iconbtn"
          aria-label="Voir les participants"
          title="Participants"
        >
          <Icon name="users" size={16} />
        </button>
      </header>

      <div className="call-grid flex-1" data-count={tiles.length} data-kind={kind} data-focus={shown ? true : undefined}>
        {tiles.map((participant) => {
          const local = participant.userId === me?.userId;
          return (
            <Tile
              key={participant.userId}
              participant={participant}
              stream={local ? screenStream ?? localStream : remoteStreams[participant.userId] ?? null}
              local={local}
              video={video}
              micOn={local ? micOn : remoteMedia[participant.userId]?.micOn ?? true}
              camOn={local ? camOn : remoteMedia[participant.userId]?.camOn ?? true}
              sharing={local ? sharing : remoteMedia[participant.userId]?.sharing ?? false}
              mirror={local && !screenStream && facing === "user"}
              onFlip={local && video && touch && !sharing ? () => void flipCamera() : undefined}
              speaking={
                speaking.includes(participant.userId) &&
                (local || (remoteMedia[participant.userId]?.micOn ?? true))
              }
              connection={local ? undefined : connectionStates[participant.userId]}
              awaiting={!local && participant.state === "invited"}
            />
          );
        })}
      </div>

      {soundBlocked ? (
        <button type="button" className="call-tile__sound" onClick={() => void enableSound()}>
          <Icon name="volume" size={18} />
          Activer le son
        </button>
      ) : null}

      <div className="call-controls">
        <Control
          label={micOn ? "Micro" : "Micro coupé"}
          icon={micOn ? "mic" : "mic-off"}
          onClick={toggleMic}
          pressed={micOn}
          off={!micOn}
        />
        {video ? (
          <Control
            label={camOn ? "Caméra" : "Caméra coupée"}
            icon={camOn ? "video" : "video-off"}
            onClick={toggleCam}
            pressed={camOn}
            off={!camOn}
          />
        ) : null}
        <Control
          label={sharing ? "Arrêter" : "Partager"}
          icon="screen"
          onClick={() => void toggleShare()}
          pressed={sharing}
          off={sharing}
        />
        {app ? (
          <Control
            label="Haut-parleur"
            icon={speaker ? "volume" : "volume-off"}
            pressed={speaker}
            off={speaker}
            onClick={() => {
              app.hautParleur(!speaker);
              setSpeaker(!speaker);
            }}
          />
        ) : (
          <Control label="Appareils" icon="settings" onClick={() => setSheet("devices")} />
        )}
        <Control label="Quitter" icon="phone-off" onClick={hangUp} danger />
      </div>

      {sheet === "participants" ? <ParticipantsSheet onClose={() => setSheet(null)} /> : null}
      {sheet === "devices" ? <DevicesSheet onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

function MiniCall() {
  const { call, startedAt, restore, hangUp } = useCall();
  const elapsed = useElapsed(startedAt);
  return (
    <div className="call-mini">
      <span className="call-mini__dot" aria-hidden="true" />
      <button type="button" onClick={restore} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-13 font-semibold">{call?.title ?? "Appel"}</span>
        <span className="call-muted block text-11">{elapsed}</span>
      </button>
      <button type="button" onClick={hangUp} className="call-iconbtn" aria-label="Quitter l’appel">
        <Icon name="phone-off" size={15} />
      </button>
    </div>
  );
}

export function CallStage() {
  const {
    phase,
    incoming,
    kind,
    minimized,
    hangUp,
    declineIncoming,
    restore,
    picking,
    closePicker,
    shareFile,
    facing,
    flipCamera,
    localStream,
  } = useCall();
  const mounted = useMounted();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase === "idle") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (phase === "incoming") declineIncoming();
      else if (phase === "active" || phase === "outgoing") {
        if (minimized) restore();
        else hangUp();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [declineIncoming, hangUp, minimized, phase, restore]);

  useEffect(() => (phase === "idle" || minimized ? undefined : goDark()), [phase, minimized]);

  useEffect(() => {
    if (phase === "idle" || minimized) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [minimized, phase]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [phase]);

  if (!mounted || phase === "idle") return null;

  let content: React.ReactNode = null;
  if (phase === "incoming" && incoming) {
    content = <Incoming call={incoming} kind={kind} />;
  } else if (phase === "lobby") {
    content = <Lobby />;
  } else if (phase === "denied" || phase === "error") {
    content = <Denied />;
  } else if (minimized) {
    content = <MiniCall />;
  } else {
    content = <ActiveCall />;
  }

  const stage = createPortal(
    <div
      ref={stageRef}
      className="call-stage"
      data-minimized={minimized}
      role="dialog"
      aria-modal={!minimized}
      aria-label="Appel"
      onKeyDown={(event) => {
        if (event.key !== "Tab" || minimized) return;
        const root = stageRef.current;
        if (!root) return;
        const focusables = [
          ...root.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
          ),
        ].filter((element) => element.getClientRects().length > 0);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
    >
      <h2 ref={headingRef} tabIndex={-1} className="sr-only">
        Appel en cours
      </h2>
      {content}
    </div>,
    document.body,
  );

  return (
    <>
      {stage}
      <PresentSheet
        open={picking}
        onClose={closePicker}
        onFile={(file) => void shareFile(file)}
        onRearCamera={facing === "user" && localStream?.getVideoTracks().length ? () => void flipCamera() : undefined}
      />
    </>
  );
}
