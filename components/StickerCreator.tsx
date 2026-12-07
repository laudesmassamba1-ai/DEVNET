"use client";

/**
 * Créateur de sticker, utilisable là où on en envoie.
 *
 * Un sticker est un **média**, jamais un caractère : on importe une image
 * (PNG, WebP, JPEG, GIF) ou une courte vidéo, on la recadre en carré, on la
 * tourne, on la retourne, on zoome, et le serveur la re-encode en WebP borné
 * avant de la ranger.
 *
 * Une vidéo de 5 s maximum donne une **image fixe** : le serveur de stickers
 * n'anime que les GIF. Le curseur de temps choisit la frame ; l'interface le
 * dit, plutôt que de laisser croire à une animation.
 *
 * Privé par défaut : un sticker personnel n'a pas à apparaître dans le
 * catalogue du réseau. Le passage en public reste un choix explicite.
 */
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { createImageSticker, type StickerRowView } from "@/lib/stickers";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 16 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 5;
const OUTPUT_PX = 512;

type Media =
  | { kind: "image"; url: string; width: number; height: number; gif: boolean }
  | { kind: "video"; url: string; width: number; height: number; duration: number };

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
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState<"prive" | "public">("prive");
  const [media, setMedia] = useState<Media | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  function reset() {
    setName("");
    setVisibility("prive");
    if (media) URL.revokeObjectURL(media.url);
    setMedia(null);
    setZoom(1);
    setRotation(0);
    setFlipH(false);
    setVideoTime(0);
    setBusy(false);
    setError("");
  }

  function close() {
    reset();
    onClose();
  }

  // Une URL d'objet vit jusqu'au remplacement du média ou à la fermeture.
  useEffect(() => {
    const current = media;
    return () => {
      if (current) URL.revokeObjectURL(current.url);
    };
  }, [media]);

  function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    const image = file.type.startsWith("image/");
    const video = file.type.startsWith("video/");
    if (!image && !video) {
      setError("Choisis une image (PNG, WebP, JPEG, GIF) ou une vidéo.");
      return;
    }
    if (image && file.size > MAX_IMAGE_BYTES) {
      setError("Image trop lourde (8 Mo maximum).");
      return;
    }
    if (video && file.size > MAX_VIDEO_BYTES) {
      setError("Vidéo trop lourde (16 Mo maximum).");
      return;
    }
    if (media) URL.revokeObjectURL(media.url);
    const url = URL.createObjectURL(file);

    if (image) {
      const probe = new Image();
      probe.onload = () => {
        setMedia({
          kind: "image",
          url,
          width: probe.naturalWidth,
          height: probe.naturalHeight,
          gif: file.type === "image/gif",
        });
        setZoom(1);
        setRotation(0);
        setFlipH(false);
      };
      probe.onerror = () => {
        URL.revokeObjectURL(url);
        setError("Image illisible.");
      };
      probe.src = url;
      return;
    }

    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.muted = true;
    probe.onloadedmetadata = () => {
      if (!Number.isFinite(probe.duration) || probe.duration > MAX_VIDEO_SECONDS + 0.2) {
        URL.revokeObjectURL(url);
        setError(`Vidéo trop longue : ${MAX_VIDEO_SECONDS} secondes maximum.`);
        return;
      }
      setMedia({
        kind: "video",
        url,
        width: probe.videoWidth,
        height: probe.videoHeight,
        duration: probe.duration,
      });
      setZoom(1);
      setRotation(0);
      setFlipH(false);
      setVideoTime(Math.min(0.1, probe.duration / 2));
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setError("Vidéo illisible.");
    };
    probe.src = url;
  }

  // Le curseur de temps déplace la frame affichée dans l'aperçu.
  useEffect(() => {
    if (media?.kind !== "video") return;
    const element = videoRef.current;
    if (!element) return;
    if (Math.abs(element.currentTime - videoTime) < 0.02) return;
    element.currentTime = Math.min(videoTime, Math.max(0, media.duration - 0.05));
  }, [media, videoTime]);

  async function buildDataUrl(): Promise<string | null> {
    if (!media) return null;
    // Un GIF animé n'est pas aplati : sans transformation, on l'envoie tel
    // quel et le serveur conserve l'animation.
    const untouched = zoom === 1 && rotation === 0 && !flipH;
    if (media.kind === "image" && media.gif && untouched) {
      return readAsDataUrl(media.url);
    }

    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_PX;
    canvas.height = OUTPUT_PX;
    const context = canvas.getContext("2d");
    if (!context) return null;

    let source: HTMLImageElement | HTMLVideoElement;
    if (media.kind === "image") {
      const image = new Image();
      image.src = media.url;
      await image.decode();
      source = image;
    } else {
      const video = videoRef.current;
      if (!video) return null;
      if (Math.abs(video.currentTime - videoTime) > 0.02) {
        video.currentTime = Math.min(videoTime, Math.max(0, media.duration - 0.05));
        await new Promise<void>((resolve) => {
          const done = () => {
            video.removeEventListener("seeked", done);
            resolve();
          };
          video.addEventListener("seeked", done, { once: true });
        });
      }
      source = video;
    }

    const width = media.width || OUTPUT_PX;
    const height = media.height || OUTPUT_PX;
    context.save();
    context.translate(OUTPUT_PX / 2, OUTPUT_PX / 2);
    context.rotate((rotation * Math.PI) / 180);
    context.scale(flipH ? -1 : 1, 1);
    // Couverture : le carré est rempli, le zoom laisse choisir la portion.
    const scale = Math.max(OUTPUT_PX / width, OUTPUT_PX / height) * zoom;
    context.drawImage(source, (-width * scale) / 2, (-height * scale) / 2, width * scale, height * scale);
    context.restore();
    return canvas.toDataURL("image/webp", 0.9);
  }

  async function create() {
    const clean = name.trim();
    if (!clean) return setError("Donne un nom à ton sticker.");
    if (!media) return setError("Choisis une image ou une vidéo.");
    if (busy) return;

    setBusy(true);
    setError("");
    const dataUrl = await buildDataUrl();
    if (!dataUrl) {
      setBusy(false);
      setError("Impossible de préparer l'image.");
      return;
    }
    const result = await createImageSticker({ name: clean, dataUrl, visibility });
    setBusy(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    onCreated(result.value.sticker);
    toast(`Sticker « ${clean} » créé`);
    close();
  }

  const transform = `rotate(${rotation}deg) scale(${zoom}) scaleX(${flipH ? -1 : 1})`;

  return (
    <Sheet open={open} onClose={close} title="Créer un sticker" stacked={stacked}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="relative flex size-28 shrink-0 items-center justify-center overflow-hidden
            rounded-card border border-line-3 bg-surface-2
            transition-colors hover:border-signal"
          aria-label="Choisir l'image ou la vidéo du sticker"
        >
          {media ? (
            media.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={media.url}
                alt="Aperçu du sticker"
                className="size-full object-cover"
                style={{ transform }}
              />
            ) : (
              <video
                ref={videoRef}
                src={media.url}
                muted
                playsInline
                preload="metadata"
                onLoadedMetadata={(event) => {
                  event.currentTarget.currentTime = Math.min(0.1, media.duration / 2);
                }}
                className="size-full object-cover"
                style={{ transform }}
              />
            )
          ) : (
            <Icon name="image" size={22} className="text-chalk-4" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <label htmlFor="sticker-creator-name" className="label-micro mb-1.5 block text-chalk-3">
            Nom
          </label>
          <input
            id="sticker-creator-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            placeholder="Ex. : dauphin laser"
            className="h-11 w-full rounded-input border border-line-3 bg-surface px-3
              text-sm text-chalk placeholder:text-chalk-4 focus:border-signal"
          />
          <p className="mt-1.5 text-xs leading-relaxed text-chalk-4">
            PNG, WebP, JPEG, GIF ou vidéo de 5 s maximum. Le serveur re-encode
            l&apos;image.
          </p>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/webp,image/jpeg,image/gif,video/mp4,video/webm,video/quicktime"
        className="sr-only"
        aria-label="Fichier image ou vidéo du sticker"
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {media ? (
        <div className="mt-3 rounded-input border border-line-2 bg-surface-2/60 p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRotation((value) => (value + 90) % 360)}
              className="flex min-h-9 items-center gap-1.5 rounded-(--radius-chip) border border-line-2 px-2.5 text-11 font-semibold text-chalk-2"
            >
              <Icon name="refresh" size={13} /> Pivoter
            </button>
            <button
              type="button"
              aria-pressed={flipH}
              onClick={() => setFlipH((value) => !value)}
              className={`flex min-h-9 items-center gap-1.5 rounded-(--radius-chip) border px-2.5 text-11 font-semibold ${
                flipH ? "border-signal text-signal" : "border-line-2 text-chalk-2"
              }`}
            >
              <Icon name="align" size={13} /> Miroir
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setRotation(0);
                setFlipH(false);
              }}
              className="flex min-h-9 items-center gap-1.5 rounded-(--radius-chip) border border-line-2 px-2.5 text-11 font-semibold text-chalk-3"
            >
              Réinitialiser
            </button>
          </div>

          <label className="mt-2 flex items-center gap-2 text-11 text-chalk-3">
            <span className="w-10 shrink-0">Zoom</span>
            <input
              type="range"
              min={1}
              max={2.5}
              step={0.05}
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
              className="min-w-0 flex-1 accent-signal"
              aria-label="Zoom du sticker"
            />
            <span className="w-9 shrink-0 text-right font-mono text-11">
              {zoom.toFixed(1)}×
            </span>
          </label>

          {media.kind === "video" ? (
            <label className="mt-1 flex items-center gap-2 text-11 text-chalk-3">
              <span className="w-10 shrink-0">Image</span>
              <input
                type="range"
                min={0}
                max={Math.max(0.05, media.duration - 0.05)}
                step={0.05}
                value={videoTime}
                onChange={(event) => setVideoTime(Number(event.target.value))}
                className="min-w-0 flex-1 accent-signal"
                aria-label="Moment de la vidéo"
              />
              <span className="w-9 shrink-0 text-right font-mono text-11">
                {videoTime.toFixed(1)}s
              </span>
            </label>
          ) : null}
          {media.kind === "video" ? (
            <p className="mt-1 text-11 leading-relaxed text-chalk-4">
              Une vidéo donne une image fixe : le studio n&apos;anime que les GIF.
            </p>
          ) : null}
        </div>
      ) : null}

      <fieldset className="mt-3">
        <legend className="label-micro mb-1.5 text-chalk-3">Visibilité</legend>
        <div className="flex gap-2">
          {(
            [
              { value: "prive", label: "Privé", hint: "Visible par toi seul" },
              { value: "public", label: "Public", hint: "Visible par le réseau" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={visibility === option.value}
              onClick={() => setVisibility(option.value)}
              className={`min-h-11 flex-1 rounded-input border px-3 py-1.5 text-left
                transition-colors ${
                  visibility === option.value
                    ? "border-signal bg-surface-2 text-chalk"
                    : "border-line-2 bg-surface text-chalk-3 hover:border-line-3"
                }`}
            >
              <span className="block text-xs font-bold">{option.label}</span>
              <span className="block text-xs text-chalk-4">{option.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="mt-2.5 text-xs leading-relaxed text-danger">
          {error}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={close}
          className="mo-press flex h-11 flex-1 items-center justify-center rounded-input
            border border-line-3 bg-surface text-sm font-medium text-chalk-2"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={() => void create()}
          disabled={busy || !name.trim() || !media}
          className="mo-press flex h-11 flex-1 items-center justify-center gap-2
            rounded-input border border-line-3 bg-signal text-sm font-bold text-void
            shadow-sh-2 disabled:opacity-40"
        >
          {busy ? "Création…" : "Créer le sticker"}
        </button>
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
          reader.onload = () =>
            resolve(typeof reader.result === "string" ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        }),
    )
    .catch(() => null);
}
