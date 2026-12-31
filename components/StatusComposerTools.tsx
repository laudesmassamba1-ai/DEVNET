"use client";

/**
 * Barres sous la scène. Une seule rangée de réglages change selon l'outil :
 * dessin (couleur, épaisseur), texte sélectionné (taille, couleur,
 * alignement, pastille), retouche photo (rotation, miroirs, cadrage, filtre).
 *
 * Les stickers et les GIF partagent **un seul** bouton : le sélecteur
 * s'ouvre sur les stickers et bascule vers les GIF, au lieu de proposer
 * deux entrées qui font la même chose.
 */
import type { ReactNode } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { SlideMark } from "@/components/flamme/SlideMark";
import { Setting, Swatch, ToolItem } from "@/components/StatusComposerControls";
import {
  ALIGN_LABEL,
  BACKGROUND_VARS,
  FILTERS,
  INK_LABEL,
  INK_VARS,
  PEN_COLORS,
  STROKE_LABEL,
  TEXT_SIZE_LABEL,
  ZOOM_LABEL,
  type Align,
  type ImageFit,
  type StickerLayer,
  type TextLayer,
} from "@/lib/status-editor-model";

export type ContextProps = {
  tool: "move" | "draw";
  onStopDrawing: () => void;
  penColor: number;
  onPenColor: (index: number) => void;
  penWidth: number;
  onPenWidth: (index: number) => void;
  selectedText: TextLayer | null;
  onPatchText: (patch: Partial<TextLayer>) => void;
  selectedSticker: StickerLayer | null;
  onStickerScale: (scale: number) => void;
  hasSelection: boolean;
  onRemoveSelected: () => void;
  /** Panneau de retouche photo ouvert. */
  photoOpen: boolean;
  hasPhoto: boolean;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  fit: ImageFit;
  zoom: number;
  filter: number;
  onRotate: (quarterTurns: number) => void;
  onFlipH: () => void;
  onFlipV: () => void;
  onFit: () => void;
  onZoom: () => void;
  onFilter: () => void;
  onResetPhoto: () => void;
};

/** Réglages du contexte courant : dessin, texte, photo ou rien. */
export function StatusComposerContext(props: ContextProps) {
  const { tool, selectedText, photoOpen } = props;

  if (tool === "draw") {
    return (
      <div className="st-ctx" role="group" aria-label="Réglages du dessin">
        <div className="st-inks">
          {PEN_COLORS.map((index) => (
            <Swatch
              key={index}
              label={INK_LABEL[index]}
              cssVar={INK_VARS[index]}
              selected={props.penColor === index}
              onClick={() => props.onPenColor(index)}
            />
          ))}
        </div>
        <div className="st-inks">
          {STROKE_LABEL.map((label, index) => (
            <Setting
              key={label}
              label={label}
              hint="Épaisseur"
              icon="pen"
              active={props.penWidth === index}
              onClick={() => props.onPenWidth(index)}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={props.onStopDrawing}
          className="btn soft"
        >
          Terminer
        </button>
      </div>
    );
  }

  if (photoOpen) {
    return (
      <div className="st-ctx" role="group" aria-label="Retouche de la photo">
        <Setting
          label="Pivoter"
          hint="Rotation à droite"
          icon="refresh"
          disabled={!props.hasPhoto}
          onClick={() => props.onRotate(1)}
        />
        <Setting
          label="Miroir"
          hint="Retourner horizontalement"
          icon="align"
          active={props.flipH}
          disabled={!props.hasPhoto}
          onClick={props.onFlipH}
        />
        <Setting
          label="Vertical"
          hint="Retourner verticalement"
          icon="align"
          active={props.flipV}
          disabled={!props.hasPhoto}
          onClick={props.onFlipV}
        />
        <Setting
          label={props.fit === "cover" ? "Remplir" : "Entier"}
          hint="Cadrage"
          icon="crop"
          active={props.fit === "contain"}
          disabled={!props.hasPhoto}
          onClick={props.onFit}
        />
        <Setting
          label={`Zoom ${ZOOM_LABEL[props.zoom]}`}
          hint="Zoom"
          icon="crop"
          active={props.zoom > 0}
          disabled={!props.hasPhoto}
          onClick={props.onZoom}
        />
        <Setting
          label={FILTERS[props.filter].label}
          hint="Filtre"
          icon="filter"
          active={props.filter > 0}
          disabled={!props.hasPhoto}
          onClick={props.onFilter}
        />
        <button
          type="button"
          onClick={props.onResetPhoto}
          disabled={!props.hasPhoto}
          className="btn soft"
        >
          Réinitialiser
        </button>
      </div>
    );
  }

  if (props.selectedSticker) {
    const scale = props.selectedSticker.scale ?? 1;
    const index = scale <= 0.8 ? 0 : scale >= 1.2 ? 2 : 1;
    return (
      <div className="st-ctx" role="group" aria-label="Réglages du sticker">
        <Setting
          label={["Petit", "Moyen", "Grand"][index]}
          hint="Taille du sticker"
          icon="sticker"
          active={index !== 1}
          onClick={() => props.onStickerScale([0.7, 1, 1.4][(index + 1) % 3])}
        />
        <DeleteButton onClick={props.onRemoveSelected} />
      </div>
    );
  }

  if (selectedText) {
    return (
      <div className="st-ctx" role="group" aria-label="Réglages du texte">
        <Setting
          label={TEXT_SIZE_LABEL[selectedText.size]}
          hint="Taille"
          icon="text"
          active={selectedText.size > 0}
          onClick={() => props.onPatchText({ size: (selectedText.size + 1) % TEXT_SIZE_LABEL.length })}
        />
        <div className="st-inks">
          {INK_VARS.map((ink, index) => (
            <Swatch
              key={ink}
              label={INK_LABEL[index]}
              cssVar={ink}
              selected={selectedText.color === index}
              onClick={() => props.onPatchText({ color: index })}
            />
          ))}
        </div>
        <Setting
          label={ALIGN_LABEL[selectedText.align]}
          hint="Alignement"
          icon="align"
          active={selectedText.align !== 1}
          onClick={() => props.onPatchText({ align: ((selectedText.align + 1) % 3) as Align })}
        />
        <Setting
          label="Fond"
          hint="Fond du texte"
          icon="droplet"
          active={selectedText.pill}
          onClick={() => props.onPatchText({ pill: !selectedText.pill })}
        />
        <DeleteButton onClick={props.onRemoveSelected} />
      </div>
    );
  }

  if (props.hasSelection) {
    return (
      <div className="st-ctx">
        <DeleteButton onClick={props.onRemoveSelected} />
      </div>
    );
  }

  return null;
}

function DeleteButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Supprimer le calque sélectionné"
      title="Supprimer"
      className="st-ib st-del"
    >
      <FxIcon name="trash" size={19} />
    </button>
  );
}

export type FooterProps = {
  audience: string;
  onAudience: (value: "public" | "followers" | "private") => void;
  /** Raison d'un média qui ne se retouche pas (vidéo, GIF), sinon `undefined`. */
  mediaReason?: string;
  isPhoto: boolean;
  hasGif: boolean;
  /** Une vidéo est posée : elle ne se recadre pas, contrairement à une photo. */
  hasVideo?: boolean;
  hasAudio?: boolean;
  /** Un audio seul, sans photo ni texte : les calques sont verrouillés. */
  audioOnly?: boolean;
  audioLabel?: string;
  onRemoveAudio?: () => void;
  hasSource: boolean;
  hasSticker: boolean;
  link: string;
  linkOpen: boolean;
  background: number;
  drawing: boolean;
  photoOpen: boolean;
  onMedia: () => void;
  onVoice: () => void;
  onMusic: () => void;
  onStickers: () => void;
  /** Ouvre directement la bibliothèque de GIF. */
  onGif: () => void;
  onRemoveMedia: () => void;
  onText: () => void;
  onDraw: () => void;
  onLink: () => void;
  onBackground: (index: number) => void;
  onPhotoTools: () => void;
  /** Ouvre le recadrage d'une photo ou le découpage d'une vidéo. */
  onCrop: () => void;
  /** Le bouton qui publie. */
  children?: ReactNode;
};

const AUDIENCES = [
  ["public", "Public"],
  ["followers", "Abonnés"],
  ["private", "Moi"],
] as const;

/** Ce qu'on pose sur la scène, son fond, qui le verra. */
export function StatusComposerFooter(props: FooterProps) {
  const layerDisabled = Boolean(props.mediaReason);
  const layerTitle = props.mediaReason;
  const styleLocked = props.hasSource || props.hasGif || props.audioOnly;

  return (
    <footer className="st-dock">
      {/* Un outil n'apparaît que s'il peut servir : la retouche et le cadrage
          viennent avec le média, au lieu d'attendre éteints. */}
      <div className="st-tools-wrap">
      <div className="st-tools" role="group" aria-label="Ajouter au statut">
        <ToolItem label="Photo" tone={2} icon="image" title="Photo ou vidéo" onClick={props.onMedia} />
        <ToolItem label="Voix" tone={6} icon="mic" title="Enregistrer une note vocale" onClick={props.onVoice} />
        <ToolItem label="Musique" tone={5} icon="volume" title="Ajouter un extrait de musique" onClick={props.onMusic} />
        {props.isPhoto ? (
          <ToolItem label="Retouche" tone={1} icon="filter" active={props.photoOpen} title="Rotation, miroir, filtres" onClick={props.onPhotoTools} />
        ) : null}
        {props.hasSource ? (
          <ToolItem
            label={props.hasVideo ? "Montage" : "Cadrage"}
            tone={4}
            icon={props.hasVideo ? "video" : "crop"}
            title={props.hasVideo ? "Découper le début, la fin, le son" : "Choisir la partie visible de la photo"}
            onClick={props.onCrop}
          />
        ) : null}
        <ToolItem label="Texte" tone={4} icon="text" disabled={layerDisabled} title={layerTitle} onClick={props.onText} />
        <ToolItem label="Dessin" tone={1} icon="pen" active={props.drawing} disabled={layerDisabled} title={layerTitle} onClick={props.onDraw} />
        <ToolItem label="Stickers" tone={6} icon="sticker" active={props.hasSticker} disabled={layerDisabled} title={layerTitle} onClick={props.onStickers} />
        <ToolItem label="GIF" tone={5} icon="gif" active={props.hasGif} disabled={props.hasSource} onClick={props.onGif} />
        <ToolItem label="Lien" tone={3} icon="link" active={props.linkOpen || props.link.trim().length > 0} onClick={props.onLink} />
      </div>
      </div>

      {props.hasAudio && props.audioLabel && props.onRemoveAudio && !props.audioOnly ? (
        <p className="st-note st-audio-note">
          <span aria-hidden="true">♫</span> {props.audioLabel}
          <button type="button" onClick={props.onRemoveAudio}>Retirer la musique</button>
        </p>
      ) : null}
      {styleLocked ? (
        <p className="st-note">
          {layerTitle ?? "Le média remplace le fond."}
          <button type="button" onClick={props.onRemoveMedia}>Retirer le média</button>
        </p>
      ) : (
        <div className="st-bgs" role="group" aria-label="Fond du statut">
          {BACKGROUND_VARS.map(([from], index) => (
            <button
              key={from}
              type="button"
              aria-label={`Fond du statut n°${index + 1}`}
              aria-pressed={props.background === index}
              onClick={() => props.onBackground(index)}
              style={{ background: `var(${from})` }}
            />
          ))}
        </div>
      )}

      <div className="st-end">
        <div role="radiogroup" aria-label="Qui peut voir ce statut" className="st-who">
          <SlideMark on={props.audience} tone="var(--tx)" />
          {AUDIENCES.map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={props.audience === value} onClick={() => props.onAudience(value)}>
              {label}
            </button>
          ))}
        </div>
        {props.children}
      </div>
    </footer>
  );
}
