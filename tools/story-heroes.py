"""Turns the hero pictures in art/heroes/ into the figures of the story scenes, src/ui/storypixels.ts.

The heroes of the field are 88 pixels tall with a large head, made to be read at a small size. In a
story scene a hero stands next to the Herald, whose picture is finer and whose head is small. So
these figures are cut from the same pictures again, 106 pixels tall: the head is scaled down more
than the body, the figure turns a little toward the other person, the outline is one pixel wide and takes a dark shade of the color beside it, and each
picture keeps more of its own colors.

Usage: python -I tools/story-heroes.py [preview_dir]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

W, H = 72, 106
# Rows of the head, down to the chin, and how many rows it takes to blend into the body's width.
HEAD, BLEND = 32, 10
COLORS = 40
# The pictures look at the viewer. To turn a figure toward the other person, the middle of a round
# head or body moves further than its sides. How far, as a share of its half width, and that half
# width as a share of the height of the figure.
TURN_HEAD, TURN_BODY = 0.34, 0.2
HALF_HEAD, HALF_BODY = 0.16, 0.13
ROOT = Path(__file__).resolve().parent.parent
# File, and where the chin is as a share of the height of the figure.
HEROES = {
    "pyro": ("ember", 0.33),
    "hydro": ("marin", 0.325),
    "geo": ("terra", 0.315),
    "electro": ("volt", 0.31),
    "cryo": ("rime", 0.27),
}
ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


def cut(path: Path) -> tuple[np.ndarray, np.ndarray]:
    img = np.asarray(Image.open(path).convert("RGB")).astype(np.int32)
    corners = np.concatenate([c.reshape(-1, 3) for c in (img[:24, :24], img[:24, -24:], img[-24:, :24], img[-24:, -24:])])
    return img, np.abs(img - np.median(corners, axis=0)).sum(axis=2) > 40


def solid_around(solid: np.ndarray) -> np.ndarray:
    """How many of the four neighbours of each cell are solid."""
    pad = np.pad(solid.astype(int), 1)
    return pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]


def figure(img: np.ndarray, mask: np.ndarray, chin: float) -> np.ndarray:
    """The figure as H by W colors, -1 where it is empty."""
    ys, xs = np.nonzero(mask)
    top, bottom = ys.min(), ys.max() + 1
    tall = bottom - top
    lower = ys > top + tall * 0.55
    center = (xs[lower].min() + xs[lower].max() + 1) / 2
    neck = top + tall * chin
    head = (neck - top) / HEAD
    body = (bottom - neck) / (H - HEAD)

    colors = img[mask].astype(np.uint8).reshape(1, -1, 3)
    q = Image.fromarray(colors, "RGB").quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(q.getpalette()[: COLORS * 3]).reshape(-1, 3).astype(np.int32)
    index = np.argmin(((img.reshape(-1, 3)[:, None, :] - pal[None, :, :]) ** 2).sum(axis=2), axis=1).reshape(img.shape[:2])

    out = np.full((H, W, 3), -1, dtype=np.int32)
    for gy in range(H):
        ya = top + gy * head if gy < HEAD else neck + (gy - HEAD) * body
        yb = ya + (head if gy < HEAD else body)
        # Hair falls past the chin, so the width changes over a few rows and not at once.
        t = min(1.0, max(0.0, (gy - HEAD + 3) / BLEND))
        wide = head + (body - head) * t
        half = tall * (HALF_HEAD + (HALF_BODY - HALF_HEAD) * t)
        turn = half * (TURN_HEAD + (TURN_BODY - TURN_HEAD) * t)

        def source(x: float) -> float:
            u = (x - center) / half
            return x - turn * max(0.0, 1 - u * u)

        for gx in range(W):
            xa = center + (gx - W / 2) * wide
            y0, y1, x0, x1 = int(round(ya)), int(round(yb)), int(round(source(xa))), int(round(source(xa + wide)))
            if x0 < 0 or x1 > img.shape[1]:
                continue
            m = mask[y0:y1, x0:x1]
            if m.size == 0 or m.mean() < 0.5:
                continue
            out[gy, gx] = pal[np.bincount(index[y0:y1, x0:x1][m], minlength=COLORS).argmax()]
    solid = out[:, :, 0] >= 0
    out[solid & (solid_around(solid) == 0)] = -1
    return out


def fine_outline(out: np.ndarray) -> np.ndarray:
    """Takes the outer ring of a thick outline away and tints what is left with the color inside it."""
    solid = out[:, :, 0] >= 0
    dark = solid & (out.sum(axis=2) < 110)
    edge = solid & (solid_around(solid) < 4)
    behind = np.zeros_like(solid)
    pad = np.pad(dark & ~edge, 1)
    behind |= pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    out[edge & dark & behind] = -1
    solid = out[:, :, 0] >= 0
    edge = solid & (solid_around(solid) < 4)
    result = out.copy()
    for y, x in zip(*np.nonzero(edge & (out.sum(axis=2) < 150))):
        near = [
            out[j, i]
            for j in range(max(0, y - 2), min(H, y + 3))
            for i in range(max(0, x - 2), min(W, x + 3))
            if solid[j, i] and out[j, i].sum() >= 150
        ]
        if near:
            result[y, x] = (np.mean(near, axis=0) * 0.24 + np.array([8, 6, 14])).astype(int)
    return result


def reduce(out: np.ndarray) -> tuple[list[str], list[str]]:
    solid = out[:, :, 0] >= 0
    q = Image.fromarray(out[solid].astype(np.uint8).reshape(1, -1, 3), "RGB").quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(q.getpalette()[: COLORS * 3]).reshape(-1, 3).astype(np.int32)
    index = np.full((H, W), -1)
    index[solid] = np.argmin(((out[solid][:, None, :] - pal[None, :, :]) ** 2).sum(axis=2), axis=1)
    used = sorted({int(i) for i in index[solid]}, key=lambda i: int(pal[i].sum()))
    char = {i: ALPHABET[n] for n, i in enumerate(used)}
    rows = ["".join(char[int(v)] if v >= 0 else "." for v in row) for row in index]
    return ["#%02x%02x%02x" % tuple(int(v) for v in pal[i]) for i in used], rows


def preview(palette: list[str], rows: list[str], path: Path) -> None:
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != ".":
                c = palette[ALPHABET.index(ch)]
                im.putpixel((x, y), (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255))
    im.save(path)


def main() -> None:
    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    blocks = []
    for hero, (file, chin) in HEROES.items():
        img, mask = cut(ROOT / "art" / "heroes" / f"{file}.png")
        palette, rows = reduce(fine_outline(figure(img, mask, chin)))
        if out_dir:
            preview(palette, rows, out_dir / f"{hero}.png")
        body = "\n".join(f'      "{r}",' for r in rows)
        pal = "\n".join(f'      "{c}",' for c in palette)
        blocks.append(f"  {hero}: {{\n    palette: [\n{pal}\n    ],\n    rows: [\n{body}\n    ],\n  }},")
    text = (
        "// Made by tools/story-heroes.py from the pictures in art/heroes/.\n"
        "// Each letter is an entry of the palette (a is the first) and a dot is empty.\n\n"
        'import type { CharacterId } from "../game/party/characters";\n'
        'import type { HeroPixels } from "../gfx/heropixels";\n\n'
        "/** The heroes as they stand in the story scenes. */\n"
        "export const STORY_PIXELS: Record<CharacterId, HeroPixels> = {\n" + "\n".join(blocks) + "\n};\n"
    )
    (ROOT / "src" / "ui" / "storypixels.ts").write_text(text, encoding="utf-8", newline="\n")
    print("wrote src/ui/storypixels.ts")


main()
