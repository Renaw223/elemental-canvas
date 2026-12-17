"""Cuts the title picture into the two layers the title screen uses.

    python -I tools/title-art.py

Reads art/title/valley.png and writes, at half its size:
  src/assets/title-valley.png  the far view; behind the ridge the mist simply goes on
  src/assets/title-ridge.png   the grassy ridge in front, with a transparent background

The ridge is everything dark that hangs together with the bottom edge of the picture. With the two
apart, the title screen can move them at different speeds.
"""

from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SIZE = (768, 432)
# The ridge stops being dark at this brightness, and it never reaches above this line (column,
# row): on the right the dark forest behind it would run into it.
DARK = 44
LINE = [(0, 338), (560, 338), (600, 376), (640, 378), (700, 364), (767, 350)]
TOP = min(y for _, y in LINE)
# Flowers whose heads stand out above the grass: (column, row).
FLOWERS = [(234, 394), (234, 388), (555, 390), (540, 402), (569, 401)]


def top_at(x):
    for (x0, y0), (x1, y1) in zip(LINE, LINE[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return LINE[-1][1]


def light(c):
    return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]


art = Image.open(ROOT / "art/title/valley.png").convert("RGB").resize(SIZE, Image.NEAREST)
w, h = SIZE
px = art.load()

# Grow upward from the bottom edge through dark pixels.
ridge = [[False] * w for _ in range(h)]
queue = deque((x, h - 1) for x in range(w))
for x, y in queue:
    ridge[y][x] = True
while queue:
    x, y = queue.popleft()
    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
        if 0 <= nx < w and top_at(nx) <= ny < h and not ridge[ny][nx] and light(px[nx, ny]) < DARK:
            ridge[ny][nx] = True
            queue.append((nx, ny))

# Flowers, stones, and leaves inside the ridge are bright: below the line of the grass, all of it
# belongs to the ridge.
for x in range(w):
    column = [y for y in range(TOP, h) if ridge[y][x]]
    solid = next((y for y in column if all(ridge[k][x] for k in range(y, min(h, y + 5)))), h - 1)
    for y in range(solid, h):
        ridge[y][x] = True

# The mist is blue and these flowers are warm, so their petals are easy to tell apart.
for cx, cy in FLOWERS:
    for y in range(cy - 13, min(h, cy + 13)):
        for x in range(cx - 13, cx + 13):
            if px[x, y][0] > px[x, y][2] + 8:
                ridge[y][x] = True

front = Image.new("RGBA", SIZE, (0, 0, 0, 0))
fp = front.load()
back = art.copy()
bp = back.load()
for x in range(w):
    edge = next((y for y in range(TOP, h) if ridge[y][x]), h)
    for y in range(h):
        if ridge[y][x]:
            fp[x, y] = (*px[x, y], 255)
            # Behind the ridge the picture goes on downward, mirrored at the grass line.
            bp[x, y] = px[x, max(0, 2 * edge - y - 1)]

out = ROOT / "src/assets"
back.quantize(256, method=Image.MAXCOVERAGE, kmeans=3, dither=Image.NONE).save(
    out / "title-valley.png", optimize=True
)
front.quantize(128, method=Image.FASTOCTREE, dither=Image.NONE).save(
    out / "title-ridge.png", optimize=True
)
for name in ("title-valley.png", "title-ridge.png"):
    print(name, (out / name).stat().st_size // 1024, "KB")
