"use client";

import { useRef, useState } from "react";
import { MorphIcon } from "@/components/flamme/MorphIcon";
import { usePlayback } from "@/components/voice/usePlayback";
import { Wave } from "@/components/voice/Wave";
import { durationSeconds, expandWaveform, voiceClock } from "@/lib/voice/waveform";

const SPEEDS = [1, 1.5, 2] as const;

/**
 * Lecteur d'une note vocale archivée.
 *
 * La forme d'onde vient du message : elle a été mesurée au micro pendant
 * l'enregistrement. Une note ancienne, sans forme, garde une simple règle de
 * progression : on n'invente pas de données. Une seule note joue à la fois.
 */
export function VoiceNotePlayer({
  src,
  waveform,
  durationMs,
  className = "",
}: {
  src: string;
  /** 48 colonnes hexadécimales, ou vide pour un message antérieur. */
  waveform?: string;
  durationMs?: number;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [speed, setSpeed] = useState(0);
  const { audio, playing, at, length, toggle, seek, events } = usePlayback(root, durationSeconds(durationMs));
  const bars = expandWaveform(waveform);

  if (failed) {
    return (
      <p className={`vp-lost ${className}`} role="status">
        Cette note vocale ne peut pas être lue ici.{" "}
        <a href={src} download>Télécharger</a>
      </p>
    );
  }

  return (
    <div ref={root} className={`vp ${className}`} data-message-media="audio" data-playing={playing}>
      <button
        type="button"
        className="vp-play"
        onClick={toggle}
        aria-label={playing ? "Mettre la note vocale en pause" : "Lire la note vocale"}
      >
        <MorphIcon name={playing ? "pause" : "play"} size={20} />
      </button>
      <div className="vp-wave">
        {bars.length > 0 ? <Wave values={bars} played /> : <span className="vp-rail" aria-hidden="true" />}
        <input
          type="range"
          min={0}
          max={length || 0}
          step={0.1}
          value={Math.min(at, length || 0)}
          onChange={(event) => seek(Number(event.target.value))}
          disabled={length <= 0}
          aria-label="Position de lecture de la note vocale"
          aria-valuetext={`${voiceClock(at)} sur ${voiceClock(length)}`}
        />
      </div>
      <span className="vp-time" aria-hidden="true">{voiceClock(playing || at > 0 ? at : length)}</span>
      {playing || at > 0 ? (
        <button
          type="button"
          className="vp-speed"
          aria-label={`Vitesse de lecture : ${SPEEDS[speed]}`}
          onClick={() => {
            const next = (speed + 1) % SPEEDS.length;
            setSpeed(next);
            if (audio.current) audio.current.playbackRate = SPEEDS[next];
          }}
        >
          {String(SPEEDS[speed]).replace(".", ",")}×
        </button>
      ) : null}
      <audio ref={audio} src={src} preload="metadata" className="sr-only" aria-hidden="true" {...events} onError={() => setFailed(true)} />
    </div>
  );
}
