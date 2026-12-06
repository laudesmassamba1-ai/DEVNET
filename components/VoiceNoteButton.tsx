"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { analyseVoice, noiseLabel, sampleAmplitude, type VoiceAnalysis } from "@/lib/voice/analysis";
import {
  compressWaveform,
  durationSeconds,
  expandWaveform,
  voiceClock,
  WAVEFORM_BARS,
} from "@/lib/voice/waveform";
import type { RecordedNote } from "@/lib/voice/note";

/**
 * Note vocale : mesurer, écouter, envoyer.
 *
 * Quatre décisions :
 *
 *  - **Soixante secondes.** Une note vocale de messagerie n'est pas un
 *    podcast : au-delà, le fichier devient lourd et la conversation
 *    illisible. L'arrêt est automatique, et la durée est affichée.
 *  - **On voit ce qu'on enregistre.** La forme d'onde se dessine pendant
 *    la capture, au rythme réel. C'est ce qui permet de repérer une pièce
 *    bruyante ou un micro coupé sans réécouter — et sans envoyer.
 *  - **L'analyse reste ici.** Le verdict (trop bas, saturé, silencieux)
 *    est calculé dans le navigateur, à partir de la forme d'onde déjà
 *    mesurée. Aucun son, aucune transcription ne quitte l'appareil, et le
 *    verdict n'est jamais enregistré : il n'y a rien à relire sur
 *    quelqu'un d'autre.
 *  - **Rien ne reste allumé.** Les pistes du micro sont coupées dès
 *    l'arrêt, l'analyseur et le contexte audio sont fermés, et l'URL de
 *    l'aperçu est libérée quand on ferme, envoie ou recommence.
 *
 * L'analyse **conseille** : une note imparfaite part si l'auteur le
 * décide. Refuser une note vocale serait refuser la parole de quelqu'un.
 */
const MAX_SECONDS = 60;
/** Une mesure toutes les 70 ms : 14 colonnes par seconde. */
const SAMPLE_MS = 70;
/** Fenêtre du plancher de bruit : le minimum glissant des dernières secondes. */
const FLOOR_WINDOW = 24;

type Stage = "idle" | "recording" | "review";

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // Un navigateur qui refuse la question ne sait pas répondre : on
      // essaie le suivant.
    }
  }
  return "";
}

function extensionOf(mime: string): string {
  if (mime.includes("mp4")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mpeg")) return "mp3";
  if (mime.includes("wav")) return "wav";
  return "webm";
}

/**
 * Une barre de la forme d'onde : facteur d'échelle, jamais nul.
 *
 * La géométrie est peinte par une transformation, pas par une hauteur
 * animée. Une hauteur qui change à chaque mesure déclenche un calcul de
 * mise en page par barre et par image ; `scaleY` reste sur le compositeur.
 */
function barScale(value: number): number {
  return Math.max(0.06, Math.min(1, value));
}

function barStyle(value: number): CSSProperties {
  return { "--voice-bar": barScale(value) } as CSSProperties;
}

function Meter({ value, tone = "neutral" }: { value: number; tone?: "neutral" | "good" | "warn" }) {
  const scale = Math.min(1, Math.max(0, value));
  return (
    <span className="voice-meter" data-tone={tone} aria-hidden="true">
      <span
        className="voice-meter__fill"
        style={{ "--voice-meter": scale } as CSSProperties}
      />
    </span>
  );
}

export function VoiceNoteButton({
  disabled = false,
  onRecorded,
}: {
  disabled?: boolean;
  onRecorded: (note: RecordedNote) => void;
}) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [level, setLevel] = useState(0);
  const [noise, setNoise] = useState(0);
  const [live, setLive] = useState<number[]>([]);
  const [analysis, setAnalysis] = useState<VoiceAnalysis | null>(null);
  const [recorded, setRecorded] = useState<{ note: RecordedNote; url: string } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardedRef = useRef(false);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<() => void>(() => undefined);

  const audioRef = useRef<HTMLAudioElement>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const peaksRef = useRef<number[]>([]);
  const recentRef = useRef<number[]>([]);
  const noiseRef = useRef(0);
  const peakLevelRef = useRef(0);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  /** Coupe la mesure temps réel sans toucher au reste. */
  const stopMeter = useCallback(() => {
    if (frameRef.current !== null) {
      window.clearInterval(frameRef.current);
      frameRef.current = null;
    }
    const context = contextRef.current;
    contextRef.current = null;
    if (context) void context.close().catch(() => undefined);
    setLevel(0);
  }, []);

  // L'URL d'aperçu appartient au composant : elle est libérée quand elle est
  // remplacée, et au démontage.
  useEffect(() => {
    return () => {
      if (recorded) URL.revokeObjectURL(recorded.url);
    };
  }, [recorded]);

  // Couper le micro si le panneau disparaît en pleine capture.
  useEffect(() => {
    return () => {
      discardedRef.current = true;
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (frameRef.current !== null) window.clearInterval(frameRef.current);
      const context = contextRef.current;
      contextRef.current = null;
      if (context) void context.close().catch(() => undefined);
    };
  }, []);

  // La modale est portée dans `body` et Échap la ferme, même si le focus
  // a quitté le panneau. L'écoute en capture passe avant les raccourcis
  // de l'écran : Échap ferme la note, il ne quitte pas l'appel dessous.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeRef.current();
    };
    document.addEventListener("keydown", onKey, true);
    panelRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  /**
   * Mesure temps réel : une amplitude toutes les 70 ms.
   *
   * `AnalyserNode` plutôt qu'un `ScriptProcessor` : il ne bloque pas le fil
   * principal, et le contexte se ferme d'un coup à l'arrêt. Le plancher de
   * bruit est le minimum des dernières mesures — ce que la pièce fait
   * quand personne ne parle.
   */
  const startMeter = useCallback((stream: MediaStream) => {
    try {
      const context = new AudioContext();
      contextRef.current = context;
      void context.resume().catch(() => undefined);
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      const data = new Uint8Array(new ArrayBuffer(analyser.fftSize));

      frameRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(data);
        const amplitude = sampleAmplitude(data);
        setLevel(amplitude);
        peaksRef.current.push(amplitude);
        recentRef.current.push(amplitude);
        if (recentRef.current.length > FLOOR_WINDOW) recentRef.current.shift();
        if (recentRef.current.length === FLOOR_WINDOW) {
          noiseRef.current = Math.min(...recentRef.current);
        }
        if (amplitude > peakLevelRef.current) peakLevelRef.current = amplitude;
        setLive(peaksRef.current.slice(-WAVEFORM_BARS));
      }, SAMPLE_MS);
    } catch {
      /* Pas d'analyseur : l'enregistrement continue, la forme restera vide. */
    }
  }, []);

  async function start() {
    setError("");
    setAnalysis(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Ce navigateur ne permet pas d'enregistrer une note vocale.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      discardedRef.current = false;
      chunksRef.current = [];
      peaksRef.current = [];
      recentRef.current = [];
      noiseRef.current = 0;
      peakLevelRef.current = 0;
      setLive([]);
      setPreviewProgress(0);

      const mime = pickMimeType();
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const elapsedMs = startedAtRef.current ? Date.now() - startedAtRef.current : 0;
        stopMeter();
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        if (discardedRef.current) return;
        setNoise(noiseRef.current);

        const type = (recorder.mimeType || mime || "audio/webm").split(";")[0];
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        const secondsReal = Math.max(elapsedMs, 0) / 1000;
        const measured = peaksRef.current;

        if (blob.size < 1024) {
          setStage("idle");
          setSeconds(0);
          setLive([]);
          setAnalysis(
            analyseVoice({ peaks: measured, seconds: secondsReal, noiseFloor: noiseRef.current }),
          );
          setError("L'enregistrement est vide. Vérifie ton micro et réessaie.");
          return;
        }

        const waveform = compressWaveform(measured);
        const durationMs = Math.max(200, Math.round(elapsedMs));
        const file = new File(
          [blob],
          `note-vocale-${Date.now()}.${extensionOf(type)}`,
          { type },
        );
        setRecorded({
          note: { file, waveform, durationMs },
          url: URL.createObjectURL(blob),
        });
        setAnalysis(
          analyseVoice({
            peaks: measured,
            seconds: durationSeconds(durationMs),
            noiseFloor: noiseRef.current,
            peakLevel: peakLevelRef.current,
          }),
        );
        setSeconds(Math.round(durationMs / 1000));
        setStage("review");
      };

      recorder.start();
      startedAtRef.current = Date.now();
      setSeconds(0);
      setStage("recording");
      startMeter(stream);

      // Le plafond est tenu ici, pas par une horloge séparée : `startedAt`
      // donne la durée réelle, y compris après une mise en veille.
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setSeconds(elapsed);
        if (elapsed >= MAX_SECONDS && recorderRef.current?.state === "recording") {
          recorderRef.current.stop();
        }
      }, 500);
    } catch {
      stopMeter();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      setError("Micro indisponible. Autorise l'accès au microphone puis réessaie.");
      setStage("idle");
    }
  }

  function stop() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    setStage("idle");
  }

  function discard() {
    discardedRef.current = true;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    stopMeter();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
    peaksRef.current = [];
    setRecorded(null);
    setAnalysis(null);
    setStage("idle");
    setSeconds(0);
    setLive([]);
    setNoise(0);
    setError("");
    setPlaying(false);
    setPreviewProgress(0);
  }

  function close() {
    discard();
    setOpen(false);
  }
  useEffect(() => {
    closeRef.current = close;
  });

  function send() {
    if (!recorded) return;
    onRecorded(recorded.note);
    discard();
    setOpen(false);
  }

  /**
   * Lecture de l'aperçu. La forme se colore au fur et à mesure : on entend
   * et on voit la même chose, ce qui rend le « écoute avant d'envoyer »
   * réellement utile plutôt que cérémonial.
   */
  function togglePreview() {
    const element = audioRef.current;
    if (!element) return;
    if (element.paused) {
      void element.play().catch(() => setPlaying(false));
    } else {
      element.pause();
    }
  }

  const measured = analysis;
  const tone = measured
    ? measured.verdict === "good"
      ? "good"
      : measured.verdict === "empty" || measured.verdict === "clipped"
        ? "warn"
        : "neutral"
    : "neutral";
  const measuredBars = stage === "recording"
    ? live
    : recorded
      ? expandWaveform(recorded.note.waveform)
      : [];
  const bars = Array.from(
    { length: WAVEFORM_BARS },
    (_, index) => measuredBars[index] ?? 0,
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        aria-label="Enregistrer une note vocale"
        aria-haspopup="dialog"
        title={disabled ? "Choisis une conversation" : "Enregistrer une note vocale"}
        className="message-attach message-attach--voice mo-press flex size-(--h-input) shrink-0 items-center
          justify-center rounded-[var(--radius-pill)] border border-line-3 bg-surface
          text-chalk-4 transition-colors hover:text-signal disabled:opacity-40"
      >
        <Icon name="studio" size={18} strokeWidth={1.8} />
      </button>

      {open ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="overlay-veil fixed inset-0 z-(--z-modal) flex items-end justify-center p-3 sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
          onKeyDown={(event) => {
            if (event.key !== "Tab") return;
            const root = panelRef.current;
            if (!root) return;
            const focusables = [
              ...root.querySelectorAll<HTMLElement>(
                'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
              ),
            ].filter((element) => element.getClientRects().length > 0);
            if (focusables.length === 0) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (
              event.shiftKey &&
              (document.activeElement === first || document.activeElement === root)
            ) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }}
        >
          <div
            ref={panelRef}
            tabIndex={-1}
            className="voice-sheet mo-rise w-full max-w-md rounded-(--radius-card) border border-line-2 bg-surface p-4 shadow-sh-2"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id={titleId} className="font-display text-lg font-bold text-chalk">
                  Note vocale
                </h2>
                <p className="mt-1 text-12 leading-relaxed text-chalk-4">
                  Soixante secondes au plus. L&apos;analyse reste sur cet appareil.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Fermer la note vocale"
                className="inline-flex min-h-(--h-tap) min-w-(--h-tap) items-center justify-center
                  rounded-(--radius-input) border border-line-2 text-chalk-2 hover:border-signal"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <div
              className="voice-stage mt-4 rounded-(--radius-input) border border-line-2 bg-surface-2 p-4"
              data-stage={stage}
              data-tone={tone}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`voice-dot ${stage === "recording" ? "voice-dot--live" : ""}`}
                    aria-hidden="true"
                  />
                  <p aria-live="polite" className="font-mono text-lg text-chalk tnum">
                    {voiceClock(stage === "recording" ? seconds : recorded ? recorded.note.durationMs / 1000 : seconds)}
                    <span className="ml-1 text-12 text-chalk-4">/ {voiceClock(MAX_SECONDS)}</span>
                  </p>
                </div>
                {stage === "review" && recorded ? (
                  <button
                    type="button"
                    onClick={togglePreview}
                    className="inline-flex size-(--h-tap) items-center justify-center
                      rounded-[var(--radius-pill)] border border-line-2 text-chalk-2 hover:border-signal"
                    aria-label={playing ? "Mettre l'aperçu en pause" : "Écouter l'aperçu"}
                  >
                    <Icon name={playing ? "pause" : "play"} size={15} />
                  </button>
                ) : null}
              </div>

              {/* La forme d'onde : pendant la capture elle suit la voix ;
                  en relecture elle est celle qui partira avec la note. */}
              <div
                className="voice-wave mt-3 flex h-16 items-end gap-px"
                aria-hidden="true"
                data-live={stage === "recording"}
              >
                {bars.map((value, index) => (
                  <span
                    key={index}
                    className="voice-wave__bar"
                    data-played={
                      previewProgress > 0 && index / WAVEFORM_BARS < previewProgress
                    }
                    style={barStyle(value)}
                  />
                ))}
              </div>

              {stage === "recording" ? (
                <div className="mt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="label-micro text-chalk-4">niveau</span>
                    <span className="font-mono text-11 text-chalk-3">
                      {noiseLabel(noise)}
                    </span>
                  </div>
                  <Meter value={level} tone={level > 0.9 ? "warn" : "good"} />
                </div>
              ) : null}

              {recorded ? (
                <audio
                  ref={audioRef}
                  src={recorded.url}
                  preload="metadata"
                  className="sr-only"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onTimeUpdate={(event) => {
                    const audio = event.currentTarget;
                    const duration = audio.duration;
                    setPreviewProgress(
                      Number.isFinite(duration) && duration > 0
                        ? Math.min(1, Math.max(0, audio.currentTime / duration))
                        : 0,
                    );
                  }}
                  onEnded={() => {
                    setPlaying(false);
                    setPreviewProgress(0);
                    if (audioRef.current) audioRef.current.currentTime = 0;
                  }}
                  aria-label="Aperçu de la note vocale"
                />
              ) : null}

              {stage === "idle" && !error ? (
                <p className="mt-3 text-13 leading-relaxed text-chalk-3">
                  Rien n&apos;est enregistré pour l&apos;instant.
                </p>
              ) : null}
            </div>

            {/* Le verdict local : une phrase, une jauge, jamais un code. */}
            {measured ? (
              <div className="voice-verdict mt-3" data-verdict={measured.verdict}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-13 font-semibold text-chalk">{measured.label}</p>
                  <span className="font-mono text-11 text-chalk-4">{measured.score}/100</span>
                </div>
                <p className="mt-1 text-12 leading-relaxed text-chalk-3">{measured.advice}</p>
                <div className="mt-2 flex items-center gap-2">
                  <Meter value={measured.score / 100} tone={tone} />
                  <span className="label-micro shrink-0 text-chalk-4">
                    {noiseLabel(measured.silence)}
                  </span>
                </div>
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="mt-3 text-13 text-warn">
                {error}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {stage === "recording" ? (
                <button
                  type="button"
                  onClick={stop}
                  className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
                    border border-danger bg-danger px-4 text-13 font-bold text-void"
                >
                  <Icon name="stop" size={15} />
                  Arrêter
                </button>
              ) : recorded ? (
                <>
                  <button
                    type="button"
                    onClick={discard}
                    className="inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
                      border border-line-3 px-4 text-13 font-semibold text-chalk-2 hover:border-signal"
                  >
                    Recommencer
                  </button>
                  <button
                    type="button"
                    onClick={send}
                    disabled={disabled}
                    className="lift-press inline-flex min-h-(--h-tap) items-center gap-2
                      rounded-(--radius-input) border border-signal bg-signal px-4
                      text-13 font-bold text-void disabled:opacity-60"
                  >
                    <Icon name="send" size={15} />
                    Envoyer la note
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={close}
                    className="inline-flex min-h-(--h-tap) items-center rounded-(--radius-input)
                      border border-line-3 px-4 text-13 font-semibold text-chalk-2 hover:border-signal"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => void start()}
                    className="lift-press inline-flex min-h-(--h-tap) items-center gap-2
                      rounded-(--radius-input) border border-signal bg-signal px-4
                      text-13 font-bold text-void"
                  >
                    <Icon name="studio" size={15} />
                    Enregistrer
                  </button>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
