"use client";

import { useEffect, useRef, useState } from "react";
import { houseStickerFile, houseStickerLoop, houseStickerUrl } from "@/lib/sticker-catalog";
import { stillness } from "@/lib/ui/motion";

/** Une animation joue quelques tours, puis se pose : au plus ce temps. */
const PLAY_MS = 5000;

type Net = { saveData?: boolean; effectiveType?: string };

/** Économie de données ou réseau très lent : l'image fixe suffit. */
export function frugal(): boolean {
  const net = (navigator as Navigator & { connection?: Net }).connection;
  return Boolean(net?.saveData) || /2g$/.test(net?.effectiveType ?? "");
}

/**
 * Un sticker, quelle que soit sa matière.
 *
 * Les stickers de DevNet montrent d'abord une image fixe. `play` lance
 * l'animation quand le sticker entre à l'écran ; elle se pose après quelques
 * tours et repart au toucher ou au survol, comme dans une messagerie. `none`
 * reste fixe. Hors de l'écran, rien ne joue.
 *
 * L'image n'est jamais recadrée : un sticker est découpé, son contour fait
 * partie du dessin.
 */
export function StickerFace({
  kind,
  glyph,
  fg,
  bg,
  assetId,
  builtin,
  dataUrl,
  size,
  alt = "",
  motion = "none",
}: {
  kind: "texte" | "image" | "animé";
  glyph: string;
  fg: string;
  bg: string;
  assetId: string;
  /** Fichier de DevNet (`public/stickers`). */
  builtin?: string;
  /** Image locale d'un sticker créé en démonstration. */
  dataUrl?: string;
  size: number;
  alt?: string;
  motion?: "none" | "play";
}) {
  const file = dataUrl ? null : (builtin ?? houseStickerFile(assetId));

  if (file) return <HouseFace key={file} file={file} size={size} alt={alt} plays={motion === "play"} />;
  if (kind === "image" || dataUrl) {
    const src = dataUrl ?? `/api/stickers/${encodeURIComponent(assetId)}/asset`;
    return <Pic src={src} alt={alt} size={size} lazy className="stk-face" />;
  }
  return (
    <span
      aria-hidden={alt ? undefined : true}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      className="inline-flex items-center justify-center rounded-[var(--radius-blob)]"
      style={{
        width: fg && bg ? size : undefined,
        height: fg && bg ? size : undefined,
        backgroundColor: fg && bg ? `var(--color-${bg})` : "transparent",
        color: fg ? `var(--color-${fg})` : "inherit",
        fontSize: size * 0.66,
      }}
    >
      {glyph}
    </span>
  );
}

/** `next/image` figerait l'animation, et ces fichiers sont déjà à leur taille. */
function Pic({
  src,
  alt,
  size,
  lazy = false,
  className,
  onLoad,
}: {
  src: string;
  alt: string;
  size: number;
  lazy?: boolean;
  className?: string;
  onLoad?: () => void;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      loading={lazy ? "lazy" : undefined}
      decoding="async"
      draggable={false}
      className={className}
      onLoad={onLoad}
    />
  );
}

function HouseFace({ file, size, alt, plays }: { file: string; size: number; alt: string; plays: boolean }) {
  const host = useRef<HTMLSpanElement>(null);
  /** L'animation est montée ; elle n'apparaît qu'une fois chargée. */
  const [on, setOn] = useState(false);
  const [ready, setReady] = useState(false);
  const start = useRef<() => void>(() => {});
  /** Le temps de jeu part du chargement : une connexion lente n'en perd rien. */
  const loaded = useRef<() => void>(() => {});

  useEffect(() => {
    const el = host.current;
    if (!el || !plays) return;
    let timer = 0;
    /** Une planche qui défile vite ne lance pas tout ce qu'elle croise. */
    let settle = 0;
    let running = false;
    const lap = houseStickerLoop(file) || 2400;
    const stop = () => {
      running = false;
      window.clearTimeout(settle);
      window.clearTimeout(timer);
      setReady(false);
    };
    const run = () => {
      window.clearTimeout(timer);
      setReady(true);
      timer = window.setTimeout(() => {
        stop();
        timer = window.setTimeout(() => setOn(false), 200);
      }, lap * Math.max(1, Math.floor(PLAY_MS / lap)));
    };
    loaded.current = () => {
      if (running) run();
    };
    start.current = () => {
      if (running || stillness()) return;
      window.clearTimeout(timer);
      running = true;
      setOn(true);
    };
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          stop();
          setOn(false);
        } else if (!frugal()) {
          settle = window.setTimeout(() => start.current(), 160);
        }
      },
      { threshold: 0.5 },
    );
    watch.observe(el);
    return () => {
      watch.disconnect();
      window.clearTimeout(settle);
      window.clearTimeout(timer);
    };
  }, [file, plays]);

  const wake = plays ? () => start.current() : undefined;
  return (
    <span
      ref={host}
      className="stk-face stk-face--duo"
      style={{ width: size, height: size }}
      data-on={ready || undefined}
      onPointerEnter={wake}
      onPointerDown={wake}
    >
      <Pic src={houseStickerUrl(file)} alt={alt} size={size} lazy />
      {on ? <Pic src={houseStickerUrl(file, true)} alt="" size={size} onLoad={() => loaded.current()} /> : null}
    </span>
  );
}
