"""Prépare les stickers animés à partir de Noto Animated Emoji (Google, CC BY 4.0).

    python3 -I scripts/stickers/animes.py <dossier des .webp d'origine> [part total]

Les originaux (512 px, environ 450 Ko) viennent de
https://fonts.gstatic.com/s/e/notoemoji/latest/<code>/512.webp. Chacun donne deux
fichiers : `<nom>.webp`, animé, et `<nom>-fixe.webp`, une image choisie dans
l'animation, que la planche montre d'abord. Changements : taille, cadence divisée par deux, transparence
simplifiée. C'est la mention que demande la licence.
"""
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "stickers", "animes")
SIZE = 224
# Image fixe choisie à la main, en douzièmes de l'animation.
CHOSEN = {"sourire-large": 4, "bisou": 9, "sourire-larme": 8, "tete-explose": 3, "etonne": 5, "fond": 9, "feu-artifice": 8, "courbe-haut": 11, "courbe-bas": 11, "regards": 0, "diplome": 0, "requin": 8}


def clean(frame):
    pixels = np.array(frame.convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS))
    alpha = np.clip((pixels[..., 3] / 255 - 0.06) / 0.88, 0, 1)
    alpha = np.round(alpha * 8) / 8
    pixels[..., 3] = (alpha * 255).astype("uint8")
    pixels[alpha == 0] = 0
    return Image.fromarray(pixels, "RGBA")


def still(frames):
    """L'image la plus proche de toutes les autres : l'expression que l'animation
    tient le plus longtemps. La première est souvent vide ou neutre."""
    small = np.stack([np.array(f.resize((40, 40)), dtype="float32").ravel() for f in frames])
    full = [int(np.array(f)[..., 3].sum()) for f in frames]
    gaps = [np.abs(small - one).mean() for one in small]
    kept = [i for i, w in enumerate(full) if w >= max(full) * 0.8]
    return frames[min(kept, key=lambda i: gaps[i])]


def main():
    source = sys.argv[1]
    part, total = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, 1)
    os.makedirs(OUT, exist_ok=True)
    lines = [l.strip() for l in open(os.path.join(HERE, "animes.txt"), encoding="utf-8") if l.strip() and l[0] != "#"]
    for line in lines[part::total]:
        code, name = line.split("|")[:2]
        image = Image.open(os.path.join(source, code + ".webp"))
        frames, times = [], []
        for i in range(image.n_frames):
            image.seek(i)
            image.load()
            if i % 2 == 0:
                frames.append(clean(image))
                times.append(image.info.get("duration", 33))
            else:
                times[-1] += image.info.get("duration", 33)
        frames[0].save(os.path.join(OUT, name + ".webp"), save_all=True, append_images=frames[1:], duration=times, loop=0, quality=58, method=4, minimize_size=True)
        (frames[CHOSEN[name] * len(frames) // 12] if name in CHOSEN else still(frames)).save(os.path.join(OUT, name + "-fixe.webp"), quality=82, method=6)
        print(name, sum(times), flush=True)


main()
