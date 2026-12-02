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
  "sun", "moon", "gif", "video", "pause", "volume", "volume-off",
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
function weightOf(strokeWidth: number, fill: string): IconWeight {
  /* La charte retient la famille **pleine** : « formes remplies, aucun
     contour ». Une icône au trait fin est une icône mal résolue à 16 px —
     ses deux brins se collent et donnent de la bouillie. La forme pleine
     reste nette, et elle survit au redimensionnement. Toute l'app passe
     donc en `fill`, quel que soit le `strokeWidth` de l'écran appelant. */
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
        weight={weightOf(strokeWidth, fill)}
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      />
    );
  }
  return (
    <SectionIcon
      name={name}
      size={size}
      strokeWidth={strokeWidth}
      fill={fill}
      className={`shrink-0 ${className}`}
    />
  );
}
