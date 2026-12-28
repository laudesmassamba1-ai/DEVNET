"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FxIcon } from "./flamme/FxIcon";
import { FileCard } from "./messages/FileCard";
import { ComposerDock } from "./ChatComposer";
import { MorphIcon } from "./flamme/MorphIcon";
import { StickerGifPanel, StickerGifPicker } from "./StickerGifPicker";
import { OfflineVideoButton } from "./OfflineVideoButton";
import { StickerFace } from "./StickerFace";
import { VoiceNotePlayer } from "./VoiceNotePlayer";
import { FILE_ACCEPT } from "@/lib/files";
import type { Gif } from "@/lib/gifs";
import type { StickerRowView } from "@/lib/stickers";

/**
 * Pièces jointes d'un message : sticker, GIF, photo et vidéo. La note
 * vocale vit dans la barre elle-même (`components/voice/VoiceBar.tsx`).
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
  onFiles,
  onPoll,
}: {
  disabled?: boolean;
  onGif: (gif: Gif) => void;
  onSticker?: (sticker: StickerRowView) => void;
  /** Le fichier est téléversé par l'appelant, qui connaît le destinataire. */
  onMedia?: (file: File) => void;
  /** Dans une conversation : photos, documents et sondage, sous un seul bouton. */
  onFiles?: (files: File[]) => void;
  onPoll?: () => void;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  /* Dans une conversation, le panneau s'ouvre sous la barre et reste ouvert :
     on peut en envoyer plusieurs. Ailleurs (commentaires), c'est une feuille. */
  const dock = useContext(ComposerDock);
  const docked = Boolean(dock?.open);

  useEffect(() => {
    if (!dock?.open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dock.setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dock]);

  return (
    <>
      <button
        type="button"
        onClick={() => (dock ? dock.setOpen(!docked) : setSheetOpen(true))}
        disabled={disabled && !docked}
        aria-label={docked ? "Revenir au clavier" : "Envoyer un sticker ou un GIF"}
        aria-haspopup={dock ? undefined : "dialog"}
        aria-expanded={dock ? docked : undefined}
        title={docked ? "Clavier" : "Stickers et GIF"}
        className="message-attach message-attach--gif mo-press flex size-(--h-input) shrink-0 items-center
          justify-center rounded-(--radius-pill) border border-line-3 bg-surface
          text-chalk-4 transition-colors hover:text-signal disabled:opacity-40"
      >
        <MorphIcon name={docked ? "keyboard" : "sticker"} size={22} />
      </button>

      {onFiles ? <AttachMenu disabled={disabled} onFiles={onFiles} onPoll={onPoll} /> : onMedia && (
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
          <FxIcon name="image" size={21} />
        </label>
      )}

      {dock?.slot && docked
        ? createPortal(
            <StickerGifPanel onGif={onGif} onSticker={(sticker) => onSticker?.(sticker)} />,
            dock.slot,
          )
        : null}

      <StickerGifPicker
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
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
  mediaName,
  mediaSize,
  onOpen,
}: {
  gifUrl?: string;
  gifAlt?: string;
  sticker?: StickerRowView | null;
  mediaUrl?: string;
  mediaType?: "" | "image" | "video" | "audio" | "file";
  /** Forme mesurée d'une note vocale (migration 104). */
  mediaWaveform?: string;
  /** Durée mesurée d'une note vocale (migration 104). */
  mediaDurationMs?: number;
  mediaName?: string;
  mediaSize?: number;
  /** Voir la photo en grand. */
  onOpen?: () => void;
}) {
  if (mediaUrl) {
    if (mediaType === "file") return <FileCard url={mediaUrl} name={mediaName ?? ""} size={mediaSize ?? 0} />;
    if (mediaType === "audio") {
      return (
        <VoiceNotePlayer
          key={mediaUrl}
          src={mediaUrl}
          waveform={mediaWaveform}
          durationMs={mediaDurationMs}
          className="my-1"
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
      <Photo src={mediaUrl} onOpen={onOpen} />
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


function Photo({ src, onOpen }: { src: string; onOpen?: () => void }) {
  const photo = (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      data-message-media="photo"
      src={src}
      alt={onOpen ? "" : "Photo jointe"}
      loading="lazy"
      decoding="async"
      className="mo-burst my-1 max-h-72 w-full max-w-72 rounded-input
        border border-line-2 bg-surface-2 object-contain"
    />
  );
  if (!onOpen) return photo;
  return <button type="button" className="ms-photo" aria-label="Voir la photo en grand" onClick={(e) => { e.stopPropagation(); onOpen(); }}>{photo}</button>;
}

/** Un seul bouton pour joindre : les choix se déplient au-dessus de lui. */
function AttachMenu({ disabled, onFiles, onPoll }: { disabled: boolean; onFiles: (files: File[]) => void; onPoll?: () => void }) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (!host.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); window.removeEventListener("keydown", key); };
  }, [open]);
  const choice = (icon: "image" | "camera" | "file", label: string, accept: string, capture = false) => (
    <label className={capture ? "ms-att__cam" : undefined}>
      <input type="file" className="sr-only" accept={accept} multiple={!capture} capture={capture ? "environment" : undefined} onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        event.target.value = "";
        setOpen(false);
        if (files.length > 0) onFiles(files);
      }} />
      <FxIcon name={icon} size={20} />{label}
    </label>
  );
  return (
    <span className="ms-att" ref={host}>
      <button type="button" className="message-attach message-attach--media" data-open={open} disabled={disabled} aria-expanded={open} aria-label="Joindre une photo, un fichier ou un sondage" title="Joindre" onClick={() => setOpen((one) => !one)}>
        <FxIcon name="plus" size={22} />
      </button>
      {open ? (
        <span className="ms-att__menu" role="group" aria-label="Joindre">
          {choice("image", "Photos et vidéos", "image/*,video/*")}
          {choice("camera", "Appareil photo", "image/*", true)}
          {choice("file", "Fichier", FILE_ACCEPT)}
          {onPoll ? <button type="button" onClick={() => { setOpen(false); onPoll(); }}><FxIcon name="poll" size={20} />Sondage</button> : null}
        </span>
      ) : null}
    </span>
  );
}
