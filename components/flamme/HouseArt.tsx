import { StickerFace } from "@/components/StickerFace";

/**
 * Un sticker de DevNet posé comme illustration d'un écran vide. Décoratif : le
 * texte voisin dit la chose.
 */
export function HouseArt({ file, size = 104, className = "" }: { file: string; size?: number; className?: string }) {
  return (
    <span className={`house-art ${className}`} style={{ width: size, height: size }}>
      <StickerFace kind="image" builtin={file} glyph="" fg="" bg="" assetId="" size={size} motion="play" />
    </span>
  );
}
