/**
 * Le bloc « lien partagé » d'une publication.
 *
 * Trois visages, une seule place : une **vidéo plateforme** (YouTube,
 * Vimeo, Dailymotion) se lit dans le fil via sa façade miniature ; un
 * **fichier vidéo** se joue dans notre lecteur ; tout le reste reste une
 * carte d'article sortante. C'est l'adresse qui décide —
 * `lib/video-embed` ne fait que la lire.
 */
import { ObjectCard } from "@/components/ObjectCard";
import { objectOf } from "@/lib/objects";
import { LinkPreviewCard } from "@/components/LinkPreviewCard";
import { VideoEmbedCard, VideoFileCard } from "@/components/VideoEmbedCard";
import { parseVideoUrl } from "@/lib/video-embed";

type LinkFields = {
  link_url?: string | null;
  link_title?: string | null;
  link_description?: string | null;
  link_image?: string | null;
  link_site?: string | null;
};

export function PostLinkBlock({ post }: { post: LinkFields }) {
  const url = post.link_url as string;
  if (!url) return null;

  // Un objet de DevNet se montre tel qu'il est maintenant, pas comme un site.
  const inside = objectOf(url);
  if (inside) return <ObjectCard object={inside} />;

  const video = parseVideoUrl(url);
  if (video?.kind === "plateforme") {
    return (
      <VideoEmbedCard
        embed={video}
        title={post.link_title ?? undefined}
        site={post.link_site ?? undefined}
      />
    );
  }
  if (video?.kind === "fichier") {
    return <VideoFileCard src={video.src} label={post.link_title || undefined} />;
  }
  return (
    <LinkPreviewCard
      url={url}
      title={post.link_title ?? undefined}
      description={post.link_description ?? undefined}
      image={post.link_image ?? undefined}
      site={post.link_site ?? undefined}
    />
  );
}
