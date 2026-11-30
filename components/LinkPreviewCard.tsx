"use client";

import { useEffect, useState } from "react";
import { domainOf } from "@/lib/link-preview";
import { Icon } from "./Icon";

/**
 * Carte d'un article partagé.
 *
 * C'est un **lien sortant**, pas un aperçu décoratif : cliquer dessus
 * ouvre le site de l'article. Le clic est donc porté par une ancre
 * externe — et cette ancre est déjà au-dessus du masque de la carte
 * (`.feed-post a:not([href^="/post/"])` dans globals.css), sans quoi le
 * clic ouvrirait la publication DevNet au lieu de l'article.
 *
 * L'image vient du site source. Elle peut disparaître ou refuser de se
 * charger : dans ce cas la carte se replie sur son texte, sans cadre
 * cassé. On ne remplace jamais l'image manquante par un visuel inventé —
 * une vignette générique ferait croire à un contenu qui n'existe pas.
 *
 * Elle est posée en `background-image` plutôt qu'en `<img>` : c'est une
 * illustration décorative (le titre porte l'information), elle n'a pas
 * d'alternative textuelle à annoncer, et le chargement reste paresseux
 * côté navigateur. La sonde `Image()` ne sert qu'à retirer le cadre si
 * l'adresse est morte.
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

  // `og:site_name` vaut souvent le titre (« MDN Web Docs » sur la page
  // d'accueil MDN). Afficher deux fois la même ligne n'apprend rien : on
  // préfère alors le domaine, qui situe le lien. Si même le domaine
  // répète le titre, la ligne disparaît.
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
    // Les rappels sont asynchrones : aucun état posé pendant le rendu.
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
      rel="noopener noreferrer"
      data-inline-link
      className="group/article mb-2.5 block overflow-hidden rounded-(--radius-input)
        border border-line-2 bg-surface-2 transition-colors
        duration-(--d-fast) hover:border-line-3 hover:bg-surface-3"
    >
      {showImage ? (
        <div
          aria-hidden="true"
          className="aspect-video w-full bg-void bg-cover bg-center
            transition-transform duration-(--d-slow) ease-(--ease-spring)
            group-hover/article:scale-105"
          style={{ backgroundImage: `url("${image}")` }}
        />
      ) : null}

      <div className="px-3 py-2.5">
        {showSite ? (
          <span className="label-micro flex items-center gap-1 text-chalk-4">
            <Icon name="link" size={9} strokeWidth={2} />
            <span className="truncate">{siteLabel}</span>
          </span>
        ) : null}

        <p className="mt-1 line-clamp-2 font-display text-14 font-semibold leading-snug text-chalk">
          {label}
        </p>

        {description ? (
          <p className="mt-1 line-clamp-2 text-12 leading-normal text-chalk-3">
            {description}
          </p>
        ) : null}

        <span className="mt-2 inline-flex items-center gap-1 font-mono text-11
          font-bold uppercase tracking-widest text-signal">
          Lire l’article
          <Icon name="chevron-right" size={11} strokeWidth={2.2} />
        </span>
      </div>
    </a>
  );
}
