"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./Icon";

/**
 * Note vocale : enregistrer, écouter, envoyer.
 *
 * Trois décisions :
 *
 *  - **Soixante secondes.** Une note vocale de messagerie n'est pas un
 *    podcast : au-delà, le fichier devient lourd et la conversation
 *    illisible. L'arrêt est automatique, et la durée est affichée.
 *  - **On écoute avant d'envoyer.** Un micro mal orienté, une pièce
 *    bruyante : le seul moyen de le savoir est de réécouter. Rien ne part
 *    tant que la personne n'a pas confirmé.
 *  - **Rien ne reste allumé.** Les pistes du micro sont coupées dès l'arrêt,
 *    et l'URL de l'aperçu est libérée quand on ferme, envoie ou recommence.
 *
 * Le fichier produit est passé tel quel à l'appelant : c'est lui qui connaît
 * le destinataire, la préférence de réception et la conversation.
 */
const MAX_SECONDS = 60;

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

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function VoiceNoteButton({
  disabled = false,
  onRecorded,
}: {
  disabled?: boolean;
  onRecorded: (file: File) => void;
}) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [recorded, setRecorded] = useState<{ file: File; url: string } | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardedRef = useRef(false);
  const titleId = useId();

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
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (stage !== "recording") return;
    const id = window.setInterval(() => {
      setSeconds((previous) => {
        if (previous + 1 < MAX_SECONDS) return previous + 1;
        if (recorderRef.current?.state === "recording") recorderRef.current.stop();
        return MAX_SECONDS;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage]);

  async function start() {
    setError("");
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Ce navigateur ne permet pas d'enregistrer une note vocale.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      discardedRef.current = false;
      chunksRef.current = [];

      const mime = pickMimeType();
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        if (discardedRef.current) return;

        const type = (recorder.mimeType || mime || "audio/webm").split(";")[0];
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (blob.size < 1024) {
          setStage("idle");
          setSeconds(0);
          setError("L'enregistrement est vide. Vérifie ton micro et réessaie.");
          return;
        }
        const file = new File(
          [blob],
          `note-vocale-${Date.now()}.${extensionOf(type)}`,
          { type },
        );
        setRecorded({ file, url: URL.createObjectURL(blob) });
        setStage("review");
      };

      recorder.start();
      setSeconds(0);
      setStage("recording");
    } catch {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      setError("Micro indisponible. Autorise l'accès au microphone puis réessaie.");
      setStage("idle");
    }
  }

  function stop() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    setStage("idle");
  }

  function discard() {
    discardedRef.current = true;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
    setRecorded(null);
    setStage("idle");
    setSeconds(0);
    setError("");
  }

  function close() {
    discard();
    setOpen(false);
  }

  function send() {
    if (!recorded) return;
    onRecorded(recorded.file);
    discard();
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        aria-label="Enregistrer une note vocale"
        aria-haspopup="dialog"
        title={disabled ? "Choisis une conversation" : "Enregistrer une note vocale"}
        className="mo-press flex size-(--h-input) shrink-0 items-center
          justify-center rounded-[var(--radius-pill)] border border-line-3 bg-surface
          text-chalk-4 transition-colors hover:text-signal disabled:opacity-40"
      >
        <Icon name="studio" size={18} strokeWidth={1.8} />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="fixed inset-0 z-(--z-modal) flex items-end justify-center bg-void/70 p-3 sm:items-center"
        >
          <div className="w-full max-w-md rounded-(--radius-card) bg-surface p-4 shadow-sh-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id={titleId} className="font-display text-lg font-bold text-chalk">
                  Note vocale
                </h2>
                <p className="mt-1 text-12 leading-relaxed text-chalk-4">
                  Soixante secondes au plus. Écoute avant d&apos;envoyer.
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

            <div className="mt-4 rounded-(--radius-input) border border-line-2 bg-surface-2 p-4">
              {stage === "recording" ? (
                <div className="flex items-center gap-3">
                  <span className="size-2.5 animate-pulse rounded-full bg-danger" aria-hidden="true" />
                  <p aria-live="polite" className="font-mono text-lg text-chalk tnum">
                    {clock(seconds)}
                    <span className="ml-1 text-12 text-chalk-4">/ {clock(MAX_SECONDS)}</span>
                  </p>
                </div>
              ) : recorded ? (
                <audio
                  src={recorded.url}
                  controls
                  preload="metadata"
                  className="w-full"
                  aria-label="Aperçu de la note vocale"
                />
              ) : (
                <p className="text-13 leading-relaxed text-chalk-3">
                  Rien n&apos;est enregistré pour l&apos;instant.
                </p>
              )}
            </div>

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
        </div>
      ) : null}
    </>
  );
}
