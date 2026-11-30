"use client";

import { useEffect, useState } from "react";
import { domainOf } from "@/lib/link-preview";
import { Icon } from "./Icon";

/**
 * Lien partagé — une pièce jointe discrète, pas un article.
 *
 * Le texte de la publication reste le contenu principal ; ce bloc ne fait
 * que rendre l'adresse lisible et cliquable. Il n'occupe donc qu'une ligne
 * de lecture : un domaine, un titre, une vignette facultative. Un lien
 * collé dans le texte ne passe jamais par ici : il reste un lien inline.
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
  const showSite = Boolean(siteLabel) &&
    siteLabel.toLowerCase() !== label.trim().toLowerCase();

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

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow ugc"
      data-inline-link
      className="group/link mb-3 flex items-stretch gap-3 overflow-hidden
        rounded-(--radius-input) border border-line-2 bg-surface-2/70
        transition-colors duration-(--d-fast)
        hover:border-line-3 hover:bg-surface-2"
    >
      {showImage ? (
        <div
          aria-hidden="true"
          className="hidden w-24 shrink-0 bg-void bg-cover bg-center sm:block"
          style={{ backgroundImage: `url("${image}")` }}
        />
      ) : null}

      <div className="min-w-0 flex-1 px-3 py-2.5">
        <div className="flex items-center gap-1.5 text-12 text-chalk-4">
          <Icon name="link" size={11} strokeWidth={2} />
          <span className="truncate">{showSite ? siteLabel : "Lien partagé"}</span>
        </div>

        <p className="mt-0.5 line-clamp-2 text-14 font-medium leading-snug text-chalk">
          {label}
        </p>

        {description ? (
          <p className="mt-0.5 line-clamp-1 text-12 text-chalk-3">
            {description}
          </p>
        ) : null}
      </div>

      <span className="flex shrink-0 items-center pr-3 text-chalk-4
        transition-colors group-hover/link:text-signal">
        <Icon name="chevron-right" size={14} strokeWidth={2} />
      </span>
    </a>
  );
}
