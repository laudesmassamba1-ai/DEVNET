"use client";

import { useEffect, useState } from "react";
import { domainOf } from "@/lib/link-preview";
import { Icon } from "./Icon";

/**
 * Lien partagé — une fiche d'article, pas une ligne de métadonnées.
 *
 * Quand l'image existe, elle prend la largeur : c'est elle qui dit de quoi
 * on parle avant même la lecture du titre. Les données viennent de
 * l'Open Graph du site distant (`/api/link-preview`), rien n'est inventé :
 * sans image, la fiche reprend une version compacte, sans cadre vide.
 *
 * Toute la fiche est le lien. Un lien collé dans le texte ne passe jamais
 * par ici : il reste un lien inline.
 */
export function LinkPreviewCard({
  url,
  title,
  description,
  image,
  site,
}: {
  url: string;
  title?: string;
  description?: string;
  image?: string;
  site?: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const label = title?.trim() || site || url;
  const showImage = Boolean(image) && !imageFailed;

  const declaredSite = site?.trim() || domainOf(url);
  const siteLabel =
    declaredSite.toLowerCase() === label.trim().toLowerCase()
      ? domainOf(url)
      : declaredSite;

  useEffect(() => {
    if (!image) return;
    let alive = true;
    const probe = new Image();
    probe.onerror = () => {
      if (alive) setImageFailed(true);
    };
    probe.src = image;
    return () => {
      alive = false;
      probe.onerror = null;
    };
  }, [image]);

  /* ── Version compacte : pas d'image, ou image cassée ──
     Une vignette vide serait un cadre de plus sans information. */
  if (!showImage) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        data-inline-link
        aria-label={`Ouvrir ${label}`}
        className="group/link mb-3 flex items-stretch gap-3 overflow-hidden
          rounded-(--radius-input) border border-line bg-surface-2/70
          transition-colors duration-(--d-fast)
          hover:border-line-3 hover:bg-surface-2"
      >
        <span className="flex w-11 shrink-0 items-center justify-center border-r border-line bg-surface">
          <Icon name="link" size={16} strokeWidth={1.8} className="text-chalk-3" />
        </span>
        <span className="min-w-0 flex-1 px-3 py-2.5">
          <span className="block truncate font-mono text-12 text-chalk-4">
            {siteLabel || "Lien partagé"}
          </span>
          <span className="mt-0.5 line-clamp-2 block text-14 font-medium leading-snug text-chalk">
            {label}
          </span>
          {description ? (
            <span className="mt-0.5 line-clamp-1 block text-12 text-chalk-3">
              {description}
            </span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center pr-3 text-chalk-4 transition-colors group-hover/link:text-signal">
          <Icon name="chevron-right" size={16} strokeWidth={2} />
        </span>
      </a>
    );
  }

  /* ── Fiche article : image en tête, données dessous ── */
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow ugc"
      data-inline-link
      aria-label={`Ouvrir l'article : ${label}`}
      className="group/link mb-3 block overflow-hidden rounded-(--radius-card)
        border border-line bg-surface-2/60
        transition duration-(--d-fast)
        hover:border-line-3 active:translate-y-px"
    >
      <span className="relative block aspect-video w-full overflow-hidden bg-void">
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center transition-transform
            duration-(--d-slow) group-hover/link:scale-105"
          style={{ backgroundImage: `url("${image}")` }}
        />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5
          rounded-(--radius-pill) border border-line bg-void/80 px-2.5 py-1
          font-mono text-12 text-chalk-2"
        >
          <Icon name="link" size={11} strokeWidth={2} />
          {siteLabel || domainOf(url)}
        </span>
      </span>

      <span className="block px-4 py-3.5">
        <span className="line-clamp-2 block text-17 font-semibold leading-snug text-chalk">
          {label}
        </span>
        {description ? (
          <span className="mt-1.5 line-clamp-2 block text-14 leading-relaxed text-chalk-3">
            {description}
          </span>
        ) : null}
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-(--radius-pill)
          border border-line-3 px-3 py-1.5 font-mono text-12 font-bold text-chalk
          transition-colors group-hover/link:border-signal group-hover/link:text-signal"
        >
          Lire l’article
          <Icon name="arrow-left" size={12} strokeWidth={2.2} className="-rotate-45 -scale-x-100" />
        </span>
      </span>
    </a>
  );
}
