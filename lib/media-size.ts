/**
 * Taille naturelle d'un média, lue dans le navigateur.
 *
 * Le recadrage a besoin des dimensions réelles de la photo ou de la vidéo :
 * sans elles, impossible de dire ce qu'un rectangle couvre. Le navigateur
 * les connaît — il les lit dans le fichier, il ne les invente pas.
 */

function readImageSize(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(
        image.naturalWidth > 0 && image.naturalHeight > 0
          ? { width: image.naturalWidth, height: image.naturalHeight }
          : null,
      );
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    image.src = url;
  });
}

function readVideoSize(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const done = (value: { width: number; height: number } | null) => {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(value);
    };
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () =>
      done(
        video.videoWidth > 0 && video.videoHeight > 0
          ? { width: video.videoWidth, height: video.videoHeight }
          : null,
      );
    video.onerror = () => done(null);
    video.src = url;
  });
}

/** Dimensions naturelles d'un média, ou `null` s'il est illisible. */
export async function readMediaSize(
  file: File,
): Promise<{ width: number; height: number } | null> {
  try {
    return file.type.startsWith("video/")
      ? await readVideoSize(file)
      : await readImageSize(file);
  } catch {
    return null;
  }
}
