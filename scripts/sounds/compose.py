"""Les sons de DevNet, composés ici et écrits dans `public/sounds`.

    python3 scripts/sounds/compose.py

Un seul instrument, une lame de bois frappée, pour que l'appel, le message et
le raccroché se reconnaissent comme la même application. Ses harmoniques sont
renforcées entre 800 et 4000 Hz : c'est là que le haut-parleur d'un téléphone
est fort, et c'est ce qui manquait aux anciennes notes (des sinus à 12 %).

Chaque son sort au maximum admissible (crête à -1 dB) après un limiteur.
Les mêmes fichiers servent au site et à l'application Android.
"""
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 48_000
ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "public" / "sounds"
ANDROID = ROOT / "android" / "res" / "raw"
rng = np.random.default_rng(7)


def hz(note: str) -> float:
    names = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    semi = names[note[0]] + ("#" in note)
    return 440.0 * 2 ** ((semi - 9) / 12 + int(note[-1]) - 4)


def bar(freq: float, force: float = 1.0, length: float = 1.1) -> np.ndarray:
    """Une lame frappée : fondamentale, deux partiels de lame, le choc de la mailloche."""
    t = np.arange(int(RATE * length)) / RATE
    out = np.zeros_like(t)
    for ratio, level, decay in ((1, 1.0, 4.2), (2, 0.34, 6.0), (3.98, 0.52, 9.5), (9.6, 0.20, 24.0)):
        if freq * ratio < RATE / 2.2:
            out += level * np.exp(-t * decay) * np.sin(2 * np.pi * freq * ratio * t)
    knock = rng.normal(size=t.size) * np.exp(-t * 420) * 0.35
    out += sosfilt(butter(2, [1200, 6000], "bandpass", fs=RATE, output="sos"), knock)
    attack = np.minimum(1, t / 0.0016)
    return out * attack * force


def shaker(force: float = 0.2) -> np.ndarray:
    t = np.arange(int(RATE * 0.07)) / RATE
    grain = rng.normal(size=t.size) * np.sin(np.pi * np.minimum(1, t / 0.07)) ** 2
    return sosfilt(butter(2, [4500, 11000], "bandpass", fs=RATE, output="sos"), grain) * force


def bed(length: float) -> np.ndarray:
    return np.zeros((int(RATE * length), 2))


def put(track: np.ndarray, sound: np.ndarray, at: float, pan: float = 0.0, wrap: bool = False) -> None:
    left, right = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    start = int(at * RATE)
    index = np.arange(sound.size) + start
    keep = np.ones(sound.size, bool) if wrap else index < len(track)
    index = index % len(track) if wrap else index[keep]
    np.add.at(track[:, 0], index, sound[keep] * left)
    np.add.at(track[:, 1], index, sound[keep] * right)


def room(track: np.ndarray, amount: float, wrap: bool = False) -> np.ndarray:
    """Une petite pièce : quelques réflexions décalées à gauche et à droite."""
    out = track.copy()
    for delay, level in ((0.019, 0.5), (0.031, 0.42), (0.047, 0.33), (0.071, 0.24), (0.103, 0.16)):
        shift = int(delay * RATE)
        echo = np.roll(track[:, ::-1], shift, axis=0)
        if not wrap:
            echo[:shift] = 0
        out += echo * level * amount
    return out


def loud(track: np.ndarray, push: float) -> np.ndarray:
    """Coupe l'inaudible, pousse, puis arrondit les crêtes au lieu de les écrêter."""
    track = sosfilt(butter(2, 180, "highpass", fs=RATE, output="sos"), track, axis=0)
    track = track / np.max(np.abs(track))
    track = np.tanh(track * push) / np.tanh(push)
    return track / np.max(np.abs(track)) * 10 ** (-1 / 20)


def fade(track: np.ndarray, seconds: float) -> np.ndarray:
    n = int(seconds * RATE)
    track[-n:] *= np.linspace(1, 0, n)[:, None] ** 2
    return track


def ring() -> np.ndarray:
    """L'appel : une phrase à 6/8 et sa réponse, qui boucle sans couture."""
    step = 0.155
    track = bed(step * 30)
    phrase = [
        (0, "E5", 1.0), (2, "B5", 0.9), (3, "G#5", 0.8), (5, "E6", 1.0), (6, "C#6", 0.8), (8, "B5", 1.0),
        (12, "E5", 1.0), (14, "B5", 0.9), (15, "G#5", 0.8), (17, "F#6", 1.0), (18, "E6", 0.9), (20, "B5", 0.8), (21, "E6", 1.0),
    ]
    for at, note, force in phrase:
        put(track, bar(hz(note), force), at * step, pan=0.35 if at % 2 else -0.35, wrap=True)
        put(track, bar(hz(note) / 2, force * 0.55), at * step, wrap=True)
    for at in range(0, 24):
        put(track, shaker(0.30 if at % 3 == 0 else 0.14), at * step, pan=0.2, wrap=True)
    return loud(room(track, 0.5, wrap=True), 2.6)


def waiting() -> np.ndarray:
    """Ce que l'appelant entend : deux lames, puis du silence."""
    track = bed(3.0)
    put(track, bar(hz("B4"), 0.8, 1.4), 0.0, -0.2)
    put(track, bar(hz("E5"), 0.9, 1.4), 0.21, 0.2)
    return fade(loud(room(track, 0.6), 1.4) * 0.55, 0.3)


def tune(notes, length, push=2.0, spread=0.3, amount=0.45):
    track = bed(length)
    for i, (at, note, force) in enumerate(notes):
        put(track, bar(hz(note), force, 0.9), at, spread if i % 2 else -spread)
    return fade(loud(room(track, amount), push), 0.12)


SOUNDS = {
    "appel": ring,
    "attente": waiting,
    "message": lambda: tune([(0, "B5", 0.9), (0.085, "E6", 1.0), (0.17, "G#6", 0.75)], 0.85, 2.4),
    "envoi": lambda: tune([(0, "E6", 0.7), (0.045, "B6", 0.5)], 0.32, 1.4, 0.15, 0.2) * 0.45,
    "alerte": lambda: tune([(0, "E6", 1.0), (0.12, "B5", 0.9)], 0.9, 2.2),
    "decroche": lambda: tune([(0, "E5", 0.8), (0.08, "B5", 1.0)], 0.6, 1.8) * 0.7,
    "raccroche": lambda: tune([(0, "B5", 0.9), (0.11, "G#5", 0.8), (0.22, "E5", 1.0)], 0.9, 1.8) * 0.7,
    "antenne": lambda: tune([(0, "E5", 0.8), (0.1, "G#5", 0.85), (0.2, "B5", 0.9), (0.3, "E6", 1.0)], 1.2, 2.0) * 0.8,
}


def main() -> int:
    WEB.mkdir(parents=True, exist_ok=True)
    ANDROID.mkdir(parents=True, exist_ok=True)
    tmp = Path(sys.argv[1]) if len(sys.argv) > 1 else WEB
    for name, make in SOUNDS.items():
        samples = np.clip(make(), -1, 1)
        path = tmp / f"{name}.wav"
        with wave.open(str(path), "wb") as out:
            out.setnchannels(2)
            out.setsampwidth(2)
            out.setframerate(RATE)
            out.writeframes((samples * 32767).astype("<i2").tobytes())
        base = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(path)]
        subprocess.run([*base, "-c:a", "libmp3lame", "-b:a", "160k", str(WEB / f"{name}.mp3")], check=True)
        if name in ("appel", "message", "alerte"):
            subprocess.run([*base, "-c:a", "libvorbis", "-q:a", "6", str(ANDROID / f"{name}.ogg")], check=True)
        rms = 20 * np.log10(np.sqrt(np.mean(samples**2)))
        print(f"{name:10s} {len(samples)/RATE:5.2f} s  moyenne {rms:6.1f} dB  crête {20*np.log10(np.max(np.abs(samples))):5.1f} dB")
        path.unlink()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
