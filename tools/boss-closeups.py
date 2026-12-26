"""Cuts the close-ups of the bosses for their title cards out of the pictures in art/enemies/.

    python -I tools/boss-closeups.py [preview.png]

Writes src/assets/bosses/<kind>.png: 420 by 180 pixels with a transparent background, in a small
palette. The boss fills the frame and runs out of it below and to the right, turned so that it
rears up or leans toward the player. Its face stands near the same column every time (FACE, the
same number as in src/ui/bosscloseup.ts).
"""
import sys
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
W, H = 420, 180
# Samples of the picture along each side of a pixel.
FINE = 5
COLORS = 26
# The column a face stands in. Wide bosses stand a little to the right of it, clear of the words.
FACE = 189
# Where the face is in the picture, the column and the row it stands in here, how many pixels of the
# picture make one here, and how far the figure is turned: raised heads, bodies that lean toward the player.
FRAMES = {
    "herald": (995, 185, FACE, 72, 2.25, -9),
    "wisp": (962, 420, FACE + 6, 92, 3.1, -10),
    "brute": (1050, 240, FACE + 16, 74, 2.9, -8),
    "drake": (300, 690, FACE, 84, 2.45, 17),
    "phantom": (1050, 170, FACE, 70, 2.2, -10),
    "slime": (970, 602, FACE + 24, 108, 3.5, -5),
    "witch": (982, 232, FACE + 20, 82, 2.5, -8),
    "dragon": (110, 490, FACE, 80, 3.1, 14),
}


def neighbours(on: np.ndarray) -> np.ndarray:
    """How many of the four neighbours of each pixel are solid."""
    pad = np.pad(on.astype(int), 1)
    return pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]


def lone_pieces(on: np.ndarray, most: int) -> np.ndarray:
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
        if len(piece) > most or max(y for y, _ in piece) == H - 1:
            out[tuple(np.array(piece).T)] = True
    return out


def pixel_tools():
    """The cutting tools of enemy-pixels.py, whose name cannot be imported directly."""
    spec = spec_from_file_location("enemy_pixels", ROOT / "tools" / "enemy-pixels.py")
    module = module_from_spec(spec)
    sys.dont_write_bytecode = True
    spec.loader.exec_module(module)
    return module


def wing_behind(img: np.ndarray, mask: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Its large wing stands far behind the head: bring it into the frame, behind the neck."""
    near, down = 480, 190
    y, x = np.mgrid[: img.shape[0], : img.shape[1]]
    wing = mask & (x > 625) & (y < 540)
    body = mask & ~wing & ~((x > 335) & (y < 345))
    moved = np.zeros_like(mask)
    moved[down:, :-near] = wing[:-down, near:]
    # Beside the neck it would end in a straight cut.
    moved &= np.maximum.accumulate(body, axis=1) | (y < 470)
    behind = moved & ~body
    out = img.copy()
    out[behind] = np.roll(img, (down, -near), axis=(0, 1))[behind] * 0.72
    return out, body | behind


def turned(img: Image.Image, mask: np.ndarray, x, y, col, row, cell, turn) -> tuple[np.ndarray, np.ndarray]:
    """The frame out of the picture, turned around the face, with FINE by FINE samples to a pixel."""
    c, s = np.cos(np.radians(turn)) * cell / FINE, np.sin(np.radians(turn)) * cell / FINE
    fx, fy = (col + 0.5) * FINE, (row + 0.5) * FINE
    way = (c, s, x - c * fx - s * fy, -s, c, y + s * fx - c * fy)
    size = (W * FINE, H * FINE)
    part = img.transform(size, Image.Transform.AFFINE, way, Image.Resampling.NEAREST)
    solid = Image.fromarray(mask.astype(np.uint8) * 255, "L").transform(size, Image.Transform.AFFINE, way)
    return np.asarray(part).astype(np.int32), np.asarray(solid) > 127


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
    if kind in ("wisp", "witch"):
        # Gray air is caught between her curls, and in the charms of the hat.
        mask &= np.abs(img - np.median(img[:24, :24].reshape(-1, 3), axis=0)).sum(axis=2) >= 34
    if kind == "slime":
        # His face lies deep in the water: bring it up to the light.
        y, x = np.mgrid[: img.shape[0], : img.shape[1]]
        near = np.exp(-(((x - 970) / 62) ** 2 + ((y - 602) / 84) ** 2) ** 2)[..., None]
        img = np.clip(img * (1 + 0.75 * near), 0, 255).astype(np.int32)
    if kind == "dragon":
        img, mask = wing_behind(img, mask)
    else:
        mask = tools.halves(mask)[1]
    # Speckles of the picture are smaller than a pixel here.
    smooth = Image.fromarray(img.astype(np.uint8), "RGB").filter(ImageFilter.MedianFilter(5))
    part, solid = turned(smooth, mask, *FRAMES[kind])
    figure = part[solid].astype(np.uint8).reshape(1, -1, 3)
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
    index = np.stack([((part - c) ** 2).sum(axis=2) for c in pal]).argmin(axis=0)
    # Every pixel takes the color most of its area has, so there are no mixed tones.
    out = np.full((H, W), -1)
    for gy in range(H):
        for gx in range(W):
            here = np.s_[gy * FINE : (gy + 1) * FINE, gx * FINE : (gx + 1) * FINE]
            m = solid[here]
            if m.mean() > 0.45:
                count = np.bincount(index[here][m], minlength=len(pal))
                # Cracks are thinner than a pixel here, so a little red is enough.
                out[gy, gx] = accent if accent >= 0 and count[accent] > 0.3 * m.sum() else count.argmax()
    on = out >= 0
    on &= neighbours(on) > 0
    on &= ~lone_pieces(on, 1 if kind in ("herald", "dragon") else 150)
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
    # Away from the face the figure is made of patches, not of single pixels.
    for _ in range(2):
        pad = np.pad(np.where(on, out, -1), 1, constant_values=-1)
        calm = out.copy()
        for gy, gx in zip(*np.nonzero(on)):
            if abs(gx - FRAMES[kind][2]) < 24 and abs(gy - FRAMES[kind][3]) < 26:
                continue
            block = pad[gy : gy + 3, gx : gx + 3].ravel()
            block = block[block >= 0]
            own = pal[out[gy, gx]]
            if (block == out[gy, gx]).sum() < 3 and not (own[0] > 170 and own[1] < 110):
                calm[gy, gx] = np.bincount(block).argmax()
        out = calm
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
