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
import { Icon } from "@/components/Icon";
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
      <div className="status-context flex flex-wrap items-center gap-1.5 border-t border-line-2 bg-surface/95 px-3 py-1.5" role="group" aria-label="Réglages du dessin">
        <div className="flex items-center gap-1">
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
        <div className="flex flex-1 items-center gap-1.5">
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
          className="min-h-(--h-tap) rounded-(--radius-chip) bg-signal/15 px-3 text-12 font-semibold text-signal"
        >
          Terminer
        </button>
      </div>
    );
  }

  if (photoOpen) {
    return (
      <div className="status-context flex flex-wrap items-center gap-1.5 border-t border-line-2 bg-surface/95 px-3 py-1.5" role="group" aria-label="Retouche de la photo">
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
          className="min-h-9 rounded-(--radius-chip) border border-line-3 px-3 text-12 font-semibold text-chalk-2 disabled:opacity-40"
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
      <div className="status-context flex flex-wrap items-center gap-1.5 border-t border-line-2 bg-surface/95 px-3 py-1.5" role="group" aria-label="Réglages du sticker">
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
      <div className="status-context flex flex-wrap items-center gap-1.5 border-t border-line-2 bg-surface/95 px-3 py-1.5" role="group" aria-label="Réglages du texte">
        <Setting
          label={TEXT_SIZE_LABEL[selectedText.size]}
          hint="Taille"
          icon="grid"
          active={selectedText.size > 0}
          onClick={() => props.onPatchText({ size: (selectedText.size + 1) % TEXT_SIZE_LABEL.length })}
        />
        <Setting
          label={INK_LABEL[selectedText.color]}
          hint="Couleur"
          icon="sun"
          active={selectedText.color > 0}
          onClick={() => props.onPatchText({ color: (selectedText.color + 1) % INK_VARS.length })}
        />
        <Setting
          label={ALIGN_LABEL[selectedText.align]}
          hint="Alignement"
          icon="align"
          active={selectedText.align !== 1}
          onClick={() => props.onPatchText({ align: ((selectedText.align + 1) % 3) as Align })}
        />
        <Setting
          label={selectedText.pill ? "Pastille" : "Nu"}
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
      <div className="status-context flex justify-end border-t border-line-2 bg-surface/95 px-3 py-1.5">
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
      className="status-delete"
    >
      <Icon name="trash" size={14} />
      <span className="status-delete__label">Supprimer</span>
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
  hasSource: boolean;
  hasSticker: boolean;
  link: string;
  linkOpen: boolean;
  background: number;
  drawing: boolean;
  photoOpen: boolean;
  onMedia: () => void;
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
};

/** Pied de page : audience, gestes d'ajout, puis les styles. */
export function StatusComposerFooter(props: FooterProps) {
  const layerDisabled = Boolean(props.mediaReason);
  const layerTitle = props.mediaReason;
  const styleLocked = props.hasSource || props.hasGif;

  return (
    <footer className="status-dock">
      <div className="status-dock__heading">
        <span className="status-dock__kicker">Atelier</span>
        <p className="status-dock__heading-title">Compose ton statut</p>
        <p className="status-dock__heading-text">
          Une photo ou un fond, un mot, puis les outils.
        </p>
      </div>

      <div className="status-dock__top">
        <span className="status-dock__caption">Audience</span>
        <div role="radiogroup" aria-label="Qui peut voir ce statut" className="status-audience">
          {([
            ["public", "Public"],
            ["followers", "Abonnés"],
            ["private", "Moi"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={props.audience === value}
              onClick={() => props.onAudience(value)}
              className={`status-audience__pill ${props.audience === value ? "is-active" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="status-tools">
        <ToolItem label="Média" icon="image" onClick={props.onMedia} />
        <ToolItem label="Texte" icon="text" onClick={props.onText} />
        <ToolItem
          label="Dessin"
          icon="pen"
          active={props.drawing}
          disabled={layerDisabled}
          title={layerTitle ?? "Dessiner sur le statut"}
          onClick={props.onDraw}
        />
        <ToolItem
          label="GIF"
          icon="gif"
          active={props.hasGif}
          disabled={props.hasSource}
          title={props.hasSource ? "Un GIF ne se pose pas sur une vidéo" : "Choisir un GIF animé"}
          onClick={props.onGif}
        />
        <ToolItem
          label="Stickers"
          icon="sticker"
          active={props.hasSticker}
          disabled={layerDisabled}
          title={layerTitle ?? "Poser un sticker"}
          onClick={props.onStickers}
        />
        <ToolItem
          label="Lien"
          icon="link"
          active={props.linkOpen || props.link.trim().length > 0}
          title="Ajouter un lien cliquable"
          onClick={props.onLink}
        />
        <ToolItem
          label="Retouche"
          icon="crop"
          active={props.photoOpen}
          disabled={!props.isPhoto}
          title={props.isPhoto ? "Rotation, miroir, filtres" : "Ajoute une photo pour la retoucher"}
          onClick={props.onPhotoTools}
        />
        <ToolItem
          label={props.hasVideo ? "Montage" : "Cadrage"}
          icon={props.hasVideo ? "video" : "crop"}
          active={false}
          disabled={!props.hasSource}
          title={
            props.hasVideo
              ? "Découper le début, la fin, le son"
              : props.isPhoto
                ? "Choisir la partie visible de la photo"
                : "Ajoute une photo ou une vidéo pour la cadrer"
          }
          onClick={props.onCrop}
        />
      </div>

      <div className="status-backgrounds">
        <span className="status-backgrounds__caption">Fond</span>
        <div
          className="status-backgrounds__list"
          role="group"
          aria-label="Fond du statut"
        >
          {BACKGROUND_VARS.map(([from, to], index) => (
            <button
              key={from}
              type="button"
              aria-label={`Fond du statut n°${index + 1}`}
              aria-pressed={props.background === index}
              disabled={styleLocked}
              onClick={() => props.onBackground(index)}
              className={`status-bg ${props.background === index ? "is-active" : ""}`}
            >
              <span
                aria-hidden="true"
                style={{ background: `linear-gradient(145deg, var(${from}), var(${to}))` }}
              />
            </button>
          ))}
        </div>
      </div>

      {styleLocked ? (
        <p className="status-dock__note">
          Le fond est remplacé par le média.
          <button type="button" onClick={props.onRemoveMedia}>
            Retirer le média
          </button>
        </p>
      ) : null}
      {layerTitle ? <p className="status-dock__note">{layerTitle}</p> : null}
    </footer>
  );
}
