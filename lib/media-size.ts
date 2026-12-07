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

/**
 * Une image tirée du début d'une vidéo, en data URL.
 *
 * La scène du statut ne peut pas toujours lire la vidéo : un `.mov` HEVC
 * envoyé depuis un iPhone ne se décode pas sur Chrome d'ordinateur, qui
 * n'en dessine alors que du noir. Une image extraite du fichier passe par
 * un autre chemin de décodage — celui qui sait lire ces fichiers.
 *
 * Rend `null` plutôt que d'échouer : sans image, la scène retombe sur la
 * vidéo, et un éditeur doit rester utilisable même quand l'aperçu ment.
 */
export function readVideoFrame(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const finish = (value: string | null) => {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const canvas = document.createElement("canvas");

    // Un fichier local ne demande pas de geste pour être lu, mais reste
    // muet : sinon iOS refuse la lecture.
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";

    const draw = () => {
      try {
        const width = video.videoWidth || canvas.width;
        const height = video.videoHeight || canvas.height;
        if (!width || !height) return finish(null);
        const scale = Math.min(1, 480 / Math.max(width, height));
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext("2d");
        if (!context) return finish(null);
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL("image/jpeg", 0.72));
      } catch {
        finish(null);
      }
    };

    video.addEventListener("loadeddata", draw, { once: true });
    video.addEventListener("seeked", draw, { once: true });
    video.addEventListener("error", () => finish(null), { once: true });
    // La première image se trouve rarement à zéro : on avance d'un
    // dixième de seconde, et le navigateur nous rappelle quand il l'a.
    video.addEventListener(
      "loadedmetadata",
      () => {
        const target = Number.isFinite(video.duration) && video.duration > 0 ? Math.min(0.1, video.duration / 2) : 0;
        if (target > 0) video.currentTime = target;
      },
      { once: true },
    );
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
