"""Turns the enemy pictures in art/enemies/ into the pixel art in src/gfx/enemypixels.ts.

A boss picture holds the creature at two ranks on a flat background: the lesser one (left or top)
and the boss (right or bottom); the dragon is drawn once. Only the Tide King keeps his lesser rank:
the Tide Slimes are his people. The servants of the other bosses have pictures of their own, two to
a file. A figure is cut out, scaled to the size it has on the field at four pixels per cell, and
reduced to a small palette.

Usage: python -I tools/enemy-pixels.py [preview.png]
"""
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
COLORS = 46
# Printable characters that need no escaping in a template string, without the dot (empty).
ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

# How tall the boss is in pixels. Wide creatures go by width.
BOSSES = {
    "herald": ("h", 160),
    "wisp": ("h", 112),
    "brute": ("h", 178),
    "phantom": ("h", 160),
    "slime": ("h", 92),
    "drake": ("w", 216),
    "witch": ("h", 154),
    "dragon": ("w", 236),
}
# The small ones: the picture, which half of it (None: all of it), and the size.
SERVANTS = {
    "slime": ("slime", 0, "h", 46),
    "blot": ("blot-chime", 0, "h", 76),
    "chime": ("blot-chime", 1, "h", 88),
    "gatehand": ("gatehand-hearth", 0, "h", 84),
    "hearth": ("gatehand-hearth", 1, "h", 88),
    "veil": ("veil-doll", 0, "h", 92),
    "doll": ("veil-doll", 1, "h", 104),
    "crow": ("crow", None, "w", 88),
}


def flood(close: np.ndarray) -> np.ndarray:
    """The background: every background colored pixel reachable from the border."""
    h, w = close.shape
    seen = np.zeros_like(close)
    queue: deque[tuple[int, int]] = deque()
    for x in range(w):
        queue.extend([(0, x), (h - 1, x)])
    for y in range(h):
        queue.extend([(y, 0), (y, w - 1)])
    while queue:
        y, x = queue.popleft()
        if y < 0 or x < 0 or y >= h or x >= w or seen[y, x] or not close[y, x]:
            continue
        seen[y, x] = True
        queue.extend([(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)])
    return seen


def cut(path: Path) -> tuple[np.ndarray, np.ndarray]:
    raw = np.asarray(Image.open(path).convert("RGBA")).astype(np.int32)
    img = raw[..., :3]
    corners = np.concatenate([c.reshape(-1, 3) for c in (img[:24, :24], img[:24, -24:], img[-24:, :24], img[-24:, -24:])])
    bg = np.median(corners, axis=0)
    d = np.abs(img - bg).sum(axis=2)
    if raw[..., 3].min() < 20:  # the background is already transparent
        return img, raw[..., 3] > 128
    back = flood(d < 34)
    # Gaps closed in by the figure (between an arm and a staff) are background too.
    return img, ~(back | (d < 12))


def halves(mask: np.ndarray) -> list[np.ndarray]:
    """Splits the mask at its widest empty band, across or down."""
    best = (0, 0, 0)
    for axis in (0, 1):
        line = mask.sum(axis=axis) > 2
        on = np.nonzero(line)[0]
        start = None
        for i in range(on[0], on[-1] + 1):
            if not line[i]:
                start = i if start is None else start
            elif start is not None:
                best = max(best, (i - start, axis, (i + start) // 2))
                start = None
    _, axis, at = best
    a, b = mask.copy(), mask.copy()
    if axis == 0:
        a[:, at:] = False
        b[:, :at] = False
    else:
        a[at:, :] = False
        b[:at, :] = False
    return [a, b]


def sample(img: np.ndarray, mask: np.ndarray, by: str, size: int) -> np.ndarray:
    ys, xs = np.nonzero(mask)
    top, bottom, left, right = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    cell = (bottom - top) / size if by == "h" else (right - left) / size
    h, w = int(round((bottom - top) / cell)), int(round((right - left) / cell))
    figure = img[mask].astype(np.uint8).reshape(1, -1, 3)
    q = Image.fromarray(figure, "RGB").quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(q.getpalette()[: COLORS * 3]).reshape(-1, 3).astype(np.int32)
    # Small bright accents (glowing eyes) are too few pixels for the median cut: add them by hand.
    f = img[mask]
    for pick in (
        (f[:, 0] > 190) & (f[:, 1] < 90) & (f[:, 2] < 110),
        (f[:, 0] < 140) & (f[:, 1] > 200) & (f[:, 2] > 220),
        (f[:, 0] > 230) & (f[:, 1] > 190) & (f[:, 2] < 120),
    ):
        if pick.sum() > 40:
            pal = np.vstack([pal, np.median(f[pick], axis=0).astype(np.int32)])
    flat = img.reshape(-1, 3)
    index = np.argmin(((flat[:, None, :] - pal[None]) ** 2).sum(axis=2), axis=1).reshape(img.shape[:2])
    out = np.zeros((h, w, 4), dtype=np.uint8)
    for gy in range(h):
        ya, yb = int(round(top + gy * cell)), max(int(round(top + gy * cell)) + 1, int(round(top + (gy + 1) * cell)))
        for gx in range(w):
            xa, xb = int(round(left + gx * cell)), max(int(round(left + gx * cell)) + 1, int(round(left + (gx + 1) * cell)))
            m = mask[ya:yb, xa:xb]
            if m.size == 0 or m.mean() < 0.42:
                continue
            k = np.bincount(index[ya:yb, xa:xb][m], minlength=len(pal)).argmax()
            out[gy, gx] = (*pal[k], 255)
    # Drop lone pixels.
    solid = np.pad(out[..., 3] > 0, 1)
    near = solid[:-2, 1:-1] | solid[2:, 1:-1] | solid[1:-1, :-2] | solid[1:-1, 2:]
    out[~near] = 0
    return out


def trim(px: np.ndarray) -> np.ndarray:
    """Keeps the largest connected piece, without stray threads, and crops to it."""
    h, w = px.shape[:2]
    left = {(y, x) for y, x in zip(*np.nonzero(px[..., 3]))}
    best: set[tuple[int, int]] = set()
    while left:
        stack, piece = [left.pop()], set()
        while stack:
            y, x = stack.pop()
            piece.add((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    n = (y + dy, x + dx)
                    if n in left:
                        left.remove(n)
                        stack.append(n)
        best = max(best, piece, key=len)
    out = np.zeros_like(px)
    for y, x in best:
        out[y, x] = px[y, x]
    ys, xs = np.nonzero(out[..., 3])
    return out[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]


def encode(px: np.ndarray) -> str:
    """Run-length rows: a letter per palette entry, a count before it when it repeats."""
    rows = []
    colors = [tuple(c[:3]) for c in px.reshape(-1, 4) if c[3]]
    used = sorted(set(colors), key=lambda c: sum(int(v) for v in c))
    code = {c: ALPHABET[i] for i, c in enumerate(used)}
    for row in px:
        line, last, run = "", None, 0
        for p in [*row, None]:
            ch = None if p is None else ("." if not p[3] else code[tuple(p[:3])])
            if ch == last:
                run += 1
                continue
            if last is not None:
                line += (str(run) if run > 1 else "") + last
            last, run = ch, 1
        rows.append(line)
    palette = "".join("%02x%02x%02x" % tuple(int(v) for v in c) for c in used)
    return f'{{\n      width: {px.shape[1]},\n      palette: "{palette}",\n      rows: "{"/".join(rows)}",\n    }}'


def main() -> None:
    art: dict[str, dict[str, np.ndarray]] = {}
    for kind, (by, size) in BOSSES.items():
        img, mask = cut(ROOT / "art" / "enemies" / f"{kind}.png")
        art[kind] = {"boss": sample(img, mask if kind == "dragon" else halves(mask)[1], by, size)}
    for kind, (name, half, by, size) in SERVANTS.items():
        img, mask = cut(ROOT / "art" / "enemies" / f"{name}.png")
        part = mask if half is None else halves(mask)[half]
        px = sample(img, part, by, size)
        art[kind] = {"lesser": trim(px) if kind == "doll" else px, **art.get(kind, {})}
    blocks, shots = [], []
    for kind, ranks in art.items():
        print(kind, {r: px.shape[:2] for r, px in ranks.items()})
        shots += ranks.values()
        inner = "\n".join(f"    {rank}: {encode(px)}," for rank, px in ranks.items())
        blocks.append(f"  {kind}: {{\n{inner}\n  }},")
    text = (
        "// Made by tools/enemy-pixels.py from the pictures in art/enemies/. Do not edit by hand.\n"
        "// Rows are run-length coded and split by a slash: a count (left out when it is 1), then a\n"
        "// letter for the palette entry (a is the first) or a dot for empty.\n\n"
        'import type { EnemyKind } from "../game/battle/enemies";\n\n'
        "export interface EnemyPixels {\n  width: number;\n  /** Six hex digits per color. */\n  palette: string;\n  rows: string;\n}\n\n"
        "/** A boss has only its boss picture, a servant only the lesser one; the slime has both. */\n"
        "export const ENEMY_PIXELS: Record<EnemyKind, { lesser?: EnemyPixels; boss?: EnemyPixels }> = {\n"
        + "\n".join(blocks) + "\n};\n"
    )
    (ROOT / "src" / "gfx" / "enemypixels.ts").write_text(text, encoding="utf-8")
    if len(sys.argv) > 1:
        sheet = Image.new("RGB", (1000, 840), (84, 110, 130))
        x = y = row = 8
        for s in shots:
            if x + s.shape[1] > 990:
                x, y, row = 8, y + row + 8, 0
            im = Image.fromarray(s, "RGBA")
            sheet.paste(im, (x, y), im)
            x += s.shape[1] + 12
            row = max(row, s.shape[0])
        sheet.resize((2000, 1680), Image.Resampling.NEAREST).save(sys.argv[1])


if __name__ == "__main__":
    main()
