#!/usr/bin/env python3
"""
Écrit le catalogue des stickers (`lib/sticker-house.json`) et la partie
« lignes » de la migration, sur la sortie standard.

    python3 -I scripts/stickers/catalogue.py > lignes.sql

Trois sources : les stickers animés (`animes.txt`, préparés par `animes.py`), les
mots et objets dessinés (`troupe.py`), et les stickers retirés (`retires.txt`),
qui renvoient vers leur remplaçant.
"""
import json
import os
import re
import uuid

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PUBLIC = os.path.join(ROOT, "public", "stickers")
NS = uuid.UUID("5d0e7a2c-1f4b-4c9e-9a53-0d5e6b7c8f90")


def lines(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as source:
        return [line.rstrip("\n") for line in source if line.strip()]


def duration(key):
    image, total = Image.open(os.path.join(PUBLIC, "animes", key + ".webp")), 0
    for index in range(image.n_frames):
        image.seek(index)
        image.load()
        total += image.info["duration"]
    return total


def main():
    animated, drawn, gone, pack = [], [], [], ""
    for line in lines("animes.txt"):
        if line.startswith("## "):
            pack = line[3:]
        elif line[0] != "#":
            _, key, label, words = line.split("|")
            animated.append({"name": key, "label": label, "pack": pack, "words": words, "ms": duration(key)})
    for line in lines("troupe.py"):
        if re.match(r"(OBJ|MOTS)=\[", line):
            pack = "code" if line.startswith("OBJ") else "mots"
        found = re.match(r"\('([a-z0-9-]+)','([^']+)'", line)
        if found:
            assert os.path.exists(os.path.join(PUBLIC, found[1] + ".svg")), found[1]
            drawn.append({"name": found[1], "label": found[2], "pack": pack})
    names = {one["name"] for one in animated + drawn}
    assert len(names) == len(animated) + len(drawn)
    for line in lines("retires.txt"):
        if line[0] != "#":
            key, label, heir = line.split("|")
            assert key not in names and heir in names, (key, heir)
            gone.append({"name": key, "label": label, "pack": "", "heir": heir})

    # L'identifiant suit le nom du fichier : réordonner la liste ne change pas
    # ce qu'un ancien message affiche.
    ids = {one["name"]: str(uuid.uuid5(NS, one["name"])) for one in animated + drawn + gone}
    everything = [{"id": ids[one["name"]], **one} for one in animated + drawn + gone]
    with open(os.path.join(ROOT, "lib", "sticker-house.json"), "w", encoding="utf-8") as out:
        json.dump(everything, out, ensure_ascii=False, separators=(",", ":"))

    quote = lambda text: "'" + text.replace("'", "''") + "'"
    print(",\n".join(f"  ({quote(ids[o['name']])}, '{o['pack']}', 'image', '', {quote(o['label'])}, 'public', 'actif', '{o['name']}')" for o in animated + drawn))
    print("--")
    print(",\n".join(f"  ('{ids[o['name']]}', '{ids[o['heir']]}')" for o in gone))


main()
