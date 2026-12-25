"""Cuts the close-ups of the bosses for their title cards out of the pictures in art/enemies/.

    python -I tools/boss-closeups.py [preview.png]

Writes src/assets/bosses/<kind>.png: 420 by 180 pixels with a transparent background, in a small
palette. The boss fills the frame and runs out of it below and to the right, with its face in
the same column every time (FACE, the same number as in src/ui/bosscloseup.ts).
"""
import sys
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
W, H = 420, 180
COLORS = 44
# The column the face stands in, for every boss.
FACE = 189
# Where the face is in the picture, the top of the frame, and how many pixels of it make one here.
FRAMES = {
    "herald": (995, 2, 1.7),
    "wisp": (962, 86, 2.4),
    "brute": (1050, 34, 2.0),
    "drake": (300, 500, 1.8),
    "phantom": (1050, 24, 1.7),
    "slime": (970, 268, 2.6),
    "witch": (982, 22, 1.92),
    "dragon": (110, 300, 2.3),
}


def neighbours(on: np.ndarray) -> np.ndarray:
    """How many of the four neighbours of each pixel are solid."""
    pad = np.pad(on.astype(int), 1)
    return pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]


def lone_pieces(on: np.ndarray) -> np.ndarray:
    """Large pieces apart from the body: a staff held out to the side would stand behind the name."""
    left = {(y, x) for y, x in zip(*np.nonzero(on))}
    pieces = []
    while left:
        stack = [left.pop()]
        piece = [stack[0]]
        while stack:
            y, x = stack.pop()
            for n in ((y + dy, x + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)):
                if n in left:
                    left.remove(n)
                    stack.append(n)
                    piece.append(n)
        pieces.append(piece)
    pieces.sort(key=len)
    out = np.zeros_like(on)
    for piece in pieces[:-1]:
        if len(piece) > 150 or max(y for y, _ in piece) == H - 1:
            out[tuple(np.array(piece).T)] = True
    return out


def pixel_tools():
    """The cutting tools of enemy-pixels.py, whose name cannot be imported directly."""
    spec = spec_from_file_location("enemy_pixels", ROOT / "tools" / "enemy-pixels.py")
    module = module_from_spec(spec)
    sys.dont_write_bytecode = True
    spec.loader.exec_module(module)
    return module


def closeup(kind: str, tools) -> Image.Image:
    img, mask = tools.cut(ROOT / "art" / "enemies" / f"{kind}.png")
    if kind == "drake":
        # Gray air is caught between the flames above his back. Below them gray is his own skin.
        y, x = np.mgrid[: img.shape[0], : img.shape[1]]
        air = np.abs(img - np.median(img[:24, :24].reshape(-1, 3), axis=0)).sum(axis=2) < 48
        mask &= ~(air & (y < 640 + (x - 400) * 0.18) & (x > 390))
    if kind == "phantom":
        # Gray air is caught inside the ring of thorns behind her head.
        air = np.abs(img - np.median(img[:24, :24].reshape(-1, 3), axis=0)).sum(axis=2) < 40
        air[210:] = False
        mask &= ~air
    if kind == "slime":
        # His face lies deep in the water: bring it up to the light.
        y, x = np.mgrid[: img.shape[0], : img.shape[1]]
        near = np.exp(-(((x - 970) / 62) ** 2 + ((y - 602) / 84) ** 2) ** 2)[..., None]
        img = np.clip(img * (1 + 0.75 * near), 0, 255).astype(np.int32)
    if kind != "dragon":
        mask = tools.halves(mask)[1]
    # Speckles of the picture are smaller than a pixel here.
    img = np.asarray(Image.fromarray(img.astype(np.uint8), "RGB").filter(ImageFilter.MedianFilter(3))).astype(np.int32)
    face, top, cell = FRAMES[kind]
    left = round(face - FACE * cell)
    y0, y1 = top, min(img.shape[0], round(top + H * cell))
    x0, x1 = max(0, left), min(img.shape[1], round(left + W * cell))
    figure = img[y0:y1, x0:x1][mask[y0:y1, x0:x1]].astype(np.uint8).reshape(1, -1, 3)
    few = Image.fromarray(figure, "RGB").quantize(COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(few.getpalette()[: COLORS * 3]).reshape(-1, 3).astype(np.int32)
    # The white of the mask and the red of eyes and cracks are too small for the palette: add them
    # by hand. The red comes last.
    f = figure[0].astype(np.int32)
    white = f[(f.min(axis=1) > 196) & (f.max(axis=1) - f.min(axis=1) < 34)]
    red = f[(f[:, 0] > 165) & (f[:, 1] < 95) & (f[:, 2] < 110)]
    accent = -1
    for tone in (white, red):
        if len(tone) > 40:
            pal = np.vstack([pal, np.median(tone, axis=0).astype(np.int32)])
            accent = len(pal) - 1 if tone is red else -1
    part = img[y0:y1, x0:x1]
    index = np.stack([((part - c) ** 2).sum(axis=2) for c in pal]).argmin(axis=0)
    solid = mask[y0:y1, x0:x1]
    # Every pixel takes the color most of its area has, so there are no mixed tones.
    out = np.full((H, W), -1)
    for gy in range(H):
        ya, yb = round(top + gy * cell) - y0, round(top + (gy + 1) * cell) - y0
        for gx in range(W):
            xa, xb = round(left + gx * cell) - x0, round(left + (gx + 1) * cell) - x0
            m = solid[max(0, ya) : yb, max(0, xa) : max(0, xb)]
            if m.size and m.mean() > 0.45:
                count = np.bincount(index[ya:yb, max(0, xa) : xb][m], minlength=len(pal))
                # Cracks are thinner than a pixel here, so a little red is enough.
                out[gy, gx] = accent if accent >= 0 and count[accent] > 0.3 * m.sum() else count.argmax()
    on = out >= 0
    on &= neighbours(on) > 0
    on &= ~lone_pieces(on)
    out[~on] = -1
    # A pixel unlike all of its neighbours is noise, unless it is bright red.
    pad = np.pad(out, 1, constant_values=-1)
    for gy, gx in zip(*np.nonzero(on)):
        around = [pad[gy, gx + 1], pad[gy + 2, gx + 1], pad[gy + 1, gx], pad[gy + 1, gx + 2]]
        own = pal[out[gy, gx]]
        if out[gy, gx] not in around and not (own[0] > 170 and own[1] < 110):
            solid_ones = [c for c in around if c >= 0]
            if solid_ones:
                out[gy, gx] = min(solid_ones, key=lambda c: ((pal[c] - own) ** 2).sum())
    # One unbroken dark line around the figure.
    line = ~on & (neighbours(on) > 0)
    picture = np.zeros((H, W, 4), np.uint8)
    picture[on] = np.concatenate([pal[out[on]], np.full((on.sum(), 1), 255)], axis=1)
    picture[line] = (12, 9, 16, 255)
    return Image.fromarray(picture, "RGBA")


def main() -> None:
    tools = pixel_tools()
    folder = ROOT / "src" / "assets" / "bosses"
    folder.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGB", (W * 3, H * 3), (70, 40, 60))
    for i, kind in enumerate(FRAMES):
        picture = closeup(kind, tools)
        picture.quantize(COLORS + 3, method=Image.Quantize.FASTOCTREE).save(folder / f"{kind}.png", optimize=True)
        sheet.paste(picture, (i % 3 * W, i // 3 * H), picture)
    if len(sys.argv) > 1:
        sheet.resize((W * 6, H * 6), Image.Resampling.NEAREST).save(sys.argv[1])


if __name__ == "__main__":
    main()
