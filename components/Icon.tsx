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
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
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
  "undo", "redo", "text", "pen", "crop", "filter", "calendar",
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

/**
 * Les noms historiques qui ont leur dessin dans la maquette. Les deux
 * familles se croisaient sur un même écran, l'une pleine et l'autre au
 * trait : le tracé de la maquette passe d'abord.
 */
const MAQUETTE: Partial<Record<string, FxIconName>> = {
  home: "house", feed: "house", search: "search", plus: "plus", groups: "users",
  profile: "user", follow: "user", notifications: "bell", messages: "msg",
  comment: "msg", send: "send", repost: "repost", bookmark: "bookmark", share: "share",
  phone: "phone", video: "video", mic: "mic", sticker: "sticker", image: "image",
  camera: "camera", file: "file", code: "code", play: "play", pause: "pause",
  "arrow-left": "back", "chevron-left": "back", close: "x", x: "x", hash: "hash",
  check: "check", star: "star", fork: "fork", settings: "settings", link: "link",
  edit: "edit", heart: "heart", like: "heart", award: "award", sun: "sun", moon: "moon",
  flame: "flame", bolt: "zap", eye: "eye", lock: "lock", activity: "timer", chart: "trend", calendar: "cal",
  trash: "trash", shield: "shield", flag: "flag", help: "help", logout: "logout", reply: "reply", copy: "copy",
  download: "download", target: "target", trophy: "trophy", layers: "layers", package: "package", globe: "globe",
  info: "info", verified: "verified", users: "users",
};

/** Le reste vient de Phosphor, à l'épaisseur du trait de la maquette. */
function weightOf(strokeWidth: number, fill: string): IconWeight {
  if (fill !== "none" && fill !== "") return "fill";
  return strokeWidth > 0 && strokeWidth <= 1.2 ? "light" : "bold";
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
  const drawn = MAQUETTE[name];
  if (drawn && (fill === "none" || fill === "")) {
    return <FxIcon name={drawn} size={size} className={`shrink-0 ${className}`} />;
  }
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
      name={name as GlyphName}
      size={size}
      strokeWidth={strokeWidth}
      fill={fill}
      className={`shrink-0 ${className}`}
    />
  );
}
