"use client";

/**
 * Aperçu de la scène du statut. Le repère est celui de l'export : la scène
 * est un 1080 × 1920 mis à l'échelle, les tracés sont un SVG `viewBox`
 * 1080 × 1920 et les tailles sont des fractions de la largeur. Ainsi l'aperçu
 * et le fichier publié ne peuvent pas diverger.
 */
import type { PointerEventHandler, RefObject } from "react";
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
  type Layer,
} from "@/lib/status-editor-model";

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
  /** Aucun média, aucun calque : la scène affiche son mode d'emploi. */
  empty: boolean;
  stageWidth: number;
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
    layers, filter, zoom, backgroundCss, imageUrl, videoUrl, gifUrl, gifAlt,
    empty, stageWidth, interactive, selectedId, editingId, textRef, stageRef,
    onTextChange, onTextDone, onPointerDown, onPointerMove, onPointerUp, drawing,
    rotation, flipH, flipV, fit, onEmptyText,
  } = props;
  const strokes = layers.filter((layer) => layer.kind === "stroke");

  return (
    <div
      ref={stageRef}
      aria-label="Scène du statut"
      role="group"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={`status-stage relative h-full max-h-full touch-none overflow-hidden rounded-(--radius-card) ${drawing ? "cursor-crosshair" : ""}`}
      style={{ aspectRatio: "9 / 16", background: backgroundCss }}
    >
      <span className="status-stage__veil" aria-hidden="true" />
      {gifUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={gifUrl} alt={gifAlt} draggable={false} className="absolute inset-0 h-full w-full object-contain" />
      ) : null}
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          className="absolute"
          style={{
            // La boîte échange largeur et hauteur pour un quart de tour :
            // c'est ce qui fait correspondre l'aperçu au canvas, qui
            // couvre la scène dans le repère tourné.
            width: rotation % 2 === 1 ? `${(STAGE_H / STAGE_W) * 100}%` : "100%",
            height: rotation % 2 === 1 ? `${(STAGE_W / STAGE_H) * 100}%` : "100%",
            left: "50%",
            top: "50%",
            objectFit: fit,
            filter: FILTERS[filter].css,
            transform: `translate(-50%, -50%) rotate(${rotation * 90}deg) scale(${ZOOMS[zoom]}) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
          }}
        />
      ) : null}
      {videoUrl ? (
        <video src={videoUrl} className="absolute inset-0 h-full w-full object-cover" playsInline autoPlay loop muted />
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
              Ou choisis une photo, un GIF ou un fond dans l&apos;atelier.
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
          className: `absolute -translate-x-1/2 -translate-y-1/2 ${interactive ? "cursor-move" : "pointer-events-none"} ${active ? "outline-2 outline-dashed outline-signal" : ""}`,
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
              <span className="rounded-chip bg-void/70 px-3 py-1 font-mono text-xs uppercase tracking-wide text-chalk">
                Texte vide
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
