"""Cuts the people of the story scenes, src/ui/storypixels.ts, from the pictures in art/.

The pictures are pixel art already: each has a grid of its own, about ten picture pixels to a cell for
a hero and four for the Herald. Here every figure is read on that grid, one color for each cell, and
nothing is made smaller. So the hero, small and simple on the field, and the Herald have cells
of the same size, an outline of one cell, and about as many colors, and stand beside each other as
drawn by one hand. The plain cloth of the heroes also gets folds and a band of ornament along
its trim, like the robe of the Herald.

A hero is drawn with a large head, the Herald like a grown man. In the story scenes they stand side by side,
so there the heroes have a smaller head: paths of cells that differ least from their neighbours are taken
out of the hair, from top to bottom and from side to side. The face keeps every cell, and none is stretched.

Usage: python -I tools/story-heroes.py [preview_dir]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

# Colors of a figure: the common ones, and some more for small bright spots like the eyes.
COLORS, ACCENTS = 38, 14
ROOT = Path(__file__).resolve().parent.parent
# Picture, the columns to read, and about how many picture pixels are in a cell, down and across.
PEOPLE = {
    "pyro": ("heroes/ember", 0, 10.56, 10.06),
    "hydro": ("heroes/marin", 0, 9.2, 8.62),
    "geo": ("heroes/terra", 0, 9.76, 9.66),
    "electro": ("heroes/volt", 0, 9.8, 9.75),
    "cryo": ("heroes/rime", 0, 7.75, 8.0),
    "herald": ("enemies/herald", 800, 4.0, 4.0),
}
# The share of the height of a hero that is head; the cloth begins below it.
CHIN = 0.36
# The head of a hero in the story scenes: the row the head ends in, the first column of each eye, their first row and
# their width, and how many paths go out of the hair, down and across. The hair of cryo falls past the
# shoulders: `HAIR` rows further down it is as wide as before.
HEADS = {
    "pyro": (45, (31, 46, 33, 7), 12, 7),
    "hydro": (49, (34, 49, 34, 7), 12, 7),
    "geo": (45, (15, 32, 30, 8), 10, 6),
    "electro": (45, (15, 28, 31, 6), 10, 6),
    "cryo": (49, (23, 38, 31, 7), 12, 7),
}
HAIR = {"cryo": 56}
ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


def lines(img: np.ndarray, axis: int, about: float) -> tuple[float, float]:
    """The size of a cell and where the first one begins, from where the colors change."""
    change = np.abs(np.diff(img.astype(float), axis=axis)).sum(axis=2)
    change = np.minimum(change * (change > 40), 150).sum(axis=1 - axis)
    at = np.arange(len(change)) + 1
    best = (0.0, about, 0.0)
    for size in np.arange(about * 0.96, about * 1.04, 0.005):
        wave = (change * np.exp(2j * np.pi * at / size)).sum()
        if abs(wave) > best[0]:
            best = (abs(wave), size, (np.angle(wave) / (2 * np.pi)) % 1 * size)
    return best[1], best[2]


def read(name: str, left: int, tall: float, wide: float) -> np.ndarray:
    """The figure with one color for each cell, -1 where it is empty, cropped to it."""
    img = np.asarray(Image.open(ROOT / "art" / f"{name}.png").convert("RGB"))[:, left:]
    ch, y0 = lines(img, 0, tall)
    cw, x0 = lines(img, 1, wide)
    ys = np.arange(y0, img.shape[0] - ch * 0.7, ch)
    xs = np.arange(x0, img.shape[1] - cw * 0.7, cw)
    out = np.zeros((len(ys), len(xs), 3), dtype=np.int32)
    for j, y in enumerate(ys):
        for i, x in enumerate(xs):
            cell = img[int(y + ch * 0.25) : int(y + ch * 0.75) + 1, int(x + cw * 0.25) : int(x + cw * 0.75) + 1]
            out[j, i] = np.median(cell.reshape(-1, 3), axis=0)
    back = np.median(np.concatenate([out[:2].reshape(-1, 3), out[-2:].reshape(-1, 3)]), axis=0)
    solid = np.abs(out - back).sum(axis=2) > 40
    # Lone cells are dirt in the picture.
    solid &= around(solid) > 0
    out[~solid] = -1
    rows, cols = np.nonzero(solid)
    return out[rows.min() : rows.max() + 1, cols.min() : cols.max() + 1]


def around(solid: np.ndarray) -> np.ndarray:
    """How many of the four neighbours of each cell are solid."""
    pad = np.pad(solid.astype(int), 1)
    return pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]


def centered(px: np.ndarray) -> np.ndarray:
    """As much room on both sides of the feet, so a figure stands on its middle column."""
    h, w = px.shape[:2]
    feet = np.nonzero((px[int(h * 0.8) :, :, 0] >= 0).any(axis=0))[0]
    middle = int(round((feet.min() + feet.max() + 1) / 2))
    half = max(middle, w - middle)
    out = np.full((h, half * 2, 3), -1, dtype=np.int32)
    out[:, half - middle : half - middle + w] = px
    return out


def dressed(px: np.ndarray) -> np.ndarray:
    """Folds in the plain cloth, and a band of small ornament along its trim."""
    out = px.copy()
    h, w = px.shape[:2]
    solid = px[..., 0] >= 0
    luma = (px * np.array([0.3, 0.59, 0.11])).sum(axis=2)
    r, g, b = (px[..., k] for k in range(3))
    skin = (r > 150) & (r - b > 40) & (r - b < 130) & (g > 100) & (luma > 125)
    start = int(h * CHIN)
    # Cloth is where the cells around a cell have nearly its own color.
    plain = np.zeros((h, w), dtype=bool)
    for y in range(max(2, start), h - 2):
        for x in range(2, w - 2):
            if not solid[y, x] or skin[y, x]:
                continue
            near = px[y - 1 : y + 2, x - 1 : x + 2].reshape(-1, 3)
            if (near[:, 0] < 0).any():
                continue
            plain[y, x] = np.abs(near - px[y, x]).sum(axis=1).max() < 66
    for y in range(start, h):
        cols = np.nonzero(solid[y])[0]
        if not len(cols):
            continue
        # The folds fall from the shoulders and open with the coat.
        middle, half = w / 2, max(8.0, min(34.0, (cols.max() - cols.min() + 1) / 2))
        for x in range(w):
            if not plain[y, x]:
                continue
            u = (x + 0.5 - middle) / half
            wave = np.sin(u * 13 + 0.6 * np.sin(y * 0.11 + u * 3)) + 0.55 * np.sin(u * 29 + y * 0.045 + 1.7)
            tone = 2 if wave > 0.95 else 1 if wave > 0.3 else -1 if wave < -0.75 else 0
            if tone == 0:
                continue
            own = px[y, x].astype(float)
            dark = luma[y, x] < 70
            if dark:
                add = np.array([15, 13, 20]) * tone if tone > 0 else np.array([-9, -9, -8])
                out[y, x] = np.clip(own + add * (1 if tone > 0 else 1), 4, 255)
            else:
                by = {2: 1.12, 1: 1.05, -1: 0.86}[tone]
                out[y, x] = np.clip(own * by + (0 if tone > 0 else np.array([0, 0, 5])), 0, 255)
    # Trim: gold or bright cells on dark cloth, or a line of another color on light cloth.
    gold = solid & (r > 140) & (g > 85) & (r - b > 70) & ~skin
    gold |= solid & (b > 170) & (b - g > 60) & (luma < 140)
    pale = luma > 110
    gold[:start] = False
    reach = np.full((h, w), 99)
    reach[gold] = 0
    for step in range(1, 5):
        pad = np.pad(reach, 1, constant_values=99)
        near = np.minimum.reduce([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]])
        reach = np.minimum(reach, np.where(near + 1 == step, step, 99))
    for y in range(start, h):
        for x in range(w):
            cold = pale[y, x] and b[y, x] > r[y, x]
            if cold or not plain[y, x] or not 2 <= reach[y, x] <= 4:
                continue
            at = (x + y * 2) % 7
            if (reach[y, x], at) not in ((2, 0), (3, 1), (3, 6), (4, 0), (2, 3)):
                continue
            j, i = min(
                ((j, i) for j in range(max(0, y - 4), min(h, y + 5)) for i in range(max(0, x - 4), min(w, x + 5)) if gold[j, i]),
                key=lambda c: abs(c[0] - y) + abs(c[1] - x),
            )
            out[y, x] = px[j, i] * 0.62 + px[y, x] * 0.1
    return out


def path(px: np.ndarray, keep: np.ndarray) -> list[int]:
    """The column of each row that is missed least, one path from top to bottom. `keep` guards cells."""
    f = np.where(px[..., :1] < 0, np.array([90, 60, 120]), px).astype(float)
    side = np.abs(np.diff(f, axis=1)).sum(axis=2)
    down = np.abs(np.diff(f, axis=0)).sum(axis=2) * 0.5
    cost = keep.copy()
    cost[:, 1:] += side
    cost[:, :-1] += side
    cost[1:] += down
    cost[:-1] += down
    # A step to the side costs a little, so the paths run straight through the strands.
    bend = 25
    h, w = cost.shape
    best = cost.copy()
    for y in range(1, h):
        left, right = np.r_[1e12, best[y - 1, :-1]], np.r_[best[y - 1, 1:], 1e12]
        best[y] += np.minimum(np.minimum(left, right) + bend, best[y - 1])
    way = [int(best[-1].argmin())]
    for y in range(h - 2, -1, -1):
        x = way[-1]
        way.append(min((k for k in (x, x - 1, x + 1) if 0 <= k < w), key=lambda k: best[y, k] + bend * (k != x)))
    return way[::-1]


def without(grid: np.ndarray, way: list[int], front: bool, empty: float) -> np.ndarray:
    """The rows without the cells of a path, filled up with an empty one in front or behind."""
    h, w = grid.shape[:2]
    keep = np.ones((h, w), dtype=bool)
    keep[range(h), way] = False
    rest = grid[keep].reshape(h, w - 1, *grid.shape[2:])
    room = np.full((h, 1, *grid.shape[2:]), empty, dtype=grid.dtype)
    return np.concatenate([room, rest] if front else [rest, room], axis=1)


def small_head(who: str, px: np.ndarray) -> np.ndarray:
    """The upper part of a hero with a smaller head, as many rows as change."""
    neck, (first, second, top, wide), cols, rows = HEADS[who]
    head = px[:neck].copy()
    guard = np.where(head[..., 0] < 0, 300.0, 0.0)
    eyes = np.zeros(guard.shape)
    for n, eye in enumerate((first, second)):
        guard[top - 3 : top + 9, eye - 1 : eye + wide + 1] = 900
        eyes[top, eye] = n + 1
    # One path on each side of the face in turn, so the face stays over the collar.
    middle = (first + second + wide) // 2
    for i in range(cols):
        left = i % 2 == 0
        other = np.arange(px.shape[1]) >= middle if left else np.arange(px.shape[1]) < middle
        way = path(head, guard + other * 1e6)
        head, guard = without(head, way, left, -1), without(guard, way, left, 300)
        eyes = without(eyes, way, left, 0)
    head, guard, eyes = (g.swapaxes(0, 1) for g in (head, guard, eyes))
    for _ in range(rows):
        way = path(head, guard)
        head, guard, eyes = without(head, way, True, -1), without(guard, way, True, 300), without(eyes, way, True, 0)
    head, eyes = head.swapaxes(0, 1), eyes.swapaxes(0, 1)
    print(who, "eyes", [[int(v) for v in np.argwhere(eyes == n)[0]][::-1] for n in (1, 2)])
    # Long hair comes back to its old width on its way down.
    lower = px[neck : neck + HAIR.get(who, 0)].copy()
    for y, row in enumerate(lower):
        off = round(cols / 2 * (1 - y / len(lower)))
        for turn in (1, -1):
            cells = row[::turn].copy()
            start = int(np.nonzero(cells[:, 0] >= 0)[0][0])
            gone = [start + k for k in (3, 5, 7, 9, 11, 4)[:off]]
            row[::turn] = np.concatenate([np.full((off, 3), -1), np.delete(cells, gone, axis=0)])
    return np.concatenate([head, lower])


def encode(px: np.ndarray) -> tuple[str, str]:
    """The palette, six digits to a color, and the rows: a count before a letter that repeats."""
    solid = px[..., 0] >= 0
    q = Image.fromarray(px[solid].astype(np.uint8).reshape(1, -1, 3), "RGB").quantize(
        colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    )
    pal = np.array(q.getpalette()[: COLORS * 3]).reshape(-1, 3).astype(np.int32)
    # Then, one after the other, the cells that no color of the palette comes near.
    cells = px[solid]
    for _ in range(ACCENTS):
        off = ((cells[:, None, :] - pal[None]) ** 2).sum(axis=2).min(axis=1)
        worst = cells[off.argmax()]
        same = ((cells - worst) ** 2).sum(axis=1) < 500
        pal = np.vstack([pal, cells[same].mean(axis=0).astype(np.int32)])
    index = np.full(solid.shape, -1)
    index[solid] = np.argmin(((px[solid][:, None, :] - pal[None]) ** 2).sum(axis=2), axis=1)
    used = sorted({int(i) for i in index[solid]}, key=lambda i: int(pal[i].sum()))
    letter = {i: ALPHABET[n] for n, i in enumerate(used)} | {-1: "."}
    rows = []
    for row in index:
        line, last, run = "", None, 0
        for cell in [*(letter[int(v)] for v in row), None]:
            if cell == last:
                run += 1
                continue
            if last is not None:
                line += (str(run) if run > 1 else "") + last
            last, run = cell, 1
        rows.append(line)
    return "".join("%02x%02x%02x" % tuple(int(v) for v in pal[i]) for i in used), "/".join(rows)


def main() -> None:
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    blocks, heads = [], []
    for who, (name, left, tall, wide) in PEOPLE.items():
        px = centered(read(name, left, tall, wide))
        if who != "herald":
            px = dressed(px)
        palette, rows = encode(px)
        print(who, px.shape[:2], len(palette) // 6, "colors")
        if folder:
            rgba = np.zeros((*px.shape[:2], 4), dtype=np.uint8)
            rgba[..., :3] = np.maximum(px, 0)
            rgba[..., 3] = (px[..., 0] >= 0) * 255
            Image.fromarray(rgba).save(folder / f"{who}.png")
        block = '  {}: {{\n    width: {},\n    palette: "{}",\n    rows: "{}",\n  }},'
        blocks.append(block.format(who, px.shape[1], palette, rows))
        if who in HEADS:
            heads.append(block.format(who, px.shape[1], *encode(small_head(who, px))))
    text = (
        "// Made by tools/story-heroes.py from the pictures in art/. Do not edit by hand.\n\n"
        'import type { CharacterId } from "../game/party/characters";\n'
        'import type { EnemyPixels } from "../gfx/enemypixels";\n\n'
        "/** The people of the story scenes, run-length coded like the enemies of the field. */\n"
        'export const STORY_PIXELS: Record<CharacterId | "herald", EnemyPixels> = {\n' + "\n".join(blocks) + "\n};\n\n"
        "/** The upper rows of the heroes with the smaller head they have beside the Herald. */\n"
        "export const STORY_HEADS: Record<CharacterId, EnemyPixels> = {\n" + "\n".join(heads) + "\n};\n"
    )
    (ROOT / "src" / "ui" / "storypixels.ts").write_text(text, encoding="utf-8", newline="\n")
    print("wrote src/ui/storypixels.ts")


main()
