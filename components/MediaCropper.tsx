"use client";

/**
 * Recadrage et montage léger d'un média.
 *
 * ## Ce que l'écran fait
 *
 * Une fenêtre se pose sur le média et choisit la partie visible ; pour une
 * vidéo, deux poignées borrent aussi le début et la fin, et un bouton coupe
 * le son. Rien de plus : on ne pretend pas être un logiciel de montage, on
 * rend les trois gestes qu'on refait sur chaque publication.
 *
 * ## Pourquoi une fenêtre plutôt qu'un zoom
 *
 * Le zoom déplace l'image sans dire ce qu'on garde. Une fenêtre dit
 * exactement ce qui sera publié : ce qui est dedans sort, ce qui est dehors
 * disparaît. C'est la seule garantie que l'aperçu et le fichier disent la
 * même chose.
 *
 * ## Les coordonnées
 *
 * La fenêtre est exprimée en fraction du média (`crop`), pas en pixels de
 * l'écran : la même valeur sert au canvas d'export et à l'aperçu, quelle
 * que soit la taille de l'écran.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import { CROP_RATIOS, normalizeCrop } from "@/lib/status-crop";
import { FULL_CROP, type CropRect } from "@/lib/status-editor-model";
import { readMediaSize } from "@/lib/media-size";

export type MediaEdit = {
  /** Part du média visible. */
  crop: CropRect;
  /** Début de la vidéo retenue, en secondes. */
  trimStart: number;
  /** Fin de la vidéo retenue, en secondes. */
  trimEnd: number;
  /** La vidéo est-elle published sans son ? */
  muted: boolean;
};

type Handle = "move" | "nw" | "ne" | "sw" | "se";

export function MediaCropper({
  open,
  file,
  kind,
  initial,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  file: File;
  kind: "image" | "video";
  initial: MediaEdit;
  onCancel: () => void;
  onConfirm: (edit: MediaEdit) => void;
}) {
  const [crop, setCrop] = useState<CropRect>(initial.crop);
  const [ratio, setRatio] = useState<number | null>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [duration, setDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(initial.trimStart);
  const [trimEnd, setTrimEnd] = useState(initial.trimEnd);
  const [muted, setMuted] = useState(initial.muted);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const gesture = useRef<{
    handle: Handle;
    startX: number;
    startY: number;
    crop: CropRect;
  } | null>(null);

  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCrop(initial.crop);
    setTrimStart(initial.trimStart);
    setTrimEnd(initial.trimEnd);
    setMuted(initial.muted);
    setRatio(null);
    setPlaying(false);
  }, [open, initial]);

  useEffect(() => {
    if (!open || !file) return;
    let alive = true;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    void readMediaSize(file).then((size) => {
      if (alive) setNatural(size);
    });
    return () => {
      alive = false;
      URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [open, file]);

  // La surface utile suit la fenêtre : le média est posé dedans, et la
  // fenêtre de recadrage se mesure dessus.
  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setViewport({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [open]);

  /* Le média est montré en entier : on recadre dans l'image, on ne
     recadre pas dans un cadre déjà rogné. */
  const box = useMemo(() => {
    if (!natural || viewport.width <= 0 || viewport.height <= 0) return null;
    const scale = Math.min(viewport.width / natural.width, viewport.height / natural.height);
    const width = natural.width * scale;
    const height = natural.height * scale;
    return {
      left: (viewport.width - width) / 2,
      top: (viewport.height - height) / 2,
      width,
      height,
    };
  }, [natural, viewport]);

  const window_ = box
    ? {
        left: box.left + crop.x * box.width,
        top: box.top + crop.y * box.height,
        width: crop.w * box.width,
        height: crop.h * box.height,
      }
    : null;

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLElement>, handle: Handle) => {
      event.stopPropagation();
      event.preventDefault();
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      gesture.current = {
        handle,
        startX: event.clientX,
        startY: event.clientY,
        crop,
      };
    },
    [crop],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      const active = gesture.current;
      if (!active || !box) return;
      const dx = (event.clientX - active.startX) / box.width;
      const dy = (event.clientY - active.startY) / box.height;

      if (active.handle === "move") {
        setCrop(
          normalizeCrop({
            ...active.crop,
            x: active.crop.x + dx,
            y: active.crop.y + dy,
          }),
        );
        return;
      }

      const west = active.handle === "nw" || active.handle === "sw";
      const north = active.handle === "nw" || active.handle === "ne";
      let w = active.crop.w + (west ? -dx : dx);
      let h = active.crop.h + (north ? -dy : dy);
      let x = active.crop.x + (west ? dx : 0);
      let y = active.crop.y + (north ? dy : 0);

      if (ratio) {
        // Un format verrouillé garde son ratio : on prend la plus petite
        // des deux dimensions et on recalcule l'autre.
        const byWidth = w * (natural?.width ?? 1) / (ratio * (natural?.height ?? 1));
        const byHeight = h * (ratio * (natural?.height ?? 1)) / (natural?.width ?? 1);
        if (byWidth <= byHeight) {
          h = byWidth;
          if (!north) y = active.crop.y + active.crop.h - h;
        } else {
          w = byHeight;
          if (!west) x = active.crop.x + active.crop.w - w;
        }
      }

      if (x < 0) {
        w += x;
        x = 0;
      }
      if (y < 0) {
        h += y;
        y = 0;
      }
      setCrop(normalizeCrop({ x, y, w, h }));
    },
    [box, natural, ratio],
  );

  const onPointerUp = useCallback(() => {
    gesture.current = null;
  }, []);

  /** Applique un format : la fenêtre prend ce ratio, au plus large possible. */
  function applyRatio(next: number | null) {
    setRatio(next);
    if (!next || !natural) {
      if (!next) setCrop(normalizeCrop(crop));
      return;
    }
    const mediaRatio = natural.width / natural.height;
    let w = crop.w;
    let h = crop.h;
    if (w / h > next) {
      h = w / next;
    } else {
      w = h * next;
    }
    if (w > 1) {
      w = 1;
      h = w / next;
    }
    if (h > 1) {
      h = 1;
      w = h * next;
    }
    const cx = crop.x + crop.w / 2;
    const cy = crop.y + crop.h / 2;
    setCrop(
      normalizeCrop({
        x: cx - w / 2,
        y: cy - h / 2,
        w,
        h,
      }),
    );
    void mediaRatio;
  }

  /* La vidéo : on lit la durée, et les poignées du début et de la fin
     disent ce qui est gardé. */
  function onVideoMeta() {
    const video = videoRef.current;
    if (!video) return;
    if (Number.isFinite(video.duration) && video.duration > 0) {
      setDuration(video.duration);
      setTrimEnd((end) => (end > 0 ? Math.min(end, video.duration) : video.duration));
    }
  }

  function seek(time: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(duration || video.duration, time));
  }

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => undefined);
      setPlaying(true);
    } else {
      video.pause();
      setPlaying(false);
    }
  }

  if (!open) return null;

  const timelineLeft = duration > 0 ? (trimStart / duration) * 100 : 0;
  const timelineRight = duration > 0 ? (trimEnd / duration) * 100 : 100;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Recadrage du média"
      className="fixed inset-0 z-(--z-modal) flex flex-col bg-void"
      style={{ paddingTop: "var(--h-safe-top)", paddingBottom: "var(--h-safe-bottom)" }}
    >
      <header className="status-bar">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Fermer le recadrage"
          className="status-bar__close"
        >
          <Icon name="close" size={18} />
          <span className="hidden sm:inline">Fermer</span>
        </button>
        <div className="status-bar__title">
          <span>{kind === "video" ? "Monter la vidéo" : "Recadrer"}</span>
          <small>{kind === "video" ? "Cadre, début, fin, son" : "Choisis la partie visible"}</small>
        </div>
        <button
          type="button"
          onClick={() => onConfirm({ crop, trimStart, trimEnd, muted })}
          className="status-bar__publish is-ready"
        >
          <Icon name="check" size={15} />
          <span>Appliquer</span>
        </button>
      </header>

      <div className="relative min-h-0 flex-1" ref={viewportRef}>
        {box && url ? (
          kind === "video" ? (
            <video
              ref={videoRef}
              src={url}
              className="absolute"
              style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
              playsInline
              muted={muted}
              onLoadedMetadata={onVideoMeta}
              onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={url}
              alt="Média à recadrer"
              className="absolute"
              style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
              draggable={false}
            />
          )
        ) : null}

        {/* Le hors-cadre est assombri : ce qui est grisé ne sera pas
            publié. */}
        {box && window_ ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-void/60"
              style={{
                clipPath: `polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ${window_.left}px ${window_.top}px, ${window_.left}px ${window_.top + window_.height}px, ${window_.left + window_.width}px ${window_.top + window_.height}px, ${window_.left + window_.width}px ${window_.top}px)`,
              }}
            />
            <div
              role="group"
              aria-label="Fenêtre de recadrage"
              className="absolute border-2 border-signal"
              style={{
                left: window_.left,
                top: window_.top,
                width: window_.width,
                height: window_.height,
              }}
              onPointerDown={(event) => onPointerDown(event, "move")}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              {(["nw", "ne", "sw", "se"] as const).map((handle) => (
                <button
                  key={handle}
                  type="button"
                  aria-label="Agrandir le cadre"
                  className="absolute h-6 w-6 rounded-full border-2 border-signal bg-void"
                  style={{
                    left: handle === "nw" || handle === "sw" ? -12 : undefined,
                    right: handle === "ne" || handle === "se" ? -12 : undefined,
                    top: handle === "nw" || handle === "ne" ? -12 : undefined,
                    bottom: handle === "sw" || handle === "se" ? -12 : undefined,
                  }}
                  onPointerDown={(event) => onPointerDown(event, handle)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>

      <div className="border-t border-line-2 bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="label-micro text-chalk-3">Format</span>
          {CROP_RATIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => applyRatio(item.ratio)}
              aria-pressed={ratio === item.ratio}
              className={`min-h-9 rounded-(--radius-chip) border px-3 text-12 font-semibold ${
                ratio === item.ratio
                  ? "border-signal bg-signal/10 text-signal"
                  : "border-line-3 text-chalk-3 hover:border-signal hover:text-signal"
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setRatio(null);
              setCrop({ ...FULL_CROP });
            }}
            className="min-h-9 rounded-(--radius-chip) border border-line-3 px-3 text-12 font-semibold text-chalk-3 hover:border-signal hover:text-signal"
          >
            Tout le média
          </button>
        </div>

        {kind === "video" ? (
          <div className="mt-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? "Mettre en pause" : "Lire"}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-3 text-chalk-2 hover:border-signal hover:text-signal"
              >
                <Icon name={playing ? "pause" : "play"} size={14} />
              </button>
              <button
                type="button"
                onClick={() => setMuted((value) => !value)}
                aria-pressed={muted}
                aria-label={muted ? "Rendre le son" : "Couper le son"}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border ${
                  muted
                    ? "border-signal bg-signal/10 text-signal"
                    : "border-line-3 text-chalk-2 hover:border-signal hover:text-signal"
                }`}
              >
                <Icon name={muted ? "volume-off" : "volume"} size={14} />
              </button>
              <span className="tnum text-12 text-chalk-3">
                {formatTime(trimStart)} → {formatTime(trimEnd)}
                {duration > 0 ? ` · ${formatTime(duration)}` : ""}
              </span>
            </div>

            <div className="relative mt-3 h-10">
              <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-surface-3" />
              <div
                className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-signal"
                style={{ left: `${timelineLeft}%`, right: `${100 - timelineRight}%` }}
              />
              {duration > 0 ? (
                <div
                  aria-hidden="true"
                  className="absolute top-1/2 h-3 w-0.5 -translate-y-1/2 bg-chalk"
                  style={{ left: `${(current / duration) * 100}%` }}
                />
              ) : null}
              <input
                type="range"
                aria-label="Début de la vidéo"
                min={0}
                max={Math.max(0, duration - 0.5)}
                step={0.1}
                value={Math.min(trimStart, Math.max(0, duration - 0.5))}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setTrimStart(value);
                  seek(value);
                }}
                className="absolute inset-x-0 top-1/2 h-8 w-full -translate-y-1/2 appearance-none bg-transparent"
              />
            </div>
            <p className="text-12 text-chalk-4">
              Le début et la fin se règlent sur la piste. Le son se coupe d&apos;un
              bouton.
            </p>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
