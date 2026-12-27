"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/** La note en cours : en lancer une autre met celle-ci en pause. */
let current: HTMLAudioElement | null = null;

/**
 * Lecture d'une note : la position est lue sur le lecteur audio à chaque
 * image, puis écrite dans `--at` sur `root`. `timeupdate` ne tombe que quatre
 * fois par seconde : l'onde avançait par à-coups et semblait factice.
 */
export function usePlayback(root: RefObject<HTMLElement | null>, seconds: number) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(seconds);

  const paint = useCallback(() => {
    const el = audio.current;
    if (!el) return;
    const total = length || (Number.isFinite(el.duration) ? el.duration : 0);
    const ratio = total > 0 ? Math.min(1, el.currentTime / total) : 0;
    root.current?.style.setProperty("--at", ratio.toFixed(4));
    setAt(Math.floor(el.currentTime * 10) / 10);
  }, [length, root]);

  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      paint();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, paint]);

  useEffect(() => {
    const el = audio.current;
    return () => {
      el?.pause();
      if (current === el) current = null;
    };
  }, []);

  const toggle = useCallback(() => {
    const el = audio.current;
    if (!el) return;
    if (!el.paused) return el.pause();
    if (current && current !== el) current.pause();
    current = el;
    void el.play().catch(() => setPlaying(false));
  }, []);

  const seek = useCallback(
    (value: number) => {
      const el = audio.current;
      if (!el || !Number.isFinite(value)) return;
      try {
        el.currentTime = Math.max(0, value);
      } catch {
        /* La durée n'est pas encore connue : le prochain geste aboutira. */
      }
      paint();
    },
    [paint],
  );

  const setRate = useCallback((rate: number) => {
    if (audio.current) audio.current.playbackRate = rate;
  }, []);

  const events = {
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onLoadedMetadata: () => {
      const real = audio.current?.duration ?? 0;
      if (!length && Number.isFinite(real)) setLength(real);
    },
    onEnded: () => {
      setPlaying(false);
      seek(0);
    },
  };

  return { audio, playing, at, length, toggle, seek, setRate, events };
}
