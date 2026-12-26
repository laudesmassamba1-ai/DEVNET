"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { MorphIcon } from "@/components/flamme/MorphIcon";
import { usePlayback } from "@/components/voice/usePlayback";
import { Wave } from "@/components/voice/Wave";
import { analyseVoice, sampleAmplitude } from "@/lib/voice/analysis";
import type { RecordedNote } from "@/lib/voice/note";
import { compressWaveform, durationSeconds, expandWaveform, voiceClock, WAVEFORM_BARS } from "@/lib/voice/waveform";

/**
 * La barre d'écriture, le temps d'une note vocale.
 *
 * Elle prend la place du champ au lieu d'ouvrir une fenêtre : on parle là où
 * on écrivait. L'onde est ce que le micro entend, mesurée en direct ; à la
 * réécoute, c'est la même, et c'est elle qui part avec la note.
 *
 *  - Soixante secondes au plus : l'arrêt est automatique.
 *  - Le micro est coupé dès l'arrêt, le contexte audio fermé, l'aperçu libéré.
 *  - L'analyse reste sur l'appareil et ne parle que si la note est
 *    inaudible. Elle conseille, elle n'empêche jamais d'envoyer.
 */
const MAX_SECONDS = 60;
const SAMPLE_MS = 90;
/** Fenêtre du plancher de bruit : le minimum des dernières secondes. */
const FLOOR_WINDOW = 24;
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"];

type Take = { note: RecordedNote; url: string; warning: string };

function extensionOf(mime: string): string {
  if (mime.includes("mp4")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  return "webm";
}

export function VoiceBar({ onClose, onSend }: { onClose: () => void; onSend: (note: RecordedNote) => void }) {
  const [listening, setListening] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [live, setLive] = useState<number[]>([]);
  const [take, setTake] = useState<Take | null>(null);
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const sendNow = useRef(false);
  const latest = useRef({ onClose, onSend });
  useEffect(() => {
    latest.current = { onClose, onSend };
  });

  useEffect(() => {
    let gone = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let timer = 0;
    const release = () => {
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      void context?.close().catch(() => undefined);
      stream = null;
      context = null;
    };

    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        setError("Ce navigateur ne sait pas enregistrer de note vocale.");
        return;
      }
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        stream = opened;
        if (gone) return release();
      } catch {
        if (!gone) setError("Micro indisponible. Autorise-le dans ton navigateur, puis réessaie.");
        return;
      }

      const peaks: number[] = [];
      const chunks: Blob[] = [];
      let floor = 0;
      const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const engine = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.current = engine;
      const startedAt = Date.now();
      engine.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      engine.onstop = () => {
        const durationMs = Math.max(200, Date.now() - startedAt);
        release();
        recorder.current = null;
        if (gone) return;
        setListening(false);
        const type = (engine.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(chunks, { type });
        if (blob.size < 1024) {
          setError("Rien n'a été enregistré. Vérifie ton micro et réessaie.");
          return;
        }
        const note: RecordedNote = {
          file: new File([blob], `note-vocale-${Date.now()}.${extensionOf(type)}`, { type }),
          waveform: compressWaveform(peaks),
          durationMs,
        };
        if (sendNow.current) return latest.current.onSend(note);
        const heard = analyseVoice({
          peaks,
          seconds: durationSeconds(durationMs),
          noiseFloor: floor,
          peakLevel: Math.max(0, ...peaks),
        });
        const mute = heard.verdict === "silent" || heard.verdict === "empty" || heard.verdict === "clipped";
        setTake({ note, url: URL.createObjectURL(blob), warning: mute ? heard.advice : "" });
      };

      context = new AudioContext();
      void context.resume().catch(() => undefined);
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      let soft = 0;

      engine.start();
      setListening(true);
      timer = window.setInterval(() => {
        analyser.getByteTimeDomainData(data);
        const level = sampleAmplitude(data);
        peaks.push(level);
        floor = Math.min(...peaks.slice(-FLOOR_WINDOW));
        soft += (level - soft) * 0.6;
        const shown = soft;
        setLive((past) => [...past.slice(1 - WAVEFORM_BARS), shown]);
        const elapsed = (Date.now() - startedAt) / 1000;
        setSeconds(Math.floor(elapsed));
        if (elapsed >= MAX_SECONDS && engine.state === "recording") engine.stop();
      }, SAMPLE_MS);
    })();

    return () => {
      gone = true;
      if (recorder.current?.state === "recording") recorder.current.stop();
      release();
    };
  }, []);

  useEffect(() => () => {
    if (take) URL.revokeObjectURL(take.url);
  }, [take]);

  const stop = useCallback((send: boolean) => {
    sendNow.current = send;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      latest.current.onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  if (error) {
    return (
      <div className="vb" role="alert">
        <p className="vb-say">{error}</p>
        <button type="button" className="vb-ib" aria-label="Fermer la note vocale" onClick={onClose}>
          <FxIcon name="x" size={20} />
        </button>
      </div>
    );
  }

  if (take) return <Review take={take} onDrop={onClose} onSend={() => onSend(take.note)} />;

  const bars = [...new Array<number>(WAVEFORM_BARS - live.length).fill(0), ...live];
  return (
    <div className="vb" role="group" aria-label="Enregistrement d'une note vocale" data-on={listening}>
      <button type="button" className="vb-ib" aria-label="Abandonner la note vocale" onClick={onClose}>
        <FxIcon name="trash" size={20} />
      </button>
      <div className="vb-pill">
        <span className="vb-dot" aria-hidden="true" />
        <span className="vb-time" role="timer">{voiceClock(seconds)}</span>
        {listening ? <Wave values={bars} /> : <span className="vb-say">Ouverture du micro…</span>}
        <button type="button" className="vb-ib" aria-label="Arrêter et réécouter" disabled={!listening} onClick={() => stop(false)}>
          <MorphIcon name="stop" size={20} />
        </button>
      </div>
      <button type="button" className="chat-composer-send" aria-label="Envoyer la note vocale" disabled={!listening || seconds < 1} onClick={() => stop(true)}>
        <MorphIcon name="send" size={22} />
      </button>
    </div>
  );
}

function Review({ take, onDrop, onSend }: { take: Take; onDrop: () => void; onSend: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const { audio, playing, at, length, toggle, seek, events } = usePlayback(root, take.note.durationMs / 1000);
  return (
    <div className="vb" role="group" aria-label="Réécoute de la note vocale" ref={root}>
      {take.warning ? <p className="vb-warn" role="status">{take.warning}</p> : null}
      <button type="button" className="vb-ib" aria-label="Supprimer la note vocale" onClick={onDrop}>
        <FxIcon name="trash" size={20} />
      </button>
      <div className="vb-pill">
        <button type="button" className="vb-ib" aria-label={playing ? "Mettre en pause" : "Réécouter la note"} onClick={toggle}>
          <MorphIcon name={playing ? "pause" : "play"} size={18} />
        </button>
        <span className="vp-wave">
          <Wave values={expandWaveform(take.note.waveform)} played />
          <input
            type="range"
            min={0}
            max={length}
            step={0.1}
            value={Math.min(at, length)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Position de réécoute"
            aria-valuetext={`${voiceClock(at)} sur ${voiceClock(length)}`}
          />
        </span>
        <span className="vb-time">{voiceClock(playing || at > 0 ? at : length)}</span>
      </div>
      <button type="button" className="chat-composer-send" aria-label="Envoyer la note vocale" onClick={onSend}>
        <MorphIcon name="send" size={22} />
      </button>
      <audio ref={audio} src={take.url} preload="auto" className="sr-only" aria-hidden="true" {...events} />
    </div>
  );
}
