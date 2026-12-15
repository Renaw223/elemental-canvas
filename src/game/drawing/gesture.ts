/**
 * Recognizes the shape a player drew with one stroke: a circle, a triangle, or a square (any
 * rectangle). The game turns each shape into a solid (sphere, pyramid, cube; see solids.ts).
 *
 * How it works, in plain steps:
 * 1. The path must be closed: the end of the stroke lands near its start. A wider gap is fine when
 *    the stroke clearly went round (it turned most of a full circle).
 * 2. The path is smoothed (a moving average, which removes the staircase of the pixel grid) and
 *    resampled to equal steps along its length.
 * 3. A rubber band (the convex hull) goes around the drawing, and the largest triangle and the
 *    largest four-sided shape inside it are measured. A triangle is almost filled by the first, a
 *    square by the second, a circle by neither (see fillRatios). Every drawing lands on exactly one
 *    side of each limit, so one shape is never two, and a shaky hand moves the numbers very little.
 * 4. Sharp turns are counted as corners only to settle a drawing that sits right at a limit.
 *    A stroke that does not close is a line when it runs straight, or a V (a chevron) when it
 *    runs straight, turns once, and runs straight again.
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
/** A stroke that went round this far (degrees) may leave a wider gap and still count as closed. */
const CLOSE_RATIO_ROUND = 0.3;
const ROUND_DEG = 230;
/** Samples along the closed path, and the most samples apart the turning angle is measured. */
const SAMPLES = 64;
const MAX_SPAN = 6;
/** A turn sharper than this many degrees is a corner. */
const CORNER_DEG = 62;
/**
 * The lines between circle, triangle, and square (see fillRatios). The largest triangle fills at
 * least THREE_MIN of a triangle; of the rest, the largest four-sided shape fills at least FOUR_MIN
 * of a square. Within SWING of a limit the corner count decides.
 */
const THREE_MIN = 0.61;
const FOUR_MIN = 0.745;
const SWING = 0.025;
/**
 * These three enclose most of their hull, and their path is about as long as the hull's edge. Only
 * a circle may be drawn on past its start, for up to a third of a lap more.
 */
const SOLID_MIN = 0.6;
const LAP_MAX = 1.14;
const LAP_MAX_ROUND = 1.3;
/** A round drawing longer than this many times its width is a blade, not a circle. */
const MAX_ASPECT = 2.5;
/** Five lines drawn in one go cross each other, so their path is this much longer than the hull. */
const STAR_LAP_MIN = 1.14;
const STAR_LAP_MAX = 1.95;
const STAR_FOUR_MAX = 0.87;
const STAR_STRETCH = 1.8;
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
const V_MIN_DEG = 22;
/** A narrow V leaves at least this gap (of the path length) and turns less than this in total. */
const V_GAP = 0.06;
const V_TURN_DEG = 205;
/**
 * How far an arm may bow, as a fraction of its length. A wide V looks much like a piece of a circle,
 * so past WIDE_V_DEG its arms must be straighter.
 */
const ARM_STRAY = 0.13;
const ARM_STRAY_WIDE = 0.06;
const WIDE_V_DEG = 78;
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
  // The corner of a V is the point farthest from the line between its ends, and both arms run
  // straight to it. Looking at the arms instead of the turn lets the corner be rounded.
  const soft = smooth(smooth(path));
  let turn = 0;
  let far = 0;
  soft.forEach((p, i) => {
    const d = triangleArea(first, last, p);
    if (d > far) {
      far = d;
      turn = i;
    }
  });
  const v = soft[turn]!;
  const between = angleAt(v, first, last);
  if (between < V_MIN_DEG || between > V_MAX_DEG) return null;
  const bow = between > WIDE_V_DEG ? ARM_STRAY_WIDE : ARM_STRAY;
  for (const arm of [soft.slice(0, turn + 1), soft.slice(turn)]) {
    const long = dist(arm[0]!, arm[arm.length - 1]!);
    if (strayFromLine(arm, arm[0]!, arm[arm.length - 1]!) > 0.5 + long * bow) return null;
    if (pathLength(arm) > long * 1.35) return null;
  }
  const armA = dist(first, v);
  const armB = dist(last, v);
  if (armA < ARM_MIN || armB < ARM_MIN) return null;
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

/** The convex hull of the points (Andrew's monotone chain): a rubber band around the drawing. */
export function convexHull(points: readonly Pt[]): Pt[] {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Pt, a: Pt, b: Pt): number =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: readonly Pt[]): Pt[] => {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) {
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(pts), ...half(pts.reverse())];
}

function triangleArea(a: Pt, b: Pt, c: Pt): number {
  return Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;
}

function polygonArea(ring: readonly Pt[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!;
    const q = ring[(i + 1) % ring.length]!;
    sum += p.x * q.y - q.x * p.y;
  }
  return Math.abs(sum) / 2;
}

/**
 * How much of the drawing the largest triangle and the largest four-sided shape inside it fill.
 * These two numbers tell round shapes from cornered ones without looking at any single corner, so
 * a shaky line or one sharp bend hardly changes them. They stay the same when the drawing is
 * turned or squashed:
 *
 *   | drawing  | triangle fills | four sides fill |
 *   | circle   | 0.41           | 0.64            |
 *   | square   | 0.50           | 1.00            |
 *   | triangle | 1.00           | 1.00            |
 *
 * `solid` is how much of its own hull the drawn path encloses: near 1 for these three, low for a
 * star or a scribble.
 */
export function fillRatios(ring: readonly Pt[]): {
  three: number;
  four: number;
  solid: number;
  /** The hull itself, and the corners of that largest triangle. */
  hull: Pt[];
  corners: Pt[];
} {
  const hull = convexHull(ring);
  const n = hull.length;
  const area = polygonArea(hull) || 1;
  let three = 0;
  let four = 0;
  let corners: Pt[] = hull.slice(0, 3);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      // The farthest hull point on each side of the line i-j.
      let one = 0;
      let two = 0;
      let tip = -1;
      for (let k = 0; k < n; k++) {
        if (k === i || k === j) continue;
        const a = triangleArea(hull[i]!, hull[j]!, hull[k]!);
        if (k > i && k < j) {
          if (a > one) {
            one = a;
            if (a > three) tip = k;
          }
        } else if (a > two) two = a;
      }
      if (one > three && tip >= 0) {
        three = one;
        corners = [hull[i]!, hull[tip]!, hull[j]!];
      }
      four = Math.max(four, one + two);
    }
  }
  return { three: three / area, four: four / area, solid: polygonArea(ring) / area, hull, corners };
}

/**
 * Circle, triangle, or square, from how much the largest triangle and the largest four-sided shape
 * fill. Each limit has one side for each shape, so the answer is never two of them; right at a
 * limit, the number of sharp corners decides.
 */
function plainShape(
  fill: { three: number; four: number },
  corners: number,
): "circle" | "triangle" | "square" {
  const { three, four } = fill;
  if (Math.abs(three - THREE_MIN) < SWING ? corners === 3 : three >= THREE_MIN) return "triangle";
  if (Math.abs(four - FOUR_MIN) < SWING ? corners >= 3 : four >= FOUR_MIN) return "square";
  return "circle";
}

/** The three corners of a triangle: the sharp turns when there are three, else the hull's. */
function tipCorners(
  sharp: { p: Pt; fromStart: number }[],
  hull: readonly Pt[],
  ring: readonly Pt[],
): { p: Pt; fromStart: number }[] {
  if (sharp.length === 3) return sharp;
  return hull.map((p) => {
    const i = ring.indexOf(p);
    return { p, fromStart: Math.min(i, ring.length - i) };
  });
}

/** How far the stroke turned in total, in degrees: about 360 once round, under 180 for a V. */
function turned(path: readonly Pt[]): number {
  const pts = resample(smooth(smooth(path)), 24);
  let sum = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1]!, pts[i]!, pts[i + 1]!];
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const vx = c.x - b.x;
    const vy = c.y - b.y;
    sum += Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  }
  return (Math.abs(sum) * 180) / Math.PI;
}

/** The stroke came back to its start, or went clearly round and stopped a little away from it. */
function isClosed(path: readonly Pt[], length: number): boolean {
  const gap = dist(path[0]!, path[path.length - 1]!) / (length || 1);
  return gap <= CLOSE_RATIO || (gap <= CLOSE_RATIO_ROUND && turned(path) >= ROUND_DEG);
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
  if (!isClosed(path, length)) return false;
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
  if (!isClosed(path, length)) return recognizeOpen(path);
  // A narrow V ends near its start too. It turns only once, and a triangle turns twice on its way.
  if (dist(path[0]!, path[path.length - 1]!) > length * V_GAP && turned(path) < V_TURN_DEG) {
    const v = recognizeOpen(path);
    if (v?.shape === "chevron") return v;
  }
  if (Math.max(w, h) < MIN_LONG) return null;

  const corners = findCorners(path);
  const ring = resample(smooth(path), SAMPLES);
  // A blade can be thinner than other shapes, so it is checked before the size rule. A rectangle
  // (four corners) stays a cube, however thin: thin cubes are the walls that defend the shrine.
  const axis = principalAxis(ring);
  const fill = fillRatios(ring);
  const soft = resample(smooth(smooth(path)), 32);
  const lap = pathLength(soft) / (pathLength([...fill.hull, fill.hull[0]!]) || 1);
  const plain =
    fill.solid >= SOLID_MIN && lap <= LAP_MAX_ROUND ? plainShape(fill, corners.length) : null;
  const stretch = plain === "circle" ? MAX_ASPECT : BLADE_STRETCH;
  if (
    corners.length !== 4 &&
    axis.long >= BLADE_MIN_LONG &&
    axis.wide >= BLADE_MIN_WIDE &&
    axis.long >= axis.wide * stretch &&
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
  const crossed =
    lap >= STAR_LAP_MIN &&
    lap <= STAR_LAP_MAX &&
    fill.three < THREE_MIN &&
    fill.four < STAR_FOUR_MAX &&
    axis.long < axis.wide * STAR_STRETCH &&
    corners.length >= 4 &&
    corners.length <= 6 &&
    turned(path) >= 400;
  if (starPoints(ring) === 5 || isPentagram(corners) || crossed) {
    let cx = 0;
    let cy = 0;
    for (const p of ring) {
      cx += p.x / ring.length;
      cy += p.y / ring.length;
    }
    return { shape: "star", cx, cy, w, h, angle: 0 };
  }

  // A circle may run on past its start. A cornered shape that does is a star or a scribble.
  if (!plain || (plain !== "circle" && lap > LAP_MAX)) return null;
  const shape = plain;
  const angle = shape === "triangle" ? triangleTip(tipCorners(corners, fill.corners, ring)) : 0;
  return { shape, cx: minX + w / 2, cy: minY + h / 2, w, h, angle };
}
