/**
 * Recognizes the shape a player drew with one stroke: a circle, a triangle, or a square (any
 * rectangle). The game turns each shape into a solid (sphere, pyramid, cube; see solids.ts).
 *
 * How it works, in plain steps:
 * 1. The path must be closed: the end of the stroke lands near its start.
 * 2. The path is smoothed (a moving average, which removes the staircase of the pixel grid) and
 *    resampled to equal steps along its length.
 * 3. At every sample the turning angle is measured between the way in and the way out. A circle
 *    turns a little everywhere. A polygon turns sharply at its corners and hardly at all between.
 * 4. Sharp turns are counted as corners: none is a circle, three a triangle, four a square.
 *    A stroke that does not close is a line when it runs straight, or a V (a chevron) when it
 *    runs straight, turns once sharply, and runs straight again.
 * 5. Two more closed shapes are found by measuring instead of counting corners:
 *    - a star: walking around it, the distance from its middle rises and falls five times, and
 *      falls deep (to under 0.6 of the points). That is true for a star outline and for the
 *      five-line star drawn in one go, and false for a pentagon, whose sides stay far out.
 *    - a sword: a long thin blade. Its main axis (principal component analysis of the points)
 *      is at least three times longer than it is wide, and it encloses a real area, so a wall
 *      painted up and down over itself is never taken for a blade.
 *    Anything else (a zigzag, a scribble) is not a shape.
 *
 * Pure math with no drawing and no game state, so it is easy to test.
 */

import { bresenham } from "./line";

export interface Pt {
  x: number;
  y: number;
}

export type ShapeKind = "circle" | "triangle" | "square" | "line" | "chevron" | "star" | "sword";

export interface Recognized {
  shape: ShapeKind;
  /** The middle of the drawing and its size, in grid cells. */
  cx: number;
  cy: number;
  w: number;
  h: number;
  /**
   * A triangle or a V: which way its tip points. A line: which way it runs from start to end.
   * A sword: which way its blade runs, toward the end that reaches farther (the point).
   * In radians, 0 is right and y grows downward.
   */
  angle: number;
  /** A line: where it started and where it ended. A V: the two ends of its arms. */
  ends?: [Pt, Pt];
  /** A V: the corner where its two arms meet. */
  vertex?: Pt;
}

/** Smallest drawing that counts as a shape: the longer and shorter side, in cells. */
const MIN_LONG = 10;
const MIN_SHORT = 7;
/** How close the end must come to the start, as a fraction of the path length. */
const CLOSE_RATIO = 0.17;
/** Samples along the closed path, and the most samples apart the turning angle is measured. */
const SAMPLES = 64;
const MAX_SPAN = 6;
/** A turn sharper than this many degrees is a corner. */
const CORNER_DEG = 62;
/** A circle may be a little squashed, but not a thin ellipse. */
const MAX_ASPECT = 2.1;
/**
 * A star's notches come in under this fraction of its farthest point, and a point or a notch
 * must clear the middle of the drawing's range by this fraction of the range.
 */
const STAR_DIP = 0.6;
const STAR_BAND = 0.12;
/**
 * A blade is this many times longer than wide, at least this long and wide in cells, and fills
 * at least this much of its own box (a stroke painted back over itself fills almost none).
 */
const BLADE_STRETCH = 3;
const BLADE_MIN_LONG = 16;
const BLADE_MIN_WIDE = 3;
const BLADE_MIN_FILL = 0.3;

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pathLength(points: readonly Pt[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1]!, points[i]!);
  return total;
}

/** A moving average over three points, ends kept, to take the staircase out of a grid path. */
function smooth(points: readonly Pt[]): Pt[] {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    return { x: (a.x + p.x + b.x) / 3, y: (a.y + p.y + b.y) / 3 };
  });
}

/** `count` points spread evenly along the path. */
function resample(points: readonly Pt[], count: number): Pt[] {
  const total = pathLength(points);
  const step = total / count;
  const out: Pt[] = [points[0]!];
  let carried = 0;
  let prev = points[0]!;
  for (let i = 1; i < points.length && out.length < count; i++) {
    let cur = points[i]!;
    let d = dist(prev, cur);
    while (carried + d >= step && out.length < count) {
      const t = (step - carried) / d;
      const p = { x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t };
      out.push(p);
      prev = p;
      d = dist(prev, cur);
      carried = 0;
    }
    carried += d;
    prev = cur;
    cur = points[i]!;
  }
  while (out.length < count) out.push(points[points.length - 1]!);
  return out;
}

/** The turn in degrees (0 to 180) between the way into point i and the way out of it. */
function turnAt(ring: readonly Pt[], i: number, span: number): number {
  const n = ring.length;
  const a = ring[(i - span + n * 2) % n]!;
  const b = ring[i]!;
  const c = ring[(i + span) % n]!;
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  const lu = Math.hypot(ux, uy);
  const lv = Math.hypot(vx, vy);
  if (lu === 0 || lv === 0) return 0;
  const cos = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** How many sharp corners the closed path has. Neighbouring sharp points count once. */
export function countCorners(points: readonly Pt[]): number {
  return findCorners(points).length;
}

/**
 * Where the sharp corners of the closed path are, in the order they were drawn. Each comes with
 * how many samples it lies from the start of the stroke (the nearer to the start, the smaller).
 */
export function findCorners(points: readonly Pt[]): { p: Pt; fromStart: number }[] {
  const ring = resample(smooth(smooth(points)), SAMPLES);
  const n = ring.length;
  // Measure over about half the shortest side, so a thin rectangle keeps its four corners apart.
  const xs = ring.map((p) => p.x);
  const ys = ring.map((p) => p.y);
  const shortSide = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const perimeter = pathLength([...ring, ring[0]!]) || 1;
  const span = Math.max(3, Math.min(MAX_SPAN, Math.round((shortSide * 0.5 * SAMPLES) / perimeter)));
  const turns = ring.map((_, i) => turnAt(ring, i, span));
  const corners: { p: Pt; fromStart: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = turns[i]!;
    if (t < CORNER_DEG) continue;
    // Count only the sharpest point of a run of sharp points.
    let isPeak = true;
    for (let k = -span; k <= span; k++) {
      if (k === 0) continue;
      const other = turns[(i + k + n) % n]!;
      if (other > t || (other === t && k < 0)) {
        isPeak = false;
        break;
      }
    }
    if (isPeak) corners.push({ p: ring[i]!, fromStart: Math.min(i, n - i) });
  }
  return corners;
}

/** The angle at corner `a` of the triangle a, b, c, in degrees. */
function angleAt(a: Pt, b: Pt, c: Pt): number {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const cos = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/**
 * Which way a drawn triangle points, in radians (0 is right, and y grows downward, so straight up
 * is minus a quarter turn). The tip is the sharpest corner; when the triangle is nearly even, it is
 * the corner where the player started drawing.
 */
function triangleTip(corners: { p: Pt; fromStart: number }[]): number {
  const [a, b, c] = [corners[0]!, corners[1]!, corners[2]!];
  const angles = [angleAt(a.p, b.p, c.p), angleAt(b.p, a.p, c.p), angleAt(c.p, a.p, b.p)];
  const sorted = [0, 1, 2].sort((i, j) => angles[i]! - angles[j]!);
  const sharpest = sorted[0]!;
  const second = sorted[1]!;
  let tip = sharpest;
  if (angles[second]! - angles[sharpest]! < 12) {
    // Nearly even: the corner nearest the start of the stroke.
    tip = [a, b, c].reduce(
      (best, corner, i) => (corner.fromStart < [a, b, c][best]!.fromStart ? i : best),
      0,
    );
  }
  const centre = {
    x: (a.p.x + b.p.x + c.p.x) / 3,
    y: (a.p.y + b.p.y + c.p.y) / 3,
  };
  const t = [a, b, c][tip]!.p;
  return Math.atan2(t.y - centre.y, t.x - centre.x);
}

/** A line must be at least this long, in cells, and stray from the straight at most this much. */
const LINE_MIN = 16;
const LINE_STRAY = 0.08;
/** The arms of a V: each at least this long, and the angle between them within these degrees. */
const ARM_MIN = 7;
const V_MIN_DEG = 25;
const V_MAX_DEG = 115;

/** How far the farthest point of the path lies from the straight line through its two ends. */
function strayFromLine(path: readonly Pt[], a: Pt, b: Pt): number {
  const len = dist(a, b) || 1;
  let worst = 0;
  for (const p of path) {
    const d = Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len;
    worst = Math.max(worst, d);
  }
  return worst;
}

/** Where the path of an open stroke turns sharply, in the order drawn. */
function openCorners(path: readonly Pt[]): Pt[] {
  const pts = resample(smooth(smooth(path)), 40);
  const span = 3;
  const turns = pts.map((_, i) =>
    i < span || i >= pts.length - span ? 0 : turnAtOpen(pts, i, span),
  );
  const out: Pt[] = [];
  for (let i = span; i < pts.length - span; i++) {
    const t = turns[i]!;
    if (t < CORNER_DEG) continue;
    let isPeak = true;
    for (let k = -span; k <= span; k++) {
      if (k === 0) continue;
      const other = turns[i + k] ?? 0;
      if (other > t || (other === t && k < 0)) {
        isPeak = false;
        break;
      }
    }
    if (isPeak) out.push(pts[i]!);
  }
  return out;
}

function turnAtOpen(pts: readonly Pt[], i: number, span: number): number {
  const a = pts[i - span]!;
  const b = pts[i]!;
  const c = pts[i + span]!;
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  const lu = Math.hypot(ux, uy);
  const lv = Math.hypot(vx, vy);
  if (lu === 0 || lv === 0) return 0;
  const cos = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** A stroke that does not close: a straight line, a V, or nothing. */
function recognizeOpen(path: readonly Pt[]): Recognized | null {
  const first = path[0]!;
  const last = path[path.length - 1]!;
  const chord = dist(first, last);
  const box = (pts: readonly Pt[]): { cx: number; cy: number; w: number; h: number } => {
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs) + 1;
    const h = Math.max(...ys) - Math.min(...ys) + 1;
    return { cx: Math.min(...xs) + w / 2, cy: Math.min(...ys) + h / 2, w, h };
  };
  if (chord >= LINE_MIN && strayFromLine(path, first, last) <= 1 + chord * LINE_STRAY) {
    return {
      shape: "line",
      ...box([first, last]),
      angle: Math.atan2(last.y - first.y, last.x - first.x),
      ends: [first, last],
    };
  }
  const corners = openCorners(path);
  if (corners.length !== 1) return null;
  const v = corners[0]!;
  const armA = dist(first, v);
  const armB = dist(last, v);
  if (armA < ARM_MIN || armB < ARM_MIN) return null;
  const between = angleAt(v, first, last);
  if (between < V_MIN_DEG || between > V_MAX_DEG) return null;
  const mid = { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 };
  return {
    shape: "chevron",
    ...box([first, last, v]),
    angle: Math.atan2(v.y - mid.y, v.x - mid.x),
    ends: [first, last],
    vertex: v,
  };
}

/**
 * The main axis of a closed path (principal component analysis): the direction in which the points
 * spread the most, found from their covariance matrix. Returns that angle, how far the path reaches
 * along it and across it, the middle of that box, and the area the path encloses (the shoelace
 * formula).
 */
export function principalAxis(ring: readonly Pt[]): {
  angle: number;
  long: number;
  wide: number;
  cx: number;
  cy: number;
  area: number;
  /** Above 0 when the path reaches farther toward +angle than back (a pointed end there). */
  lean: number;
} {
  const n = ring.length;
  let mx = 0;
  let my = 0;
  for (const p of ring) {
    mx += p.x / n;
    my += p.y / n;
  }
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of ring) {
    const dx = p.x - mx;
    const dy = p.y - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  let lo = Infinity;
  let hi = -Infinity;
  let lo2 = Infinity;
  let hi2 = -Infinity;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const p = ring[i]!;
    const q = ring[(i + 1) % n]!;
    area += p.x * q.y - q.x * p.y;
    const along = (p.x - mx) * ux + (p.y - my) * uy;
    const across = -(p.x - mx) * uy + (p.y - my) * ux;
    lo = Math.min(lo, along);
    hi = Math.max(hi, along);
    lo2 = Math.min(lo2, across);
    hi2 = Math.max(hi2, across);
  }
  const mid = (lo + hi) / 2;
  const mid2 = (lo2 + hi2) / 2;
  return {
    angle,
    long: hi - lo,
    wide: hi2 - lo2,
    cx: mx + ux * mid - uy * mid2,
    cy: my + uy * mid + ux * mid2,
    area: Math.abs(area) / 2,
    lean: hi + lo,
  };
}

/**
 * How many points a star drawn along this closed path has: the distance from the middle is
 * followed all the way round, and every rise to near the farthest point after a deep dip counts
 * once. A circle has none, a triangle three, a five-pointed star five.
 */
export function starPoints(ring: readonly Pt[]): number {
  const n = ring.length;
  let cx = 0;
  let cy = 0;
  for (const p of ring) {
    cx += p.x / n;
    cy += p.y / n;
  }
  const radius = ring.map((p) => Math.hypot(p.x - cx, p.y - cy));
  const far = Math.max(...radius) || 1;
  const near = Math.min(...radius);
  // Points and notches must differ clearly (a pentagon's sides stay far out, so it has none).
  if (near / far > STAR_DIP) return 0;
  // A hand-drawn star has points of uneven length, so the bar for "a point" and "a notch" sits
  // around the middle of this drawing's own range, with a gap between them (hysteresis).
  const mid = (far + near) / 2;
  const gap = (far - near) * STAR_BAND;
  // Start in the deepest dip, so a point that spans the start is not counted twice.
  const start = radius.indexOf(near);
  let high = false;
  let peaks = 0;
  for (let k = 0; k < n; k++) {
    const v = radius[(start + k) % n]!;
    if (!high && v >= mid + gap) {
      high = true;
      peaks++;
    } else if (high && v <= mid - gap) {
      high = false;
    }
  }
  return peaks;
}

/**
 * Five crossing lines drawn in one go: five sharp corners, and at each one the lines to the corners
 * before and after it meet at a narrow angle (36 degrees in a perfect star, 108 in a pentagon).
 */
function isPentagram(corners: readonly { p: Pt }[]): boolean {
  if (corners.length !== 5) return false;
  let sum = 0;
  for (let i = 0; i < 5; i++) {
    sum += angleAt(corners[i]!.p, corners[(i + 4) % 5]!.p, corners[(i + 1) % 5]!.p);
  }
  return sum / 5 < 70;
}

/** Looks at one stroke and says which shape it is, or null when it is not a clear one. */
export function recognizeShape(points: readonly Pt[]): Recognized | null {
  const path = strokePath(points);
  if (path.length < 8) return null;
  return recognizePath(path);
}

/**
 * Was this stroke an attempt at a closed shape that the game could not read? It comes back to its
 * start, is big enough, and encloses a real area. A wall painted up and down over itself encloses
 * none, and an open stroke is never an attempt, so painting to defend never counts as a miss.
 */
export function missedShape(points: readonly Pt[]): boolean {
  const path = strokePath(points);
  if (path.length < 16 || recognizePath(path)) return false;
  const length = pathLength(path);
  if (dist(path[0]!, path[path.length - 1]!) > length * CLOSE_RATIO) return false;
  const axis = principalAxis(resample(smooth(path), SAMPLES));
  return axis.long >= MIN_LONG && axis.wide >= 5 && axis.area >= axis.long * axis.wide * 0.25;
}

/**
 * Walk the stroke cell by cell. A fast swipe (or a phone browser without coalesced events)
 * reports points several cells apart; filling the gaps with Bresenham lines gives every stroke the
 * same dense path. Repeats of the same cell are dropped: a stroke that stands still tells nothing.
 */
function strokePath(points: readonly Pt[]): Pt[] {
  const path: Pt[] = [];
  const add = (x: number, y: number): void => {
    const last = path[path.length - 1];
    if (!last || last.x !== x || last.y !== y) path.push({ x, y });
  };
  for (const p of points) {
    const last = path[path.length - 1];
    if (last) bresenham(last.x, last.y, p.x, p.y, add);
    else add(Math.round(p.x), Math.round(p.y));
  }
  return path;
}

function recognizePath(path: Pt[]): Recognized | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of path) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;

  const length = pathLength(path);
  // A stroke that does not come back to its start is a line or a V, or not a shape at all.
  if (dist(path[0]!, path[path.length - 1]!) > length * CLOSE_RATIO) return recognizeOpen(path);
  if (Math.max(w, h) < MIN_LONG) return null;

  const corners = findCorners(path);
  const ring = resample(smooth(path), SAMPLES);
  // A blade can be thinner than other shapes, so it is checked before the size rule. A rectangle
  // (four corners) stays a cube, however thin: thin cubes are the walls that defend the shrine.
  const axis = principalAxis(ring);
  if (
    corners.length !== 4 &&
    axis.long >= BLADE_MIN_LONG &&
    axis.wide >= BLADE_MIN_WIDE &&
    axis.long >= axis.wide * BLADE_STRETCH &&
    axis.area >= axis.long * axis.wide * BLADE_MIN_FILL
  ) {
    return {
      shape: "sword",
      cx: axis.cx,
      cy: axis.cy,
      w: axis.long,
      h: axis.wide,
      angle: axis.lean >= 0 ? axis.angle : axis.angle + Math.PI,
    };
  }
  if (Math.min(w, h) < MIN_SHORT) return null;
  if (starPoints(ring) === 5 || isPentagram(corners)) {
    let cx = 0;
    let cy = 0;
    for (const p of ring) {
      cx += p.x / ring.length;
      cy += p.y / ring.length;
    }
    return { shape: "star", cx, cy, w, h, angle: 0 };
  }

  const aspect = Math.max(w, h) / Math.min(w, h);
  let shape: ShapeKind | null = null;
  if (corners.length === 0 && aspect <= MAX_ASPECT) shape = "circle";
  else if (corners.length === 3) shape = "triangle";
  else if (corners.length === 4) shape = "square";
  if (!shape) return null;
  const angle = shape === "triangle" ? triangleTip(corners) : 0;
  return { shape, cx: minX + w / 2, cy: minY + h / 2, w, h, angle };
}
