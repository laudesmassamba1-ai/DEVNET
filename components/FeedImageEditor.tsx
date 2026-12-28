"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";

/**
 * Retouche d'une photo du fil, avant l'envoi.
 *
 * Pourquoi ici et pas dans un éditeur plein écran : une photo de fil se
 * publie en quelques secondes. Deux décisions suffisent — un cadrage et une
 * ambiance — et elles s'appliquent au fichier envoyé, pas à l'affichage :
 * ce que la personne voit est ce que les autres recevront.
 *
 * Ce que l'éditeur **ne fait pas** : redimensionner pour le plaisir,
 * appliquer des dizaines de réglages, ou garder l'original. La sortie est
 * un JPEG de 1 600 px de large au plus, ce qui tient dans la limite
 * d'envoi de la plateforme. Un GIF animé ne passe jamais par le canevas
 * (il perdrait son animation) : le fil le joint directement.
 */

const FILTERS = [
  { id: "none", label: "Original", css: "none" },
  { id: "warm", label: "Chaud", css: "sepia(0.22) saturate(1.3) contrast(1.04)" },
  { id: "mono", label: "Mono", css: "grayscale(1) contrast(1.08)" },
  { id: "contrast", label: "Contraste", css: "contrast(1.3) saturate(1.1)" },
  { id: "cool", label: "Froid", css: "hue-rotate(-8deg) saturate(0.9) brightness(1.03)" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

const ASPECTS = [
  { id: "original", label: "Original" },
  { id: "square", label: "Carré" },
  { id: "wide", label: "Paysage 4:3" },
] as const;

type AspectId = (typeof ASPECTS)[number]["id"];

const MAX_WIDTH = 1600;

export function FeedImageEditor({
  file,
  busy,
  onCancel,
  onConfirm,
}: {
  file: File;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (edited: File) => void;
}) {
  const [aspect, setAspect] = useState<AspectId>("original");
  const [filter, setFilter] = useState<FilterId>("none");
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [previewUrl] = useState(() => URL.createObjectURL(file));
  /** Le portail ne peut être posé qu'après le montage côté client. */
  const [monte, setMonte] = useState(false);

  useEffect(() => {
    setMonte(true);
  }, []);

  useEffect(() => {
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const activeFilter = FILTERS.find((item) => item.id === filter) ?? FILTERS[0];
  const ratio =
    aspect === "square"
      ? "1 / 1"
      : aspect === "wide"
        ? "4 / 3"
        : natural
          ? `${natural.width} / ${natural.height}`
          : "4 / 3";

  async function apply() {
    setWorking(true);
    setError("");
    let closeSource = () => {};
    try {
      let source: CanvasImageSource;
      let width: number;
      let height: number;

      if (typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(file);
        source = bitmap;
        width = bitmap.width;
        height = bitmap.height;
        closeSource = () => bitmap.close();
      } else {
        const url = URL.createObjectURL(file);
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
          const element = new window.Image();
          element.onload = () => resolve(element);
          element.onerror = () => reject(new Error("Image illisible."));
          element.src = url;
        });
        source = image;
        width = image.naturalWidth;
        height = image.naturalHeight;
        closeSource = () => URL.revokeObjectURL(url);
      }

      if (width < 1 || height < 1) throw new Error("Image illisible.");

      const target = aspect === "square" ? 1 : aspect === "wide" ? 4 / 3 : width / height;
      let cropWidth = width;
      let cropHeight = Math.round(width / target);
      if (cropHeight > height) {
        cropHeight = height;
        cropWidth = Math.round(height * target);
      }

      const outWidth = Math.min(cropWidth, MAX_WIDTH);
      const outHeight = Math.max(1, Math.round(outWidth / target));
      const canvas = document.createElement("canvas");
      canvas.width = outWidth;
      canvas.height = outHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Retouche indisponible sur cet appareil.");

      // Le JPEG n'a pas d'alpha : un fond blanc évite les zones noires
      // quand la source est un PNG transparent.
      context.fillStyle = "white";
      context.fillRect(0, 0, outWidth, outHeight);
      context.filter = activeFilter.css;
      context.drawImage(
        source,
        (width - cropWidth) / 2,
        (height - cropHeight) / 2,
        cropWidth,
        cropHeight,
        0,
        0,
        outWidth,
        outHeight,
      );
      context.filter = "none";
      closeSource();

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", 0.9);
      });
      if (!blob) throw new Error("Conversion de l'image impossible.");

      const base = file.name.replace(/\.[^.]+$/, "") || "photo";
      onConfirm(new File([blob], `${base}.jpg`, { type: "image/jpeg" }));
    } catch (reason) {
      closeSource();
      // Le navigateur parle anglais quand il n'arrive pas à décoder un
      // fichier (HEIC, image tronquée) : on ne recopie pas son message.
      setError(
        reason instanceof Error && reason.name === "NotSupportedError"
          ? "Ce format n'est pas pris en charge. Essaie un JPEG, un PNG ou un WebP."
          : "Cette photo n'a pas pu être lue. Essaie un autre fichier (JPEG, PNG ou WebP).",
      );
    } finally {
      setWorking(false);
    }
  }

  const disabled = working || busy;

  if (!monte) return null;

  /* Rendu dans `document.body`, comme les autres panneaux superposés :
     le composeur est une feuille déjà portée dans le corps de la page,
     et un dialogue laissé à l'intérieur de la coque reste piégé sous le
     voile de cette feuille — « Utiliser cette photo » tombait alors sur
     le bouton « Publier » du composeur, et la photo ne partait jamais. */
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feed-image-title"
      className="fixed inset-0 z-(--z-modal) flex items-end justify-center bg-void/70 p-3 sm:items-center"
    >
      <div className="max-h-screen w-full max-w-2xl overflow-y-auto rounded-(--radius-card) bg-surface p-4 shadow-sh-2 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="feed-image-title" className="font-display text-lg font-bold text-chalk">
              Retoucher la photo
            </h2>
            <p className="mt-1 text-12 leading-relaxed text-chalk-4">
              Ta photo d&apos;origine n&apos;est pas modifiée.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-(--h-tap) min-w-(--h-tap) items-center justify-center rounded-(--radius-input) border border-line-2 text-chalk-2 hover:border-signal"
            aria-label="Fermer la retouche"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <div
          className="relative mt-4 w-full overflow-hidden rounded-(--radius-input) bg-surface-2"
          style={{ aspectRatio: ratio }}
        >
          <Image
            src={previewUrl}
            alt="Aperçu de la photo à publier"
            fill
            unoptimized
            sizes="(max-width: 640px) 100vw, 640px"
            className="object-cover"
            style={{ filter: activeFilter.css }}
            onLoad={(event) =>
              setNatural({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
          />
        </div>

        <fieldset className="mt-4">
          <legend className="text-12 text-chalk-4">
            Cadrage
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {ASPECTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAspect(item.id)}
                aria-pressed={aspect === item.id}
                className={`min-h-(--h-tap) rounded-(--radius-input) border px-3 text-13 font-semibold ${
                  aspect === item.id
                    ? "border-signal bg-signal text-void"
                    : "border-line-3 bg-surface text-chalk hover:border-signal"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="text-12 text-chalk-4">
            Ambiance
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                aria-pressed={filter === item.id}
                className={`min-h-(--h-tap) rounded-(--radius-input) border px-3 text-13 font-semibold ${
                  filter === item.id
                    ? "border-signal bg-signal text-void"
                    : "border-line-3 bg-surface text-chalk hover:border-signal"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </fieldset>

        {error ? (
          <p role="alert" className="mt-3 text-13 text-warn">
            {error}
          </p>
        ) : null}
        {busy ? (
          <p role="status" className="mt-3 text-13 text-chalk-3">
            Envoi de la photo en cours…
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-(--h-tap) items-center rounded-(--radius-input) border border-line-3 px-4 text-13 font-semibold text-chalk-2 hover:border-signal"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => void apply()}
            disabled={disabled}
            className="lift-press inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input) border border-signal bg-signal px-5 text-13 font-bold text-void shadow-sh-2 disabled:opacity-60"
          >
            <Icon name="image" size={15} />
            {working ? "Retouche…" : "Utiliser cette photo"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
