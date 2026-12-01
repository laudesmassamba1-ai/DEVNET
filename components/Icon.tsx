/**
 * Point d'entrée unique des icônes.
 *
 * Une seule famille : Lucide Icons (ISC), servie par
 * `components/icons/lucide-map.ts`. Aucun écran n'importe une icône
 * directement, donc changer de bibliothèque ne demande qu'un fichier.
 * Les noms sans correspondance retombent sur l'ancien jeu dessiné.
 *
 * `ICON_NAMES` reste la liste publique : les écrans, les réglages et les
 * bases de données enregistrent des noms, pas des composants.
 */
import { LUCIDE } from "./icons/lucide-map";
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
  const Glyph = LUCIDE[name];
  if (Glyph) {
    return (
      <Glyph
        size={size}
        strokeWidth={strokeWidth}
        fill={fill}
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
