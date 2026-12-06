"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon } from "./Icon";
import {
  durationSeconds,
  expandWaveform,
  voiceClock,
} from "@/lib/voice/waveform";

/**
 * Lecteur d'une note vocale archivée.
 *
 * La forme d'onde vient du message, pas du fichier : on ne décode pas un
 * Opus pour retrouver les pics. Les barres déjà écoutées passent au
 * signal ; les autres restent des filets. Une note ancienne, sans forme
 * mesurée, garde un lecteur fonctionnel avec une simple règle de
 * progression — on n'invente pas de données.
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
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(() => durationSeconds(durationMs));
  const [failed, setFailed] = useState(false);

  const bars = expandWaveform(waveform);

  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, []);

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  }

  function seek(value: number) {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(value)) return;
    try {
      audio.currentTime = Math.min(Math.max(value, 0), duration || value);
    } catch {
      /* Un média dont la durée n'est pas encore connue refuse le saut :
         le prochain geste aboutira une fois les métadonnées lues. */
    }
    setCurrent(value);
  }

  const progress = duration > 0 ? Math.min(1, Math.max(0, current / duration)) : 0;
  const clock = `${voiceClock(current)} / ${voiceClock(duration)}`;

  if (failed) {
    return (
      <audio
        data-message-media="audio"
        src={src}
        controls
        preload="metadata"
        className={`my-1 w-full max-w-72 ${className}`.trim()}
        aria-label="Note vocale"
      />
    );
  }

  return (
    <div
      className={`voice-player ${className}`.trim()}
      data-playing={playing}
      style={{ "--voice-progress": progress } as CSSProperties}
    >
      <button
        type="button"
        onClick={toggle}
        className="voice-player__play mo-press"
        aria-label={playing ? "Mettre la note vocale en pause" : "Lire la note vocale"}
      >
        <Icon name={playing ? "pause" : "play"} size={16} />
      </button>

      <div className="voice-player__body">
        <div className="voice-player__wave">
          {bars.length > 0 ? (
            <div className="voice-wave" aria-hidden="true">
              {bars.map((value, index) => (
                <span
                  key={index}
                  className="voice-wave__bar"
                  data-played={progress > 0 && index / bars.length < progress}
                  style={{ "--voice-bar": Math.max(0.06, value) } as CSSProperties}
                />
              ))}
            </div>
          ) : (
            <span className="voice-player__rail" aria-hidden="true" />
          )}
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(current, duration || 0)}
            onChange={(event) => seek(Number(event.target.value))}
            disabled={duration <= 0}
            className="voice-player__seek"
            aria-label="Position de lecture de la note vocale"
            aria-valuetext={clock}
          />
        </div>
        <div className="voice-player__time tnum" aria-hidden="true">
          <span>{voiceClock(current)}</span>
          <span>{voiceClock(duration)}</span>
        </div>
      </div>

      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        className="sr-only"
        aria-hidden="true"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(event) => {
          const audio = event.currentTarget;
          setDuration((known) =>
            known > 0
              ? known
              : Number.isFinite(audio.duration) && audio.duration > 0
                ? audio.duration
                : 0,
          );
        }}
        onTimeUpdate={(event) => {
          const audio = event.currentTarget;
          setCurrent(Number.isFinite(audio.currentTime) ? audio.currentTime : 0);
          if (duration <= 0 && Number.isFinite(audio.duration)) setDuration(audio.duration);
        }}
        onEnded={() => {
          const audio = audioRef.current;
          setPlaying(false);
          setCurrent(0);
          if (audio) audio.currentTime = 0;
        }}
        onError={() => setFailed(true)}
      />
    </div>
  );
}
