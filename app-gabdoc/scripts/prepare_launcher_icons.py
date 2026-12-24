#!/usr/bin/env python3
"""Génère les mipmaps Android depuis assets/gabdoc_icon.jpg (à lancer avant le prochain build)."""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "gabdoc_icon.jpg"
RES = ROOT / "android" / "app" / "src" / "main" / "res"
SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}


def main() -> None:
    if not SRC.is_file():
        raise SystemExit(f"Logo manquant: {SRC}")
    img = Image.open(SRC).convert("RGBA")
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side))
    for folder, size in SIZES.items():
        out = RES / folder
        out.mkdir(parents=True, exist_ok=True)
        icon = img.resize((size, size), Image.Resampling.LANCZOS)
        icon.save(out / "ic_launcher.png")
        icon.save(out / "ic_launcher_foreground.png")
    print("OK icônes GabDoc →", ", ".join(SIZES.keys()))


if __name__ == "__main__":
    main()