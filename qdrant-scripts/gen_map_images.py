"""Gera 4 imagens de mapa (uma por tema) via OpenAI Images.

Saída: apps/web/public/maps/{theme}.png

Usage:
    python3 gen_map_images.py
"""

import base64
import os
import sys

from dotenv import load_dotenv
from openai import OpenAI

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
WEB_PUBLIC = os.path.join(
    SCRIPT_DIR, "..", "apps", "web", "public", "maps"
)
MODEL = "gpt-image-1.5"

BASE_STYLE = (
    "Treasure map illustration in classical storybook style. "
    "Hand-drawn aesthetic on aged parchment. Vertical portrait orientation. "
    "Soft warm beige and sepia palette with gentle accents of forest green and "
    "muted blue. Includes mountains with snow caps, winding rivers and small lakes, "
    "forest clusters with stylized round trees, gentle hills, a dashed dotted path "
    "winding from top to bottom. NO TEXT, NO LABELS, NO NUMBERS, NO LETTERS. "
    "No people, no animals, no compass rose, no banners. "
    "Negative space distributed so a meandering path is clearly visible. "
    "Top-down view, slightly stylized, low contrast, looks like a printable "
    "classical school map. Suitable as a quiet background under interactive icons."
)

THEMES = {
    "portugues": (
        "Theme: language and letters. Subtle hint of an open book in the corner, "
        "feather quill suggestion, but very subtle. Forest clusters dominate."
    ),
    "matematica": (
        "Theme: numbers and shapes. Subtle geometric stone formations and "
        "small geometric stepping stones beside the path. Mountains more angular."
    ),
    "mundo": (
        "Theme: nature and the world. More lakes and rivers, several forest "
        "clusters, distant hills, a small cave entrance hint near a mountain."
    ),
    "arte": (
        "Theme: arts and creativity. Soft wavy hills, watercolor washes on the "
        "parchment, a couple of flower meadows. Slightly more colorful but still muted."
    ),
}


def main():
    load_dotenv(os.path.join(SCRIPT_DIR, ".env.local"))
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        print("ERROR: Set OPENAI_API_KEY in qdrant-scripts/.env.local")
        sys.exit(1)

    os.makedirs(WEB_PUBLIC, exist_ok=True)
    client = OpenAI(api_key=key)

    for theme, extra in THEMES.items():
        out = os.path.abspath(os.path.join(WEB_PUBLIC, f"{theme}.png"))
        if os.path.exists(out):
            print(f"skip {theme} (already exists)")
            continue
        prompt = f"{BASE_STYLE}\n\n{extra}"
        print(f"generating {theme}...")
        resp = client.images.generate(
            model=MODEL,
            prompt=prompt,
            size="1024x1536",
            n=1,
        )
        b64 = resp.data[0].b64_json
        if not b64:
            raise RuntimeError(f"no b64 image for {theme}")
        with open(out, "wb") as f:
            f.write(base64.b64decode(b64))
        print(f"  wrote {out}")


if __name__ == "__main__":
    main()
