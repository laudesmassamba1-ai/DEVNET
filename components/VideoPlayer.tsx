"use client";

/**
 * Le lecteur vidéo de DevNet — sur mesure, gestes compris.
 *
 * Le lecteur natif a trois défauts dans un fil : il ne prend pas les
 * couleurs de l'app, ses commandes sont minuscules au pouce, et il ne sait
 * rien des gestes qu'on attend d'une vidéo mobile. Celui-ci est le nôtre :
 *
 *  · **un tap** appuie sur lecture/pause ;
 *  · **double tap à gauche / à droite** recule / avance de 10 s, avec la
 *    valeur qui s'affiche — le geste se voit ;
 *  · **glissement vertical** règle le volume (moitié droite) ou la
 *    luminosité (moitié gauche) ;
 *  · la **barre de progression** se tire au doigt comme à la souris.
 *
 * Tout passe par les pointeurs (`pointerdown` et amis) : un seul chemin
 * pour la souris, le doigt et le stylet, donc pas de logique double.
 * Chaque geste est aussi au **clavier** (espace, flèches, M, F) : un
 * lecteur tactile seulement serait un lecteur inutilisable au bureau.
 *
 * Les couleurs viennent des jetons : le rouge de l'accent pour la
 * progression, l'encre pour le voile — le lecteur s'habille dans les deux
 * thèmes sans le savoir. Les durées passent par les jetons de mouvement,
 * et rien ne bouge en boucle.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { isDesktop, setWindowFullscreen } from "@/lib/desktop";

/** Vitesses proposées, dans l'ordre du bouton. */
const RATES = [1, 1.25, 1.5, 2, 0.75] as const;

/** Délai entre deux taps pour qu'il compte comme double tap. */
const DOUBLE_TAP_MS = 280;

/** Les commandes se rangent d'elles-mêmes après ce silence. */
const HIDE_MS = 2800;

/** Au doigt, la barre reste plus longtemps : il faut la viser. */
const HIDE_MS_TOUCH = 5200;

/** Un doigt sur l'écran — pas de survol pour rappeler les commandes. */
function coarsePointer(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Le retour visuel d'un geste : « −10 s », « volume 60 % ». */
type Feedback = { text: string; icon: "play" | "volume" | "volume-off" | "sun" } | null;

export function VideoPlayer({
  src,
  label = "Vidéo",
  className = "",
  autoPause = true,
}: {
  src: string;
  /** Nom accessible du lecteur, pour la lecture orale. */
  label?: string;
  className?: string;
  /** Pause quand le lecteur sort de l'écran — la règle du fil. */
  autoPause?: boolean;
}) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gesture = useRef<{
    x: number;
    y: number;
    t: number;
    moved: boolean;
    mode: "" | "volume" | "lumière";
    startVolume: number;
    startBrightness: number;
    controlsWereVisible: boolean;
  } | null>(null);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState<number>(1);
  const [brightness, setBrightness] = useState(1);
  const [controls, setControls] = useState(true);
  const [scrubbing, setScrubbing] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const [pipSupported, setPipSupported] = useState(false);
  const [failed, setFailed] = useState(false);

  /* ── Vie du lecteur ── */

  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(
      () => setControls(false),
      coarsePointer() ? HIDE_MS_TOUCH : HIDE_MS,
    );
  }, []);

  const wake = useCallback(() => {
    setControls(true);
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => {
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (tapTimer.current) clearTimeout(tapTimer.current);
    };
  }, []);

  // Le défilement et la puissance de calcul. Quand le lecteur quitte
  // l'écran en jouant, on tente de le **décrocher** (mini-fenêtre) pour
  // que le regard suive le défilement — c'est le mode PiP. Sans
  // mini-fenêtre (refusée, ou non supportée), la règle du fil reprend :
  // on coupe. Une vidéo hors écran qui continuerait à décoder, c'est de
  // la batterie et de la data dépensées pour rien — un appareil partagé
  // entre dix fonctionnalités ne peut pas se le permettre.
  useEffect(() => {
    if (!autoPause) return;
    const shell = shellRef.current;
    const video = videoRef.current;
    if (!shell || !video || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting || video.paused) return;
        const pipable = video as HTMLVideoElement & {
          requestPictureInPicture?: () => Promise<unknown>;
        };
        if (
          document.pictureInPictureEnabled &&
          !document.pictureInPictureElement &&
          typeof pipable.requestPictureInPicture === "function"
        ) {
          pipable.requestPictureInPicture().catch(() => video.pause());
        } else {
          video.pause();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(shell);
    return () => observer.disconnect();
  }, [autoPause]);

  useEffect(() => {
    const onFsChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    /* Vieux WebKit : l'événement porte le même nom, préfixé. Sans lui,
       le bouton croit toujours être en plein écran. */
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  // La mini-fenêtre suit son propre état : entrée, sortie, ou fermeture
  // par l'utilisateur depuis le système.
  useEffect(() => {
    setPipSupported(
      typeof document !== "undefined" && document.pictureInPictureEnabled === true,
    );
    const onEnter = () => setPip(true);
    const onLeave = () => setPip(false);
    document.addEventListener("enterpictureinpicture", onEnter);
    document.addEventListener("leavepictureinpicture", onLeave);
    return () => {
      document.removeEventListener("enterpictureinpicture", onEnter);
      document.removeEventListener("leavepictureinpicture", onLeave);
    };
  }, []);

  // Onglet masqué, vidéo pas décrochée : on arrête de décoder. Le
  // processeur de l'appareil est partagé — l'écran éteint ne doit pas
  // garder le moteur vidéo chaud.
  useEffect(() => {
    const onVisibility = () => {
      const video = videoRef.current;
      if (
        document.visibilityState === "hidden" &&
        video &&
        !video.paused &&
        !document.pictureInPictureElement
      ) {
        video.pause();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  function showFeedback(text: string, icon: NonNullable<Feedback>["icon"]) {
    setFeedback({ text, icon });
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => setFeedback(null), 700);
  }

  /* ── Commandes ── */

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
    wake();
  }

  function seekBy(delta: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.min(Math.max(0, video.currentTime + delta), duration || Infinity);
    showFeedback(`${delta > 0 ? "+" : "−"}${Math.abs(delta)} s`, "play");
    wake();
  }

  function seekTo(ratio: number) {
    const video = videoRef.current;
    if (!video || !duration) return;
    video.currentTime = Math.min(Math.max(0, ratio), 1) * duration;
  }

  function applyVolume(next: number, announce = true) {
    const video = videoRef.current;
    const clamped = Math.min(Math.max(0, next), 1);
    setVolume(clamped);
    if (video) {
      video.volume = clamped;
      video.muted = clamped === 0;
    }
    setMuted(clamped === 0);
    if (announce) showFeedback(`volume ${Math.round(clamped * 100)} %`, clamped === 0 ? "volume-off" : "volume");
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    if (muted || video.volume === 0) {
      applyVolume(volume > 0 ? volume : 1);
    } else {
      video.muted = true;
      setMuted(true);
      showFeedback("muet", "volume-off");
    }
    wake();
  }

  function cycleRate() {
    const next = RATES[(RATES.indexOf(rate as (typeof RATES)[number]) + 1) % RATES.length];
    setRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
    showFeedback(`${String(next).replace(".", ",")}×`, "play");
    wake();
  }

  /**
   * Le plein écran, sur toutes les plateformes.
   *
   * Trois chemins, dans cet ordre, parce qu'aucun ne marche partout :
   *
   *  1. l'API standard, sur le **conteneur** — elle emporte nos contrôles,
   *     la barre de progression et le son, ce que la vidéo seule ne donne
   *     pas ;
   *  2. le préfixe WebKit (`webkitRequestFullscreen`), encore seul connu
   *     d'anciens Safari de bureau ;
   *  3. le plein écran **natif de la vidéo**, sur iPhone : iOS ne met
   *     jamais un `div` en plein écran, même depuis une PWA installée.
   *
   * Le bouton ne fait donc plus rien de silencieux : chaque branche aboutit
   * à un écran plein, ou à rien du tout — jamais à un clic sans effet.
   */
  function toggleFullscreen() {
    const shell = shellRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    if (!shell) return;
    wake();

    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const active = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
    if (active) {
      if (typeof doc.exitFullscreen === "function") {
        void doc.exitFullscreen().catch(() => undefined);
      } else {
        void doc.webkitExitFullscreen?.();
      }
      return;
    }

    const video = videoRef.current as (HTMLVideoElement & {
      webkitEnterFullscreen?: () => void;
    }) | null;
    const native = () => video?.webkitEnterFullscreen?.();

    /* Dans l'application de bureau, le plein écran est celui de la
       **fenêtre** : WebKitGTK refuse de mettre un élément de page plein
       écran, et le bouton semblait ne rien faire. Si la commande échoue,
       la chaîne retombe sur le plein écran d'élément puis sur celui de la
       vidéo — jamais sur un clic sans effet. */
    if (isDesktop()) {
      void setWindowFullscreen(!fullscreen)
        .then((done) => {
          if (done) {
            setFullscreen((value) => !value);
          } else if (typeof shell.requestFullscreen === "function") {
            void shell.requestFullscreen().catch(native);
          } else {
            native();
          }
        })
        .catch(() => {
          if (typeof shell.requestFullscreen === "function") {
            void shell.requestFullscreen().catch(native);
          } else {
            native();
          }
        });
      return;
    }

    if (typeof shell.requestFullscreen === "function") {
      void shell.requestFullscreen().catch(native);
    } else if (typeof shell.webkitRequestFullscreen === "function") {
      void Promise.resolve(shell.webkitRequestFullscreen()).catch(native);
    } else {
      native();
    }
  }

  /** La vidéo se décroche de la page — ou y revient. */
  function togglePiP() {
    const video = videoRef.current as (HTMLVideoElement & {
      requestPictureInPicture?: () => Promise<unknown>;
      webkitSetPresentationMode?: (mode: string) => void;
    }) | null;
    if (!video) return;
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture().catch(() => undefined);
    } else if (typeof video.requestPictureInPicture === "function") {
      void video.requestPictureInPicture().catch(() => undefined);
    } else {
      // Safari ancien : le mode de présentation natif.
      video.webkitSetPresentationMode?.("picture-in-picture");
    }
    wake();
  }

  /* ── Clavier ── */

  function onKeyDown(event: React.KeyboardEvent) {
    switch (event.key) {
      case " ":
      case "k":
      case "K":
        event.preventDefault();
        togglePlay();
        break;
      case "ArrowRight":
        event.preventDefault();
        seekBy(5);
        break;
      case "ArrowLeft":
        event.preventDefault();
        seekBy(-5);
        break;
      case "l":
      case "L":
        seekBy(10);
        break;
      case "j":
      case "J":
        seekBy(-10);
        break;
      case "ArrowUp":
        event.preventDefault();
        applyVolume(volume + 0.1);
        break;
      case "ArrowDown":
        event.preventDefault();
        applyVolume(volume - 0.1);
        break;
      case "m":
      case "M":
        toggleMute();
        break;
      case "f":
      case "F":
        toggleFullscreen();
        break;
    }
  }

  /* ── Gestes tactiles ── */

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    // La barre de progression a ses propres gestes : ne pas les doubler.
    if ((event.target as HTMLElement).closest("[data-vp-controls]")) return;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    gesture.current = {
      x: event.clientX,
      y: event.clientY,
      t: Date.now(),
      moved: false,
      mode: "",
      startVolume: volume,
      startBrightness: brightness,
      // La barre était-elle là quand le doigt est descendu ? Un tap sur
      // une barre rangée la rappelle ; il ne demande pas la lecture.
      controlsWereVisible: controls,
    };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) {
      // La souris survole : le HUD revient sans clic, et se range quand
      // elle s'en va. Sur doigt, il n'y a pas de survol — c'est le geste
      // qui réveille, plus bas.
      if (event.pointerType === "mouse") wake();
      return;
    }
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    if (!g.moved && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
      g.moved = true;
      // Le geste vertical est du volume à droite, de la lumière à gauche —
      // le découpage des lecteurs mobiles, où le pouce tient déjà l'écran.
      const rect = event.currentTarget.getBoundingClientRect();
      g.mode = event.clientX - rect.left > rect.width / 2 ? "volume" : "lumière";
      setControls(true);
      return;
    }
    if (!g.moved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const step = -dy / (rect.height * 0.6);
    if (g.mode === "volume") {
      applyVolume(g.startVolume + step);
    } else if (g.mode === "lumière") {
      const next = Math.min(Math.max(0.35, g.startBrightness + step), 1.6);
      setBrightness(next);
      showFeedback(`lumière ${Math.round((next / 1.6) * 100)} %`, "sun");
    }
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.moved) {
      wake();
      return;
    }
    if ((event.target as HTMLElement).closest("[data-vp-controls]")) return;
    const quick = Date.now() - g.t < 400;
    if (!quick) {
      wake();
      return;
    }

    /* Au doigt, la barre s'efface au bout de quelques secondes. Le tap
       suivant la **rappelle**, et ne touche pas à la lecture : sans ça,
       appuyer là où le bouton volume ou plein écran devrait être ne
       faisait que lancer la vidéo — le bouton semblait mort, et l'on
       croyait avoir cliqué à côté. */
    if (!g.controlsWereVisible) {
      wake();
      return;
    }

    // Double tap : le premier tap attend, le second annule son effet.
    // Au centre, le second tap ouvre le plein écran — la convention des
    // lecteurs vidéo, et le chemin le plus court vers l'immersion.
    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
      const rect = event.currentTarget.getBoundingClientRect();
      const third = (event.clientX - rect.left) / rect.width;
      if (third < 0.4) seekBy(-10);
      else if (third > 0.6) seekBy(10);
      else toggleFullscreen();
      return;
    }
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      togglePlay();
    }, DOUBLE_TAP_MS);
    wake();
  }

  /* ── Barre de progression ── */

  function scrubFrom(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    seekTo((event.clientX - rect.left) / rect.width);
    wake();
  }

  const progress = duration > 0 ? Math.min(current / duration, 1) : 0;
  const timeLabel = `${formatTime(current)} / ${formatTime(duration)}`;

  if (failed) {
    return (
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        data-open-external
        className="mb-3 flex min-h-(--h-tap) items-center justify-center rounded-(--radius-input)
          border border-line-2 bg-surface-2 px-4 text-center font-mono text-12 text-chalk-3"
      >
        Vidéo non lisible ici (format ou codec non pris en charge) — l’ouvrir
      </a>
    );
  }

  return (
    <div
      ref={shellRef}
      role="region"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
      /* Un clic dans le lecteur ne regarde que le lecteur : jamais la
         carte dessous (qui ouvre la publication), jamais le fond de la
         visionneuse (qui se ferme au clic extérieur). */
      onClick={(event) => event.stopPropagation()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => {
        if (gesture.current) gesture.current = null;
        if (playing && !scrubbing) scheduleHide();
      }}
      className={`group/vp relative z-1 touch-none select-none overflow-hidden outline-none
        focus-visible:shadow-(--shadow-ring-signal) ${
          fullscreen
            ? "h-full w-full bg-void"
            : `mb-3 rounded-(--radius-input) border border-line-2 bg-void ${className}`
        }`}
    >
      <video
        ref={videoRef}
        src={src}
        playsInline
        preload="metadata"
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
        onTimeUpdate={(event) => {
          if (!scrubbing) setCurrent(event.currentTarget.currentTime);
        }}
        onPlay={() => {
          setPlaying(true);
          scheduleHide();
        }}
        onPause={() => {
          setPlaying(false);
          setControls(true);
          if (hideTimer.current) clearTimeout(hideTimer.current);
        }}
        onEnded={() => setControls(true)}
        onError={() => setFailed(true)}
        style={{ filter: `brightness(${brightness})` }}
        className={fullscreen ? "h-full w-full object-contain" : "w-full object-contain"}
      />

      {/* Voile + retour d'un geste, toujours au-dessus de la vidéo. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-void/35 transition-opacity duration-(--d-fast) ${
          controls ? "opacity-100" : "opacity-0"
        }`}
      />
      {feedback ? (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2
            justify-center"
        >
          <span className="inline-flex items-center gap-1.5 rounded-(--radius-pill) border
            border-line-3 bg-void/85 px-3 py-1.5 text-13 font-semibold text-chalk shadow-sh-2">
            <Icon name={feedback.icon} size={14} strokeWidth={2} />
            {feedback.text}
          </span>
        </div>
      ) : null}

      {/* Bouton central : la lecture se commande au milieu de l'écran.
          En plein écran, la cible grandit avec l'éloignement. */}
      {!playing ? (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Lire la vidéo"
          className={`mo-press absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2
            items-center justify-center rounded-full border border-line-3 bg-void/85 text-chalk
            shadow-sh-3 transition-colors hover:border-signal hover:text-signal ${
              fullscreen ? "flex size-24" : "flex size-16"
            }`}
        >
          <Icon name="play" size={fullscreen ? 40 : 26} strokeWidth={1.6} fill="currentColor" />
        </button>
      ) : null}

      {/* Les commandes : une barre, un temps, trois décisions. */}
      <div
        data-vp-controls
        /* Un appui sur une commande s'arrête là : il ne doit pas
           atteindre le lecteur, qui le prendrait pour un tap de
           lecture. */
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 transition-opacity duration-(--d-fast) ${
          fullscreen ? "p-5 pb-7" : "p-2.5"
        } ${controls ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        {/* Progression — pleine largeur, tirable au doigt. */}
        <div
          role="slider"
          aria-label="Progression de la vidéo"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          aria-valuetext={timeLabel}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture?.(event.pointerId);
            setScrubbing(true);
            scrubFrom(event);
          }}
          onPointerMove={(event) => {
            if (scrubbing) scrubFrom(event);
          }}
          onPointerUp={() => setScrubbing(false)}
          onPointerCancel={() => setScrubbing(false)}
          className="relative -my-1 flex h-8 cursor-pointer items-center"
        >
          <div className={`relative w-full overflow-hidden rounded-full bg-chalk/25 ${fullscreen ? "h-1.5" : "h-1"}`}>
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-signal"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          <div
            aria-hidden="true"
            className={`absolute rounded-full border border-void/40 bg-signal shadow-sh-1 transition-transform duration-(--d-instant) ${
              fullscreen ? "size-4" : "size-3"
            } ${scrubbing ? "scale-125" : ""}`}
            style={{ left: `calc(${progress * 100}% - ${fullscreen ? 8 : 6}px)` }}
          />
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "Mettre en pause" : "Lire"}
            className={`mo-press flex items-center justify-center rounded-(--radius-chip)
              text-chalk transition-colors hover:text-signal ${fullscreen ? "size-12" : "size-10"}`}
          >
            <Icon name={playing ? "pause" : "play"} size={fullscreen ? 22 : 18} strokeWidth={1.8} fill="currentColor" />
          </button>

          <span className={`font-mono text-chalk-2 tabular-nums ${fullscreen ? "text-13" : "text-11"}`}>{timeLabel}</span>

          <div className="group/vol ml-auto flex items-center">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Rétablir le son" : "Couper le son"}
              className={`mo-press flex items-center justify-center rounded-(--radius-chip)
                text-chalk transition-colors hover:text-signal ${fullscreen ? "size-12" : "size-10"}`}
            >
              <Icon name={muted || volume === 0 ? "volume-off" : "volume"} size={fullscreen ? 22 : 18} strokeWidth={1.8} />
            </button>
            {/* Le curseur de volume ne sert qu'à la souris : au doigt, c'est
                le glissement vertical qui règle. */}
            <div
              data-vp-controls
              onPointerDown={(event) => {
                event.stopPropagation();
                event.currentTarget.setPointerCapture?.(event.pointerId);
                const rect = event.currentTarget.getBoundingClientRect();
                applyVolume((event.clientX - rect.left) / rect.width, false);
              }}
              onPointerMove={(event) => {
                if (event.buttons > 0 || event.pressure > 0) {
                  const rect = event.currentTarget.getBoundingClientRect();
                  applyVolume((event.clientX - rect.left) / rect.width, false);
                }
              }}
              className="h-8 w-0 cursor-pointer overflow-hidden opacity-0 transition-all
                duration-(--d-fast) group-hover/vol:w-16 group-hover/vol:opacity-100
                focus-within:w-16 focus-within:opacity-100"
            >
              <div className="flex h-full items-center">
                <div className="relative h-1 w-full overflow-hidden rounded-full bg-chalk/25">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-chalk"
                    style={{ width: `${(muted ? 0 : volume) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={cycleRate}
            aria-label={`Vitesse de lecture : ${rate}×`}
            className="mo-press flex h-10 items-center justify-center rounded-(--radius-chip) px-2
              font-mono text-12 text-chalk transition-colors hover:text-signal"
          >
            {String(rate).replace(".", ",")}×
          </button>

          {/* Décrocher : la vidéo suit le défilement dans un coin de
              l'écran. Là où le navigateur ne sait pas, le bouton n'existe
              pas — mieux vaut rien qu'un bouton qui échoue. */}
          {pipSupported ? (
            <button
              type="button"
              onClick={togglePiP}
              aria-label={pip ? "Revenir la vidéo dans la page" : "Décrocher la vidéo en mini-fenêtre"}
              className={`mo-press flex items-center justify-center rounded-(--radius-chip)
                text-chalk transition-colors hover:text-signal ${fullscreen ? "size-12" : "size-10"}`}
            >
              <Icon name="pip" size={fullscreen ? 21 : 17} strokeWidth={1.8} />
            </button>
          ) : null}

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Quitter le plein écran" : "Plein écran"}
            className={`mo-press flex items-center justify-center rounded-(--radius-chip)
              text-chalk transition-colors hover:text-signal ${fullscreen ? "size-12" : "size-10"}`}
          >
            <Icon name={fullscreen ? "compress" : "expand"} size={fullscreen ? 21 : 17} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </div>
  );
}
