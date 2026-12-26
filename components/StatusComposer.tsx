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

type ComposerProps = {
  open: boolean;
  onClose: () => void;
  /** Média déjà joint (reprise d'un brouillon). */
  initialMedia?: { url: string; kind: "image" | "video"; name?: string } | null;
  /** Fichier choisi avant l'ouverture. */
  sourceFile?: File | null;
  onUse: (file: File, audience: StoryAudience) => void | Promise<void>;
  onUseSource?: (file: File, audience: StoryAudience) => void | Promise<void>;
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
    snapshot, source, gif, error, setError, selectedId, setSelectedId, selected,
    selectedText, editingId, setEditingId, drawing, setDrawing, penColor,
    setPenColor, penWidth, setPenWidth, audience, setAudience, history, apply,
    pickGif, removeMedia, replaceSource, endGesture, link, setLink,
  } = state;
  const { layers, filter, background, zoom, rotation, flipH, flipV, fit, crop } = snapshot;

  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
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
  const canPublish = Boolean(gif || source || hasContent(layers));
  const mediaReason = isVideo
    ? "Une vidéo part sans retouche : pas de dessin, de sticker ni de filtre."
    : gif
      ? "Un GIF part animé, sans retouche."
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
    if (!source && !hasContent(layers)) return setError("Ajoute un texte, une photo ou un GIF.");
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
      await onUse(file, audience);
    }, "La publication a échoué. Réessaie.");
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
      <header className="status-bar">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l’éditeur"
          className="status-bar__close"
        >
          <Icon name="close" size={18} />
          <span className="hidden sm:inline">Fermer</span>
        </button>

        <div className="status-bar__title">
          <span>Nouveau statut</span>
          <small>Visible 24 h · Audience au choix</small>
        </div>

        <div className="status-bar__history">
          <button
            type="button"
            aria-label="Annuler"
            title="Annuler"
            disabled={!canUndo(history)}
            onClick={state.undo}
          >
            <Icon name="undo" size={17} />
          </button>
          <button
            type="button"
            aria-label="Rétablir"
            title="Rétablir"
            disabled={!canRedo(history)}
            onClick={state.redo}
          >
            <Icon name="redo" size={17} />
          </button>
        </div>

        <button
          type="button"
          onClick={publish}
          disabled={busy || !canPublish}
          // Le libelle reste « Publier » pendant l'envoi : c'est un etat
          // visuel, pas un autre bouton ; l'attente est dite par aria-busy.
          aria-label="Publier"
          aria-busy={busy || undefined}
          title={canPublish ? undefined : "Ajoute un texte, une photo ou un GIF"}
          className={`status-bar__publish ${canPublish ? "is-ready" : ""}`}
        >
          {busy ? <Icon name="refresh" size={16} /> : <Icon name="send" size={15} />}
          <span>{busy ? "Envoi" : "Publier"}</span>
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
            mediaSize={measuredSize}
            crop={crop}
            rotation={rotation}
            flipH={flipH}
            flipV={flipV}
            fit={fit}
            empty={!gif && !source && layers.length === 0}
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
        <p role="alert" className="px-4 pb-1 text-center text-sm text-danger">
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
        <div className="status-linkbar">
          <Icon name="link" size={15} className="shrink-0 text-chalk-3" />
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
            className="status-linkbar__input"
          />
          <button
            type="button"
            onClick={() => setLinkOpen(false)}
            aria-label="Fermer le champ lien"
            className="status-linkbar__close"
          >
            <Icon name="check" size={15} />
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
        link={link}
        linkOpen={linkOpen}
        photoOpen={photoOpen}
        background={background}
        drawing={drawing}
        onMedia={() => mediaInput.current?.click()}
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
      />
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
