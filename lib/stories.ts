import { api, usingDemoData } from "@/lib/api/client";
import { isDemoMode } from "@/lib/backend";
import { uploadMedia } from "@/lib/media";
import type { StoryAudience, StoryWithAuthor } from "@/lib/types";
import { STORY_REPLY_MAX } from "@/modules/stories";
import type {
  PlacedSticker,
  PlaceStickerInput,
  StickerCatalogEntry,
  StoryEntry,
  StoryViewerEntry,
} from "@/modules/stories";

export type {
  PlacedSticker,
  PlaceStickerInput,
  StickerCatalogEntry,
  StoryAudience,
  StoryEntry,
  StoryViewerEntry,
};

/**
 * Les stories — « ce que le réseau a publié dans les dernières 24 h ».
 *
 * ## Une story est une **ligne**, pas un post
 *
 * Le projet a longtemps affiché un rail construit à partir des
 * publications récentes : une story était alors « la contribution de
 * quelqu'un ». C'était honnête, mais ce n'était pas une story — la table
 * `stories` (migration 018) est le vrai objet : un texte court, une
 * échéance, une audience et un média optionnel.
 *
 * ## L'échéance est en base, pas calculée ici
 *
 * `expires_at` a une valeur par défaut (`now() + 24 h`) et une politique
 * de lecture `expires_at > now()`. On ne filtre donc **pas** côté client :
 * une story périmée est invisible pour la base elle-même, dans les deux
 * modes. Recalculer l'échéance ici créerait une seconde vérité, et la
 * première divergence se verrait le lendemain — au pire moment.
 *
 * ## Le média est optionnel, jamais obligatoire
 *
 * `media_url` peut rester vide. Une story sans média se lit quand même :
 * c'est le cas que l'écran doit savoir rendre sans planter, donc on ne
 * pose pas une contrainte « média obligatoire » qu'on ne pourrait pas
 * honorer. Quand il existe, le média passe par `/api/stories/media` et
 * suit la même audience que la story.
 */

/**
 * Colonnes d'auteur d'une story. La jointure est obligatoire : la story
 * ne recopie pas le nom de son auteur — elle le lit, comme tout le reste
 * du produit.
 */
const AUTHOR_COLUMNS =
  "id, prenom, pseudo, avatar_color, avatar_url, account_type, verified, filiere, niveau";

/** Une story dure 24 h — la même valeur que le défaut SQL de la 018. */
export const STORY_HOURS = 24;

/** Longueur maximale d'une légende, en cohérence avec l'écran. */
export const STORY_MAX = 500;

/**
 * Les stories vivantes, de la plus récente à la plus ancienne.
 *
 * L'ordre est celui du **rail** : la personne qui vient de publier est en
 * tête. Le tri à l'intérieur d'une série (pour le lecteur) est refait par
 * l'appelant, parce qu'il a besoin de l'ordre inverse — on remet donc
 * chaque préoccupation à l'endroit où elle se lit.
 *
 * Le filtre d'expiration n'est pas répété ici : la politique de lecture
 * `stories_read` (`expires_at > now()`) le fait, en base comme en
 * démonstration (`READ_RULES.stories`). Le rejouer côté client serait un
 * filtre mort dans un cas et faux dans l'autre.
 */
export async function fetchLiveStories(): Promise<StoryWithAuthor[] | null> {
  const { data, error } = await api
    .from("stories")
    .select(`*, author:users(${AUTHOR_COLUMNS})`)
    .order("created_at", { ascending: false });

  // Une panne n'est pas « aucune story » : le rail doit pouvoir distinguer
  // les deux et proposer de réessayer, au lieu d'afficher un vide trompeur.
  if (error) return null;
  return (data as StoryWithAuthor[]) ?? [];
}

/**
 * Publie une story.
 *
 * Une story **vide** est refusée : c'est le seul moyen d'honorer la
 * promesse « une story est quelque chose que quelqu'un a écrit ». Le
 * défaut SQL de `caption` est `''`, donc la base laisserait passer une
 * ligne sans texte — mais l'écran ne la propose pas, et une story qui ne
 * dit rien ne mérite pas d'être publiée.
 *
 * `expires_at` n'est pas envoyé : la base le pose. L'envoyer ici ferait
 * dépendre la durée de vie d'une décision du client, donc d'une horloge
 * qu'on ne contrôle pas.
 */
export async function publishStory(
  authorId: string,
  caption: string,
  audience: StoryAudience = "public",
): Promise<{ error: string | null }> {
  const clean = caption.trim();
  if (!clean) return { error: "Une story sans texte ne dit rien" };
  if (clean.length > STORY_MAX) return { error: `${STORY_MAX} caractères maximum` };

  const { error } = await api
    .from("stories")
    .insert({ author_id: authorId, caption: clean, audience });

  return { error: error?.message ?? null };
}

/**
 * Au-delà de cette taille, un fichier n'entre plus dans le corps JSON d'une
 * fonction Vercel (4,5 Mo) une fois encodé en base64 (+33 %) : il part
 * d'abord sur le stockage objet, et la story ne garde que son URL.
 */
const STORY_DATA_URL_MAX = 3 * 1024 * 1024;

/** Son de fond choisi pour accompagner une photo ou un texte. */
export interface StoryBackdropAudio {
  file: File;
  kind: "music" | "voice";
  title: string;
  artist?: string;
}

/** Ce que l'éditeur de statut transmet en publiant. */
export interface StoryComposerMeta {
  /** Ancien chemin : statut musical seul (le titre est aussi dans la légende). */
  music?: { title: string; artist: string };
  /** Photo ou texte accompagné d'une musique / note vocale. */
  audio?: StoryBackdropAudio;
}

async function postStoryMedia(payload: {
  caption: string;
  dataUrl?: string;
  mediaUrl?: string;
  audience: StoryAudience;
  audioDataUrl?: string;
  audioUrl?: string;
  audioKind?: "music" | "voice";
  audioTitle?: string;
  audioArtist?: string;
}): Promise<{ id: string | null; error: string | null }> {
  try {
    const response = await fetch("/api/stories/media", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => null)) as
      | { id?: string; error?: string }
      | null;
    if (!response.ok) {
      return { id: null, error: body?.error ?? `Erreur ${response.status}` };
    }
    return { id: body?.id ?? null, error: null };
  } catch {
    return { id: null, error: "Réseau indisponible" };
  }
}

/**
 * Publie un statut média : image, GIF ou vidéo.
 *
 * Deux chemins, et un seul critère : le poids. Une petite image part en data
 * URL et se fait re-encoder côté serveur (WebP borné à 1080 px) ; une vidéo
 * ou un fichier de plus de 3 Mo monte d'abord sur le stockage objet, puis la
 * story retient son URL. Sans ce second chemin, toute vidéo dépassant trois
 * mégaoctets se heurtait à un 413 — la limite de corps de la fonction, pas
 * celle du média.
 */
export async function publishStoryMedia(
  caption: string,
  file: File,
  /** Auteur — nécessaire en démonstration, où la route serveur n'a pas de session. */
  authorId?: string,
  audience: StoryAudience = "public",
  /** Musique ou voix posée en fond d'une photo. */
  backdrop?: StoryBackdropAudio | null,
): Promise<{ id: string | null; error: string | null }> {
  const clean = caption.trim();

  // En démonstration, il n'y a pas de session serveur : `/api/stories/media`
  // répond 401 et la publication échouait sans le dire. On écrit donc la
  // ligne directement dans le moteur local, média compris.
  if (isDemoMode() && authorId) {
    return insertDemoStory(authorId, clean, file, audience, backdrop ?? null);
  }

  /* Le son de fond suit le même partage que le média : petit fichier en
     data URL (ré-encodé côté serveur), gros fichier d'abord sur le stockage
     objet. */
  const audioMeta = backdrop
    ? {
        audioKind: backdrop.kind,
        audioTitle: backdrop.title.slice(0, 120),
        audioArtist: (backdrop.artist ?? "").slice(0, 120),
      }
    : {};
  let audioDataUrl: string | undefined;
  let audioUrl: string | undefined;
  if (backdrop) {
    if (backdrop.file.size > STORY_DATA_URL_MAX) {
      const uploadedAudio = await uploadMedia(backdrop.file);
      if (!uploadedAudio.ok) return { id: null, error: uploadedAudio.error };
      const resolved = new URL(uploadedAudio.media.url, window.location.origin).href;
      if (!resolved.startsWith("https://")) return { id: null, error: "Stockage des audios indisponible" };
      audioUrl = resolved;
    } else {
      audioDataUrl = (await readAsDataUrl(backdrop.file)) ?? undefined;
      if (!audioDataUrl) return { id: null, error: "Lecture de l’audio impossible" };
    }
  }
  const audioPayload = { ...audioMeta, audioDataUrl, audioUrl };

  /*
   * Une vidéo est d'abord rendue lisible. Un `.mov` HEVC d'iPhone se lit sur
   * l'appareil qui l'a filmé et pas ailleurs : le publier tel quel promet une
   * lecture qui n'arrive pas. La préparation est faite ici, avant l'envoi,
   * pour que le fichier stocké soit déjà universel.
   */
  let prepared = file;
  if (file.type.startsWith("video/")) {
    const { prepareVideoForUpload } = await import("@/lib/video-compat");
    prepared = (await prepareVideoForUpload(file)).file;
  }

  const uploadFirst = prepared.type.startsWith("video/") || prepared.size > STORY_DATA_URL_MAX;

  if (uploadFirst) {
    const uploaded = await uploadMedia(prepared);
    if (!uploaded.ok) return { id: null, error: uploaded.error };
    // Le repli sans R2 rend un chemin relatif (`/api/media/…`) : on le
    // résout ici, le serveur n'acceptant que des adresses absolues https.
    const url = new URL(uploaded.media.url, window.location.origin).href;
    if (!url.startsWith("https://")) {
      return { id: null, error: "Stockage des vidéos indisponible" };
    }
    return postStoryMedia({ caption: clean, mediaUrl: url, audience, ...audioPayload });
  }

  const dataUrl = await readAsDataUrl(prepared);
  if (!dataUrl) return { id: null, error: "Lecture du fichier impossible" };

  return postStoryMedia({ caption: clean, dataUrl, audience, ...audioPayload });
}

async function readAsDataUrl(file: File): Promise<string | null> {
  return new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
  });
}

/**
 * Publie un GIF comme statut.
 *
 * Un GIF n'est pas un fichier chez nous : c'est une adresse https chez le
 * fournisseur. Le serveur l'accepte telle quelle (voie `mediaUrl`), ce qui
 * évite de le télécharger puis de le ré-encoder en WebP — un GIF animé
 * perdrait son animation au passage.
 */
export async function publishStoryGif(
  caption: string,
  url: string,
  authorId?: string,
  audience: StoryAudience = "public",
): Promise<{ id: string | null; error: string | null }> {
  const clean = caption.trim();
  if (!url.startsWith("https://")) return { id: null, error: "Adresse de GIF invalide" };

  if (isDemoMode() && authorId) {
    const { data, error } = await api
      .from("stories")
      .insert({ author_id: authorId, caption: clean, media_url: url, audience })
      .select("id")
      .single();
    if (error) return { id: null, error: error.message };
    return { id: (data as { id?: string } | null)?.id ?? null, error: null };
  }

  return postStoryMedia({ caption: clean, mediaUrl: url, audience });
}

/**
 * Écrit une story de démonstration, média inclus.
 *
 * Le média est rangé en data URL dans la ligne : c'est le seul endroit où
 * les octets peuvent vivre sans stockage objet, et le lecteur sait déjà
 * afficher une data URL comme n'importe quelle image.
 */
async function insertDemoStory(
  authorId: string,
  caption: string,
  file: File,
  audience: StoryAudience,
  backdrop: StoryBackdropAudio | null = null,
): Promise<{ id: string | null; error: string | null }> {
  // En démonstration, tout le média vit dans la ligne (data URL), y compris
  // une vidéo ou un audio : pas de stockage objet hors ligne. Au-delà de la
  // limite du stockage local, la story reste en mémoire pour la session.
  const dataUrl = await readAsDataUrl(file);
  if (!dataUrl) return { id: null, error: "Lecture du fichier impossible" };
  const audioUrl = backdrop ? await readAsDataUrl(backdrop.file) : null;
  if (backdrop && !audioUrl) return { id: null, error: "Lecture de l’audio impossible" };

  const { data, error } = await api
    .from("stories")
    .insert({
      author_id: authorId,
      caption,
      media_url: dataUrl,
      audience,
      audio_url: audioUrl ?? "",
      audio_kind: backdrop?.kind ?? "",
      audio_title: backdrop?.title ?? "",
      audio_artist: backdrop?.artist ?? "",
    })
    .select("id")
    .single();
  if (error) return { id: null, error: error.message };
  return { id: (data as { id?: string } | null)?.id ?? null, error: null };
}

/**
 * Qui a vu une story — réservé à l'auteur par la RLS.
 *
 * `null` signifie « indisponible » (hors ligne, mode démonstration) ; un
 * tableau vide est une réponse légitime : personne n'a encore regardé.
 */
export async function fetchStoryViewers(
  storyId: string,
): Promise<StoryViewerEntry[] | null> {
  if (usingDemoData()) return (await import("@/lib/demo/stories")).demoViewers(storyId);
  try {
    const response = await fetch(`/api/stories/${encodeURIComponent(storyId)}/viewers`, {
      cache: "no-store",
      credentials: "same-origin",
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { viewers?: StoryViewerEntry[] };
    return body.viewers ?? [];
  } catch {
    return null;
  }
}

/** URL des octets du média d'un statut. */
export function storyMediaUrl(storyId: string): string {
  return `/api/stories/${encodeURIComponent(storyId)}/media`;
}

/** URL des octets de la bande-son d'un statut (photo + musique). */
export function storyAudioUrl(storyId: string): string {
  return `/api/stories/${encodeURIComponent(storyId)}/audio`;
}

/** Retire une story — la sienne, la RLS n'autorisant rien d'autre. */
export async function deleteStory(id: string): Promise<{ error: string | null }> {
  const { error } = await api.from("stories").delete().eq("id", id);
  return { error: error?.message ?? null };
}

/* ── Interactions : likes, vues, réponses, stickers ──────────────────

   Tout passe par `/api/stories`. Le lecteur ne filtre plus sur
   l'identifiant qu'il croit être le sien : la route lit la session, et la
   RLS décide. Deux conséquences voulues : le compteur de likes n'arrive
   que chez l'auteur, et une réponse est écrite au nom de la session, pas
   au nom d'un identifiant envoyé par le client.                              */

export interface StoryFeedResponse {
  stories: StoryEntry[];
  catalog: StickerCatalogEntry[];
  nextCursor: { createdAt: string; id: string } | null;
}

const STORIES_API = "/api/stories";

async function failure(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? `Erreur ${response.status}`;
  } catch {
    return `Erreur ${response.status}`;
  }
}

/**
 * Le fil des stories vivantes, l'état du lecteur et le catalogue.
 *
 * `null` signifie « indisponible » — mode démonstration sans base, ou
 * panne. Le lecteur garde alors ce qu'il affiche au lieu de croire que
 * plus rien n'existe.
 */
export async function fetchStoryFeed(
  cursor?: { createdAt: string; id: string } | null,
): Promise<StoryFeedResponse | null> {
  if (usingDemoData()) {
    const { demoFeed } = await import("@/lib/demo/stories");
    return { stories: await demoFeed((await fetchLiveStories()) ?? []), catalog: [], nextCursor: null };
  }
  try {
    const query = cursor
      ? `?before=${encodeURIComponent(cursor.createdAt)}&beforeId=${encodeURIComponent(cursor.id)}`
      : "";
    const response = await fetch(`${STORIES_API}${query}`, {
      cache: "no-store",
      credentials: "same-origin",
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return (await response.json()) as StoryFeedResponse;
  } catch {
    return null;
  }
}

export type StoryActionResult<T> = ({ ok: true } & T) | { ok: false; error: string };

async function postStory<T>(payload: Record<string, unknown>): Promise<StoryActionResult<T>> {
  try {
    const response = await fetch(STORIES_API, {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return { ok: false, error: await failure(response) };
    return { ok: true, ...((await response.json()) as T) };
  } catch {
    return { ok: false, error: "Réseau indisponible" };
  }
}

/** Aime ou retire le like. Le compteur n'est renseigné que pour l'auteur. */
export async function toggleStoryLike(
  storyId: string,
): Promise<StoryActionResult<{ liked: boolean; likes: number }>> {
  if (usingDemoData()) return { ok: true, ...(await (await import("@/lib/demo/stories")).demoLike(storyId)) };
  return postStory<{ liked: boolean; likes: number }>({ action: "like", storyId });
}

/* ── Ce que **j'ai** déjà vu ─────────────────────────────────────────

   Le rail doit distinguer une story neuve d'une story déjà vue. Le serveur
   ne peut pas le dire : la table des vues n'est lisible que par l'auteur
   (`story_views_read`). La mémoire locale est donc la bonne source pour
   cette information — elle décrit la lecture de cet appareil, pas une
   propriété de la story. */

const SEEN_KEY = "devnet:stories:seen";
const SEEN_MAX = 300;
/** Événement émis quand une story vient d'être vue, pour le rail. */
export const SEEN_EVENT = "devnet:stories:seen-change";

/** Les identifiants de stories déjà vues sur cet appareil. */
export function readSeenStoryIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(list) ? list.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

/**
 * Retient qu'une story a été vue, et prévient le rail.
 *
 * La liste est bornée : une story vit 24 h, garder des identifiants
 * au-delà ne sert à rien et gonflerait le stockage à chaque session.
 */
export function rememberSeenStory(storyId: string): void {
  if (typeof window === "undefined") return;
  const seen = readSeenStoryIds();
  if (seen.has(storyId)) return;
  const next = [storyId, ...seen].slice(0, SEEN_MAX);
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(next));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

/** Marque la story comme vue — silencieux : une vue n'est pas une action. */
export async function markStorySeen(storyId: string, authorId: string | null = null): Promise<void> {
  rememberSeenStory(storyId);
  if (usingDemoData()) return (await import("@/lib/demo/stories")).demoView(storyId, authorId);
  await postStory<Record<string, never>>({ action: "view", storyId }).catch(() => undefined);
}

/**
 * Réponse privée à l'auteur de la story.
 *
 * Elle arrive dans la conversation privée : la route écrit le message et
 * rend l'identifiant du fil, pour qu'un futur écran puisse l'ouvrir.
 */
export async function replyToStory(
  story: { id: string; author_id: string },
  me: { id: string; prenom: string },
  body: string,
): Promise<StoryActionResult<object>> {
  const clean = body.trim();
  if (!clean) return { ok: false, error: "réponse vide" };
  if (clean.length > STORY_REPLY_MAX) {
    return { ok: false, error: `${STORY_REPLY_MAX} caractères maximum` };
  }
  if (usingDemoData()) {
    const { error } = await (await import("@/lib/demo/stories")).demoReply(me, story, { text: clean });
    return error ? { ok: false, error } : { ok: true };
  }
  return postStory<object>({ action: "reply", storyId: story.id, body: clean });
}

/** Répond par un sticker : il arrive dans la conversation, relié au statut. */
export async function sendStickerToStory(
  story: { id: string; author_id: string },
  me: { id: string; prenom: string },
  stickerId: string,
): Promise<StoryActionResult<object>> {
  if (usingDemoData()) {
    const { error } = await (await import("@/lib/demo/stories")).demoReply(me, story, { stickerId });
    return error ? { ok: false, error } : { ok: true };
  }
  return postStory<object>({ action: "reply", storyId: story.id, body: "", stickerId });
}

/** Déplace, tourne et redimensionne un sticker posé — par son auteur seul. */
export async function moveStorySticker(
  storyId: string,
  placedId: string,
  input: Omit<PlaceStickerInput, "stickerId">,
): Promise<StoryActionResult<{ sticker: PlacedSticker }>> {
  if (usingDemoData()) {
    const sticker = await (await import("@/lib/demo/stories")).demoMove(storyId, placedId, input);
    return sticker ? { ok: true, sticker } : { ok: false, error: "sticker introuvable" };
  }
  return postStory<{ sticker: PlacedSticker }>({
    action: "move-sticker",
    storyId,
    placedId,
    ...input,
  });
}

/** Retire un sticker posé. La story reste. */
export async function removeStorySticker(
  storyId: string,
  placedId: string,
): Promise<StoryActionResult<object>> {
  if (usingDemoData()) {
    await (await import("@/lib/demo/stories")).demoRemove(storyId, placedId);
    return { ok: true };
  }
  return postStory<object>({ action: "remove-sticker", storyId, placedId });
}

/** Pose un sticker aux coordonnées normalisées (0–1). */
export async function placeStorySticker(
  storyId: string,
  input: PlaceStickerInput,
): Promise<StoryActionResult<{ sticker: PlacedSticker }>> {
  if (usingDemoData()) {
    const sticker = await (await import("@/lib/demo/stories")).demoPlace(storyId, input);
    return sticker ? { ok: true, sticker } : { ok: false, error: "sticker introuvable" };
  }
  return postStory<{ sticker: PlacedSticker }>({ action: "sticker", storyId, ...input });
}
