"use client";

/**
 * La salle d'un direct, plein écran.
 *
 * L'hôte tient la régie (`lib/live-host.ts`) ; les autres regardent, écrivent,
 * réagissent et participent. Tout ce qui s'affiche vient de la salle
 * (`lib/live-feed.ts`) : les personnes présentes, les messages, les manches,
 * l'état de la connexion, et l'onde de la voix. Quand le flux n'arrive pas, la
 * salle le dit au lieu de faire semblant.
 *
 * Ni l'écoute ni la diffusion ne vivent ici : sortir de la salle réduit l'une
 * dans son lecteur, l'autre dans la régie flottante.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Avatar } from "@/components/Avatar";
import { PresentSheet } from "@/components/PresentSheet";
import { ShareSheet } from "@/components/ShareSheet";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { FxFollow } from "@/components/flamme/FxFollow";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { LiveBoard } from "@/components/live/LiveBoard";
import { LiveCrowd } from "@/components/live/LiveCrowd";
import { InsetHandle, LiveDesk } from "@/components/live/LiveDesk";
import { LiveEnd } from "@/components/live/LiveEnd";
import { LiveSparks, REACTIONS } from "@/components/live/LiveSparks";
import { LiveTalk } from "@/components/live/LiveTalk";
import { RoundMaker } from "@/components/live/RoundMaker";
import { SceneMark } from "@/components/live/SceneMark";
import { StageBar } from "@/components/live/StageBar";
import { StageDoor } from "@/components/live/StageDoor";
import { Uptime } from "@/components/live/Uptime";
import { useFull } from "@/components/live/useFull";
import { usePictureHeight } from "@/components/live/usePictureHeight";
import { useStage } from "@/components/live/useStage";
import { ViewerBar } from "@/components/live/ViewerBar";
import { VoiceLine } from "@/components/live/VoiceLine";
import { ObjectCard } from "@/components/ObjectCard";
import { isDemoMode } from "@/lib/backend";
import { callsWork, openExternal } from "@/lib/desktop";
import { haptic } from "@/lib/haptics";
import { holdFeed, useRoom, type LiveFeed } from "@/lib/live-feed";
import { dropAir, finishLive, host as goOnAir, lastEnd, mayBroadcast, takeOver } from "@/lib/live-host";
import { askAgain, hangUp, listen, mute, playSound } from "@/lib/live-listen";
import { useHosting, useListening } from "@/lib/live-on";
import { canPop, popRemote } from "@/lib/live-remote";
import { MAX_VIEWERS, type ReceiverState } from "@/lib/live-stream";
import { LIVE_SCENES, needsScreen, type StudioState } from "@/lib/live-studio";
import { goDark, hold, keepAwake } from "@/lib/native";
import { objectOf } from "@/lib/objects";
import { useFocusOnMount } from "@/lib/ui/focus-on-mount";
import { toneFor } from "@/lib/ui/tone";
import type { LiveChatLine } from "@/lib/lives";
import type { LivePerson, User } from "@/lib/types";

/** Ce que la salle dit quand le flux n'est pas là. Elle continue d'essayer. */
function waiting(state: Exclude<ReceiverState, "direct">, host: string): string {
  if (state === "attente") return "Connexion au direct…";
  if (state === "complet") return `Les ${MAX_VIEWERS} places d'écoute sont prises. Tu entres dès qu'une se libère, le chat est ouvert.`;
  if (state === "perdu") return "Le son ne passe pas entre vos deux réseaux. On réessaie, le chat est ouvert.";
  return isDemoMode()
    ? "Salon d'exemple : personne n'y parle. Lance ton direct pour essayer le son."
    : `${host} n'a pas encore ouvert son micro. Le son arrivera tout seul.`;
}

const OFF: StudioState = {
  onAir: false, muted: false, scene: "voix", camera: false, source: null, facing: "user",
  inset: { x: 1, y: 1, size: 0.26, round: false }, preview: null, mic: null, notice: "", picking: null, busy: false, heard: [], blocked: false,
};
const nothing = () => () => undefined;
const off = () => OFF;
const NO_LINES: LiveChatLine[] = [];

/** L'image d'un téléphone tenu droit remplit l'écran ; une image large garde son cadre. */
type Shape = "voix" | "haut" | "large";
type IosVideo = HTMLVideoElement & { webkitSetPresentationMode?: (mode: string) => void };
const ASLEEP_MS = 3200;
const HIDDEN_CHAT = "devnet:direct-messages";

/** Le choix de cacher les messages vaut pour tous les directs. */
function useChatChoice(): [boolean, () => void] {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_CHAT) !== "caches";
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(HIDDEN_CHAT, open ? "caches" : "ouverts");
    } catch {
      /* le choix vaut pour cette salle */
    }
  };
  return [open, toggle];
}

export function LiveRoom({ liveId, me, onClose }: { liveId: string; me: User | null; onClose: () => void }) {
  const toast = useToast();
  const [feed, setFeed] = useState<LiveFeed | null>(null);
  const [tall, setTall] = useState(false);
  const [chatOpen, toggleChat] = useChatChoice();
  const [awake, setAwake] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [sheet, setSheet] = useState<"salle" | "participer" | "monter" | "scene" | null>(null);
  const [tab, setTab] = useState("chat");
  /** L'invitation mise de côté : la salle garde un bouton pour y revenir. */
  const [later, setLater] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [taking, setTaking] = useState(false);
  /** Depuis quand les messages sont cachés, pour compter ceux qu'on n'a pas lus. */
  const [hiddenAt, setHiddenAt] = useState(() => Date.now());

  const video = useRef<HTMLVideoElement>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  const meId = me?.id ?? null;
  const person = useMemo<LivePerson | null>(
    () => (me ? { id: me.id, prenom: me.prenom, pseudo: me.pseudo, avatar_color: me.avatar_color, avatar_url: me.avatar_url } : null),
    [me],
  );
  useEffect(() => {
    const { feed: mine, release } = holdFeed(liveId, person);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la salle s'ouvre avec la page et se ferme avec elle
    setFeed(mine);
    return release;
  }, [liveId, person]);

  const live = useRoom(feed, (room) => room.live, undefined);
  const viewers = useRoom(feed, (room) => room.viewers, null);
  const totals = useRoom(feed, (room) => room.totals, null);
  const lost = useRoom(feed, (room) => room.lost, false);
  const lines = useRoom(feed, (room) => room.lines, NO_LINES);

  const hosting = useHosting();
  const here = hosting?.live.id === liveId ? hosting : null;
  const studio = here?.studio ?? null;
  const desk = useSyncExternalStore(studio?.subscribe ?? nothing, studio?.read ?? off, off);
  const heard = useListening();
  const mine = heard?.live.id === liveId ? heard : null;
  const receiver: ReceiverState = mine?.state ?? "attente";
  const silent = Boolean(mine?.blocked);

  const hostId = live?.host_id ?? null;
  const isHost = Boolean(meId && hostId === meId);
  /** Mon direct, diffusé par un autre de mes appareils. */
  const pilot = isHost && !here;
  const over = live?.state === "termine";
  const running = Boolean(live) && !over;
  const stage = live?.stage ?? "voix";
  useFocusOnMount(cancelRef, leaving);

  const scene = useStage(feed, meId);
  const guests = scene.guests.filter((guest) => guest.state === "scene");
  const invited = scene.mine?.state === "invite";
  const asked = scene.guests.filter((guest) => guest.state === "demande").length;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- une nouvelle invitation se montre toujours
    if (!invited) setLater(false);
  }, [invited]);

  /* ── Diffuser, piloter, ou écouter ── */
  const leads = running && isHost && person !== null;
  useEffect(() => {
    const room = feed?.read().live;
    if (!leads || !feed || !room || !person) return;
    if (mayBroadcast(feed)) goOnAir(room, person);
    else feed.lead("pilote");
  }, [leads, feed, person]);
  const hears = running && !lost && person !== null && hostId !== null && !isHost;
  useEffect(() => {
    const room = feed?.read().live;
    if (hears && room && person) listen(room, person);
  }, [hears, feed, person]);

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

  // Le son sort du lecteur partagé : ici, l'image seule.
  const { onAir } = desk;
  const shown = here ? desk.scene !== "voix" || desk.heard.length > 0 : receiver === "direct" && mine?.quality !== "son" && (stage !== "voix" || guests.length > 0);
  const picture = !shown ? null : here ? desk.preview : (mine?.stream ?? null);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    // iOS Safari lit l'attribut « muted » (React ne l'écrit pas) pour autoriser la lecture.
    el.defaultMuted = true;
    el.setAttribute("muted", "");
    el.setAttribute("playsinline", "");
    el.muted = true;
    el.srcObject = picture;
    if (!picture) return;
    const start = () => void el.play().catch(() => undefined);
    el.addEventListener("loadedmetadata", start);
    start();
    return () => el.removeEventListener("loadedmetadata", start);
  }, [picture, stage]);
  usePictureHeight(video, !isHost && picture !== null);

  /* L'écran reste allumé, et le direct continue en miniature hors de l'application. */
  const alive = running && !isHost && receiver === "direct";
  useEffect(() => {
    if (!alive) return;
    const sleep = keepAwake();
    const release = hold("direct");
    return () => {
      sleep();
      release();
    };
  }, [alive]);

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
    return () => clearTimeout(nap.current);
  }, []);

  const { full, turned, toggle: toggleFull } = useFull(picture !== null && !tall);
  const hide = useCallback(() => {
    setHiddenAt(Date.now());
    toggleChat();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `toggleChat` suit `chatOpen`
  }, [chatOpen]);
  const unread = chatOpen ? 0 : lines.filter((line) => line.author_id !== meId && Date.parse(line.created_at) > hiddenAt).length;

  // Les touches des lecteurs vidéo : f, c, m.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element | null)?.closest?.("input, textarea, [contenteditable], [role='dialog']")) return;
      const run = { f: toggleFull, c: hide, m: () => mine && mute(!mine.muted) }[event.key.toLowerCase()];
      if (!run) return;
      event.preventDefault();
      wake();
      run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFull, hide, mine, wake]);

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

  const problem = useCallback((text: string) => toast(text, "err"), [toast]);

  async function finish() {
    if (!live || !feed) return;
    const failed = await finishLive(live, feed);
    if (failed) return toast(failed, "err");
    setLeaving(false);
  }

  function close() {
    // Rien ne part encore : garder une régie muette ne servirait à rien.
    if (here && !onAir) dropAir();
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
  const ended = lastEnd(liveId);
  if (ended && over) return <LiveEnd title={ended.title} pin={ended.pin} totals={ended.totals} onClose={onClose} />;
  if (over || (lost && !isHost)) {
    const object = live.pin_href ? objectOf(live.pin_href) : null;
    return (
      <div className="lv lv--msg" style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
        <Avatar name={host?.prenom} handle={host?.pseudo} color={host?.avatar_color} src={host?.avatar_url} px={104} />
        <h1 className="disp">{over ? "Le direct est terminé" : "L'hôte a quitté le direct"}</h1>
        <p>{live.title}</p>
        <div className="lv-follow">
          {host ? <FxFollow me={meId} targetId={live.host_id} pseudo={host.pseudo} label={`Suivre ${host.prenom}`} /> : null}
        </div>
        {object ? <ObjectCard object={object} /> : null}
        <button type="button" className="lv-cta" onClick={onClose}>Revenir</button>
      </div>
    );
  }

  const shape: Shape = !picture ? "voix" : tall ? "haut" : "large";
  const sleeping = !awake && (full || (shape === "large" && !isHost));
  const starting = here?.first ?? "voix";
  const ready = !isHost || pilot || onAir;

  return (
    <div
      className="lv"
      data-shape={shape}
      data-chat={chatOpen}
      data-host={isHost}
      data-asleep={sleeping}
      data-full={full || undefined}
      data-turn={turned || undefined}
      style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}
      onPointerMove={(event) => full && event.pointerType === "mouse" && wake()}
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
          aria-label={guests.length > 0 ? `${host?.prenom ?? "L'hôte"} et ${guests.map((guest) => guest.user?.prenom ?? "un invité").join(", ")}` : stage === "ecran" ? `Écran de ${host?.prenom ?? "l'hôte"}` : `Caméra de ${host?.prenom ?? "l'hôte"}`}
        />
        {picture || (here && !onAir && needsScreen(starting)) ? null : (
          <div className="lv-voice">
            <VoiceLine analyser={here ? (desk.muted ? null : here.voice) : silent ? null : (mine?.analyser ?? null)} weight={9} className="lv-line" />
            <Avatar name={host?.prenom} handle={host?.pseudo} color={host?.avatar_color} src={host?.avatar_url} px={148} />
          </div>
        )}
        {studio ? <InsetHandle studio={studio} state={desk} video={video} /> : null}
        {here && !onAir ? (
          <div className="lv-state">
            <p>{desk.notice || (needsScreen(starting) ? "Choisis ce que tu veux montrer pour commencer." : "Ouverture du micro…")}</p>
            {desk.notice || needsScreen(starting) ? (
              <button type="button" className="lv-cta" disabled={desk.busy} onClick={() => void studio?.start(starting)}>
                {needsScreen(starting) ? "Partager mon écran" : "Réessayer"}
              </button>
            ) : null}
          </div>
        ) : null}
        {here && onAir && desk.notice ? <div className="lv-state"><p role="alert">{desk.notice}</p></div> : null}
        {pilot ? (
          <div className="lv-state">
            <p>{taking ? "Passage de l'antenne…" : lost ? "L'appareil qui diffusait ne répond plus." : "Ton direct part d'un autre appareil. Tu le mènes d'ici."}</p>
            <button
              type="button"
              className="lv-cta"
              disabled={taking}
              onClick={() => {
                if (!person) return;
                setTaking(true);
                void takeOver(live, person).finally(() => setTaking(false));
              }}
            >
              {lost ? "Reprendre ici" : "Diffuser d'ici"}
            </button>
          </div>
        ) : null}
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
          <button type="button" className="lv-cta lv-sound" onClick={() => void playSound()}>
            <FxIcon name="vol" size={20} /> Activer le son
          </button>
        ) : null}
      </div>

      <div className="lv-top">
        <button
          type="button"
          className="lv-ib"
          aria-label={here && onAir ? "Sortir de la salle, le direct continue" : receiver === "direct" ? "Réduire et continuer d'écouter" : "Fermer la salle"}
          onClick={close}
        >
          <FxIcon name={(here && onAir) || receiver === "direct" ? "chev" : "back"} size={24} />
        </button>
        <span className="lv-on" data-soon={!ready || undefined}>{ready ? "Direct" : "Pas encore à l'antenne"}</span>
        <Uptime from={live.started_at} />
        {viewers !== null ? (
          <button type="button" className="lv-n lv-crowd" aria-label={`${viewers} personne${viewers > 1 ? "s" : ""} dans la salle : voir la liste`} onClick={() => setSheet("salle")}>
            <FxIcon name="users" size={16} /> <Swap>{viewers}</Swap>
            {isHost && asked > 0 ? <i>{asked}</i> : null}
          </button>
        ) : null}
        <b className="lv-title">{live.title}</b>
        <span className="lv-gap" />
        {here && canPop() ? (
          <button type="button" className="lv-ib" aria-label="Ouvrir la régie dans sa propre fenêtre" onClick={() => void popRemote().then((refused) => refused && problem(refused))}>
            <FxIcon name="detach" size={21} />
          </button>
        ) : null}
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

      <div className="lv-bar" role="toolbar" aria-label="Lecteur" hidden={!ready}>
        <ViewerBar heard={mine} host={isHost} picture={picture !== null} chat={chatOpen} unread={unread} full={full} onChat={hide} onFloat={() => void toFloat()} onFull={toggleFull} />
      </div>

      <header className="lv-info">
        <Avatar name={host?.prenom} handle={host?.pseudo} color={host?.avatar_color} src={host?.avatar_url} px={44} />
        <div className="lv-who">
          <h1>{live.title}</h1>
          <p>{host?.prenom ?? "Compte supprimé"}{guests.length > 0 ? ` avec ${guests.map((guest) => guest.user?.prenom ?? "un invité").join(", ")}` : ""}</p>
        </div>
        {!isHost && host ? (
          <span className="lv-follow"><FxFollow me={meId} targetId={live.host_id} pseudo={host.pseudo} /></span>
        ) : null}
      </header>

      <section className="lv-side" aria-label="La salle">
        {here?.echo ? (
          <div className="lv-warn" role="alert">
            <FxIcon name="volx" size={22} />
            <p><b>Ton direct revient dans ton micro.</b> Un appareil proche le joue à voix haute : coupe son son, ou mets un casque.</p>
          </div>
        ) : null}
        {here && desk.blocked ? (
          <button type="button" className="lv-cta" onClick={() => studio?.enableSound()}><FxIcon name="vol" size={20} /> Entendre tes invités</button>
        ) : null}
        {isHost && asked > 0 ? (
          <button type="button" className="lv-knock" onClick={() => setSheet("salle")}>
            <FxIcon name="hand" size={21} />
            {asked > 1 ? `${asked} personnes demandent à monter` : `${scene.guests.find((guest) => guest.state === "demande")?.user?.prenom ?? "Quelqu'un"} demande à monter`}
            <b>Voir</b>
          </button>
        ) : null}
        {invited && later ? (
          <button type="button" className="lv-knock" onClick={() => setLater(false)}>
            <FxIcon name="hand" size={21} />
            {host?.prenom ?? "L'hôte"} t&apos;invite sur scène
            <b>Répondre</b>
          </button>
        ) : null}
        {feed ? <LiveBoard feed={feed} lead={isHost} canPlay={me !== null} still={isHost} onProblem={problem} /> : null}
        {feed && chatOpen ? (
          <LiveTalk feed={feed} me={meId} lead={isHost} tab={tab} onTab={setTab} onProblem={problem}>
            {me ? (
              <div className="lv-rail" role="group" aria-label="Participer">
                {isHost || mine?.stage ? null : scene.mine?.state === "demande" ? (
                  <button type="button" className="lv-up" aria-pressed="true" aria-label="Annuler ma demande" onClick={scene.drop}>
                    <FxIcon name="hand" size={22} />
                    <small>Annuler</small>
                  </button>
                ) : receiver === "direct" && !invited ? (
                  <button type="button" className="lv-up" aria-label="Monter sur scène" onClick={() => setSheet("monter")}>
                    <FxIcon name="hand" size={22} />
                    <small>Monter</small>
                  </button>
                ) : null}
                {REACTIONS.map((one) => (
                  <button key={one.kind} type="button" data-kind={one.kind} data-haptic="none" aria-label={one.label} onClick={() => { haptic("light"); feed.react(one.kind); }}>
                    <FxIcon name={one.icon} size={23} />
                    {totals?.[one.kind] ? <small>{totals[one.kind]}</small> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </LiveTalk>
        ) : null}
        {mine?.stage ? <StageBar stage={mine.stage} hushed={scene.mine?.hushed ?? false} onLeave={() => toast("Tu es redescendu. Tu continues à regarder.")} /> : null}
        {isHost ? (
          <LiveDesk studio={studio} state={desk} guests={guests.length} asked={asked} onCrowd={() => setSheet("salle")} onPlay={() => setSheet("participer")} onScenes={() => setSheet("scene")} onStop={() => setLeaving(true)} />
        ) : null}
      </section>

      <LiveSparks feed={feed} />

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
      {sheet === "salle" && feed ? (
        <LiveCrowd feed={feed} hostId={live.host_id} me={meId} guests={scene.guests} act={isHost ? scene.act : null} onProblem={problem} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === "participer" && meId && feed ? (
        <Sheet open onClose={() => setSheet(null)} title="Faire participer la salle">
          <RoundMaker feed={feed} me={meId} onDone={() => setSheet(null)} />
        </Sheet>
      ) : null}
      {sheet === "scene" && studio ? (
        <Sheet open onClose={() => setSheet(null)} title="Choisir la scène">
          <div className="lvs lvs--scenes" role="group" aria-label="Scènes">
            {LIVE_SCENES.map((item) => (
              <button
                key={item.scene}
                type="button"
                aria-pressed={desk.scene === item.scene}
                disabled={!desk.onAir || desk.busy}
                onClick={() => {
                  setSheet(null);
                  void studio.go(item.scene);
                }}
              >
                <SceneMark scene={item.scene} />
                <span><b>{item.label}</b><small>{item.note}</small></span>
              </button>
            ))}
          </div>
        </Sheet>
      ) : null}
      {me && ((invited && !later && !mine?.stage) || sheet === "monter") ? (
        <StageDoor
          key={invited ? "invite" : "demande"}
          host={host?.prenom ?? "L'hôte"}
          me={me}
          invited={invited}
          onGo={async (camera) => {
            const refused = invited ? await scene.climb(camera) : await scene.ask(camera);
            if (!refused) setSheet(null);
            return refused;
          }}
          onRefuse={invited ? scene.drop : undefined}
          onClose={() => (invited ? setLater(true) : setSheet(null))}
        />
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
