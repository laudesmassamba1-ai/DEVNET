"use client";

/**
 * Une vidéo partagée dans le fil — la carte, puis le lecteur.
 *
 * Une plateforme (YouTube, Vimeo, Dailymotion) ne se lit pas comme un
 * fichier : son lecteur vient avec ses traqueurs et ses requêtes. La carte
 * commence donc en **façade** — la miniature, un bouton, rien d'autre —
 * et ne pose le lecteur de la plateforme qu'au clic. Tant qu'on n'a pas
 * demandé à voir la vidéo, aucun tiers n'est contacté.
 *
 * Les fichiers vidéo (`.mp4`…) n'ont pas cette réserve : ils se lisent
 * dans notre lecteur (`components/VideoPlayer.tsx`), avec ses gestes.
 * C'est `components/PostCard.tsx` qui choisit la carte selon l'adresse.
 */

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { VideoPlayer } from "@/components/VideoPlayer";
import { providerLabel, type VideoEmbed } from "@/lib/video-embed";

const PROVIDER_ICONS = {
  youtube: "video",
  vimeo: "video",
  dailymotion: "video",
} as const;

/** Un fichier vidéo : notre lecteur, ses gestes. */
export function VideoFileCard({ src, label }: { src: string; label?: string }) {
  return <VideoPlayer src={src} label={label ?? "Vidéo partagée"} />;
}

/**
 * Une plateforme : la façade, puis son lecteur au clic.
 *
 * Sans miniature (Vimeo ne la fournit pas à adresse fixe), la carte se
 * tient sur le titre et la plateforme : un cadre vide mentirait sur ce
 * qu'il y a à voir.
 */
export function VideoEmbedCard({
  embed,
  title,
  site,
}: {
  embed: Extract<VideoEmbed, { kind: "plateforme" }>;
  title?: string;
  site?: string;
}) {
  const [playing, setPlaying] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const provider = providerLabel(embed);
  const label = title?.trim() || site?.trim() || provider;

  if (playing) {
    return (
      <div className="relative z-1 mb-3 overflow-hidden rounded-(--radius-input) border border-line-2 bg-void">
        <iframe
          src={`${embed.embedUrl}${embed.embedUrl.includes("?") ? "&" : "?"}autoplay=1`}
          title={`Lire la vidéo — ${label}`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          // Anciens Safari : ils ignorent `allow` et ne lisent que ceci.
          {...{ webkitallowfullscreen: "" }}
          className="aspect-video w-full"
        />
      </div>
    );
  }

  return (
    <div className="relative z-1 mb-3 overflow-hidden rounded-(--radius-input) border border-line-2 bg-surface-2">
      <button
        type="button"
        onClick={() => setPlaying(true)}
        aria-label={`Lire la vidéo — ${label}`}
        className="group/vid relative block w-full cursor-pointer text-left"
      >
        {embed.thumbnail && !thumbFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={embed.thumbnail}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setThumbFailed(true)}
            className="aspect-video w-full object-cover"
          />
        ) : (
          <span
            className="flex aspect-video w-full items-center justify-center bg-surface-2
              text-chalk-3"
          >
            <Icon name={PROVIDER_ICONS[embed.provider]} size={34} strokeWidth={1.4} />
          </span>
        )}

        {/* Le voile et le bouton : la miniature reste lisible dessous. */}
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-void/25 transition-colors duration-(--d-fast)
            group-hover/vid:bg-void/40"
        />
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2
            items-center justify-center rounded-full border border-line-3 bg-void/85 text-chalk
            shadow-sh-3 transition-colors duration-(--d-fast)
            group-hover/vid:border-signal group-hover/vid:text-signal"
        >
          <Icon name="play" size={26} strokeWidth={1.6} fill="currentColor" />
        </span>
        <span
          aria-hidden="true"
          className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5
            rounded-(--radius-chip) border border-line-3 bg-void/85 px-2 py-1
            font-mono text-11 text-chalk-2"
        >
          <Icon name="video" size={12} strokeWidth={1.8} />
          {provider}
        </span>
      </button>

      {/* La carte reste un lien sortant : la vidéo se lit ici, l'original
          est à portée pour qui veut la plateforme. */}
      <a
        href={embed.watchUrl}
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        className="flex items-center gap-2 border-t border-line-2 px-3 py-2 text-13
          text-chalk-2 transition-colors duration-(--d-fast) hover:text-signal"
      >
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <Icon name="link" size={12} strokeWidth={1.8} className="shrink-0 text-chalk-4" />
      </a>
    </div>
  );
}
