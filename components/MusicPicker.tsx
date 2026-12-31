"use client";

/**
 * Choix d'un extrait de musique pour un statut.
 *
 * Deux voies : la bibliothèque locale (pas de réseau, pas de compte tiers) ou
 * un fichier audio de l'appareil. Chaque ligne se réécoute avant d'être
 * choisie — on ne pose pas une musique qu'on n'a pas entendue.
 */
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { FxIcon } from "@/components/flamme/FxIcon";
import { MUSIC_TRACKS, type MusicTrack } from "@/lib/music";

function clock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function MusicPicker({
  open,
  onClose,
  onPick,
  onFile,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (track: MusicTrack) => void;
  onFile: (file: File, title: string) => void;
}) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      audio.current?.pause();
      audio.current = null;
      setPlaying(null);
      setProgress(0);
    }
  }, [open]);

  useEffect(() => () => {
    audio.current?.pause();
    audio.current = null;
  }, []);

  function toggle(track: MusicTrack) {
    const current = audio.current;
    if (playing === track.id && current) {
      current.pause();
      setPlaying(null);
      return;
    }
    current?.pause();
    const next = new Audio(track.url);
    next.onended = () => {
      setPlaying(null);
      setProgress(0);
    };
    next.ontimeupdate = () => {
      if (next.duration > 0) setProgress(next.currentTime / next.duration);
    };
    audio.current = next;
    setProgress(0);
    setPlaying(track.id);
    void next.play().catch(() => {
      setPlaying(null);
    });
  }

  return (
    <Sheet open={open} onClose={onClose} title="Ajouter une musique" stacked>
      <div className="music-pick">
        <button type="button" className="music-import" onClick={() => fileInput.current?.click()}>
          <FxIcon name="plus" size={20} />
          <span>
            <b>Importer un audio</b>
            <small>MP3, M4A, OGG ou WAV — 3 minutes maximum</small>
          </span>
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="audio/*"
          className="sr-only"
          tabIndex={-1}
          aria-label="Importer un fichier audio"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            const title = file.name.replace(/\.[^.]+$/, "") || "Ma musique";
            onFile(file, title);
          }}
        />

        <ul className="music-list">
          {MUSIC_TRACKS.map((track) => {
            const on = playing === track.id;
            return (
              <li key={track.id} className="music-row" data-on={on || undefined}>
                <button
                  type="button"
                  className="music-play"
                  onClick={() => toggle(track)}
                  aria-label={on ? `Mettre en pause ${track.title}` : `Écouter ${track.title}`}
                >
                  <FxIcon name={on ? "pause" : "play"} size={18} />
                </button>
                <span className="music-meta">
                  <b>{track.title}</b>
                  <small>{track.artist} · {clock(track.duration)}</small>
                </span>
                {on ? (
                  <span className="music-bar" aria-hidden="true">
                    <i style={{ transform: `scaleX(${progress})` }} />
                  </span>
                ) : null}
                <button
                  type="button"
                  className="btn soft music-use"
                  onClick={() => {
                    audio.current?.pause();
                    setPlaying(null);
                    onPick(track);
                  }}
                >
                  Utiliser
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Sheet>
  );
}
