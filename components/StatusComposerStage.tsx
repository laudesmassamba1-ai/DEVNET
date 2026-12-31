"use client";

/**
 * Aperçu de la scène du statut. Le repère est celui de l'export : la scène
 * est un 1080 × 1920 mis à l'échelle, les tracés sont un SVG `viewBox`
 * 1080 × 1920 et les tailles sont des fractions de la largeur. Ainsi l'aperçu
 * et le fichier publié ne peuvent pas diverger.
 */
import { useEffect, useRef, useState, type PointerEventHandler, type RefObject } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import {
  INK_VARS,
  STAGE_H,
  STAGE_W,
  STICKER_SCALE,
  STROKE_WIDTHS,
  TEXT_BOX_RATIO,
  TEXT_SIZES,
  ZOOMS,
  FILTERS,
  type Align,
  type CropRect,
  type Layer,
} from "@/lib/status-editor-model";
import { FULL_CROP, placeMedia, rotatedSize } from "@/lib/status-crop";

const ALIGN_CSS = ["left", "center", "right"] as const;

export type StageProps = {
  layers: Layer[];
  filter: number;
  zoom: number;
  backgroundCss: string;
  imageUrl: string | null;
  videoUrl: string | null;
  gifUrl: string | null;
  gifAlt: string;
  /** Audio posé : note vocale ou extrait de musique. */
  audioUrl?: string | null;
  audioKind?: "voice" | "music" | null;
  audioTitle?: string;
  /**
   * Taille naturelle du média, en pixels.
   *
   * Elle est mesurée à part : sans elle, on ne peut pas poser la photo
   * dans la scène. Le canvas d'export la connaît aussi, et les deux
   * lisent la même formule de pose.
   */
  mediaSize: { width: number; height: number } | null;
  /**
   * Une image tirée de la vidéo.
   *
   * Chrome d'ordinateur ne décode pas un `.mov` HEVC venu d'un iPhone :
   * la balise vidéo n'en dessine que du noir, et le statut semblait vide.
   * L'image, elle, est déjà décodée — elle s'affiche sous la vidéo, qui
   * prend le dessus dès qu'elle sait se lire.
   */
  posterUrl?: string | null;
  /** Part du média visible. */
  crop: CropRect;
  /** Aucun média, aucun calque : la scène affiche son mode d'emploi. */
  empty: boolean;
  stageWidth: number;
  stageHeight: number;
  /** Les calques ne reçoivent les gestes qu'en mode déplacement. */
  interactive: boolean;
  selectedId: string | null;
  editingId: string | null;
  textRef: RefObject<HTMLTextAreaElement | null>;
  onTextChange: (id: string, value: string) => void;
  onTextDone: (id: string) => void;
  stageRef: RefObject<HTMLDivElement | null>;
  onPointerDown: PointerEventHandler<HTMLDivElement>;
  onPointerMove: PointerEventHandler<HTMLDivElement>;
  onPointerUp: PointerEventHandler<HTMLDivElement>;
  drawing: boolean;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  fit: "cover" | "contain";
  onEmptyText?: () => void;
};

export function StatusComposerStage(props: StageProps) {
  const {
    layers, filter, zoom, backgroundCss, imageUrl, videoUrl, posterUrl, gifUrl, gifAlt,
    audioUrl, audioKind, audioTitle,
    mediaSize, crop, empty, stageWidth, stageHeight, interactive, selectedId,
    editingId, textRef, stageRef, onTextChange, onTextDone, onPointerDown,
    onPointerMove, onPointerUp, drawing, rotation, flipH, flipV, fit,
    onEmptyText,
  } = props;
  const strokes = layers.filter((layer) => layer.kind === "stroke");
  /** Audio seul : la carte plein écran. Sinon, une pastille discrète sur la photo. */
  const showAudioCard = Boolean(audioUrl && !imageUrl && !videoUrl && !gifUrl && layers.length === 0);
  const showAudioChip = Boolean(audioUrl && !showAudioCard);
  const clip = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [dur, setDur] = useState(0);
  useEffect(() => {
    setPlaying(false);
    setAt(0);
    setDur(0);
  }, [audioUrl]);
  useEffect(() => () => { clip.current?.pause(); }, []);
  function toggleAudio() {
    const el = clip.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => undefined);
    else el.pause();
  }
  const audioClock = (value: number) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;
  const audioLabel = audioTitle ?? (audioKind === "music" ? "Musique" : "Note vocale");

  /* La pose du média est calculée dans le repère de la scène (1080 ×
     1920), puis ramenée aux pixels de l'écran. La formule est celle du
     canvas d'export : l'aperçu ne peut donc pas diverger du fichier
     publié. */
  const kx = stageWidth > 0 ? stageWidth / STAGE_W : 0;
  const ky = stageHeight > 0 ? stageHeight / STAGE_H : 0;
  const placement = mediaSize
    ? placeMedia({
        media: rotatedSize(mediaSize.width, mediaSize.height, rotation),
        stage: { width: STAGE_W, height: STAGE_H },
        crop: crop ?? FULL_CROP,
        fit,
        zoom: ZOOMS[zoom] ?? 1,
      })
    : null;

  return (
    <div
      ref={stageRef}
      aria-label="Scène du statut"
      role="group"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={`status-stage relative h-full max-h-full touch-none overflow-hidden ${drawing ? "cursor-crosshair" : ""}`}
      style={{ aspectRatio: "9 / 16", background: backgroundCss }}
    >
      {gifUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={gifUrl} alt={gifAlt} draggable={false} className="absolute inset-0 h-full w-full object-contain" />
      ) : null}
      {audioUrl ? (
        <audio
          ref={clip}
          src={audioUrl}
          preload="metadata"
          className="status-audio-el"
          onLoadedMetadata={(event) => {
            const length = event.currentTarget.duration;
            setDur(Number.isFinite(length) && length > 0 ? length : 0);
          }}
          onTimeUpdate={(event) => setAt(event.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setAt(0); }}
        />
      ) : null}
      {showAudioCard ? (
        <div className="status-audio-card" aria-label={audioKind === "music" ? "Extrait de musique" : "Note vocale"} role="group" onPointerDown={(event) => event.stopPropagation()}>
          <span className="status-audio-icon" aria-hidden="true">
            <FxIcon name={audioKind === "music" ? "vol" : "mic"} size={40} />
          </span>
          <b>{audioLabel}</b>
          <small>{audioKind === "music" ? "Extrait ajouté au statut" : "Enregistrement vocal"}</small>
          <span className="status-audio-wave" data-playing={playing || undefined} aria-hidden="true">
            {[3, 7, 4, 9, 5, 8, 3, 6, 10, 4, 7, 5].map((height, index) => (
              <i key={index} style={{ height: `${height * 4}px` }} />
            ))}
          </span>
          <div className="status-audio-player">
            <button type="button" className="status-audio-play" aria-label={playing ? "Mettre en pause" : "Lire l’audio"} onClick={toggleAudio}>
              <FxIcon name={playing ? "pause" : "play"} size={20} />
            </button>
            <span className="status-audio-bar" aria-hidden="true">
              <i style={{ transform: `scaleX(${dur > 0 ? Math.min(1, at / dur) : 0})` }} />
            </span>
            <span className="status-audio-time">{audioClock(at)} / {audioClock(dur)}</span>
          </div>
        </div>
      ) : null}
      {showAudioChip && audioUrl ? (
        <div className="status-audio-chip" role="group" aria-label={`Musique : ${audioLabel}`} onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" className="status-audio-play" aria-label={playing ? "Mettre en pause" : "Lire la musique"} onClick={toggleAudio}>
            <FxIcon name={playing ? "pause" : "play"} size={16} />
          </button>
          <span className="status-audio-chip-text">
            <b><span aria-hidden="true">♫</span> {audioLabel}</b>
            <span className="status-audio-bar" aria-hidden="true">
              <i style={{ transform: `scaleX(${dur > 0 ? Math.min(1, at / dur) : 0})` }} />
            </span>
          </span>
        </div>
      ) : null}
      {imageUrl && placement && mediaSize ? (
        <div
          aria-hidden="true"
          className="absolute"
          style={{
            left: placement.left * kx,
            top: placement.top * ky,
            width: placement.width * kx,
            height: placement.height * ky,
          }}
        >
          {/* Une image de fond plutôt qu'une <img> : c'est un aperçu
              décoratif, déjà cadré et tourné. Le navigateur n'a pas à
              annoncer une alternative qu'aucun lecteur d'écran n'attend. */}
          <span
            className="absolute left-1/2 top-1/2 block max-w-none"
            style={{
              width: mediaSize.width * placement.scale * kx,
              height: mediaSize.height * placement.scale * ky,
              backgroundImage: `url("${imageUrl.replace(/"/g, "%22")}")`,
              backgroundSize: "100% 100%",
              backgroundRepeat: "no-repeat",
              filter: FILTERS[filter].css,
              transform: `translate(-50%, -50%) rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
            }}
          />
        </div>
      ) : null}
      {videoUrl && placement && mediaSize ? (
        <div
          aria-hidden="true"
          className="absolute"
          style={{
            left: placement.left * kx,
            top: placement.top * ky,
            width: placement.width * kx,
            height: placement.height * ky,
          }}
        >
          {posterUrl ? (
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 block max-w-none"
              style={{
                width: mediaSize.width * placement.scale * kx,
                height: mediaSize.height * placement.scale * ky,
                backgroundImage: `url("${posterUrl.replace(/"/g, "%22")}")`,
                backgroundSize: "100% 100%",
                backgroundRepeat: "no-repeat",
                transform: `translate(-50%, -50%) rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
              }}
            />
          ) : null}
          <video
            src={videoUrl}
            poster={posterUrl ?? undefined}
            className="absolute left-1/2 top-1/2 max-w-none"
            style={{
              width: mediaSize.width * placement.scale * kx,
              height: mediaSize.height * placement.scale * ky,
              transform: `translate(-50%, -50%) rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
            }}
            playsInline
            autoPlay
            loop
            muted
          />
        </div>
      ) : null}

      {empty ? (
        <div className="status-empty">
          <div className="status-empty__center">
            <button
              type="button"
              aria-label="Écrire le texte du statut"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onEmptyText?.();
              }}
              className="status-empty__prompt"
            >
              <span className="status-empty__prompt-text">Écris ton statut…</span>
              <span className="status-empty__prompt-caret" aria-hidden="true" />
            </button>
            <p className="status-empty__hint">
              Touche l’écran pour écrire.
            </p>
          </div>
        </div>
      ) : null}

      <svg
        aria-hidden="true"
        viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        {strokes.map((stroke) => {
          if (stroke.kind !== "stroke" || stroke.points.length === 0) return null;
          const width = (STROKE_WIDTHS[stroke.width] ?? STROKE_WIDTHS[1]) * STAGE_W;
          const color = `var(${INK_VARS[stroke.color] ?? INK_VARS[0]})`;
          const points = stroke.points.map(([x, y]) => `${(x / 100) * STAGE_W},${(y / 100) * STAGE_H}`);
          if (points.length === 1) {
            const [cx, cy] = points[0].split(",");
            return <circle key={stroke.id} cx={cx} cy={cy} r={width / 2} fill={color} />;
          }
          return (
            <polyline
              key={stroke.id}
              points={points.join(" ")}
              fill="none"
              stroke={color}
              strokeWidth={width}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
      </svg>

      {layers.map((layer) => {
        if (layer.kind === "stroke") return null;
        const active = interactive && layer.id === selectedId;
        const common = {
          "data-layer-id": layer.id,
          /* Le contour de sélection ne perce pas le texte : c'est un halo
             discret autour du bloc, pas un cadre de sélection technique
             posé par-dessus le statut. */
          className: `status-layer absolute -translate-x-1/2 -translate-y-1/2 ${interactive ? "cursor-move" : "pointer-events-none"} ${active ? "status-layer--active" : ""}`,
          style: { left: `${layer.x}%`, top: `${layer.y}%` },
        } as const;

        if (layer.kind === "sticker") {
          const size = STICKER_SCALE * stageWidth * (layer.scale ?? 1);
          return (
            <div key={layer.id} {...common} style={{ ...common.style, width: size, height: size, lineHeight: 1 }}>
              {layer.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={layer.src}
                  alt={layer.name ?? ""}
                  draggable={false}
                  className="h-full w-full select-none object-contain"
                />
              ) : (
                <span aria-hidden="true" style={{ fontSize: size }}>{layer.glyph}</span>
              )}
            </div>
          );
        }

        const size = Math.round(TEXT_SIZES[layer.size] * stageWidth);
        const editing = editingId === layer.id;
        return (
          <div
            key={layer.id}
            {...common}
            style={{
              ...common.style,
              width: `${TEXT_BOX_RATIO * 100}%`,
              textAlign: ALIGN_CSS[layer.align as Align],
              fontSize: size,
              fontWeight: 800,
              lineHeight: 1.22,
              color: `var(${INK_VARS[layer.color] ?? INK_VARS[0]})`,
              textShadow: layer.pill ? undefined : "var(--story-text-shadow)",
            }}
          >
            {editing ? (
              <>
                <label htmlFor="status-composer-text" className="sr-only">
                  Texte du statut
                </label>
                <textarea
                  id="status-composer-text"
                  ref={textRef}
                  value={layer.text}
                  onChange={(event) => onTextChange(layer.id, event.target.value)}
                  onBlur={() => onTextDone(layer.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      onTextDone(layer.id);
                    }
                  }}
                  rows={1}
                  placeholder="Écris ton statut…"
                  className="w-full resize-none appearance-none border-0 bg-transparent p-0 font-extrabold leading-tight shadow-none ring-0 placeholder:text-chalk-4 [field-sizing:content] [max-height:56vh] overflow-hidden"
                  style={{ color: "inherit", textAlign: "inherit", fontSize: "inherit" }}
                  onFocus={(event) => {
                    const el = event.currentTarget;
                    el.style.height = "auto";
                    el.style.height = `${el.scrollHeight}px`;
                  }}
                  onInput={(event) => {
                    const el = event.currentTarget;
                    el.style.height = "auto";
                    el.style.height = `${el.scrollHeight}px`;
                  }}
                />
              </>
            ) : layer.text.trim() ? (
              <span
                className="whitespace-pre-wrap break-words"
                style={layer.pill ? {
                  background: "color-mix(in srgb, var(--color-void) 55%, transparent)",
                  boxDecorationBreak: "clone",
                  WebkitBoxDecorationBreak: "clone",
                  padding: "0 0.28em",
                } : undefined}
              >
                {layer.text}
              </span>
            ) : (
              <span className="rounded-chip bg-void/70 px-3 py-1 font-mono text-xs text-chalk">
                Texte vide
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
