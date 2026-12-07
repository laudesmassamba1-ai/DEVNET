"use client";

import Image, { type ImageProps } from "next/image";

type RemoteImageProps = Omit<ImageProps, "loader" | "unoptimized" | "width" | "height"> & {
  width?: number;
  height?: number;
};

/**
 * Une image distante dont l'URL est déjà signée ou servie par la plateforme.
 *
 * Le chargeur par défaut de Next exigerait de déclarer chaque hôte dans
 * `images.remotePatterns` ; les médias DevNet viennent de plusieurs
 * stockages et d'URL signées à durée courte. On rend donc l'URL telle
 * quelle, sans passer par l'optimiseur, tout en gardant les dimensions
 * intrinsèques nulles pour laisser la largeur du conteneur décider.
 */
export function RemoteImage({
  width = 0,
  height = 0,
  sizes = "100vw",
  alt,
  ...props
}: RemoteImageProps) {
  return (
    <Image
      {...props}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      unoptimized
      loader={({ src }) => src}
    />
  );
}
