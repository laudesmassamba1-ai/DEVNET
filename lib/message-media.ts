/**
 * Pièces jointes d'un message : sticker, GIF ou média.
 *
 * Ce module ne rend rien et ne parle à aucune base : il décide **ce qui
 * a le droit de partir**. Un GIF dont l'URL n'est pas un lien https d'un
 * fournisseur connu, ou un identifiant de sticker qui n'est pas un uuid,
 * est écarté avant l'insertion. Les deux écrans de messagerie passent
 * par ici, pour que le privé et le canal aient exactement la même règle.
 */
import { cleanFileName } from "./files";
import { isAllowedGifUrl, type Gif } from "./gifs";
import { isWaveform } from "./voice/waveform";

export type MessageAttachment =
  | { kind: "gif"; gif: Gif }
  | { kind: "sticker"; stickerId: string }
  | {
      kind: "media";
      url: string;
      mediaType: "image" | "video" | "audio" | "file";
      /** Nom et poids d'un document. */
      name?: string;
      size?: number;
      /** Forme mesurée par l'enregistreur, pour une note vocale. */
      waveform?: string;
      durationMs?: number;
    };

/** Colonnes média d'un message ; vides quand il n'y a pas de pièce jointe. */
export type AttachmentColumns = {
  gif_url: string;
  gif_alt: string;
  sticker_id: string | null;
  media_url: string;
  media_type: "" | "image" | "video" | "audio" | "file";
  media_name: string;
  media_size: number;
  media_waveform: string;
  media_duration_ms: number;
};

/**
 * Un média est soit une URL https (production, bucket `media`), soit une
 * data URL d'image, de vidéo ou d'audio (démonstration, rangée avec la ligne).
 * Tout le reste — `javascript:`, un schéma inconnu — est écarté.
 */
export function isAllowedMediaUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  // Rangé chez DevNet : le droit de le lire se vérifie à chaque ouverture.
  if (/^\/api\/media\/[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(raw)) return true;
  if (/^data:(?:application|text)\/[a-z0-9.+-]+;base64,/i.test(raw)) return true;
  if (/^data:(image|video|audio)\/[a-z0-9.+-]+;base64,/i.test(raw)) return true;
  try {
    const url = new URL(raw);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Un identifiant de sticker : UUID du catalogue, ou `custom-<uuid>` pour un
 * sticker créé par un utilisateur. Le même format que `STICKER_ID` côté
 * serveur (`modules/stickers/application/sticker-input.ts`).
 */
const STICKER_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** Un message peut être vide de texte s'il porte une pièce jointe. */
const EMPTY: AttachmentColumns = {
  gif_url: "",
  gif_alt: "",
  sticker_id: null,
  media_url: "",
  media_type: "",
  media_name: "",
  media_size: 0,
  media_waveform: "",
  media_duration_ms: 0,
};

export function canSendMessage(text: string, attachment?: MessageAttachment): boolean {
  if (text.trim().length > 0) return true;
  if (!attachment) return false;
  if (attachment.kind === "gif") return isAllowedGifUrl(attachment.gif.url);
  if (attachment.kind === "media") return isAllowedMediaUrl(attachment.url);
  return STICKER_ID.test(attachment.stickerId);
}

export function attachmentColumns(attachment?: MessageAttachment): AttachmentColumns {
  if (!attachment) return EMPTY;
  if (attachment.kind === "sticker") {
    return {
      ...EMPTY,
      sticker_id: STICKER_ID.test(attachment.stickerId) ? attachment.stickerId : null,
    };
  }
  if (attachment.kind === "media") {
    if (!isAllowedMediaUrl(attachment.url)) return EMPTY;
    const audio = attachment.mediaType === "audio";
    const waveform = audio && isWaveform(attachment.waveform)
      ? String(attachment.waveform).trim().toLowerCase()
      : "";
    const durationMs = audio && typeof attachment.durationMs === "number" &&
      Number.isFinite(attachment.durationMs)
      ? Math.min(600_000, Math.max(0, Math.round(attachment.durationMs)))
      : 0;
    return {
      ...EMPTY,
      media_url: attachment.url,
      media_type:
        ["video", "audio", "file"].includes(attachment.mediaType) ? attachment.mediaType : "image",
      media_name: attachment.mediaType === "file" ? cleanFileName(attachment.name ?? "") : "",
      media_size: attachment.mediaType === "file" ? Math.max(0, Math.round(attachment.size ?? 0)) : 0,
      media_waveform: waveform,
      media_duration_ms: durationMs,
    };
  }
  const { url, alt } = attachment.gif;
  if (!isAllowedGifUrl(url)) return EMPTY;
  return {
    ...EMPTY,
    gif_url: url,
    gif_alt: String(alt ?? "").trim().slice(0, 300),
  };
}
