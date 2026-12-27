"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/Icon";

/**
 * La visionneuse de médias — une image prise dans le fil s’ouvre en
 * grand, sans quitter la page ni perdre sa position de lecture.
 *
 * Trois gestes, et rien de plus : cliquer l’image pour zoomer, Échap
 * pour fermer, les flèches du clavier pour se déplacer dans les
 * boutons. Pas de carrousel inventé quand la publication ne porte
 * qu’une image ; le zoom suffit à lire un détail.
 */

export type LightboxImage = {
  src: string;
  alt: string;
  caption?: string;
};

export function MediaLightbox({
  image,
  onClose,
}: {
  image: LightboxImage | null;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Le parent peut recréer sa fonction à chaque rendu : on lit sa
  // dernière valeur sans rejouer l'effet, sinon le zoom repart de zéro.
  const closeRefCallback = useRef(onClose);

  useEffect(() => {
    closeRefCallback.current = onClose;
  }, [onClose]);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!image) return;
    setZoomed(false);
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRefCallback.current();
      }
      if (event.key === "Tab") {
        const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
          "button:not([disabled]), a[href]",
        );
        if (!focusables || focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [image]);

  if (!mounted || !image) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-(--z-modal) flex flex-col bg-void/95 text-chalk"
      role="dialog"
      aria-modal="true"
      aria-label="Image agrandie"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="mx-auto flex h-full w-full max-w-[1180px] flex-col px-3 pb-[calc(0.75rem+var(--sa-b))] pt-[calc(0.5rem+var(--sa-t))] sm:px-6"
      >
        <header className="flex shrink-0 items-center gap-2 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-13 font-semibold text-chalk">
              {image.caption || "Média de la publication"}
            </p>
            <p className="mt-0.5 text-11 text-chalk-4">
              Clique sur l’image pour zoomer
            </p>
          </div>
          <button
            type="button"
            onClick={() => setZoomed((value) => !value)}
            aria-pressed={zoomed}
            aria-label={zoomed ? "Réduire l’image" : "Agrandir l’image"}
            title={zoomed ? "Réduire" : "Agrandir"}
            className="flex size-10 shrink-0 items-center justify-center rounded-full
              border border-line-3 bg-surface/10 text-chalk-2 transition-colors
              hover:bg-surface/25 hover:text-chalk"
          >
            <Icon name={zoomed ? "eye-off" : "search"} size={17} />
          </button>
          <a
            href={image.src}
            target="_blank"
            rel="noreferrer"
            aria-label="Ouvrir l’image dans un nouvel onglet"
            title="Ouvrir l’original"
            className="flex size-10 shrink-0 items-center justify-center rounded-full
              border border-line-3 bg-surface/10 text-chalk-2 transition-colors
              hover:bg-surface/25 hover:text-chalk"
          >
            <Icon name="download" size={17} />
          </a>
          <button
            ref={closeRef}
            type="button"
            onClick={() => onClose()}
            aria-label="Fermer l’image"
            title="Fermer"
            className="flex size-10 shrink-0 items-center justify-center rounded-full
              border border-line-3 bg-surface/10 text-chalk-2 transition-colors
              hover:bg-surface/25 hover:text-chalk"
          >
            <Icon name="close" size={16} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
          <div className="flex min-h-full items-center justify-center py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image.src}
              alt={image.alt}
              onClick={() => setZoomed((value) => !value)}
              className={`rounded-(--radius-card) object-contain transition-[max-width] duration-(--d-fast) ${
                zoomed
                  ? "max-h-none max-w-none cursor-zoom-out"
                  : "max-h-[calc(100dvh-9rem)] max-w-full cursor-zoom-in"
              }`}
            />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
