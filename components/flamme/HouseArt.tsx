import { houseStickerUrl } from "@/lib/sticker-catalog";

/**
 * Un personnage de la maison posé comme illustration : états vides, accueil
 * d'une section. Il reste immobile et décoratif : le texte voisin dit la
 * chose.
 */
export function HouseArt({ file, size = 132, className = "" }: { file: string; size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={houseStickerUrl(file)}
      alt=""
      width={size}
      height={size}
      className={`house-art ${className}`}
      draggable={false}
    />
  );
}
