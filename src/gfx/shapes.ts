/**
 * Computer graphics primitives, written out in full so they can be read and tested. The game draws
 * its effects and the boss's attacks with these instead of canvas shortcuts:
 *
 * - Bresenham's line algorithm (integer-only line rasterization)
 * - the midpoint circle algorithm (8-way symmetry)
 * - scanline polygon fill (even-odd spans)
 * - 2D rotation, scaling, and translation of points
 * - 3D rotation about two axes with perspective projection (cube and pyramid wireframes)
 * - midpoint displacement, a simple fractal, for lightning
 *
 * The math functions return plain data (no canvas), and the draw functions plot single pixels, so
 * the pixel art keeps its hard edges.
 */

export type Point = readonly [x: number, y: number];
export type Point3 = readonly [x: number, y: number, z: number];

// 2D transforms ---------------------------------------------------------------------------------

/** Rotates a point around the origin by `angle` radians (positive turns clockwise on screen). */
export function rotate2d(p: Point, angle: number): Point {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
}

export function scale2d(p: Point, sx: number, sy = sx): Point {
  return [p[0] * sx, p[1] * sy];
}

export function translate2d(p: Point, dx: number, dy: number): Point {
  return [p[0] + dx, p[1] + dy];
}

/** The corners of a regular polygon with n sides, centered on (cx, cy). */
export function regularPolygon(
  cx: number,
  cy: number,
  radius: number,
  n: number,
  angle = 0,
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = angle + (i / n) * Math.PI * 2;
    points.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
  }
  return points;
}

/**
 * The Koch snowflake: every side of a triangle gets a smaller triangle on its middle third, and the
 * same again on every new side, `depth` times.
 */
export function kochSnowflake(
  cx: number,
  cy: number,
  radius: number,
  depth: number,
  angle = -Math.PI / 2,
): Point[] {
  let points = regularPolygon(cx, cy, radius, 3, angle);
  for (let d = 0; d < depth; d++) {
    points = points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length]!;
      const third: Point = [(b[0] - a[0]) / 3, (b[1] - a[1]) / 3];
      const p = translate2d(a, third[0], third[1]);
      // The middle third turned 60 degrees outward is the tip of the new triangle.
      const tip = rotate2d(third, -Math.PI / 3);
      return [a, p, translate2d(p, tip[0], tip[1]), translate2d(p, third[0], third[1])];
    });
  }
  return points;
}

/** A star: points alternate between the outer radius and the inner radius. */
export function starPolygon(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points: number,
  angle = 0,
): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = angle + (i / (points * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? outer : inner;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

// Rasterization ---------------------------------------------------------------------------------

/** Every pixel of the line from (x0, y0) to (x1, y1), by Bresenham's algorithm. */
export function linePixels(x0: number, y0: number, x1: number, y1: number): Point[] {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const pixels: Point[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    pixels.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return pixels;
}

/** The outline of a circle, by the midpoint algorithm: compute one octant, mirror it eight ways. */
export function circlePixels(cx: number, cy: number, radius: number): Point[] {
  cx = Math.round(cx);
  cy = Math.round(cy);
  const r = Math.round(radius);
  const pixels: Point[] = [];
  if (r <= 0) return [[cx, cy]];
  let x = r;
  let y = 0;
  let d = 1 - r;
  while (x >= y) {
    pixels.push(
      [cx + x, cy + y],
      [cx - x, cy + y],
      [cx + x, cy - y],
      [cx - x, cy - y],
      [cx + y, cy + x],
      [cx - y, cy + x],
      [cx + y, cy - x],
      [cx - y, cy - x],
    );
    y++;
    if (d < 0) {
      d += 2 * y + 1;
    } else {
      x--;
      d += 2 * (y - x) + 1;
    }
  }
  return pixels;
}

/** Horizontal runs [y, xStart, xEnd] that fill a polygon, by the scanline even-odd rule. */
export function polygonSpans(points: readonly Point[]): [y: number, x0: number, x1: number][] {
  const spans: [number, number, number][] = [];
  if (points.length < 3) return spans;
  const ys = points.map((p) => p[1]);
  const top = Math.ceil(Math.min(...ys));
  const bottom = Math.floor(Math.max(...ys));
  for (let y = top; y <= bottom; y++) {
    const crossings: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i]!;
      const b = points[(i + 1) % points.length]!;
      // An edge counts when the scanline passes through it (top end included, bottom excluded).
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        crossings.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    crossings.sort((p, q) => p - q);
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      spans.push([y, Math.round(crossings[k]!), Math.round(crossings[k + 1]!)]);
    }
  }
  return spans;
}

// 3D --------------------------------------------------------------------------------------------

/** Rotates a 3D point about the x axis, then the y axis. */
export function rotate3d(p: Point3, rotX: number, rotY: number): Point3 {
  const [x, y, z] = p;
  const cx = Math.cos(rotX);
  const sx = Math.sin(rotX);
  const y1 = y * cx - z * sx;
  const z1 = y * sx + z * cx;
  const cy = Math.cos(rotY);
  const sy = Math.sin(rotY);
  return [x * cy + z1 * sy, y1, -x * sy + z1 * cy];
}

/**
 * Perspective projection onto the screen. `distance` is how far the viewer is from the object's
 * center: points nearer the viewer (negative z) are drawn larger.
 */
export function projectPerspective(p: Point3, distance: number): Point {
  const k = distance / (distance + p[2]);
  return [p[0] * k, p[1] * k];
}

export const CUBE_VERTICES: Point3[] = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];

export const CUBE_EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

/** A square pyramid: four base corners and the apex on top (negative y is up on screen). */
export const PYRAMID_VERTICES: Point3[] = [
  [-1, 1, -1],
  [1, 1, -1],
  [1, 1, 1],
  [-1, 1, 1],
  [0, -1.2, 0],
];

export const PYRAMID_EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [0, 4],
  [1, 4],
  [2, 4],
  [3, 4],
];

/** The screen position of every vertex of a 3D shape after rotation and projection. */
export function projectShape(
  vertices: readonly Point3[],
  size: number,
  rotX: number,
  rotY: number,
  distance = 4,
): Point[] {
  return vertices.map((v) => {
    const [px, py] = projectPerspective(rotate3d(v, rotX, rotY), distance);
    return [px * size, py * size];
  });
}

// Fractal lightning -----------------------------------------------------------------------------

/**
 * Midpoint displacement: split the segment in two, push the middle sideways by a random amount,
 * and repeat on each half with a smaller push. `random` returns numbers in [0, 1).
 */
export function lightningPath(
  from: Point,
  to: Point,
  random: () => number,
  roughness = 0.3,
  depth = 4,
): Point[] {
  let path: Point[] = [from, to];
  let offset = Math.hypot(to[0] - from[0], to[1] - from[1]) * roughness;
  for (let level = 0; level < depth; level++) {
    const next: Point[] = [path[0]!];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]!;
      const b = path[i + 1]!;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const push = (random() - 0.5) * 2 * offset;
      next.push([(a[0] + b[0]) / 2 + (-dy / len) * push, (a[1] + b[1]) / 2 + (dx / len) * push], b);
    }
    path = next;
    offset /= 2;
  }
  return path;
}

// Drawing ---------------------------------------------------------------------------------------

// A call to the canvas costs far more than the pixel it fills, so pixels that follow each other in a
// row or a column go down as one rectangle. Every pixel is still covered as often as if each was
// drawn by itself, which matters where the color is see-through.

/**
 * A row or a column of `long` square dots, `pen` pixels wide and one pixel apart, from (x, y) on.
 * Dots of two pixels cover each other but for the first and the last pixel of the row.
 */
function dotRun(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  long: number,
  across: boolean,
  pen: number,
): void {
  const reach = long + pen - 1;
  if (across) ctx.fillRect(x, y, reach, pen);
  else ctx.fillRect(x, y, pen, reach);
  if (pen < 2 || long < 2) return;
  if (across) ctx.fillRect(x + 1, y, reach - 2, pen);
  else ctx.fillRect(x, y + 1, pen, reach - 2);
}

export function plot(ctx: CanvasRenderingContext2D, pixels: readonly Point[], color: string): void {
  ctx.fillStyle = color;
  for (const [x, y] of pixels) ctx.fillRect(x, y, 1, 1);
}

/**
 * The line of linePixels, drawn as it is found. `pen` is the side of its square dots, 1 or 2 pixels.
 */
export function plotLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  pen = 1,
): void {
  ctx.fillStyle = color;
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  // Along its longer side the line takes a step with every pixel, so its runs lie that way.
  const across = dx >= -dy;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  let from = across ? x : y;
  for (;;) {
    const px = x;
    const py = y;
    const last = x === x1 && y === y1;
    if (!last) {
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
      if (across ? y === py : x === px) continue;
    }
    if (across) dotRun(ctx, Math.min(from, px), py, Math.abs(px - from) + 1, true, pen);
    else dotRun(ctx, px, Math.min(from, py), Math.abs(py - from) + 1, false, pen);
    if (last) return;
    from = across ? x : y;
  }
}

/** Connects the points in order with Bresenham lines, closing the shape if asked. */
export function plotPolyline(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  color: string,
  close = false,
): void {
  const n = close ? points.length : points.length - 1;
  for (let i = 0; i < n; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    plotLine(ctx, a[0], a[1], b[0], b[1], color);
  }
}

/** The circle of circlePixels, drawn as it is found: the runs of one octant, mirrored eight ways. */
export function plotCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  pen = 1,
): void {
  ctx.fillStyle = color;
  cx = Math.round(cx);
  cy = Math.round(cy);
  const r = Math.round(radius);
  if (r <= 0) return dotRun(ctx, cx, cy, 1, true, pen);
  let x = r;
  let y = 0;
  let d = 1 - r;
  let from = 0;
  while (x >= y) {
    const at = x;
    y++;
    if (d < 0) {
      d += 2 * y + 1;
    } else {
      x--;
      d += 2 * (y - x) + 1;
    }
    if (x === at && x >= y) continue;
    // The octant kept to one column from `from` to the row before this one.
    const to = y - 1;
    const long = to - from + 1;
    dotRun(ctx, cx + at, cy + from, long, false, pen);
    dotRun(ctx, cx - at, cy + from, long, false, pen);
    dotRun(ctx, cx + at, cy - to, long, false, pen);
    dotRun(ctx, cx - at, cy - to, long, false, pen);
    dotRun(ctx, cx + from, cy + at, long, true, pen);
    dotRun(ctx, cx - to, cy + at, long, true, pen);
    dotRun(ctx, cx + from, cy - at, long, true, pen);
    dotRun(ctx, cx - to, cy - at, long, true, pen);
    from = y;
  }
}

export function fillPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  color: string,
): void {
  ctx.fillStyle = color;
  for (const [y, x0, x1] of polygonSpans(points)) ctx.fillRect(x0, y, x1 - x0 + 1, 1);
}
