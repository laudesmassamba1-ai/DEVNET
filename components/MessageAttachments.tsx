"use client";

import { useState } from "react";
import { Icon } from "./Icon";
import { StickerGifPicker } from "./StickerGifPicker";
import { OfflineVideoButton } from "./OfflineVideoButton";
import { StickerFace } from "./StickerFace";
import { VoiceNoteButton } from "./VoiceNoteButton";
import { VoiceNotePlayer } from "./VoiceNotePlayer";
import type { Gif } from "@/lib/gifs";
import type { StickerRowView } from "@/lib/stickers";
import type { RecordedNote } from "@/lib/voice/note";

/**
 * Pièces jointes d'un message : GIF, photo, vidéo et note vocale.
 *
 * Le choix **envoie** : on ne passe pas par un brouillon avec pièce
 * jointe, parce qu'un GIF qu'on prépare n'existe pas — c'est un geste,
 * pas un document. Le bouton a la même cible de 44 px que le reste du
 * composeur.
 *
 * Un seul bouton ouvre les stickers **et** les GIF : ce sont deux
 * matières du même geste, et deux boutons obligeaient à deviner lequel
 * ouvre quoi. Les stickers sont réels — une image du catalogue, jamais
 * un emoji déguisé.
 */
export function MessageAttachmentButtons({
  disabled = false,
  onGif,
  onSticker,
  onMedia,
  onVoice,
}: {
  disabled?: boolean;
  onGif: (gif: Gif) => void;
  onSticker?: (sticker: StickerRowView) => void;
  /** Le fichier est téléversé par l'appelant, qui connaît le destinataire. */
  onMedia?: (file: File) => void;
  /** Note vocale mesurée : l'appelant téléverse le fichier et garde la forme. */
  onVoice?: (note: RecordedNote) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        disabled={disabled}
        aria-label="Envoyer un sticker ou un GIF"
        aria-haspopup="dialog"
        title="Stickers et GIFs"
        className="message-attach message-attach--gif mo-press flex size-(--h-input) shrink-0 items-center
          justify-center rounded-(--radius-pill) border border-line-3 bg-surface
          text-chalk-4 transition-colors hover:text-signal disabled:opacity-40"
      >
        <Icon name="sticker" size={18} strokeWidth={1.8} />
      </button>

      {onMedia && (
        <label
          aria-label="Envoyer une photo ou une vidéo"
          title={disabled ? "Choisis une conversation" : "Envoyer une photo ou une vidéo"}
          className={`message-attach message-attach--media mo-press flex size-(--h-input) shrink-0 cursor-pointer items-center
            justify-center rounded-(--radius-pill) border border-line-3 bg-surface
            text-chalk-4 transition-colors hover:text-signal ${disabled ? "pointer-events-none opacity-40" : ""}`}
        >
          <input
            type="file"
            accept="image/*,video/*"
            disabled={disabled}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // On remet le champ à zéro : choisir deux fois le même
              // fichier doit fonctionner, ce que `change` ne ferait pas.
              event.target.value = "";
              if (file) onMedia(file);
            }}
            className="sr-only"
          />
          <Icon name="image" size={18} strokeWidth={1.8} />
        </label>
      )}

      {onVoice && <VoiceNoteButton disabled={disabled} onRecorded={onVoice} />}

      <StickerGifPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onGif={onGif}
        onSticker={(sticker) => onSticker?.(sticker)}
      />
    </>
  );
}

/**
 * Le média dans la bulle. Il remplace le texte quand il n'y en a pas :
 * une bulle vide laisserait croire à un message perdu.
 */
export function MessageAttachmentView({
  gifUrl,
  gifAlt,
  sticker,
  mediaUrl,
  mediaType,
  mediaWaveform,
  mediaDurationMs,
}: {
  gifUrl?: string;
  gifAlt?: string;
  sticker?: StickerRowView | null;
  mediaUrl?: string;
  mediaType?: "" | "image" | "video" | "audio";
  /** Forme mesurée d'une note vocale (migration 104). */
  mediaWaveform?: string;
  /** Durée mesurée d'une note vocale (migration 104). */
  mediaDurationMs?: number;
}) {
  if (mediaUrl) {
    if (mediaType === "audio") {
      return (
        <VoiceNotePlayer
          key={mediaUrl}
          src={mediaUrl}
          waveform={mediaWaveform}
          durationMs={mediaDurationMs}
          className="mo-burst my-1 max-w-72"
        />
      );
    }
    return mediaType === "video" ? (
      <>
        <video
          data-message-media="video"
          src={mediaUrl}
          controls
          playsInline
          preload="metadata"
          className="mo-burst my-1 max-h-72 w-full max-w-72 rounded-input
            border border-line-2 bg-surface-2 object-contain"
        />
        <OfflineVideoButton url={mediaUrl} className="mb-2" />
      </>
    ) : (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        data-message-media="photo"
        src={mediaUrl}
        alt="Photo jointe"
        loading="lazy"
        decoding="async"
        className="mo-burst my-1 max-h-72 w-full max-w-72 rounded-input
          border border-line-2 bg-surface-2 object-contain"
      />
    );
  }
  if (sticker) {
    return (
      <div className="dn-sticker-bubble mo-burst py-1" data-message-media="sticker">
        <StickerFace
          kind={sticker.kind}
          glyph={sticker.glyph}
          fg={sticker.fg}
          bg={sticker.bg}
          assetId={sticker.id}
          builtin={sticker.builtin}
          dataUrl={sticker.dataUrl}
          size={148}
          motion="play"
          alt={`Sticker ${sticker.name}`}
        />
      </div>
    );
  }
  if (gifUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        data-message-media="gif"
        src={gifUrl}
        alt={gifAlt || "GIF"}
        loading="lazy"
        decoding="async"
        className="mo-burst my-1 max-h-64 w-full max-w-72 rounded-input
          border border-line-2 bg-surface-2 object-contain"
      />
    );
  }
  return null;
}
