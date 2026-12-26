"use client";

/**
 * Créer son sticker.
 *
 * Deux points de départ : une image (photo, GIF, ou l'instant d'une courte
 * vidéo) ou un mot. Dans les deux cas l'aperçu est le vrai rendu — le même
 * canevas de 512 px que celui qu'on enregistre — et on y déplace l'image au
 * doigt ou à la souris.
 *
 * La découpe et le contour blanc font la différence entre une photo carrée
 * et un sticker. Un GIF garde son mouvement tant qu'on ne le retouche pas :
 * une retouche le fige, et l'écran le dit.
 *
 * Privé par défaut : rejoindre le catalogue du réseau reste un choix.
 */
import { outlineFor, STICKER_EDGE, STICKER_TONES as TONES } from "@/lib/sticker-tones";
import { useCallback, useEffect, useRef, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { createImageSticker, type StickerRowView } from "@/lib/stickers";
import { SlideMark } from "@/components/flamme/SlideMark";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 16 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 5;
const PX = 512;
const EDGE = 18;

type Source = {
  el: HTMLImageElement | HTMLVideoElement;
  url: string;
  width: number;
  height: number;
  gif: boolean;
  /** Durée d'une vidéo ; 0 pour une image. */
  duration: number;
};
type Shape = "libre" | "rond" | "carre" | "etoile";

const SHAPES: { id: Shape; label: string }[] = [
  { id: "carre", label: "Carré" },
  { id: "rond", label: "Rond" },
  { id: "etoile", label: "Étoile" },
  { id: "libre", label: "Contour de l'image" },
];

function trace(ctx: CanvasRenderingContext2D, shape: Shape, inset: number) {
  const size = PX - inset * 2;
  ctx.beginPath();
  if (shape === "rond") ctx.arc(PX / 2, PX / 2, size / 2, 0, Math.PI * 2);
  else if (shape === "etoile") {
    // Seize pointes courtes : un macaron, qui laisse la place au sujet.
    for (let i = 0; i <= 32; i++) {
      const r = (size / 2) * (i % 2 === 0 ? 1 : 0.88);
      const a = (i / 32) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(PX / 2 + Math.cos(a) * r, PX / 2 + Math.sin(a) * r);
    }
  } else ctx.roundRect(inset, inset, size, size, size * 0.17);
  ctx.closePath();
}

/** Coupe le texte en lignes, puis trouve le plus grand corps qui tient. */
function setText(ctx: CanvasRenderingContext2D, text: string, family: string, maxWidth: number, maxHeight: number) {
  const words = text.trim().split(/\s+/);
  let best = { size: 0, lines: [text] };
  for (let count = 1; count <= Math.min(4, words.length); count++) {
    const total = words.join(" ").length;
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && lines.length < count - 1 && next.length > total / count) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
    ctx.font = `900 100px ${family}`;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const size = Math.min((maxWidth / widest) * 100, maxHeight / (lines.length * 1.02));
    if (size > best.size) best = { size, lines };
  }
  return best;
}

export function StickerCreator({
  open,
  onClose,
  onCreated,
  stacked = false,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (sticker: StickerRowView) => void;
  /** Ouvre la feuille au-dessus du sélecteur stickers/GIF. */
  stacked?: boolean;
}) {
  const toast = useToast();
  const [mode, setMode] = useState<"image" | "mot">("image");
  const [source, setSource] = useState<Source | null>(null);
  const [shape, setShape] = useState<Shape>("carre");
  const [edge, setEdge] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [turn, setTurn] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [videoTime, setVideoTime] = useState(0);
  const [text, setTextValue] = useState("");
  const [tone, setTone] = useState(TONES[0]);
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState<"prive" | "public">("prive");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  /** La vidéo en cours, pour y déplacer la tête de lecture. */
  const clip = useRef<HTMLVideoElement | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // L'adresse d'objet vit jusqu'au remplacement du média ou à la fermeture.
  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source.url);
  }, [source]);

  const words = text.trim();
  /* Un GIF qu'on n'a pas touché s'envoie tel quel, mouvement compris. */
  const untouchedGif =
    mode === "image" && Boolean(source?.gif) && !words && zoom === 1 && turn === 0 && offset.x === 0 && offset.y === 0;

  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-archivo").trim() || "sans-serif";
    ctx.clearRect(0, 0, PX, PX);
    ctx.save();

    if (mode === "mot") {
      if (!words) {
        ctx.restore();
        return;
      }
      const { size, lines } = setText(ctx, words, family, PX - 176, PX - 190);
      ctx.font = `900 ${size}px ${family}`;
      const width = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 76;
      const height = lines.length * size * 1.02 + 60;
      ctx.translate(PX / 2, PX / 2);
      ctx.rotate((-5 * Math.PI) / 180);
      ctx.beginPath();
      ctx.roundRect(-width / 2, -height / 2, width, height, Math.min(56, height * 0.3));
      if (edge) {
        ctx.lineWidth = EDGE * 2;
        ctx.lineJoin = "round";
        ctx.strokeStyle = outlineFor(tone);
        ctx.stroke();
      }
      ctx.fillStyle = tone.bg;
      ctx.fill();
      ctx.fillStyle = tone.fg;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      lines.forEach((line, i) => {
        ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 1.02 + size * 0.35);
      });
      ctx.restore();
      return;
    }

    if (!source) {
      ctx.restore();
      return;
    }
    const inset = edge ? EDGE : 2;
    const box = shape === "libre" ? PX - (EDGE + 6) * 2 : PX;
    const fit =
      shape === "libre"
        ? Math.min(box / source.width, box / source.height)
        : Math.max(box / source.width, box / source.height);
    const scale = fit * zoom;
    const paint = (target: CanvasRenderingContext2D, dx = 0, dy = 0) => {
      target.save();
      target.translate(PX / 2 + offset.x + dx, PX / 2 + offset.y + dy);
      target.rotate((turn * Math.PI) / 180);
      target.drawImage(source.el, (-source.width * scale) / 2, (-source.height * scale) / 2, source.width * scale, source.height * scale);
      target.restore();
    };

    if (shape === "libre") {
      if (edge) {
        // Le contour suit la transparence : la silhouette est décalée tout
        // autour, puis teintée en blanc.
        const mask = document.createElement("canvas");
        mask.width = PX;
        mask.height = PX;
        const mctx = mask.getContext("2d");
        if (mctx) {
          for (let i = 0; i < 28; i++) {
            const a = (i / 28) * Math.PI * 2;
            paint(mctx, Math.cos(a) * EDGE * 0.8, Math.sin(a) * EDGE * 0.8);
          }
          mctx.globalCompositeOperation = "source-in";
          mctx.fillStyle = STICKER_EDGE;
          mctx.fillRect(0, 0, PX, PX);
          ctx.drawImage(mask, 0, 0);
        }
      }
      paint(ctx);
    } else {
      if (edge) {
        trace(ctx, shape, 2);
        ctx.fillStyle = STICKER_EDGE;
        ctx.fill();
      }
      trace(ctx, shape, inset);
      ctx.clip();
      ctx.fillStyle = tone.bg;
      ctx.fillRect(0, 0, PX, PX);
      paint(ctx);
    }
    ctx.restore();

    if (words) {
      ctx.save();
      const { size, lines } = setText(ctx, words, family, PX - 110, 150);
      ctx.font = `900 ${size}px ${family}`;
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      lines.forEach((line, i) => {
        const y = PX - 62 - (lines.length - 1 - i) * size * 1.02;
        ctx.lineWidth = Math.max(12, size * 0.24);
        ctx.strokeStyle = STICKER_EDGE;
        ctx.strokeText(line, PX / 2, y);
        ctx.fillStyle = tone.id === "blanc" ? tone.fg : tone.bg;
        ctx.fillText(line, PX / 2, y);
      });
      ctx.restore();
    }
  }, [mode, source, shape, edge, zoom, turn, offset, words, tone]);

  useEffect(() => {
    if (open) draw();
  }, [open, draw]);

  // Le curseur choisit l'instant de la vidéo ; l'image suit dès qu'il est prêt.
  useEffect(() => {
    if (!source?.duration) return;
    const video = source.el;
    video.addEventListener("seeked", draw);
    return () => video.removeEventListener("seeked", draw);
  }, [source, draw]);

  function seek(time: number) {
    setVideoTime(time);
    if (clip.current) clip.current.currentTime = time;
  }

  function reframe() {
    setZoom(1);
    setTurn(0);
    setOffset({ x: 0, y: 0 });
  }

  function reset() {
    setSource(null);
    reframe();
    setMode("image");
    setShape("carre");
    setEdge(true);
    setTextValue("");
    setTone(TONES[0]);
    setName("");
    setVisibility("prive");
    setBusy(false);
    setError("");
  }

  function close() {
    reset();
    onClose();
  }

  function pick(chosen: File | undefined) {
    if (!chosen) return;
    setError("");
    const image = chosen.type.startsWith("image/");
    if (!image && !chosen.type.startsWith("video/")) return setError("Choisis une image ou une vidéo.");
    if (image && chosen.size > MAX_IMAGE_BYTES) return setError("Image trop lourde (8 Mo maximum).");
    if (!image && chosen.size > MAX_VIDEO_BYTES) return setError("Vidéo trop lourde (16 Mo maximum).");
    const url = URL.createObjectURL(chosen);
    const fail = (message: string) => {
      URL.revokeObjectURL(url);
      setError(message);
    };

    if (image) {
      const el = new Image();
      el.onload = () => {
        reframe();
        // Une image déjà détourée garde sa silhouette ; une photo se découpe.
        setShape(chosen.type === "image/png" || chosen.type === "image/gif" || chosen.type === "image/webp" ? "libre" : "carre");
        setSource({ el, url, width: el.naturalWidth || PX, height: el.naturalHeight || PX, gif: chosen.type === "image/gif", duration: 0 });
      };
      el.onerror = () => fail("Cette image ne s'ouvre pas.");
      el.src = url;
      return;
    }
    const el = document.createElement("video");
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    el.onloadeddata = () => {
      if (!Number.isFinite(el.duration) || el.duration > MAX_VIDEO_SECONDS + 0.2) {
        return fail(`Vidéo trop longue : ${MAX_VIDEO_SECONDS} secondes maximum.`);
      }
      reframe();
      setShape("carre");
      clip.current = el;
      setSource({ el, url, width: el.videoWidth, height: el.videoHeight, gif: false, duration: el.duration });
      seek(Math.min(0.1, el.duration / 2));
    };
    el.onerror = () => fail("Cette vidéo ne s'ouvre pas.");
    el.src = url;
  }

  async function create() {
    if (busy) return;
    if (mode === "image" && !source) return setError("Choisis d'abord une image.");
    if (mode === "mot" && !words) return setError("Écris le mot de ton sticker.");
    const label = name.trim() || words.slice(0, 40);
    if (!label) return setError("Donne-lui un nom pour le retrouver.");
    setBusy(true);
    setError("");
    draw();
    const dataUrl = untouchedGif && source ? await readAsDataUrl(source.url) : canvas.current?.toDataURL("image/webp", 0.92);
    if (!dataUrl) {
      setBusy(false);
      return setError("L'image n'a pas pu être préparée. Réessaie.");
    }
    const result = await createImageSticker({ name: label, dataUrl, visibility });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onCreated(result.value.sticker);
    toast(`Sticker « ${label} » créé`);
    close();
  }

  const empty = mode === "image" ? !source : !words;

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Créer un sticker"
      stacked={stacked}
      footer={
        <>
          {error ? <p role="alert" className="ev-err">{error}</p> : null}
          <button type="button" className="ev-cta" onClick={() => void create()} disabled={busy || empty}>
            {busy ? "Création…" : "Créer le sticker"}
          </button>
        </>
      }
    >
      <div className="skc">
        <div className="skc-modes" role="tablist" aria-label="Point de départ">
          <SlideMark on={mode} tone="var(--s1)" />
          {(["image", "mot"] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)}>
              <FxIcon name={id === "image" ? "image" : "edit"} size={18} />
              {id === "image" ? "Une image" : "Un mot"}
            </button>
          ))}
        </div>

        <div className="skc-stage">
          <canvas
            ref={canvas}
            width={PX}
            height={PX}
            role="img"
            aria-label={empty ? "Aperçu vide" : "Aperçu du sticker"}
            data-grab={mode === "image" && source ? "1" : undefined}
            onPointerDown={(event) => {
              if (mode !== "image" || !source) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
            }}
            onPointerMove={(event) => {
              const start = drag.current;
              if (!start) return;
              const ratio = PX / event.currentTarget.clientWidth;
              setOffset({ x: start.ox + (event.clientX - start.x) * ratio, y: start.oy + (event.clientY - start.y) * ratio });
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          />
          {mode === "image" && !source ? (
            <button type="button" className="skc-pick" onClick={() => file.current?.click()}>
              <FxIcon name="image" size={30} />
              <b>Choisir une image</b>
              <small>Photo, PNG détouré, GIF, ou vidéo de {MAX_VIDEO_SECONDS} s</small>
            </button>
          ) : null}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/png,image/webp,image/jpeg,image/gif,video/mp4,video/webm,video/quicktime"
          className="sr-only"
          aria-label="Image ou vidéo du sticker"
          onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = "";
          }}
        />

        {mode === "image" && source ? (
          <>
            {source.gif ? (
              <p className="skc-note">
                {untouchedGif ? "Ton GIF reste animé." : "Avec une retouche, le GIF devient une image fixe."}
              </p>
            ) : null}
            <div className="skc-row" role="group" aria-label="Découpe">
              {SHAPES.map((item) => (
                <button key={item.id} type="button" aria-pressed={shape === item.id} onClick={() => setShape(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <label className="skc-range">
              Taille
              <input type="range" min={0.5} max={3} step={0.02} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
            </label>
            {source.duration ? (
              <label className="skc-range">
                Instant
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.05, source.duration - 0.05)}
                  step={0.05}
                  value={videoTime}
                  onChange={(e) => seek(Number(e.target.value))}
                />
              </label>
            ) : null}
            <div className="skc-row">
              <button type="button" onClick={() => setTurn((v) => (v + 15) % 360)}>Tourner</button>
              <button type="button" onClick={reframe}>Recentrer</button>
              <button type="button" onClick={() => file.current?.click()}>Changer d&apos;image</button>
            </div>
          </>
        ) : null}

        <div>
          <label htmlFor="skc-text" className="label mb-1.5 block text-chalk">
            {mode === "mot" ? "Ton mot" : "Texte sur l'image (facultatif)"}
          </label>
          <input
            id="skc-text"
            className="skc-field"
            value={text}
            maxLength={36}
            onChange={(e) => setTextValue(e.target.value)}
            placeholder={mode === "mot" ? "Ça compile" : ""}
          />
        </div>
        <div className="skc-tones" role="group" aria-label="Couleur">
          {TONES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-pressed={tone.id === item.id}
              style={{ background: item.bg }}
              onClick={() => setTone(item)}
            />
          ))}
        </div>
        <label className="skc-check">
          <input type="checkbox" checked={edge} onChange={(e) => setEdge(e.target.checked)} />
          Contour blanc
        </label>
        <div>
          <label htmlFor="skc-name" className="label mb-1.5 block text-chalk">Nom</label>
          <input
            id="skc-name"
            className="skc-field"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            placeholder={words || "Pour le retrouver"}
          />
        </div>
        <div className="skc-row" role="group" aria-label="Qui peut l'utiliser">
          <button type="button" aria-pressed={visibility === "prive"} onClick={() => setVisibility("prive")}>
            <FxIcon name="lock" size={16} /> Pour moi
          </button>
          <button type="button" aria-pressed={visibility === "public"} onClick={() => setVisibility("public")}>
            <FxIcon name="users" size={16} /> Pour tout le réseau
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function readAsDataUrl(url: string): Promise<string | null> {
  return fetch(url)
    .then((response) => response.blob())
    .then(
      (blob) =>
        new Promise<string | null>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        }),
    )
    .catch(() => null);
}
