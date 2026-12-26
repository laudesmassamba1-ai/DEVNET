import { StickerFace } from "./StickerFace";

/** Un sticker posé sur un statut : le même rendu que dans les messages. */
export function StoryStickerFace(props: {
  kind: "texte" | "image" | "animé";
  glyph: string;
  fg: string;
  bg: string;
  assetId: string;
  size: number;
}) {
  return <StickerFace {...props} motion="play" />;
}
