"use client";

/**
 * La visionneuse vidéo — un lien vidéo se lit dans l'app, pas dans le
 * navigateur.
 *
 * Le point de départ vient de la coquille de bureau : sa politique de
 * navigation confie tout lien externe au navigateur du système, et un
 * lien vidéo est externe par son adresse. Cliquer pour voir une vidéo
 * quittait donc l'application. Désormais, un clic sur une adresse vidéo
 * — dans un texte, une carte, un commentaire, un message — est
 * intercepté et la vidéo s'ouvre par-dessus la page : même position de
 * lecture, aucun déplacement, sur le web comme au bureau.
 *
 * Deux sorties restent volontaires et ne sont jamais interceptées : les
 * liens marqués `data-open-external` (la source affichée dans la
 * visionneuse), et les clics enrichis — Ctrl, Maj, clic du milieu — qui
 * demandent explicitement un autre onglet.
 */

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/Icon";
import { VideoPlayer } from "@/components/VideoPlayer";
import { parseVideoUrl, providerLabel, type VideoEmbed } from "@/lib/video-embed";

/** Événement d'ouverture, pour les gestes qui ne sont pas des liens. */
const OPEN_EVENT = "devnet:video-lightbox";

/** Ouvre la visionneuse sur une adresse vidéo — sans quitter la page. */
export function openVideoLightbox(url: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: url }));
}

export function VideoLightboxHost() {
  const [current, setCurrent] = useState<{ embed: VideoEmbed; url: string } | null>(null);
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setMounted(true), []);

  /* L'interception : toute adresse vidéo devient une lecture dans l'app.
     Elle écoute au niveau document, après les gestionnaires de la page —
     si quelqu'un a déjà décidé du geste (`defaultPrevented`), on ne le
     contredit pas. */
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement | null)?.closest?.("a[href]");
      if (!anchor || anchor.hasAttribute("data-open-external")) return;
      const href = anchor.getAttribute("href") ?? "";
      const embed = parseVideoUrl(href);
      if (!embed) return;
      event.preventDefault();
      setCurrent({ embed, url: href });
    };
    const onOpen = (event: Event) => {
      const url = (event as CustomEvent<string>).detail;
      const embed = parseVideoUrl(url);
      if (embed) setCurrent({ embed, url });
    };
    document.addEventListener("click", onClick);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  /* Ouverte, la visionneuse tient la page : le fond ne défile pas
     derrière elle, et Échap referme. La mécanique est celle de la
     visionneuse d'images — deux visionneuses, deux gestes à apprendre,
     c'est déjà un de trop. */
  useEffect(() => {
    if (!current) return;
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setCurrent(null);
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
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [current]);

  if (!mounted || !current) return null;

  const { embed, url } = current;
  const label =
    embed.kind === "plateforme"
      ? `${providerLabel(embed)} — vidéo de la publication`
      : "Vidéo de la publication";

  return createPortal(
    <div
      className="fixed inset-0 z-(--z-modal) flex flex-col bg-void/95 text-chalk"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setCurrent(null);
      }}
    >
      <div
        ref={panelRef}
        className="mx-auto flex h-full w-full max-w-[1180px] flex-col px-3 pb-[calc(0.75rem+var(--sa-b))] pt-[calc(0.5rem+var(--sa-t))] sm:px-6"
      >
        <header className="flex shrink-0 items-center gap-2 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-13 font-semibold text-chalk">{label}</p>
            <p className="mt-0.5 text-11 text-chalk-4">
              Échap pour fermer
            </p>
          </div>
          {/* La source, elle, est une sortie assumée : ce lien est le seul
              que l'interception ne touche pas. */}
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            data-open-external
            aria-label="Ouvrir la source de la vidéo"
            title="Ouvrir la source"
            className="flex size-10 shrink-0 items-center justify-center rounded-full
              border border-line-3 bg-surface/10 text-chalk-2 transition-colors
              hover:bg-surface/25 hover:text-chalk"
          >
            <Icon name="link" size={17} />
          </a>
          <button
            ref={closeRef}
            type="button"
            onClick={() => setCurrent(null)}
            aria-label="Fermer la vidéo"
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
            {embed.kind === "plateforme" ? (
              <iframe
                src={`${embed.embedUrl}${embed.embedUrl.includes("?") ? "&" : "?"}autoplay=1`}
                title={label}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                // Anciens Safari : ils ignorent `allow` et ne lisent que ceci.
                {...{ webkitallowfullscreen: "" }}
                className="aspect-video w-full max-w-[1000px] rounded-(--radius-card)
                  border border-line-2 bg-void"
              />
            ) : (
              <div className="w-full max-w-[1000px]">
                <VideoPlayer
                  src={embed.src}
                  label={label}
                  autoPause={false}
                  className="shadow-sh-3"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}