"use client";

/**
 * Point d'entrée unique des icônes.
 *
 * Une seule famille : Phosphor Icons (MIT), servie par
 * `components/icons/phosphor-map.ts`. Aucun écran n'importe une icône
 * directement, donc changer de bibliothèque ne demande qu'un fichier.
 * Les noms sans correspondance retombent sur le sprite Équerre.
 *
 * `strokeWidth` reste l'API des écrans (elle est dans le code depuis des
 * centaines d'appels) : elle est traduite en `weight` Phosphor, la graisse
 * étant ce que Phosphor sait faire. Un trait fin devient « light », un
 * trait épais devient « bold », et `fill="currentColor"` devient « fill ».
 *
 * `ICON_NAMES` reste la liste publique : les écrans, les réglages et les
 * bases de données enregistrent des noms, pas des composants.
 */
import { PHOSPHOR } from "./icons/phosphor-map";
import type { GlyphName } from "./icons/equerre";
import type { IconWeight } from "@phosphor-icons/react";
import { SectionIcon } from "./SectionIcon";

export const ICON_NAMES = [
  "feed", "home", "groups", "users", "messages", "profile", "search",
  "notifications", "settings", "help", "logout", "dots", "activity",
  "wrench", "shield", "folder", "file-text",
  "like", "heart", "comment", "reply", "share", "repost", "refresh", "bookmark", "follow", "send",
  "plus", "close", "check", "check-double", "edit", "trash", "copy", "link",
  "download", "image", "eye", "eye-off", "arrow-left",
  "chevron-down", "chevron-left", "chevron-right", "menu", "compass",
  "code", "terminal", "branch", "command", "hash", "package", "server",
  "bolt", "layers", "grid", "cursor", "keyboard", "file", "stop", "play",
  "pin", "star", "verified", "globe", "lock", "flame", "trophy", "chart",
  "medal", "fork", "target", "info", "flag", "smile", "droplet", "align",
  "sun", "moon", "gif", "video", "video-off", "phone", "phone-off",
  "expand", "compress", "pip",
  "mic", "mic-off", "screen", "pause", "volume", "volume-off",
  "studio", "execute", "sticker",
  "undo", "redo", "text", "pen", "crop", "filter",
] as const;

export type IconName = (typeof ICON_NAMES)[number];
export type IconSize = 9 | 11 | 12 | 14 | 16 | 18 | 20 | 22 | 24;

export function isIconName(value: string | null | undefined): value is IconName {
  return (ICON_NAMES as readonly string[]).includes(value ?? "");
}

export function asIconName(
  value: string | null | undefined,
  fallback: IconName,
): IconName {
  return isIconName(value) ? value : fallback;
}

/** Épaisseur demandée -> graisse Phosphor. */
function weightOf(strokeWidth: number, fill: string, size: number, name: string): IconWeight {
  /* La charte retient la famille **pleine** — « formes remplies, aucun
     contour » — pour les icônes de **15 à 19 px** (§4). C'est à cette
     taille que le remplissage se tient : une forme pleine garde son
     intérieur lisible.

     En dessous, le remplissage **se bouche** : une icône « copier » de
     11 px, deux rectangles qui se chevauchent, devient un bloc plein —
     la bouillie de pixels que la charte refuse. Sous 14 px, on garde donc
     un trait **gras** : la forme reste découpée, donc lisible, sans
     devenir un carré d'encre.

     Ce n'est pas un compromis sur la règle : la règle vise les icônes de
     la barre et des actions (15-19 px), pas les micro-glyphes en ligne.
     La taille fait partie du dessin, pas seulement de l'échelle. */
  if (fill !== "none" && fill !== "") return "fill";
  /* `strokeWidth` est l'API historique des écrans. Un appel qui demande
     explicitement un trait épais (≥ 2) ou fin (≤ 1,2) doit se voir dans
     la graisse Phosphor : sinon le paramètre est un mensonge et deux
     états visuels rendent le même dessin. La valeur par défaut (1,7)
     garde la famille pleine de la charte. */
  if (strokeWidth >= 2) return "bold";
  if (strokeWidth > 0 && strokeWidth <= 1.2) return "light";
  /* Un `+` n'est pas une forme à remplir : c'est un symbole. En famille
     pleine, le Plus de Phosphor devient un **carré arrondi évidé** d'un
     `+` — un carreau d'encre, pas une croix. Il se lit en trait **gras** :
     deux barres franches. Même exception pour le `-` et le `×`, ses frères
     de symbole. */
  if (name === "plus" || name === "minus" || name === "x" || name === "close") return "bold";
  if (size < 14) return "bold";
  return "fill";
}

export function Icon({
  name,
  size = 16,
  className = "",
  strokeWidth = 1.7,
  fill = "none",
}: {
  name: IconName;
  size?: IconSize | number;
  className?: string;
  strokeWidth?: number;
  fill?: string;
}) {
  const Glyph = PHOSPHOR[name];
  if (Glyph) {
    return (
      <Glyph
        size={size}
        weight={weightOf(strokeWidth, fill, typeof size === "number" ? size : 16, name)}
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      />
    );
  }
  return (
    <SectionIcon
      name={name as GlyphName}
      size={size}
      strokeWidth={strokeWidth}
      fill={fill}
      className={`shrink-0 ${className}`}
    />
  );
}
