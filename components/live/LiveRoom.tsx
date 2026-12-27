"use client";

/**
 * La salle d'un direct, plein écran.
 *
 * L'hôte tient la régie (`lib/live-studio.ts`) ; les autres regardent,
 * écrivent et réagissent. Tout ce qui s'affiche est lu : les personnes
 * présentes, les messages, les réactions, l'état de la connexion, et l'onde de
 * la voix. Quand le flux n'arrive pas, la salle le dit au lieu de faire
 * semblant.
 *
 * L'écoute vit dans `lib/live-listen.ts` : sortir de la salle la réduit, elle
 * ne la coupe pas.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Avatar } from "@/components/Avatar";
import { PresentSheet } from "@/components/PresentSheet";
import { ShareSheet } from "@/components/ShareSheet";
import { useToast } from "@/components/Toast";
import { FxFollow } from "@/components/flamme/FxFollow";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { LiveChat, LiveComposer } from "@/components/live/LiveChat";
import { InsetHandle, LiveDesk } from "@/components/live/LiveDesk";
import { VoiceLine } from "@/components/live/VoiceLine";
import { isDemoMode } from "@/lib/backend";
import { haptic } from "@/lib/haptics";
import { askAgain, hangUp, listen, mute, noteLive, playSound, setVolume, useListening } from "@/lib/live-listen";
import { openMeter } from "@/lib/live-meter";
import { firstScene, LiveStudio, needsScreen, type LiveScene, type StudioState } from "@/lib/live-studio";
import {
  countViewers,
  endLive,
  fetchLive,
  fetchLiveMessages,
  fetchLiveReactions,
  HOST_LOST_MS,
  pushLiveReaction,
  sendLiveMessage,
  totalsByKind,
  updateLive,
  type LiveChatLine,
} from "@/lib/lives";
import { MAX_VIEWERS, type ReceiverState } from "@/lib/live-stream";
import { callsWork, openExternal } from "@/lib/desktop";
import { goDark, hold, keepAwake } from "@/lib/native";
import { play } from "@/lib/sounds";
import { useFocusOnMount } from "@/lib/ui/focus-on-mount";
import { toneFor } from "@/lib/ui/tone";
import type { LiveReactionKind, LiveWithHost, User } from "@/lib/types";

const CHAT_MS = 2500;
const ROOM_MS = 7000;
const REACTIONS: { kind: LiveReactionKind; icon: FxIconName; label: string }[] = [
  { kind: "flamme", icon: "flame", label: "Envoyer une flamme" },
  { kind: "coeur", icon: "heart", label: "Envoyer un cœur" },
  { kind: "eclair", icon: "zap", label: "Envoyer un éclair" },
];
/** Ce que la salle dit quand le flux n'est pas là. Elle continue d'essayer. */
function waiting(state: Exclude<ReceiverState, "direct">, host: string): string {
  if (state === "attente") return "Connexion au direct…";
  if (state === "complet") return `Les ${MAX_VIEWERS} places d'écoute sont prises. Tu entres dès qu'une se libère, le chat est ouvert.`;
  if (state === "perdu") return "Le son ne passe pas entre vos deux réseaux. On réessaie, le chat est ouvert.";
  return isDemoMode()
    ? "Salon d'exemple : personne n'y parle. Lance ton direct pour essayer le son."
    : `${host} n'a pas encore ouvert son micro. Le son arrivera tout seul.`;
}

type Flyer = { id: number; kind: LiveReactionKind; dx: number };

/** Depuis combien de temps le direct tourne, à la seconde. */
function Uptime({ from }: { from: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - Date.parse(from)) / 1000));
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return <span className="lv-n">{hours ? `${hours}:` : ""}{two(Math.floor(seconds / 60) % 60)}:{two(seconds % 60)}</span>;
}

const OFF: StudioState = {
  onAir: false, muted: false, scene: "voix", camera: false, source: null, facing: "user",
  inset: { x: 1, y: 1, size: 0.26, round: false }, preview: null, mic: null, notice: "", picking: null, busy: false,
};
const nothing = () => () => undefined;
const off = () => OFF;

/** L'image d'un téléphone tenu droit remplit l'écran ; une image large garde son cadre. */
type Shape = "voix" | "haut" | "large";
type Fullscreen = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
type IosVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitSetPresentationMode?: (mode: string) => void };
const ASLEEP_MS = 3200;

export function LiveRoom({ liveId, me, onClose }: { liveId: string; me: User | null; onClose: () => void }) {
  const toast = useToast();
  const [live, setLive] = useState<LiveWithHost | null | undefined>(undefined);
  const [lines, setLines] = useState<LiveChatLine[]>([]);
  const [viewers, setViewers] = useState<number | null>(null);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [voice, setVoice] = useState<AnalyserNode | null>(null);
  const [studio, setStudio] = useState<LiveStudio | null>(null);
  const [tall, setTall] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [awake, setAwake] = useState(true);
  const [full, setFull] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const burst = useRef<Partial<Record<LiveReactionKind, number>>>({});
  const seenReactions = useRef<Record<LiveReactionKind, number> | null>(null);
  const flyerId = useRef(0);
  const questionInputRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  const desk = useSyncExternalStore(studio?.subscribe ?? nothing, studio?.read ?? off, off);
  const heard = useListening();
  const mine = heard?.live.id === liveId ? heard : null;
  const receiver: ReceiverState = mine?.state ?? "attente";
  const silent = Boolean(mine?.blocked);
  const incoming = mine?.stream ?? null;

  const meId = me?.id ?? null;
  const hostId = live?.host_id ?? null;
  const isHost = Boolean(meId && hostId === meId);
  const over = live?.state === "termine";
  const lost = Boolean(live && !isHost && Date.now() - Date.parse(live.host_seen_at) > HOST_LOST_MS);
  const running = Boolean(live) && !over;
  const stage = live?.stage ?? "voix";
  useFocusOnMount(questionInputRef, isHost && asking);
  useFocusOnMount(cancelRef, leaving);

  /* ── Ce que la salle relit ── */
  const readRoom = useCallback(async () => {
    const [room, reactions] = await Promise.all([fetchLive(liveId), fetchLiveReactions(liveId)]);
    if (room) noteLive(room);
    setLive((prev) => room ?? (prev === undefined ? null : prev));
    if (room) {
      const count = await countViewers(liveId, room.host_id);
      if (count !== null) setViewers(count);
    }
    if (!reactions) return;
    // Les gestes des autres montent à l'écran : on lit la différence.
    const totals = totalsByKind(reactions.filter((row) => row.user_id !== meId));
    const before = seenReactions.current;
    seenReactions.current = totals;
    if (!before) return;
    for (const { kind } of REACTIONS) {
      const fresh = Math.min(8, totals[kind] - before[kind]);
      for (let i = 0; i < fresh; i++) setTimeout(() => launch(kind), i * 260);
    }
  }, [liveId, meId]);

  const readChat = useCallback(async () => {
    const rows = await fetchLiveMessages(liveId);
    // Un direct terminé ne rend plus son chat : on garde ce qu'on a lu.
    if (rows && rows.length > 0) setLines((prev) => (prev.at(-1)?.id === rows.at(-1)?.id && prev.length === rows.length ? prev : rows));
  }, [liveId]);

  useEffect(() => {
    if (over) return;
    void readRoom();
    void readChat();
    const every = (run: () => Promise<void>, ms: number) =>
      setInterval(() => {
        if (document.visibilityState === "visible") void run();
      }, ms);
    const timers = [every(readChat, CHAT_MS), every(readRoom, ROOM_MS)];
    return () => timers.forEach(clearInterval);
  }, [readRoom, readChat, over]);

  /* ── Présence de l'hôte (celle des autres suit leur écoute) ── */
  useEffect(() => {
    if (!running || !isHost) return;
    const beat = () => void updateLive(liveId, {});
    beat();
    const timer = setInterval(beat, 20_000);
    return () => clearInterval(timer);
  }, [running, isHost, liveId]);

  /* ── Écoute ── */
  const room = useRef<LiveWithHost | null>(null);
  useEffect(() => {
    room.current = live ?? null;
  }, [live]);
  const hears = running && !lost && Boolean(meId) && Boolean(hostId) && !isHost;
  useEffect(() => {
    if (hears && meId && room.current) listen(room.current, meId);
  }, [hears, meId, liveId]);

  /* En sortant, l'écoute se réduit ; sans son, il n'y a rien à garder. */
  const keeps = useRef(false);
  useEffect(() => {
    keeps.current = receiver === "direct";
  }, [receiver]);
  useEffect(
    () => () => {
      if (!keeps.current) hangUp();
    },
    [],
  );

  /* ── Diffusion ── */
  const title = live?.title ?? "";
  const hostName = live?.host?.prenom ?? "";
  const opening = useRef<LiveScene | null>(null);
  useEffect(() => {
    if (!isHost || !running || !meId) return;
    hangUp();
    const next = new LiveStudio(liveId, meId, { title, name: hostName });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la régie tient le micro et la caméra, elle vit avec la salle
    setStudio(next);
    opening.current ??= firstScene(room.current?.stage ?? "voix");
    // Voix et caméra démarrent seules ; l'écran attend un geste.
    const timer = setTimeout(() => {
      if (opening.current && !needsScreen(opening.current)) void next.start(opening.current);
    }, 0);
    return () => {
      clearTimeout(timer);
      next.close();
      setStudio(null);
    };
  }, [isHost, running, liveId, meId, title, hostName]);

  const { onAir, mic } = desk;
  useEffect(() => {
    if (!onAir) return;
    play("antenne");
    haptic("connect");
  }, [onAir]);

  // Le son sort du lecteur partagé : ici, l'image seule.
  const picture = isHost ? (desk.scene === "voix" ? null : desk.preview) : receiver === "direct" && stage !== "voix" ? incoming : null;
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.srcObject = picture;
    el.muted = true;
    if (picture) void el.play().catch(() => undefined);
  }, [picture, stage]);

  /* L'écran reste allumé, et le direct continue en miniature hors de l'application. */
  const alive = running && (isHost ? onAir : receiver === "direct");
  useEffect(() => {
    if (!alive) return;
    const sleep = keepAwake();
    const release = hold("direct");
    return () => {
      sleep();
      release();
    };
  }, [alive]);

  /* ── L'hôte voit sa propre voix : il sait que son micro prend. ── */
  useEffect(() => {
    if (!isHost || !mic) return;
    const meter = openMeter(new MediaStream([mic]));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- l'analyseur naît avec le micro
    setVoice(meter.analyser);
    return () => {
      setVoice(null);
      meter.close();
    };
  }, [isHost, mic]);

  /* ── Lecteur ── */
  useEffect(goDark, []);
  useEffect(() => {
    if (callsWork()) return;
    void openExternal(window.location.href);
    toast("Le direct s'ouvre dans ton navigateur.");
  }, [toast]);
  const nap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wake = useCallback(() => {
    clearTimeout(nap.current);
    setAwake(true);
    nap.current = setTimeout(() => setAwake(false), ASLEEP_MS);
  }, []);
  useEffect(() => {
    nap.current = setTimeout(() => setAwake(false), ASLEEP_MS);
    const onFull = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      clearTimeout(nap.current);
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, []);

  function toggleFull() {
    if (document.fullscreenElement) return void document.exitFullscreen();
    const el = root.current as Fullscreen | null;
    const enter = el?.requestFullscreen ?? el?.webkitRequestFullscreen;
    if (enter) void Promise.resolve(enter.call(el)).catch(() => undefined);
    // L'iPhone ne met que la vidéo elle-même en plein écran.
    else (video.current as IosVideo | null)?.webkitEnterFullscreen?.();
  }

  async function toFloat() {
    const el = video.current as IosVideo | null;
    if (!el) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (el.requestPictureInPicture) await el.requestPictureInPicture();
      else el.webkitSetPresentationMode?.("picture-in-picture");
    } catch {
      toast("Ce navigateur ne garde pas la vidéo au premier plan", "err");
    }
  }

  /* ── Chat ── */
  async function say(body: string): Promise<boolean> {
    if (!me) return false;
    const { message, error } = await sendLiveMessage(liveId, me.id, body);
    if (error || !message) {
      toast("Message non envoyé, réessaie", "err");
      return false;
    }
    setLines((prev) => [...prev, { ...message, author: me }]);
    return true;
  }

  /* ── Réactions ── */
  function launch(kind: LiveReactionKind) {
    const id = ++flyerId.current;
    setFlyers((prev) => [...prev.slice(-24), { id, kind, dx: 14 + Math.random() * 22 }]);
  }

  function react(kind: LiveReactionKind) {
    if (!meId) return;
    haptic("light");
    launch(kind);
    burst.current[kind] = (burst.current[kind] ?? 0) + 1;
  }

  useEffect(() => {
    if (!meId || !running) return;
    const flush = () => {
      const pending = burst.current;
      burst.current = {};
      for (const [kind, n] of Object.entries(pending)) {
        if (n) void pushLiveReaction(liveId, meId, kind as LiveReactionKind, n);
      }
    };
    const timer = setInterval(flush, 1500);
    return () => {
      clearInterval(timer);
      flush();
    };
  }, [liveId, meId, running]);

  /* ── Sortie ── */
  async function finish() {
    const { error } = await endLive(liveId);
    if (error) {
      toast("Le direct n'a pas pu être terminé, réessaie", "err");
      return;
    }
    haptic("end");
    onClose();
  }

  if (live === undefined) return <div className="lv" role="status" aria-label="Chargement du direct" />;
  if (!live) {
    return (
      <div className="lv lv--msg">
        <h1 className="disp">Ce direct n&apos;existe plus</h1>
        <button type="button" className="lv-cta" onClick={onClose}>Revenir</button>
      </div>
    );
  }

  const host = live.host;
  const tone = toneFor(host?.pseudo ?? "devnet", host?.avatar_color);
  if (over || lost) {
    return (
      <div className="lv lv--msg" style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
        <Avatar name={host?.prenom} handle={host?.pseudo} color={host?.avatar_color} src={host?.avatar_url} px={104} />
        <h1 className="disp">{over ? "Le direct est terminé" : "L'hôte a quitté le direct"}</h1>
        <p>{live.title}</p>
        <div className="lv-follow">
          {host ? <FxFollow me={meId} targetId={live.host_id} pseudo={host.pseudo} label={`Suivre ${host.prenom}`} /> : null}
        </div>
        <button type="button" className="lv-cta" onClick={onClose}>Revenir</button>
      </div>
    );
  }

  const shape: Shape = !picture ? "voix" : tall ? "haut" : "large";
  const sleeping = shape === "large" && !isHost && !awake;
  const pinned = live.prompt;
  const starting = opening.current ?? "voix";

  return (
    <div
      className="lv"
      ref={root}
      data-shape={shape}
      data-chat={chatOpen}
      data-host={isHost}
      data-asleep={sleeping}
      style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}
    >
      <div
        className="lv-stage"
        onPointerMove={(event) => event.pointerType === "mouse" && wake()}
        onPointerUp={(event) => {
          if (event.pointerType === "mouse" || (event.target as Element).closest("button, a, input")) return;
          if (awake) setAwake(false);
          else wake();
        }}
        onFocusCapture={wake}
      >
        <video
          ref={video}
          playsInline
          autoPlay
          muted
          className="lv-video"
          hidden={!picture}
          onResize={(event) => setTall(event.currentTarget.videoWidth < event.currentTarget.videoHeight * 0.9)}
          onDoubleClick={toggleFull}
          aria-label={stage === "ecran" ? `Écran de ${host?.prenom ?? "l'hôte"}` : `Caméra de ${host?.prenom ?? "l'hôte"}`}
        />
        {picture || (isHost && !onAir && needsScreen(starting)) ? null : (
          <div className="lv-voice">
            <VoiceLine analyser={isHost ? (desk.muted ? null : voice) : silent ? null : (mine?.analyser ?? null)} weight={9} className="lv-line" />
            <Avatar name={host?.prenom} handle={host?.pseudo} color={host?.avatar_color} src={host?.avatar_url} px={148} />
          </div>
        )}
        {isHost && studio ? <InsetHandle studio={studio} state={desk} video={video} /> : null}
        {isHost && !onAir ? (
          <div className="lv-state">
            <p>{desk.notice || (needsScreen(starting) ? "Choisis ce que tu veux montrer pour commencer." : "Ouverture du micro…")}</p>
            {desk.notice || needsScreen(starting) ? (
              <button type="button" className="lv-cta" disabled={desk.busy} onClick={() => void studio?.start(starting)}>
                {needsScreen(starting) ? "Partager mon écran" : "Réessayer"}
              </button>
            ) : null}
          </div>
        ) : null}
        {isHost && onAir && desk.notice ? <div className="lv-state"><p role="alert">{desk.notice}</p></div> : null}
        {!isHost && meId && receiver !== "direct" ? (
          <div className="lv-state" role="status">
            <p>{waiting(receiver, host?.prenom ?? "L'hôte")}</p>
            {receiver === "perdu" ? (
              <button type="button" className="lv-cta" onClick={askAgain}>Réessayer</button>
            ) : null}
          </div>
        ) : null}
        {!meId ? (
          <div className="lv-state">
            <p>Connecte-toi pour écouter et participer.</p>
            <Link className="lv-cta" href="/login">Se connecter</Link>
          </div>
        ) : null}
        {silent ? (
          <button
            type="button"
            className="lv-cta lv-sound"
            onClick={() => void playSound()}
          >
            <FxIcon name="vol" size={20} /> Activer le son
          </button>
        ) : null}
      </div>

      <div className="lv-top">
        <button
          type="button"
          className="lv-ib"
          aria-label={isHost ? "Quitter le direct" : receiver === "direct" ? "Réduire et continuer d'écouter" : "Fermer le direct"}
          onClick={() => (isHost ? setLeaving(true) : onClose())}
        >
          <FxIcon name={!isHost && receiver === "direct" ? "chev" : "back"} size={24} />
        </button>
        <span className="lv-on" data-soon={(isHost && !onAir) || undefined}>{isHost && !onAir ? "Pas encore à l'antenne" : "Direct"}</span>
        <Uptime from={live.started_at} />
        {viewers !== null ? (
          <span className="lv-n" aria-label={`${viewers} personne${viewers > 1 ? "s" : ""} dans la salle`}>
            <FxIcon name="eye" size={15} /> {viewers}
          </span>
        ) : null}
        <span className="lv-gap" />
        <button type="button" className="lv-ib" aria-label="Partager le direct" onClick={() => setSharing(true)}>
          <FxIcon name="share" size={21} />
        </button>
        {!isHost && receiver === "direct" ? (
          <button
            type="button"
            className="lv-ib"
            aria-label="Quitter le direct"
            onClick={() => {
              keeps.current = false;
              onClose();
            }}
          >
            <FxIcon name="x" size={22} />
          </button>
        ) : null}
      </div>

      <div className="lv-bar" role="toolbar" aria-label="Lecteur" hidden={isHost && !onAir}>
        {!isHost && receiver === "direct" ? (
          <>
            <button type="button" className="lv-ib" aria-label={mine?.muted ? "Remettre le son" : "Couper le son"} aria-pressed={mine?.muted} onClick={() => mute(!mine?.muted)}>
              <FxIcon name={mine?.muted ? "volx" : "vol"} size={22} />
            </button>
            <input className="lv-vol" type="range" min={0} max={1} step={0.05} defaultValue={1} aria-label="Volume" onChange={(event) => setVolume(Number(event.target.value))} />
          </>
        ) : null}
        <span className="lv-gap" />
        <button type="button" className="lv-ib" aria-label={chatOpen ? "Cacher le chat" : "Montrer le chat"} aria-pressed={chatOpen} onClick={() => setChatOpen(!chatOpen)}>
          <FxIcon name="msg" size={21} />
        </button>
        {picture ? (
          <button type="button" className="lv-ib lv-pip" aria-label="Garder la vidéo au premier plan" onClick={() => void toFloat()}>
            <FxIcon name="layers" size={21} />
          </button>
        ) : null}
        <button type="button" className="lv-ib" aria-label={full ? "Quitter le plein écran" : "Plein écran"} aria-pressed={full} onClick={toggleFull}>
          <FxIcon name="screen" size={21} />
        </button>
      </div>

      <header className="lv-info">
        <Avatar name={host?.prenom} handle={host?.pseudo} color={host?.avatar_color} src={host?.avatar_url} px={44} />
        <div className="lv-who">
          <h1>{live.title}</h1>
          <p>{host?.prenom ?? "Compte supprimé"}</p>
        </div>
        {!isHost && host ? (
          <span className="lv-follow"><FxFollow me={meId} targetId={live.host_id} pseudo={host.pseudo} /></span>
        ) : null}
      </header>

      <section className="lv-side" aria-label="Chat du direct">
        {pinned || (isHost && asking) ? (
          <div className="lv-ask">
            {isHost && asking ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const prompt = String(new FormData(event.currentTarget).get("q") ?? "").trim().slice(0, 160);
                  setAsking(false);
                  setLive({ ...live, prompt });
                  void updateLive(liveId, { prompt }).then(({ error }) => error && toast("Question non épinglée", "err"));
                }}
              >
                <input ref={questionInputRef} name="q" defaultValue={pinned} maxLength={160} aria-label="Question à épingler" placeholder="Ta question à la salle" />
                <button type="submit">Épingler</button>
              </form>
            ) : (
              <>
                <small>{host?.prenom ?? "L'hôte"} demande</small>
                <b>{pinned}</b>
              </>
            )}
          </div>
        ) : null}
        <LiveChat lines={lines} hostId={live.host_id} />
        {me ? (
          <LiveComposer placeholder={pinned && !isHost ? "Répondre…" : "Écrire dans le chat…"} onSay={say}>
            {REACTIONS.map((r) => (
              <button key={r.kind} type="button" data-kind={r.kind} data-haptic="none" aria-label={r.label} onClick={() => react(r.kind)}>
                <FxIcon name={r.icon} size={22} />
              </button>
            ))}
          </LiveComposer>
        ) : null}
        {isHost && studio ? (
          <LiveDesk studio={studio} state={desk} asking={asking} onAsk={() => setAsking((value) => !value)} onStop={() => setLeaving(true)} />
        ) : null}
      </section>

      <div className="lv-fly" aria-hidden="true">
        {flyers.map((f) => (
          <span
            key={f.id}
            data-kind={f.kind}
            style={{ "--dx": `${f.dx}px` } as React.CSSProperties}
            onAnimationEnd={(event) => event.target === event.currentTarget && setFlyers((prev) => prev.filter((x) => x.id !== f.id))}
          >
            <FxIcon name={REACTIONS.find((r) => r.kind === f.kind)?.icon ?? "flame"} size={30} />
          </span>
        ))}
      </div>

      {leaving ? (
        <div className="lv-end" role="alertdialog" aria-modal="true" aria-label="Terminer le direct">
          <div>
            <h2 className="disp">Terminer le direct ?</h2>
            <p>{viewers ? `${viewers} personne${viewers > 1 ? "s sont" : " est"} dans la salle.` : "La salle se ferme pour tout le monde."}</p>
            <button type="button" className="lv-cta" onClick={() => void finish()}>Terminer</button>
            <button type="button" ref={cancelRef} className="lv-cta lv-cta--soft" onClick={() => setLeaving(false)}>Continuer</button>
          </div>
        </div>
      ) : null}
      <PresentSheet
        open={desk.picking !== null}
        onClose={() => studio?.stopPicking()}
        onFile={(file) => void studio?.present(file)}
        onRearCamera={() => void studio?.rear()}
      />
      <ShareSheet
        open={sharing}
        onClose={() => setSharing(false)}
        title={live.title}
        url={typeof window === "undefined" ? "" : `${window.location.origin}/live/${live.id}`}
      />
    </div>
  );
}
