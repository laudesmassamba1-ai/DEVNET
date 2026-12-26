"use client";

/**
 * La salle d'un direct, plein écran.
 *
 * L'hôte y parle, montre sa caméra ou son écran ; les autres écoutent,
 * écrivent et réagissent. Tout ce qui s'affiche est lu : les personnes
 * présentes, les messages, les réactions, l'état de la connexion. Quand le
 * flux n'arrive pas, la salle le dit au lieu de faire semblant.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { ShareSheet } from "@/components/ShareSheet";
import { useToast } from "@/components/Toast";
import { FxFollow } from "@/components/flamme/FxFollow";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { haptic } from "@/lib/haptics";
import {
  countViewers,
  endLive,
  fetchLive,
  fetchLiveMessages,
  fetchLiveReactions,
  HOST_LOST_MS,
  leaveViewer,
  pushLiveReaction,
  sendLiveMessage,
  totalsByKind,
  touchViewer,
  updateLive,
  type LiveChatLine,
} from "@/lib/lives";
import { LiveBroadcast, LiveReceiver, MAX_VIEWERS, openMic, openStage, type ReceiverState } from "@/lib/live-stream";
import { useFocusOnMount } from "@/lib/ui/focus-on-mount";
import { toneFor } from "@/lib/ui/tone";
import type { LiveReactionKind, LiveStage, LiveWithHost, User } from "@/lib/types";

const CHAT_MS = 2500;
const ROOM_MS = 7000;
const REACTIONS: { kind: LiveReactionKind; icon: FxIconName; label: string }[] = [
  { kind: "flamme", icon: "flame", label: "Envoyer une flamme" },
  { kind: "coeur", icon: "heart", label: "Envoyer un cœur" },
  { kind: "eclair", icon: "zap", label: "Envoyer un éclair" },
];
const STAGES: { stage: LiveStage; icon: FxIconName; label: string }[] = [
  { stage: "voix", icon: "mic", label: "Voix" },
  { stage: "camera", icon: "video", label: "Caméra" },
  { stage: "ecran", icon: "screen", label: "Écran" },
];
const RECEIVER_TEXT: Record<Exclude<ReceiverState, "direct">, string> = {
  attente: "Connexion au direct…",
  muet: "Aucun son ni image pour le moment. Le chat fonctionne.",
  complet: `Les ${MAX_VIEWERS} places d'écoute sont prises. Tu peux suivre par le chat.`,
  perdu: "Ta connexion et celle de l'hôte ne se rejoignent pas. Le chat fonctionne.",
};

type Flyer = { id: number; kind: LiveReactionKind; dx: number; turn: number };

function since(iso: string): string {
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 1) return "vient de commencer";
  return min < 60 ? `depuis ${min} min` : `depuis ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

/** L'erreur d'un refus de micro, de caméra ou d'écran, en geste concret. */
function captureProblem(error: unknown, what: "micro" | "camera" | "ecran"): string {
  const name = error instanceof Error ? error.name : "";
  if (what === "ecran") {
    return name === "NotAllowedError"
      ? "Partage d'écran annulé."
      : "Ce navigateur ne sait pas partager l'écran. Essaie depuis un ordinateur.";
  }
  const thing = what === "micro" ? "le micro" : "la caméra";
  if (name === "NotAllowedError") return `Autorise ${thing} pour ce site dans les réglages du navigateur, puis réessaie.`;
  if (name === "NotFoundError") return what === "micro" ? "Aucun micro trouvé." : "Aucune caméra trouvée.";
  return `Impossible d'ouvrir ${thing} : une autre application l'utilise peut-être.`;
}

export function LiveRoom({ liveId, me, onClose }: { liveId: string; me: User | null; onClose: () => void }) {
  const toast = useToast();
  const [live, setLive] = useState<LiveWithHost | null | undefined>(undefined);
  const [lines, setLines] = useState<LiveChatLine[]>([]);
  const [viewers, setViewers] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [receiver, setReceiver] = useState<ReceiverState>("attente");
  const [silent, setSilent] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const [onAir, setOnAir] = useState(false);
  const [notice, setNotice] = useState("");
  const [sharing, setSharing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  const rings = useRef<HTMLDivElement>(null);
  const chat = useRef<HTMLDivElement>(null);
  const broadcast = useRef<LiveBroadcast | null>(null);
  const incoming = useRef<LiveReceiver | null>(null);
  const tracks = useRef<{ mic: MediaStreamTrack | null; image: MediaStreamTrack | null }>({ mic: null, image: null });
  const burst = useRef<Partial<Record<LiveReactionKind, number>>>({});
  const seenReactions = useRef<Record<LiveReactionKind, number> | null>(null);
  const flyerId = useRef(0);
  const questionInputRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  /** Un direct terminé refuse toute écriture : inutile de dire au revoir. */
  const ended = useRef(false);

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
    if (room?.state === "termine") ended.current = true;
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

  /* ── Présence ── */
  useEffect(() => {
    if (!running || !meId) return;
    const beat = () => void (isHost ? updateLive(liveId, {}) : touchViewer(liveId, meId));
    beat();
    const timer = setInterval(beat, 20_000);
    return () => {
      clearInterval(timer);
      if (!isHost && !ended.current) void leaveViewer(liveId, meId);
    };
  }, [running, isHost, liveId, meId]);

  /* ── Réception ── */
  useEffect(() => {
    if (!running || !meId || !hostId || isHost) return;
    const link = new LiveReceiver(liveId, meId, hostId, setReceiver);
    incoming.current = link;
    return () => {
      incoming.current = null;
      link.close(!ended.current);
    };
  }, [running, isHost, liveId, meId, hostId]);

  useEffect(() => {
    const el = video.current;
    if (!el || isHost || receiver !== "direct" || !incoming.current) return;
    el.srcObject = incoming.current.stream;
    el.muted = false;
    // Sans geste préalable, le navigateur refuse le son : on lit l'image en
    // silence et on propose de l'activer.
    el.play().then(
      () => setSilent(false),
      () => {
        el.muted = true;
        setSilent(true);
        void el.play().catch(() => undefined);
      },
    );
  }, [receiver, isHost]);

  /* ── Diffusion ── */
  const push = useCallback(async () => {
    await broadcast.current?.setTracks(tracks.current.mic, tracks.current.image);
  }, []);

  const showStage = useCallback(
    async (next: LiveStage) => {
      setNotice("");
      let image: MediaStreamTrack | null = null;
      try {
        image = await openStage(next);
      } catch (error) {
        setNotice(captureProblem(error, next === "ecran" ? "ecran" : "camera"));
        return false;
      }
      tracks.current.image?.stop();
      tracks.current.image = image;
      // Le bouton « Arrêter le partage » du navigateur ramène à la voix.
      image?.addEventListener("ended", () => {
        if (tracks.current.image !== image) return;
        tracks.current.image = null;
        setCamera(null);
        setLive((prev) => (prev ? { ...prev, stage: "voix" } : prev));
        void push();
        void updateLive(liveId, { stage: "voix" });
      });
      setCamera(image ? new MediaStream([image]) : null);
      setLive((prev) => (prev ? { ...prev, stage: next } : prev));
      await push();
      void updateLive(liveId, { stage: next });
      return true;
    },
    [liveId, push],
  );

  const goOnAir = useCallback(
    async (first: LiveStage) => {
      if (!meId || broadcast.current) return;
      setNotice("");
      // L'écran se demande d'abord : il exige un geste tout frais.
      if (first === "ecran" && !(await showStage("ecran"))) return;
      try {
        tracks.current.mic = await openMic();
      } catch (error) {
        setNotice(captureProblem(error, "micro"));
        return;
      }
      broadcast.current = new LiveBroadcast(liveId, meId);
      setOnAir(true);
      if (first === "camera") await showStage("camera");
      await push();
    },
    [liveId, meId, push, showStage],
  );

  // Voix et caméra démarrent seules ; l'écran attend un geste.
  const firstStage = useRef<LiveStage | null>(null);
  useEffect(() => {
    if (!isHost || !running || firstStage.current) return;
    firstStage.current = stage;
    if (stage !== "ecran") void goOnAir(stage);
  }, [isHost, running, stage, goOnAir]);

  useEffect(
    () => () => {
      broadcast.current?.close();
      broadcast.current = null;
      tracks.current.mic?.stop();
      tracks.current.image?.stop();
      tracks.current = { mic: null, image: null };
    },
    [],
  );

  useEffect(() => {
    if (isHost && video.current) {
      video.current.srcObject = camera;
      video.current.muted = true;
      if (camera) void video.current.play().catch(() => undefined);
    }
  }, [camera, isHost]);

  /* ── Le halo suit la voix, mesurée sur le vrai signal ── */
  useEffect(() => {
    if (stage !== "voix" || !(isHost ? onAir : receiver === "direct" && !silent)) return;
    const source = isHost
      ? tracks.current.mic && new MediaStream([tracks.current.mic])
      : incoming.current?.stream;
    if (!source || source.getAudioTracks().length === 0) return;
    const context = new AudioContext();
    const meter = context.createAnalyser();
    meter.fftSize = 512;
    context.createMediaStreamSource(source).connect(meter);
    const data = new Uint8Array(meter.fftSize);
    let frame = 0;
    let level = 0;
    const paint = () => {
      meter.getByteTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += ((v - 128) / 128) ** 2;
      const now = Math.min(1, Math.sqrt(sum / data.length) * 5);
      level = Math.max(now, level * 0.88);
      rings.current?.style.setProperty("--lv", level.toFixed(3));
      frame = requestAnimationFrame(paint);
    };
    paint();
    return () => {
      cancelAnimationFrame(frame);
      void context.close();
    };
  }, [stage, isHost, onAir, receiver, silent]);

  /* ── Chat ── */
  const lastId = lines.at(-1)?.id;
  useEffect(() => {
    const el = chat.current;
    if (!el) return;
    // On suit la conversation, sauf si la personne relit plus haut.
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  async function say(event: React.FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !me) return;
    setDraft("");
    const { message, error } = await sendLiveMessage(liveId, me.id, body);
    if (error || !message) {
      setDraft(body);
      toast("Message non envoyé, réessaie", "err");
      return;
    }
    setLines((prev) => [...prev, { ...message, author: me }]);
    if (chat.current) chat.current.scrollTop = chat.current.scrollHeight;
  }

  /* ── Réactions ── */
  function launch(kind: LiveReactionKind) {
    const id = ++flyerId.current;
    setFlyers((prev) => [...prev.slice(-24), { id, kind, dx: Math.random() * 60 - 40, turn: Math.random() * 50 - 25 }]);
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
    broadcast.current?.close();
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

  const showsImage = stage !== "voix" && (isHost ? Boolean(camera) : receiver === "direct");
  const pinned = live.prompt;

  return (
    <div className="lv" style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
      <div className="lv-stage" data-stage={showsImage ? stage : "voix"}>
        <video
          ref={video}
          playsInline
          autoPlay
          className={`lv-video${isHost && stage === "camera" ? " lv-video--me" : ""}`}
          hidden={!showsImage}
          aria-label={stage === "ecran" ? `Écran de ${host?.prenom ?? "l'hôte"}` : `Caméra de ${host?.prenom ?? "l'hôte"}`}
        />
        {showsImage ? null : (
          <div className="lv-voice" ref={rings}>
            <i aria-hidden="true" />
            <i aria-hidden="true" />
            <Avatar name={host?.prenom} handle={host?.pseudo} color={host?.avatar_color} src={host?.avatar_url} px={148} />
          </div>
        )}
        {isHost && !onAir ? (
          <div className="lv-state">
            <p>{notice || (stage === "ecran" ? "Choisis la fenêtre à montrer pour commencer." : "Ouverture du micro…")}</p>
            {notice || stage === "ecran" ? (
              <button type="button" className="lv-cta" onClick={() => void goOnAir(stage)}>
                {stage === "ecran" ? "Partager mon écran" : "Réessayer"}
              </button>
            ) : null}
          </div>
        ) : null}
        {isHost && onAir && notice ? <div className="lv-state"><p role="alert">{notice}</p></div> : null}
        {!isHost && meId && receiver !== "direct" ? (
          <div className="lv-state" role="status">
            <p>{RECEIVER_TEXT[receiver]}</p>
            {receiver !== "attente" ? (
              <button type="button" className="lv-cta" onClick={() => incoming.current?.again()}>Réessayer</button>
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
            onClick={() => {
              if (!video.current) return;
              video.current.muted = false;
              void video.current.play();
              setSilent(false);
            }}
          >
            <FxIcon name="vol" size={20} /> Activer le son
          </button>
        ) : null}
      </div>

      <header className="lv-top">
        <button type="button" className="lv-ib" aria-label={isHost ? "Quitter le direct" : "Fermer le direct"} onClick={() => (isHost ? setLeaving(true) : onClose())}>
          <FxIcon name="back" size={24} />
        </button>
        <Avatar name={host?.prenom} handle={host?.pseudo} color={host?.avatar_color} src={host?.avatar_url} px={42} />
        <div className="lv-who">
          <h1>{live.title}</h1>
          <p>{host?.prenom ?? "Compte supprimé"} · {since(live.started_at)}</p>
        </div>
        <button type="button" className="lv-ib" aria-label="Partager le direct" onClick={() => setSharing(true)}>
          <FxIcon name="share" size={21} />
        </button>
      </header>
      <div className="lv-tags">
        <span className="lv-on">Direct</span>
        {viewers !== null ? (
          <span className="lv-n" aria-label={`${viewers} personne${viewers > 1 ? "s" : ""} dans la salle`}>
            <FxIcon name="eye" size={15} /> {viewers}
          </span>
        ) : null}
        {!isHost && host ? (
          <span className="lv-follow"><FxFollow me={meId} targetId={live.host_id} pseudo={host.pseudo} /></span>
        ) : null}
      </div>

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
        <div className="lv-chat" ref={chat} role="log" aria-live="polite">
          {lines.length === 0 ? <p className="lv-none">Écris le premier message.</p> : null}
          {lines.map((line) => (
            <p key={line.id}>
              <Avatar name={line.author?.prenom} handle={line.author?.pseudo} color={line.author?.avatar_color} px={28} />
              <span>
                <b>{line.author?.prenom ?? "Compte supprimé"}</b> {line.body}
              </span>
            </p>
          ))}
        </div>
        {me ? (
          <form className="lv-form" onSubmit={(event) => void say(event)}>
            <input
              value={draft}
              maxLength={280}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={pinned && !isHost ? "Répondre…" : "Écrire dans le chat…"}
              aria-label="Message au chat"
            />
            {draft.trim() ? (
              <button type="submit" aria-label="Envoyer"><FxIcon name="send" size={20} /></button>
            ) : (
              REACTIONS.map((r) => (
                <button key={r.kind} type="button" data-kind={r.kind} aria-label={r.label} onClick={() => react(r.kind)}>
                  <FxIcon name={r.icon} size={22} />
                </button>
              ))
            )}
          </form>
        ) : null}
        {isHost ? (
          <div className="lv-desk" role="toolbar" aria-label="Commandes du direct">
            <button
              type="button"
              aria-pressed={!muted}
              disabled={!onAir}
              onClick={() => {
                const mic = tracks.current.mic;
                if (!mic) return;
                mic.enabled = muted;
                setMuted(!muted);
              }}
            >
              <FxIcon name={muted ? "micoff" : "mic"} size={21} />
              {muted ? "Coupé" : "Micro"}
            </button>
            {STAGES.filter((s) => s.stage !== "voix").map((s) => (
              <button
                key={s.stage}
                type="button"
                aria-pressed={stage === s.stage && Boolean(camera)}
                disabled={!onAir}
                onClick={() => void showStage(stage === s.stage && camera ? "voix" : s.stage)}
              >
                <FxIcon name={s.icon} size={21} />
                {s.label}
              </button>
            ))}
            <button type="button" aria-pressed={asking} onClick={() => setAsking((v) => !v)}>
              <FxIcon name="help" size={21} />
              Question
            </button>
            <button type="button" className="lv-stop" onClick={() => setLeaving(true)}>
              <FxIcon name="x" size={21} />
              Terminer
            </button>
          </div>
        ) : null}
      </section>

      <div className="lv-fly" aria-hidden="true">
        {flyers.map((f) => (
          <span
            key={f.id}
            data-kind={f.kind}
            style={{ "--dx": `${f.dx}px`, "--rt": `${f.turn}deg` } as React.CSSProperties}
            onAnimationEnd={() => setFlyers((prev) => prev.filter((x) => x.id !== f.id))}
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
      <ShareSheet
        open={sharing}
        onClose={() => setSharing(false)}
        title={live.title}
        url={typeof window === "undefined" ? "" : `${window.location.origin}/live/${live.id}`}
      />
    </div>
  );
}
