"use client";

import { useEffect, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SceneMark } from "@/components/live/SceneMark";
import { haptic } from "@/lib/haptics";
import { LIVE_SCENES, needsScreen, type LiveStudio, type StudioState } from "@/lib/live-studio";

const SIZES = [
  { size: 0.15, label: "Petite" },
  { size: 0.2, label: "Moyenne" },
  { size: 0.29, label: "Grande" },
];

/** La régie sous le chat de l'hôte : les scènes, puis les commandes. */
export function LiveDesk({ studio, state, guests, asked, onCrowd, onPlay, onScenes, onStop }: {
  /** Absente quand un autre appareil diffuse : il ne reste que la salle à mener. */
  studio: LiveStudio | null;
  state: StudioState;
  /** À l'antenne, et qui attend une réponse. */
  guests: number;
  asked: number;
  onCrowd: () => void;
  onPlay: () => void;
  /** Sur téléphone : ouvre le choix de scène dans une feuille. */
  onScenes: () => void;
  onStop: () => void;
}) {
  const { onAir, scene, inset, busy } = state;
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const sceneLabel = LIVE_SCENES.find((item) => item.scene === scene)?.label ?? "Voix";
  return (
    <div className="lv-studio">
      <div className="lv-scene-row">
        {studio ? (
          <button
            type="button"
            className="lv-scene-switch"
            aria-label={`Scène : ${sceneLabel}. Changer de scène`}
            disabled={!onAir || busy}
            onClick={onScenes}
          >
            <FxIcon name="layers" size={19} />
            <span>Scène : <b>{sceneLabel}</b></span>
            <small>Changer</small>
          </button>
        ) : null}
        {studio && touch && state.camera ? (
          <button type="button" className="lv-scene-flip" data-haptic="medium" aria-label="Retourner la caméra" onClick={() => void studio.flip()}>
            <FxIcon name="repost" size={20} />
          </button>
        ) : null}
      </div>
      {studio ? <div className="lv-scenes" role="group" aria-label="Scènes" data-overflow-ok>
        {LIVE_SCENES.map((item) => (
          <button
            key={item.scene}
            type="button"
            aria-pressed={scene === item.scene}
            aria-label={`${item.label} : ${item.note}`}
            data-haptic="heavy"
            disabled={!onAir || busy}
            onClick={() => void studio.go(item.scene)}
          >
            <SceneMark scene={item.scene} />
            {item.label}
          </button>
        ))}
      </div> : null}
      {studio && (scene === "duo" || state.source) ? (
        <div className="lv-tune">
          {scene === "duo" && state.camera ? (
            <>
              <span role="group" aria-label="Taille de ta caméra">
                {SIZES.map((item) => (
                  <button key={item.label} type="button" aria-pressed={inset.size === item.size} onClick={() => studio.setInset({ size: item.size })}>
                    {item.label}
                  </button>
                ))}
              </span>
              <button type="button" aria-pressed={inset.round} onClick={() => studio.setInset({ round: !inset.round })}>Ronde</button>
            </>
          ) : null}
          {needsScreen(scene) ? (
            <button type="button" onClick={() => void studio.change()}>
              {state.source === "fichier" ? "Autre fichier" : "Autre écran"}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="lv-desk" role="toolbar" aria-label="Commandes du direct">
        {studio ? (
          <>
            <button type="button" aria-pressed={!state.muted} disabled={!onAir} data-haptic="medium" onClick={() => studio.toggleMic()}>
              <FxIcon name={state.muted ? "micoff" : "mic"} size={21} />
              {state.muted ? "Coupé" : "Micro"}
            </button>
            <button type="button" aria-pressed={state.camera} disabled={!onAir || busy} data-haptic="medium" onClick={() => studio.toggleCamera()}>
              <FxIcon name="video" size={21} />
              Caméra
            </button>
          </>
        ) : null}
        {studio && touch && state.camera ? (
          <button type="button" className="lv-flip-desk" disabled={busy} data-haptic="medium" onClick={() => void studio.flip()}>
            <FxIcon name="repost" size={21} />
            Retourner
          </button>
        ) : null}
        <button type="button" aria-pressed={guests > 0} disabled={studio !== null && !onAir} onClick={onCrowd}>
          <FxIcon name="users" size={21} />
          Salle
          {asked > 0 ? <i className="lv-count">{asked}</i> : null}
        </button>
        <button type="button" className="lv-play" onClick={onPlay}>
          <FxIcon name="poll" size={21} />
          Animer
        </button>
        <button type="button" className="lv-stop" data-haptic="heavy" onClick={onStop}>
          <FxIcon name="x" size={21} />
          Terminer
        </button>
      </div>
    </div>
  );
}

/**
 * La poignée posée sur la caméra incrustée : on la glisse, elle se range dans
 * le coin le plus proche. Les flèches du clavier font pareil.
 */
export function InsetHandle({ studio, state, video }: { studio: LiveStudio; state: StudioState; video: React.RefObject<HTMLVideoElement | null> }) {
  const ref = useRef<HTMLButtonElement>(null);
  const grab = useRef<{ x: number; y: number; ix: number; iy: number } | null>(null);
  const [held, setHeld] = useState(false);
  const { inset, scene, camera } = state;
  const on = scene === "duo" && camera;

  // Le cadre suit la vidéo telle qu'elle est posée à l'écran, bandes comprises.
  useEffect(() => {
    const el = ref.current;
    const view = video.current;
    if (!on || !el || !view) return;
    const place = () => {
      const box = studio.insetBox();
      if (!box || !view.videoWidth) return;
      const scale = Math.min(view.clientWidth / view.videoWidth, view.clientHeight / view.videoHeight);
      const [w, h] = [view.videoWidth * scale, view.videoHeight * scale];
      const [left, top] = [view.offsetLeft + (view.clientWidth - w) / 2, view.offsetTop + (view.clientHeight - h) / 2];
      el.style.cssText = `left:${left + box.x * w}px;top:${top + box.y * h}px;width:${box.w * w}px;height:${box.h * h}px;border-radius:${box.r * Math.min(box.w * w, box.h * h)}px`;
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(view);
    view.addEventListener("resize", place);
    return () => {
      watch.disconnect();
      view.removeEventListener("resize", place);
    };
  }, [on, studio, video, inset]);

  if (!on) return null;
  const drop = () => {
    if (!grab.current) return;
    grab.current = null;
    setHeld(false);
    studio.setInset({ x: Math.round(studio.read().inset.x), y: Math.round(studio.read().inset.y) });
    haptic("medium");
  };
  return (
    <button
      ref={ref}
      type="button"
      className="lv-grip"
      data-held={held}
      data-haptic="none"
      aria-label="Déplacer ta caméra : glisse-la, ou utilise les flèches"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        grab.current = { x: event.clientX, y: event.clientY, ix: inset.x, iy: inset.y };
        setHeld(true);
        haptic("light");
      }}
      onPointerMove={(event) => {
        const from = grab.current;
        const view = video.current;
        const el = ref.current;
        if (!from || !view || !el) return;
        const scale = Math.min(view.clientWidth / view.videoWidth, view.clientHeight / view.videoHeight);
        const within = (value: number) => Math.min(1, Math.max(0, value));
        studio.setInset({
          x: within(from.ix + (event.clientX - from.x) / Math.max(1, view.videoWidth * scale - el.offsetWidth)),
          y: within(from.iy + (event.clientY - from.y) / Math.max(1, view.videoHeight * scale - el.offsetHeight)),
        });
      }}
      onPointerUp={drop}
      onPointerCancel={drop}
      onKeyDown={(event) => {
        const move = { ArrowLeft: { x: 0 }, ArrowRight: { x: 1 }, ArrowUp: { y: 0 }, ArrowDown: { y: 1 } }[event.key];
        if (!move) return;
        event.preventDefault();
        studio.setInset(move);
      }}
    />
  );
}
