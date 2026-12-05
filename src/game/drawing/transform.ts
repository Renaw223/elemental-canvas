/**
 * The two classic tools of 2D graphics, in plain pure math:
 *
 * - Clipping: a window (a rectangle) and a line. Cohen-Sutherland gives every end of the line a
 *   4 bit code that says which side of the window it lies on, then cuts the line down to the part
 *   inside. The Slash attack uses it: only the part of your stroke inside the enemy's window cuts.
 * - Geometric transformations: translate, rotate, scale and reflect, each one a 2x3 matrix, and
 *   composed by multiplying them. The Mirror reflects shots across the line you drew, and the
 *   Boomerang turns and moves with a rotation matrix followed by a translation.
 *
 * No drawing and no game state, so every function is easy to test.
 */

export interface Vec {
  x: number;
  y: number;
}

export interface Window {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// Clipping -------------------------------------------------------------------------------------

const INSIDE = 0;
const LEFT = 1;
const RIGHT = 2;
const TOP = 4;
const BOTTOM = 8;

/** The Cohen-Sutherland code of a point: one bit for each side of the window it lies beyond. */
export function outcode(p: Vec, w: Window): number {
  let code = INSIDE;
  if (p.x < w.left) code |= LEFT;
  else if (p.x > w.right) code |= RIGHT;
  if (p.y < w.top) code |= TOP;
  else if (p.y > w.bottom) code |= BOTTOM;
  return code;
}

/**
 * Cuts the segment a-b down to the part inside the window. Returns null when no part is inside.
 * The loop is the textbook one: accept when both codes are zero, reject when they share a bit,
 * otherwise move an end that is outside onto the window edge it crosses and try again.
 */
export function clipSegment(a: Vec, b: Vec, w: Window): { a: Vec; b: Vec } | null {
  let x0 = a.x;
  let y0 = a.y;
  let x1 = b.x;
  let y1 = b.y;
  let code0 = outcode({ x: x0, y: y0 }, w);
  let code1 = outcode({ x: x1, y: y1 }, w);
  for (let guard = 0; guard < 8; guard++) {
    if ((code0 | code1) === 0) return { a: { x: x0, y: y0 }, b: { x: x1, y: y1 } };
    if ((code0 & code1) !== 0) return null;
    const out = code0 !== 0 ? code0 : code1;
    let x = 0;
    let y = 0;
    if (out & BOTTOM) {
      x = x0 + ((x1 - x0) * (w.bottom - y0)) / (y1 - y0);
      y = w.bottom;
    } else if (out & TOP) {
      x = x0 + ((x1 - x0) * (w.top - y0)) / (y1 - y0);
      y = w.top;
    } else if (out & RIGHT) {
      y = y0 + ((y1 - y0) * (w.right - x0)) / (x1 - x0);
      x = w.right;
    } else {
      y = y0 + ((y1 - y0) * (w.left - x0)) / (x1 - x0);
      x = w.left;
    }
    if (out === code0) {
      x0 = x;
      y0 = y;
      code0 = outcode({ x, y }, w);
    } else {
      x1 = x;
      y1 = y;
      code1 = outcode({ x, y }, w);
    }
  }
  return null;
}

// Transformations ------------------------------------------------------------------------------

/** A 2D affine transform: x' = a x + c y + e, y' = b x + d y + f. */
export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

export function translation(tx: number, ty: number): Matrix {
  return { a: 1, b: 0, c: 0, d: 1, e: tx, f: ty };
}

export function rotation(angle: number): Matrix {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 };
}

export function scaling(sx: number, sy: number): Matrix {
  return { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 };
}

/** `m` applied first, then `n` (so compose(m, n) is the matrix product n x m). */
export function compose(m: Matrix, n: Matrix): Matrix {
  return {
    a: n.a * m.a + n.c * m.b,
    b: n.b * m.a + n.d * m.b,
    c: n.a * m.c + n.c * m.d,
    d: n.b * m.c + n.d * m.d,
    e: n.a * m.e + n.c * m.f + n.e,
    f: n.b * m.e + n.d * m.f + n.f,
  };
}

/** Moves a point: the rotation, scale and shift all apply. */
export function applyPoint(m: Matrix, p: Vec): Vec {
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
}

/** Moves a direction: the shift does not apply, only the turn and the stretch. */
export function applyVector(m: Matrix, v: Vec): Vec {
  return { x: m.a * v.x + m.c * v.y, y: m.b * v.x + m.d * v.y };
}

/**
 * The reflection across the line through `p` at `angle` radians. It is built the textbook way:
 * move the line to the origin, turn it onto the x axis, flip y, turn back, move back.
 */
export function reflectionAcross(p: Vec, angle: number): Matrix {
  let m = translation(-p.x, -p.y);
  m = compose(m, rotation(-angle));
  m = compose(m, scaling(1, -1));
  m = compose(m, rotation(angle));
  return compose(m, translation(p.x, p.y));
}

/** Turns by `angle` about the point `c`, then lands the middle at `to`. */
export function turnAbout(c: Vec, angle: number, to: Vec): Matrix {
  let m = translation(-c.x, -c.y);
  m = compose(m, rotation(angle));
  return compose(m, translation(to.x, to.y));
}

// Segments -------------------------------------------------------------------------------------

/** Which side of the line a-b the point p is on (positive one side, negative the other). */
export function sideOf(a: Vec, b: Vec, p: Vec): number {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

/** Do the segments p-q and a-b cross? */
export function segmentsCross(p: Vec, q: Vec, a: Vec, b: Vec): boolean {
  const s1 = sideOf(a, b, p);
  const s2 = sideOf(a, b, q);
  const s3 = sideOf(p, q, a);
  const s4 = sideOf(p, q, b);
  return s1 * s2 <= 0 && s3 * s4 <= 0 && !(s1 === 0 && s2 === 0);
}

/** The distance from point p to the segment a-b. */
export function distanceToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
