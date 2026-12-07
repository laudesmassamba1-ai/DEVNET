/**
 * Les liens vidéo — reconnaître, cadrer, lire.
 *
 * Un lien de vidéo partagé dans le fil n'est pas un article : c'est du
 * contenu qu'on veut regarder **sur place**. Ce module est purement
 * arithmétique sur l'adresse — aucun réseau — donc testable et sans
 * risque de fuite : il ne fait que répondre à « quelle vidéo, et par quel
 * lecteur ? ».
 *
 * Deux natures :
 *
 *  · `fichier` — un `.mp4`, `.webm`… : la vidéo est le document. Notre
 *    lecteur (`components/VideoPlayer.tsx`) la joue directement, avec ses
 *    gestes ;
 *  · `plateforme` — YouTube, Vimeo, Dailymotion : la vidéo est chez un
 *    hébergeur. On ne l'extrait pas : une **façade** montre la miniature,
 *    et le clic pose le lecteur de la plateforme. Sans cette façade, le
 *    fil chargerait trois lecteurs tiers et leurs traqueurs avant même
 *    qu'on ait demandé quoi que ce soit.
 *
 * Les miniatures sont **calculées**, pas interrogées : YouTube et
 * Dailymotion exposent l'image de leur vidéo à une adresse fixe ; Vimeo ne
 * l'expose pas, donc sa carte se passe de miniature et se tient sur son
 * titre.
 */

export type VideoProvider = "youtube" | "vimeo" | "dailymotion";

export type VideoEmbed =
  /** Une vidéo hébergée quelque part : le lecteur DevNet la joue. */
  | { kind: "fichier"; src: string }
  /** Une plateforme : façade + lecteur embarqué au clic. */
  | {
      kind: "plateforme";
      provider: VideoProvider;
      id: string;
      /** Adresse du lecteur embarqué, posée au clic seulement. */
      embedUrl: string;
      /** Miniature calculée, ou chaîne vide quand la plateforme n'en donne pas. */
      thumbnail: string;
      /** L'adresse d'origine : la carte reste un lien sortant. */
      watchUrl: string;
    };

/** Les suffixes que le navigateur sait lire dans un élément `<video>`. */
const DIRECT_FILE = /\.(mp4|m4v|webm|ogv|ogg)([?#]|$)/i;

const YOUTUBE_ID = /^[\w-]{11}$/;
const VIMEO_ID = /^\d{3,}$/;
const DAILYMOTION_ID = /^[a-zA-Z0-9]{5,}$/;

/**
 * L'identifiant YouTube d'une adresse, ou `null`.
 *
 * Accepte les formes réelles du partage : `watch?v=`, `youtu.be/`,
 * `shorts/`, `embed/`, `live/` — et refuse tout ce qui n'a pas les
 * onze caractères d'un identifiant, donc jamais une page de playlist.
 */
function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0];
    return YOUTUBE_ID.test(id) ? id : null;
  }
  if (host !== "youtube.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "watch") {
    const id = url.searchParams.get("v") ?? "";
    return YOUTUBE_ID.test(id) ? id : null;
  }
  if (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") {
    return YOUTUBE_ID.test(parts[1] ?? "") ? parts[1] : null;
  }
  return null;
}

function vimeoId(url: URL): string | null {
  const host = url.hostname.replace(/^(www|player)\./, "");
  if (host !== "vimeo.com") return null;
  // `player.vimeo.com/video/<id>` aussi bien que `vimeo.com/<id>`.
  const parts = url.pathname.split("/").filter(Boolean);
  const tail = parts[0] === "video" ? parts[1] : parts[0];
  return VIMEO_ID.test(tail ?? "") ? tail : null;
}

function dailymotionId(url: URL): string | null {
  const host = url.hostname.replace(/^(www)\./, "");
  if (host === "dai.ly") {
    const id = url.pathname.slice(1).split("/")[0];
    return DAILYMOTION_ID.test(id) ? id : null;
  }
  if (host !== "dailymotion.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  return parts[0] === "video" && DAILYMOTION_ID.test(parts[1] ?? "") ? parts[1] : null;
}

/**
 * La vidéo que cette adresse désigne, ou `null` si ce n'en est pas une.
 *
 * Une adresse non parsable n'est pas une erreur : c'est un lien
 * ordinaire, qui reste une carte d'article.
 */
export function parseVideoUrl(raw: string): VideoEmbed | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const youtube = youtubeId(url);
  if (youtube) {
    return {
      kind: "plateforme",
      provider: "youtube",
      id: youtube,
      // `playsinline` : sur un téléphone, la vidéo se lit **dans** la page.
      // Sans elle, iOS l'arrache au document pour son lecteur natif, et le
      // bouton plein écran de la carte n'a plus rien à agrandir.
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtube}?rel=0&modestbranding=1&playsinline=1`,
      thumbnail: `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg`,
      watchUrl: url.href,
    };
  }

  const vimeo = vimeoId(url);
  if (vimeo) {
    return {
      kind: "plateforme",
      provider: "vimeo",
      id: vimeo,
      embedUrl: `https://player.vimeo.com/video/${vimeo}`,
      // Vimeo ne publie pas de miniature à adresse fixe : la carte se tient
      // sur le titre, une vignette vide ne dirait rien.
      thumbnail: "",
      watchUrl: url.href,
    };
  }

  const dailymotion = dailymotionId(url);
  if (dailymotion) {
    return {
      kind: "plateforme",
      provider: "dailymotion",
      id: dailymotion,
      embedUrl: `https://www.dailymotion.com/embed/video/${dailymotion}`,
      thumbnail: `https://cdn.dailymotion.com/video/${dailymotion}/thumbnail?width=640`,
      watchUrl: url.href,
    };
  }

  if (DIRECT_FILE.test(url.pathname + url.search + url.hash)) {
    return { kind: "fichier", src: url.href };
  }

  return null;
}

/** Nom lisible de la plateforme, pour la carte. */
export function providerLabel(embed: VideoEmbed): string {
  if (embed.kind === "fichier") return "Vidéo";
  return (
    { youtube: "YouTube", vimeo: "Vimeo", dailymotion: "Dailymotion" }[embed.provider] ??
    embed.provider
  );
}
