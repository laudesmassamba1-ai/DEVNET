"use client";

/**
 * Éditeur de statut, en un seul écran : média, GIF ou fond ; texte, dessin et
 * stickers en calques ; filtre, cadrage ; annulation. L'aperçu et l'export lisent
 * les mêmes calques dans le même repère (1080 × 1920).
 *
 * Une vidéo et un GIF partent sans retouche : le dessin, les stickers et les
 * filtres y sont désactivés, avec la raison affichée.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import { GifPicker } from "@/components/GifPicker";
import { MediaCropper, type MediaEdit } from "@/components/MediaCropper";
import { StickerGifPicker } from "@/components/StickerGifPicker";
import { houseStickerUrl } from "@/lib/sticker-catalog";
import type { StickerRowView } from "@/lib/stickers";
import { safeHttpUrl } from "@/lib/links";
import { readMediaSize, readVideoFrame } from "@/lib/media-size";
import { renderEditedVideo } from "@/lib/video-edit";
import { VoiceBar } from "@/components/voice/VoiceBar";
import { MusicPicker } from "@/components/MusicPicker";
import type { MusicTrack } from "@/lib/music";
import { StatusComposerStage } from "@/components/StatusComposerStage";
import { StatusComposerContext, StatusComposerFooter } from "@/components/StatusComposerTools";
import { renderStageBlob } from "@/lib/status-export";
import {
  BACKGROUND_VARS,
  FILTERS,
  FULL_CROP,
  ZOOMS,
  canRedo,
  canUndo,
  clampPct,
  hasContent,
  textOf,
} from "@/lib/status-editor-model";
import { useStatusComposer } from "@/lib/use-status-composer";
import { useOverlayChrome } from "@/lib/use-overlay-chrome";
import type { Gif } from "@/lib/gifs";
import type { StoryAudience } from "@/lib/types";
import type { StoryComposerMeta } from "@/lib/stories";
import { FxIcon } from "@/components/flamme/FxIcon";

type ComposerProps = {
  open: boolean;
  onClose: () => void;
  /** Média déjà joint (reprise d'un brouillon). */
  initialMedia?: { url: string; kind: "image" | "video"; name?: string } | null;
  /** Fichier choisi avant l'ouverture. */
  sourceFile?: File | null;
  onUse: (
    file: File,
    audience: StoryAudience,
    meta?: StoryComposerMeta,
  ) => void | Promise<void>;
  onUseSource?: (
    file: File,
    audience: StoryAudience,
    meta?: StoryComposerMeta,
  ) => void | Promise<void>;
  /** GIF choisi : il part en lien, animé, sans passer par le canvas. */
  onUseGif?: (gif: Gif, audience: StoryAudience) => void | Promise<void>;
  onLayersChange?: (text: string) => void;
};

/**
 * Remonté à chaque ouverture avec un média neuf : l'état initial se calcule
 * au rendu, sans effet de remise à zéro.
 */
export function StatusComposer(props: ComposerProps) {
  if (!props.open) return null;
  const seed = props.sourceFile
    ? `${props.sourceFile.name}:${props.sourceFile.size}:${props.sourceFile.lastModified}`
    : (props.initialMedia?.url ?? "neuf");
  return <EditorShell key={seed} {...props} />;
}

async function fileFromUrl(url: string, name: string): Promise<File> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("media");
  const blob = await response.blob();
  return new File([blob], name, { type: blob.type });
}

function EditorShell({
  onClose,
  initialMedia = null,
  sourceFile = null,
  onUse,
  onUseSource,
  onUseGif,
  onLayersChange,
}: ComposerProps) {
  useOverlayChrome();
  const state = useStatusComposer({ sourceFile, initialMedia });
  const {
    snapshot, source, gif, audio, setAudio, error, setError, selectedId, setSelectedId, selected,
    selectedText, editingId, setEditingId, drawing, setDrawing, penColor,
    setPenColor, penWidth, setPenWidth, audience, setAudience, history, apply,
    pickGif, removeMedia, replaceSource, endGesture, link, setLink,
  } = state;
  const { layers, filter, background, zoom, rotation, flipH, flipV, fit, crop } = snapshot;

  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [cropperOpen, setCropperOpen] = useState(false);
  const [stageWidth, setStageWidth] = useState(360);
  const [stageHeight, setStageHeight] = useState(640);
  /**
   * Taille naturelle du média.
   *
   * Sans elle, on ne peut pas poser la photo dans la scène : elle est
   * lue dans le fichier, au moment où le média arrive.
   */
  const [mediaSize, setMediaSize] = useState<{ width: number; height: number } | null>(null);
  /** Une image tirée d'une vidéo, pour que la scène ne soit jamais noire. */
  const [stillFrame, setStillFrame] = useState<string | null>(null);
  /**
   * Montage de la vidéo : début, fin et son.
   *
   * Ces réglages ne se voient pas dans la scène — ce sont des bornes sur
   * le fichier — ils sont donc gardés à part du recadrage.
   */
  const [videoEdit, setVideoEdit] = useState<MediaEdit>({
    crop: { ...FULL_CROP },
    trimStart: 0,
    trimEnd: 0,
    muted: false,
  });
  const mediaInput = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const strokeRef = useRef<string | null>(null);

  const isVideo = source?.kind === "video";
  const isPhoto = source?.kind === "image";
  const hasSticker = layers.some((layer) => layer.kind === "sticker");
  const layersPresent = hasContent(layers);
  const canPublish = Boolean(gif || source || audio || layersPresent);
  /** Audio seul : aucun visuel ni texte ne l'accompagne encore. */
  const audioOnly = Boolean(audio && !source && !gif && !layersPresent);
  const mediaReason = audioOnly
    ? "Tu ne peux pas ajouter de texte, de dessin ou de sticker sur un audio seul."
    : isVideo
      ? "Tu ne peux pas ajouter de dessin, de sticker ou de filtre sur une vidéo."
      : gif
        ? "Un GIF ne peut pas être modifié."
        : undefined;

  /* La taille du média est lue dès qu'il arrive : elle sert à poser la
     photo dans la scène, et elle change avec chaque fichier.
     Sans média, la scène retombe d'elle-même sur un mesure nulle — le
     calcul se fait au rendu, pas dans l'effet : vider un état depuis un
     effet redessine une seconde fois pour rien. */
  const mediaFile = source?.file ?? null;
  useEffect(() => {
    let alive = true;
    if (mediaFile) {
      void readMediaSize(mediaFile).then((size) => {
        if (alive) setMediaSize(size);
      });
    }
    return () => {
      alive = false;
    };
  }, [mediaFile]);

  const measuredSize = mediaFile ? mediaSize : null;

  /* Une vidéo se montre dans la scène par **une image tirée du fichier**.
     Lire la vidéo directement dans l'éditeur échoue là où le fichier
     n'est pas décodable (un .mov HEVC sur Chrome d'ordinateur) : la
     scène restait noire, comme si le statut était vide. La première
     image, elle, passe par le décodeur fiable — c'est aussi ce que la
     préparation à l'envoi utilise pour décider d'une conversion. */
  const isVideoFile = mediaFile?.type.startsWith("video/") ?? false;
  useEffect(() => {
    // Sans vidéo, l'image de la précédente ne doit pas rester : la clé est
    // le fichier lui-même, donc on rend la main à la vidéo brute.
    if (!mediaFile || !isVideoFile) return;
    let alive = true;
    void readVideoFrame(mediaFile)
      .then((frame) => {
        if (alive) setStillFrame(frame);
      })
      .catch(() => {
        if (alive) setStillFrame(null);
      });
    return () => {
      alive = false;
    };
  }, [mediaFile, isVideoFile]);

  useEffect(() => {
    // Le lien vit dans la légende : il survit à l'export de l'image, et
    // le lecteur le rend en pastille cliquable. Le graver dans le canvas
    // en ferait un texte mort.
    // Une adresse tapée sans schéma (`devnet.africa`) est complétée ici :
    // le lecteur reçoit toujours une URL cliquable, même si le champ n'a
    // pas perdu le focus avant la publication.
    const caption = [textOf(layers), safeHttpUrl(link) ?? link.trim()]
      .filter(Boolean)
      .join("\n");
    onLayersChange?.(caption);
  }, [layers, link, onLayersChange]);

  useEffect(() => {
    if (!editingId) return;
    const frame = requestAnimationFrame(() => textRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [editingId]);

  // La taille de la scène suit la largeur réelle de l'élément.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setStageWidth(entry.contentRect.width);
      setStageHeight(entry.contentRect.height);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  function pointIn(event: { clientX: number; clientY: number }) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: clampPct(((event.clientX - rect.left) / rect.width) * 100),
      y: clampPct(((event.clientY - rect.top) / rect.height) * 100),
    };
  }

  function onStagePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    // Un appui dans le champ de texte est une saisie, pas un geste de scène.
    if ((event.target as HTMLElement).closest("textarea")) return;
    const point = pointIn(event);
    if (!point) return;

    if (drawing) {
      strokeRef.current = state.startStroke([point.x, point.y]);
      stageRef.current?.setPointerCapture(event.pointerId);
      return;
    }

    const id = (event.target as HTMLElement).closest<HTMLElement>("[data-layer-id]")?.dataset.layerId;
    const layer = id ? layers.find((item) => item.id === id) : undefined;
    if (id && layer && layer.kind !== "stroke") {
      dragRef.current = { id, dx: layer.x - point.x, dy: layer.y - point.y, moved: false };
      setSelectedId(id);
      stageRef.current?.setPointerCapture(event.pointerId);
      return;
    }
    // Un appui dans le vide désélectionne et referme les panneaux.
    setSelectedId(null);
    setEditingId(null);
  }

  function onStagePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const point = pointIn(event);
    if (!point) return;
    if (strokeRef.current) {
      state.extendStroke(strokeRef.current, [point.x, point.y]);
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    drag.moved = true;
    state.dragTo(drag.id, point.x + drag.dx, point.y + drag.dy);
  }

  function onStagePointerUp() {
    if (strokeRef.current) {
      strokeRef.current = null;
      endGesture();
      return;
    }
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (drag.moved) {
      endGesture();
      return;
    }
    // Un appui sans déplacement sur un texte ouvre sa saisie.
    const layer = layers.find((item) => item.id === drag.id);
    if (layer?.kind === "text") setEditingId(layer.id);
  }

  async function run(task: () => Promise<void>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await task();
      onClose();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  function publish() {
    if (busy) return;
    if (gif) {
      // Un GIF part en lien : le réencoder figerait l'animation.
      if (!onUseGif) return setError("Les GIF ne sont pas disponibles ici.");
      return run(async () => {
        await onUseGif(gif, audience);
      }, "La publication du GIF a échoué. Réessaie.");
    }
    if (!source && !audio && !layersPresent) return setError("Ajoute un texte, une photo, un audio ou un GIF.");
    if (audioOnly && audio) {
      const take = audio;
      return run(async () => {
        const file = await audioFileOf(take);
        const meta: StoryComposerMeta = {
          ...(take.kind === "music"
            ? { music: { title: take.title ?? "Musique", artist: take.artist ?? "" } }
            : {}),
        };
        await (onUseSource ?? onUse)(file, audience, meta);
      }, "La publication de l’audio a échoué. Réessaie.");
    }
    if (source?.kind === "video") {
      return run(async () => {
        const file = source.file ?? (await fileFromUrl(source.url, "statut.mp4"));
        /* Une vidéo recadrée, raccourcie ou muette n'est plus le fichier
           d'origine : elle est rendue, sinon le statut afficherait autre
           chose que ce qui a été choisi. Si le navigateur ne sait pas
           rendre, on publie le fichier tel quel plutôt que de bloquer. */
        const rendered = await renderEditedVideo(
          file,
          {
            crop,
            trimStart: videoEdit.trimStart,
            trimEnd: videoEdit.trimEnd,
            muted: videoEdit.muted,
            rotation,
            flipH,
            flipV,
            fit,
            zoom: ZOOMS[zoom] ?? 1,
          },
          (ratio, label) => setError(`${label}… ${Math.round(ratio * 100)} %`),
        );
        await (onUseSource ?? onUse)(rendered?.file ?? file, audience);
      }, "La publication de la vidéo a échoué. Réessaie.");
    }
    return run(async () => {
      const blob = await renderStageBlob({
        imageUrl: source?.url ?? null,
        background,
        filter,
        zoom,
        rotation,
        flipH,
        flipV,
        fit,
        crop,
        layers,
      });
      if (!blob) throw new Error("render");
      const file = new File([blob], `statut-${Date.now()}.webp`, { type: "image/webp" });
      const meta: StoryComposerMeta = {};
      if (audio) {
        meta.audio = {
          file: await audioFileOf(audio),
          kind: audio.kind,
          title: audio.title ?? (audio.kind === "music" ? "Musique" : "Note vocale"),
          artist: audio.artist ?? "",
        };
      }
      await onUse(file, audience, meta);
    }, "La publication a échoué. Réessaie.");
  }

  /** Le fichier audio à envoyer, même si seul son URL blob est disponible. */
  async function audioFileOf(take: NonNullable<typeof audio>): Promise<File> {
    if (take.file) return take.file;
    const response = await fetch(take.url);
    if (!response.ok) throw new Error("audio");
    const blob = await response.blob();
    return new File([blob], `${take.title ?? "audio"}.mp3`, { type: blob.type || "audio/mpeg" });
  }

  function addPickedSticker(sticker: StickerRowView) {
    const image = sticker.kind === "texte"
      ? null
      : sticker.dataUrl
        ? sticker.dataUrl
        : sticker.builtin
          ? houseStickerUrl(sticker.builtin)
          : `/api/stickers/${encodeURIComponent(sticker.id)}/asset`;
    state.addSticker({
      glyph: image ? "" : sticker.glyph,
      src: image ?? undefined,
      name: sticker.name,
    });
  }

  function pickMusic(track: MusicTrack) {
    setMusicOpen(false);
    setError(null);
    // Le fichier n'est téléchargé qu'au moment du choix : écouter une piste
    // ne remplit pas la scène tant qu'elle n'est pas retenue.
    void fetch(track.url)
      .then((response) => {
        if (!response.ok) throw new Error("music");
        return response.blob();
      })
      .then((blob) => {
        const file = new File([blob], `${track.id}.mp3`, { type: blob.type || "audio/mpeg" });
        setAudio({ url: URL.createObjectURL(file), file, kind: "music", title: track.title, artist: track.artist });
      })
      .catch(() => setError("Cet extrait de musique n’a pas pu être chargé."));
  }

  function importMusic(file: File, title: string) {
    setMusicOpen(false);
    setError(null);
    if (file.size > 8 * 1024 * 1024) {
      return setError("Audio trop lourd (8 Mo maximum).");
    }
    setAudio({ url: URL.createObjectURL(file), file, kind: "music", title, artist: "Ma musique" });
  }

  function rotatePhoto() {
    apply((current) => ({ ...current, rotation: (current.rotation + 90) % 360 }));
  }

  function resetPhoto() {
    apply((current) => ({
      ...current,
      rotation: 0,
      flipH: false,
      flipV: false,
      fit: "contain",
      zoom: 0,
      filter: 0,
      crop: { ...FULL_CROP },
    }));
  }

  /** Le recadrage est un changement annulable, comme le reste de la scène. */
  function applyEdit(edit: MediaEdit) {
    apply((current) => ({ ...current, crop: edit.crop }));
    setVideoEdit(edit);
  }

  const backgroundCss = source || gif
    ? "var(--color-void)"
    : `linear-gradient(145deg, var(${BACKGROUND_VARS[background][0]}), var(${BACKGROUND_VARS[background][1]}))`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Éditeur de statut"
      className="status-editor fixed inset-0 z-(--z-modal) flex flex-col"
      style={{ paddingTop: "var(--h-safe-top)", paddingBottom: "var(--h-safe-bottom)" }}
    >
      <header className="st-top">
        <button type="button" onClick={onClose} aria-label="Fermer l’éditeur" className="st-ib">
          <FxIcon name="x" size={22} />
        </button>
        <h2 className="disp">Nouveau statut</h2>
        <button type="button" className="st-ib" aria-label="Annuler" title="Annuler" disabled={!canUndo(history)} onClick={state.undo}>
          <Icon name="undo" size={19} />
        </button>
        <button type="button" className="st-ib" aria-label="Rétablir" title="Rétablir" disabled={!canRedo(history)} onClick={state.redo}>
          <Icon name="undo" size={19} className="st-redo" />
        </button>
      </header>

      <div className="status-editor__body">
        <div className="status-editor__left">
      <div className="status-editor__main">
        <div className="status-editor__stage-wrap">
          <StatusComposerStage
            stageRef={stageRef}
            textRef={textRef}
            layers={layers}
            filter={filter}
            zoom={zoom}
            backgroundCss={backgroundCss}
            imageUrl={isPhoto ? source.url : null}
            /* Le fichier et la scène ne partagent pas le même tarissement.
               Chrome d'ordinateur ne décode pas un .mov HEVC, et n'en
               dessine alors que le noir : l'aperçu semblait ne rien
               afficher. La surface de la scène affiche une image tirée du
               fichier, ce qui passe par le décodeur fiable — le même qui
               prépare la vidéo à l'envoi. La publication, elle, garde la
               vidéo entière : l'aperçu est une image, pas une conversion. */
            videoUrl={isVideo ? source.url : null}
            posterUrl={isVideo ? stillFrame : null}
            gifUrl={gif?.url ?? null}
            gifAlt={gif?.alt ?? ""}
            audioUrl={audio?.url ?? null}
            audioKind={audio?.kind ?? null}
            audioTitle={audio ? (audio.kind === "music" ? `${audio.title ?? "Musique"}${audio.artist ? ` — ${audio.artist}` : ""}` : "Note vocale") : undefined}
            mediaSize={measuredSize}
            crop={crop}
            rotation={rotation}
            flipH={flipH}
            flipV={flipV}
            fit={fit}
            empty={!gif && !source && !audio && layers.length === 0}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
            interactive
            drawing={drawing}
            selectedId={selectedId}
            editingId={editingId}
            onTextChange={state.typeText}
            onTextDone={state.finishText}
            onPointerDown={onStagePointerDown}
            onPointerMove={onStagePointerMove}
            onPointerUp={onStagePointerUp}
            onEmptyText={state.addText}
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="st-alert">
          {error}
        </p>
      ) : null}

      <StatusComposerContext
        tool={drawing ? "draw" : "move"}
        onStopDrawing={() => setDrawing(false)}
        penColor={penColor}
        onPenColor={setPenColor}
        penWidth={penWidth}
        onPenWidth={setPenWidth}
        selectedText={selectedText}
        onPatchText={state.patchSelectedText}
        selectedSticker={selected?.kind === "sticker" ? selected : null}
        onStickerScale={(scale) => state.patchSelectedSticker({ scale })}
        hasSelection={Boolean(selected)}
        onRemoveSelected={state.removeSelected}
        photoOpen={photoOpen}
        hasPhoto={isPhoto}
        rotation={rotation}
        flipH={flipH}
        flipV={flipV}
        fit={fit}
        zoom={zoom}
        filter={filter}
        onRotate={rotatePhoto}
        onFlipH={() => apply((s) => ({ ...s, flipH: !s.flipH }))}
        onFlipV={() => apply((s) => ({ ...s, flipV: !s.flipV }))}
        onFit={() => apply((s) => ({ ...s, fit: s.fit === "cover" ? "contain" : "cover" }))}
        onZoom={() => apply((s) => ({ ...s, zoom: (s.zoom + 1) % ZOOMS.length }))}
        onFilter={() => apply((s) => ({ ...s, filter: (s.filter + 1) % FILTERS.length }))}
        onResetPhoto={resetPhoto}
      />

      {linkOpen ? (
        <div className="st-link">
          <FxIcon name="link" size={19} />
          <input
            value={link}
            onChange={(event) => setLink(event.target.value.slice(0, 2048))}
            onBlur={() => {
              const normalized = safeHttpUrl(link);
              if (normalized) setLink(normalized);
            }}
            aria-label="Lien du statut"
            placeholder="https://exemple.com"
            inputMode="url"
            autoComplete="url"
          />
          <button type="button" onClick={() => setLinkOpen(false)} aria-label="Fermer le champ lien" className="st-ib">
            <FxIcon name="check" size={20} />
          </button>
        </div>
      ) : null}
        </div>

      <StatusComposerFooter
        audience={audience}
        onAudience={setAudience}
        mediaReason={mediaReason}
        isPhoto={isPhoto}
        hasGif={Boolean(gif)}
        hasSource={Boolean(source)}
        hasSticker={hasSticker}
        hasAudio={Boolean(audio)}
        audioOnly={audioOnly}
        audioLabel={
          audio
            ? audio.kind === "music"
              ? `${audio.title ?? "Musique"}${audio.artist ? ` — ${audio.artist}` : ""}`
              : "Note vocale"
            : undefined
        }
        onRemoveAudio={() => setAudio(null)}
        link={link}
        linkOpen={linkOpen}
        photoOpen={photoOpen}
        background={background}
        drawing={drawing}
        onMedia={() => mediaInput.current?.click()}
        onVoice={() => {
          setMusicOpen(false);
          setPickerOpen(false);
          setVoiceOpen(true);
        }}
        onMusic={() => {
          setVoiceOpen(false);
          setPickerOpen(false);
          setMusicOpen(true);
        }}
        onStickers={() => setPickerOpen(true)}
        onGif={() => setGifPickerOpen(true)}
        onRemoveMedia={removeMedia}
        onText={state.addText}
        onDraw={() => {
          setSelectedId(null);
          setDrawing((on) => !on);
        }}
        onLink={() => {
          setPhotoOpen(false);
          setLinkOpen((open) => !open);
        }}
        onPhotoTools={() => {
          setDrawing(false);
          setLinkOpen(false);
          setSelectedId(null);
          setPhotoOpen((open) => !open);
        }}
        onBackground={(index) => apply((s) => ({ ...s, background: index }))}
        onCrop={() => {
          setDrawing(false);
          setLinkOpen(false);
          setSelectedId(null);
          setPhotoOpen(false);
          setCropperOpen(true);
        }}
        hasVideo={isVideo}
      >
        <button
          type="button"
          onClick={publish}
          disabled={busy || !canPublish}
          // Le libellé accessible reste « Publier » pendant l'envoi : c'est un
          // état, pas un autre bouton ; l'attente est dite par aria-busy.
          aria-label="Publier"
          aria-busy={busy || undefined}
          title={canPublish ? undefined : "Ajoute un texte, une photo ou un GIF"}
          className="btn pri st-go"
        >
          {busy ? "Envoi…" : "Publier"}
        </button>
      </StatusComposerFooter>
      </div>

      {source?.file ? (
        <MediaCropper
          open={cropperOpen}
          file={source.file}
          kind={source.kind}
          initial={{
            crop,
            trimStart: videoEdit.trimStart,
            trimEnd: videoEdit.trimEnd,
            muted: videoEdit.muted,
          }}
          onCancel={() => setCropperOpen(false)}
          onConfirm={(edit) => {
            applyEdit(edit);
            setCropperOpen(false);
          }}
        />
      ) : null}

      <input
        ref={mediaInput}
        type="file"
        accept="image/*,video/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="Joindre un média au statut"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) replaceSource(file);
        }}
      />
      <GifPicker
        open={gifPickerOpen}
        onClose={() => setGifPickerOpen(false)}
        onPick={pickGif}
      />
      {voiceOpen ? (
        <div className="st-voice" role="dialog" aria-label="Note vocale">
          <VoiceBar
            onClose={() => setVoiceOpen(false)}
            onSend={(note) => {
              setVoiceOpen(false);
              setError(null);
              setAudio({ url: URL.createObjectURL(note.file), file: note.file, kind: "voice", title: "Note vocale" });
            }}
          />
        </div>
      ) : null}
      <MusicPicker
        open={musicOpen}
        onClose={() => setMusicOpen(false)}
        onPick={pickMusic}
        onFile={importMusic}
      />
      <StickerGifPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onGif={(picked) => {
          pickGif(picked);
          setPickerOpen(false);
        }}
        onSticker={addPickedSticker}
      />
    </div>,
    document.body,
  );
}
