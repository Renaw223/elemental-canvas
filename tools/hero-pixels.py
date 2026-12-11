"""Turns the hero pictures in art/heroes/ into the 56 by 88 pixel art in src/gfx/heropixels.ts.

Each picture is a pixel art figure on a flat gray background. The figure is cut out, scaled so
it is 88 pixels tall (the middle of every cell is sampled, so the edges of neighbours do not
bleed in), centered on its body, and reduced to a small palette. Lone pixels are dropped.

Usage: python -I tools/hero-pixels.py [preview_dir]
With preview_dir, also writes a 6x preview of each hero with a grid every 4 pixels.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

W, H = 56, 88
COLORS = 24
ROOT = Path(__file__).resolve().parent.parent
HEROES = ["pyro", "hydro", "geo", "electro", "cryo"]
FILES = {"pyro": "ember", "hydro": "marin", "geo": "terra", "electro": "volt", "cryo": "rime"}
# One character per palette entry, in palette order.
ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


def cut(path: Path) -> tuple[np.ndarray, np.ndarray]:
    img = np.asarray(Image.open(path).convert("RGB")).astype(np.int32)
    corners = np.concatenate([c.reshape(-1, 3) for c in (img[:24, :24], img[:24, -24:], img[-24:, :24], img[-24:, -24:])])
    bg = np.median(corners, axis=0)
    mask = np.abs(img - bg).sum(axis=2) > 40
    return img, mask


def pixels(img: np.ndarray, mask: np.ndarray, how: str) -> tuple[list[str], list[str]]:
    ys, xs = np.nonzero(mask)
    top, bottom = ys.min(), ys.max() + 1
    cell = (bottom - top) / H
    # Center on the body: the middle of the figure across its lower half (legs and coat), so
    # hair or a companion out to one side does not pull it off center.
    lower = ys > top + (bottom - top) * 0.55
    center = (xs[lower].min() + xs[lower].max() + 1) / 2
    left = center - W / 2 * cell

    # The palette comes from the picture itself, so gold stays gold and black stays black.
    figure = img[mask].astype(np.uint8).reshape(1, -1, 3)
    q = Image.fromarray(figure, "RGB").quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(q.getpalette()[: COLORS * 3]).reshape(-1, 3).astype(np.int32)
    flat = img.reshape(-1, 3)
    index = np.argmin(((flat[:, None, :] - pal[None, :, :]) ** 2).sum(axis=2), axis=1).reshape(img.shape[:2])

    # Each cell covers about 1.65 source pixels of the picture's own grid, which does not divide
    # evenly. "mode" gives the cell the color that covers most of it (crisp lines); "mean" takes
    # the palette color nearest to the average of the cell (softer, keeps thin details).
    out = np.full((H, W), -1, dtype=np.int32)
    for gy in range(H):
        for gx in range(W):
            ya, yb = int(round(top + gy * cell)), int(round(top + (gy + 1) * cell))
            xa, xb = int(round(left + gx * cell)), int(round(left + (gx + 1) * cell))
            if xa < 0 or xb > img.shape[1]:
                continue
            m = mask[ya:yb, xa:xb]
            if m.size == 0 or m.mean() < 0.45:
                continue
            if how == "mode":
                out[gy, gx] = np.bincount(index[ya:yb, xa:xb][m], minlength=COLORS).argmax()
            else:
                mean = img[ya:yb, xa:xb][m].mean(axis=0)
                out[gy, gx] = int(np.argmin(((pal - mean) ** 2).sum(axis=1)))
    # Drop lone pixels (no solid neighbour on any side).
    solid = out >= 0
    pad = np.pad(solid, 1)
    neighbours = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    out[solid & ~neighbours] = -1
    solid = out >= 0
    # Speckle: a pixel that matches none of its four neighbours, while three or four of them
    # agree, takes their color. Small features such as eyes are at least two pixels and stay.
    for _ in range(2):
        fixed = out.copy()
        for y in range(1, H - 1):
            for x in range(1, W - 1):
                c = out[y, x]
                if c < 0:
                    continue
                around = [out[y - 1, x], out[y + 1, x], out[y, x - 1], out[y, x + 1]]
                if c in around or -1 in around:
                    continue
                values, counts = np.unique(around, return_counts=True)
                if counts.max() >= 3:
                    fixed[y, x] = values[counts.argmax()]
        out = fixed

    used = sorted({int(i) for i in out[solid]}, key=lambda i: int(pal[i].sum()))
    char = {i: ALPHABET[n] for n, i in enumerate(used)}
    palette = ["#%02x%02x%02x" % tuple(int(v) for v in pal[i]) for i in used]
    rows = ["".join(char[int(out[y, x])] if solid[y, x] else "." for x in range(W)) for y in range(H)]
    return palette, rows

def preview(palette: list[str], rows: list[str], path: Path) -> None:
    s = 6
    im = Image.new("RGB", (W * s, H * s), (96, 104, 124))
    d = ImageDraw.Draw(im)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != ".":
                d.rectangle([x * s, y * s, x * s + s - 1, y * s + s - 1], fill=palette[ALPHABET.index(ch)])
    for x in range(0, W + 1, 4):
        d.line([x * s, 0, x * s, H * s], fill=(255, 255, 255) if x % 8 == 0 else (150, 160, 180))
    for y in range(0, H + 1, 4):
        d.line([0, y * s, W * s, y * s], fill=(255, 255, 255) if y % 8 == 0 else (150, 160, 180))
    im.save(path)


HOW = "mode"


def main() -> None:
    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    blocks = []
    for hero in HEROES:
        img, mask = cut(ROOT / "art" / "heroes" / f"{FILES[hero]}.png")
        palette, rows = pixels(img, mask, HOW)
        if out_dir:
            preview(palette, rows, out_dir / f"{FILES[hero]}_grid.png")
        body = "\n".join(f'      "{r}",' for r in rows)
        pal = ", ".join(f'"{c}"' for c in palette)
        blocks.append(f"  {hero}: {{\n    palette: [{pal}],\n    rows: [\n{body}\n    ],\n  }},")
    text = (
        "// Made by tools/hero-pixels.py from the pictures in art/heroes/, then touched up by hand.\n"
        "// Each row is 56 pixels; each letter is an entry of the palette (a is the first) and a dot\n"
        "// is empty.\n\n"
        'import type { CharacterId } from "../game/party/characters";\n\n'
        "export interface HeroPixels {\n  palette: readonly string[];\n  rows: readonly string[];\n}\n\n"
        f"export const PIXEL_ALPHABET = \"{ALPHABET}\";\n\n"
        "export const HERO_PIXELS: Record<CharacterId, HeroPixels> = {\n" + "\n".join(blocks) + "\n};\n"
    )
    (ROOT / "src" / "gfx" / "heropixels.ts").write_text(text, encoding="utf-8")
    print("wrote src/gfx/heropixels.ts")


main()
