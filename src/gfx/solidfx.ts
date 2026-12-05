import type { Battle } from "../game/battle/battle";
import {
  MIRROR_HITS,
  BOOMERANG_REACH,
  STAR_SPIN_UP,
  SWORD_GROW,
  boomerangDistance,
  cubeHp,
  type Solid,
  type SolidElement,
} from "../game/drawing/solids";
import { applyPoint, compose, rotation, translation } from "../game/drawing/transform";
import { THEME, cssColor } from "./palette";
import {
  PYRAMID_VERTICES,
  fillPolygon,
  plot,
  plotCircle,
  plotLine,
  plotPolyline,
  projectPerspective,
  rotate2d,
  scale2d,
  starPolygon,
  translate2d,
  rotate3d,
  type Point,
  type Point3,
} from "./shapes";

/**
 * Draws the solids the player conjured. Each one is built from the same primitives as the rest
 * of the game: an oblique projection for the cube, 3D rotation and perspective for the pyramid
 * (faces filled by scanline, far faces first), and a lit disc for the sphere.
 */

interface Tone {
  main: string;
  hi: string;
  deep: string;
}

function toneOf(element: SolidElement): Tone {
  const t = { fire: THEME.pyro, water: THEME.hydro, electro: THEME.electro, geo: THEME.geo }[
    element
  ];
  return { main: cssColor(t.main), hi: cssColor(t.hi), deep: cssColor(t.deep) };
}

/** The dark line around every face, so each solid reads clearly against any backdrop. */
const OUTLINE = "#1a1530";

/** The four sides of the pyramid as vertex indexes (the base is never seen from above). */
const PYRAMID_FACES: number[][] = [
  [0, 1, 4],
  [1, 2, 4],
  [2, 3, 4],
  [3, 0, 4],
];

/**
 * Rotates and projects the vertices, then fills every face from the far one to the near one. The
 * nearest face is lit, the farthest is dark. The result is centered on (cx, cy).
 */
function drawFaces(
  ctx: CanvasRenderingContext2D,
  vertices: readonly Point3[],
  faces: readonly number[][],
  scale: number,
  rotX: number,
  rotY: number,
  turn: number,
  cx: number,
  cy: number,
  tone: Tone,
): void {
  const rotated = vertices.map((v) => rotate3d(v, rotX, rotY));
  // Project, then turn the picture by `turn` (a 2D rotation) so the tip can point any way.
  const screen: Point[] = rotated.map((v) => {
    const [px, py] = projectPerspective(v, 4);
    return rotate2d([px * scale, py * scale], turn);
  });
  const midX = (Math.min(...screen.map((p) => p[0])) + Math.max(...screen.map((p) => p[0]))) / 2;
  const midY = (Math.min(...screen.map((p) => p[1])) + Math.max(...screen.map((p) => p[1]))) / 2;
  const move = (p: Point): Point => [Math.round(cx + p[0] - midX), Math.round(cy + p[1] - midY)];

  // Each face has a normal (a cross product of two edges), turned to point out of the solid. A
  // face is seen only when its normal points at the viewer (toward smaller z), and its brightness
  // is how much it faces a light shining from the upper left in front.
  const light: Point3 = [-0.5, -0.6, -0.62];
  const visible = faces
    .map((f) => {
      const [a, b, c] = [rotated[f[0]!]!, rotated[f[1]!]!, rotated[f[2]!]!];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!,
      ];
      const mid = f.reduce(
        (sum, i) => [sum[0]! + rotated[i]![0], sum[1]! + rotated[i]![1], sum[2]! + rotated[i]![2]],
        [0, 0, 0],
      );
      // The solid is centered on the origin, so "outward" is away from it.
      if (n[0]! * mid[0]! + n[1]! * mid[1]! + n[2]! * mid[2]! < 0) n = n.map((k) => -k);
      const len = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
      const unit = n.map((k) => k! / len);
      const bright = unit[0]! * light[0] + unit[1]! * light[1] + unit[2]! * light[2];
      return { f, z: mid[2]! / f.length, facing: unit[2]!, bright };
    })
    .filter((face) => face.facing < -0.03)
    .sort((p, q) => q.z - p.z); // far first
  for (const { f, bright } of visible) {
    const shade = bright > 0.5 ? tone.hi : bright > 0.1 ? tone.main : tone.deep;
    const face = f.map((i) => move(screen[i]!));
    fillPolygon(ctx, face, shade);
    plotPolyline(ctx, face, OUTLINE, true);
  }
}

/**
 * The cube is drawn with an oblique projection: the front face square on, and the depth carried
 * up and to the right at an angle. Top face light, side face dark, front face in between.
 */
function drawCube(ctx: CanvasRenderingContext2D, s: Solid, tone: Tone): void {
  const grow = Math.min(1, 0.4 + s.clock / 12);
  // The drawing is the box: its width and height are what the player drew. The depth takes a
  // slice of both, so the whole picture still fills that box.
  const w = Math.max(6, Math.round(s.hw * 2 * grow));
  const h = Math.max(6, Math.round(s.hh * 2 * grow));
  const depth = Math.max(2, Math.round(Math.min(w, h) * 0.3));
  const front = w - depth;
  const frontH = h - depth;
  const x0 = Math.round(s.x - w / 2);
  const bottom = Math.round(s.y + h / 2);
  const y0 = bottom - frontH;
  const top: Point[] = [
    [x0, y0],
    [x0 + depth, y0 - depth],
    [x0 + front + depth, y0 - depth],
    [x0 + front, y0],
  ];
  const side: Point[] = [
    [x0 + front, y0],
    [x0 + front + depth, y0 - depth],
    [x0 + front + depth, bottom - depth],
    [x0 + front, bottom],
  ];
  const face: Point[] = [
    [x0, y0],
    [x0 + front, y0],
    [x0 + front, bottom],
    [x0, bottom],
  ];
  fillPolygon(ctx, top, tone.hi);
  fillPolygon(ctx, side, tone.deep);
  fillPolygon(ctx, face, tone.main);
  for (const poly of [top, side, face]) plotPolyline(ctx, poly, OUTLINE, true);
  // A bright corner on the front face, as if lit from the upper left.
  plot(
    ctx,
    [
      [x0 + 1, y0 + 1],
      [x0 + 2, y0 + 1],
      [x0 + 1, y0 + 2],
    ],
    "#ffffff",
  );
  // Cracks appear as it is worn down.
  const worn = 1 - s.hp / cubeHp(s.element, s.hw, s.hh);
  if (worn > 0.3) {
    const mx = x0 + Math.round(front / 2);
    plotLine(ctx, mx, y0 + 1, mx + 2, y0 + Math.round(frontH / 2), OUTLINE);
    if (worn > 0.6) plotLine(ctx, mx + 2, y0 + Math.round(frontH / 2), mx - 1, bottom - 1, OUTLINE);
  }
}

function drawPyramid(ctx: CanvasRenderingContext2D, s: Solid, tone: Tone): void {
  const grow = Math.min(1, 0.4 + s.clock / 12);
  const scale = s.hw * 0.85 * grow;
  // The whole pyramid is turned so that its tip points the way the player drew it.
  const turn = s.aim + Math.PI / 2;
  drawFaces(
    ctx,
    PYRAMID_VERTICES,
    PYRAMID_FACES,
    scale,
    -0.3,
    0.8 + s.clock * 0.06,
    turn,
    s.x,
    s.y,
    tone,
  );
  // Dots along the aim, so the player sees where the spikes will go.
  ctx.globalAlpha = 0.55;
  for (let k = 1; k <= 4; k++) {
    const d = s.hw * 1.5 + k * 5;
    plot(
      ctx,
      [[Math.round(s.x + Math.cos(s.aim) * d), Math.round(s.y + Math.sin(s.aim) * d)]],
      tone.hi,
    );
  }
  ctx.globalAlpha = 1;
  // A glint at the tip just before it fires.
  const next = 50 - (s.clock % 50);
  if (next < 12 && s.life > 20) {
    plot(
      ctx,
      [
        [
          Math.round(s.x + Math.cos(s.aim) * s.hw * 1.2),
          Math.round(s.y + Math.sin(s.aim) * s.hw * 1.2),
        ],
      ],
      "#ffffff",
    );
  }
}

function drawSphere(ctx: CanvasRenderingContext2D, s: Solid, groundY: number, tone: Tone): void {
  const r = Math.max(2, Math.round(s.hw * Math.min(1, 0.4 + s.clock / 12)));
  const cx = Math.round(s.x);
  const cy = Math.round(s.y);
  // A shadow on the ground that shrinks as the ball rises.
  const height = groundY - (s.y + s.hw);
  const shadow = Math.max(2, Math.round(r - height / 14));
  ctx.fillStyle = "rgba(8, 12, 24, 0.35)";
  ctx.fillRect(cx - shadow, groundY - 1, shadow * 2, 1);
  // Lit from the upper left: each pixel's brightness follows how much it faces the light.
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r + 1) continue;
      const nx = dx / r;
      const ny = dy / r;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const light = -0.45 * nx - 0.55 * ny + 0.7 * nz;
      ctx.fillStyle =
        light > 0.85 ? "#ffffff" : light > 0.55 ? tone.hi : light > 0.2 ? tone.main : tone.deep;
      ctx.fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
  plotCircle(ctx, cx, cy, r, OUTLINE);
}

/** A line two cells wide: a dark edge on both sides and a bright core. */
function thickLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  core: string,
  edge: string,
): void {
  const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  const dx = steep ? 1 : 0;
  const dy = steep ? 0 : 1;
  plotLine(ctx, x0 + dx, y0 + dy, x1 + dx, y1 + dy, edge);
  plotLine(ctx, x0 - dx, y0 - dy, x1 - dx, y1 - dy, edge);
  plotLine(ctx, x0, y0, x1, y1, core);
}

/**
 * A slash: the whole stroke fades behind, and only the part inside the enemy's window is bright.
 * The window itself flashes as four corner marks, so the clipping can be seen.
 */
function drawSlash(ctx: CanvasRenderingContext2D, s: Solid, battle: Battle, tone: Tone): void {
  const line = s.line;
  if (!line) return;
  const fade = Math.max(0, 1 - s.clock / 18);
  const round = (n: number): number => Math.round(n);
  // What was outside the window: thin and dim.
  ctx.globalAlpha = 0.35 * fade;
  plotLine(ctx, round(line.a.x), round(line.a.y), round(line.b.x), round(line.b.y), tone.hi);
  ctx.globalAlpha = fade;
  // The window: corner marks around the enemy.
  const e = battle.enemy.rect;
  const [l, t, r, b] = [round(e.x) - 2, round(e.y) - 2, round(e.x + e.w) + 2, round(e.y + e.h) + 2];
  if (s.clock < 12) {
    for (const [cx, cy, sx, sy] of [
      [l, t, 1, 1],
      [r, t, -1, 1],
      [l, b, 1, -1],
      [r, b, -1, -1],
    ] as const) {
      plotLine(ctx, cx, cy, cx + sx * 3, cy, "#ffffff");
      plotLine(ctx, cx, cy, cx, cy + sy * 3, "#ffffff");
    }
  }
  // What was inside: the cut.
  const cut = line.cut;
  if (cut) {
    const [x0, y0, x1, y1] = [round(cut.a.x), round(cut.a.y), round(cut.b.x), round(cut.b.y)];
    thickLine(ctx, x0, y0, x1, y1, line.crit ? "#ffffff" : tone.hi, tone.deep);
    if (line.crit) thickLine(ctx, x0, y0 + 1, x1, y1 + 1, "#ffffff", tone.main);
    plotCircle(ctx, x0, y0, 1, "#ffffff");
    plotCircle(ctx, x1, y1, 1, "#ffffff");
  }
  ctx.globalAlpha = 1;
}

/** A mirror: a polished bar with a glint that slides along it. */
function drawMirror(ctx: CanvasRenderingContext2D, s: Solid, tone: Tone): void {
  const line = s.line;
  if (!line) return;
  const [x0, y0, x1, y1] = [line.a.x, line.a.y, line.b.x, line.b.y].map(Math.round) as [
    number,
    number,
    number,
    number,
  ];
  const grow = Math.min(1, s.clock / 8);
  const ex = Math.round(x0 + (x1 - x0) * grow);
  const ey = Math.round(y0 + (y1 - y0) * grow);
  thickLine(ctx, x0, y0, ex, ey, "#eaf6ff", tone.main);
  // The glint runs from one end to the other and starts again.
  const t = (s.clock % 40) / 40;
  const gx = Math.round(x0 + (ex - x0) * t);
  const gy = Math.round(y0 + (ey - y0) * t);
  plot(
    ctx,
    [
      [gx, gy],
      [gx + 1, gy],
      [gx, gy - 1],
    ],
    "#ffffff",
  );
  // A crack for every shot it has turned back, spread along the bar.
  for (let k = 1; k <= s.hits; k++) {
    const u = k / (MIRROR_HITS + 1);
    const px = Math.round(x0 + (x1 - x0) * u);
    const py = Math.round(y0 + (y1 - y0) * u);
    plot(
      ctx,
      [
        [px, py],
        [px + 1, py + 1],
        [px - 1, py - 1],
        [px + 1, py - 2],
        [px - 1, py + 2],
      ],
      "#1c2440",
    );
  }
  // Little caps at both ends.
  plot(
    ctx,
    [
      [x0, y0],
      [ex, ey],
    ],
    tone.hi,
  );
}

/**
 * A boomerang: a V turned by a rotation matrix about its middle, then moved to where it is. The
 * same matrix at earlier moments leaves the faint copies behind it.
 */
function drawBoomerang(ctx: CanvasRenderingContext2D, s: Solid, tone: Tone): void {
  const arm = s.hw * 1.5;
  const local = [
    { x: -arm * 0.45, y: -arm * 0.8 },
    { x: arm * 0.55, y: 0 },
    { x: -arm * 0.45, y: arm * 0.8 },
  ];
  const reach = s.reach ?? BOOMERANG_REACH.unaimed;
  for (const back of [9, 6, 3, 0]) {
    const clock = Math.max(0, s.clock - back);
    const away = boomerangDistance(reach, clock);
    const at = { x: s.ox + Math.cos(s.aim) * away, y: s.oy + Math.sin(s.aim) * away };
    // Turn by the spin (it also faces along its flight), then move to where it is.
    const m = compose(rotation(clock * 0.55 + s.aim), translation(at.x, at.y));
    const [a, v, b] = local.map((p) => {
      const q = applyPoint(m, p);
      return [Math.round(q.x), Math.round(q.y)] as const;
    }) as [readonly [number, number], readonly [number, number], readonly [number, number]];
    ctx.globalAlpha = back === 0 ? 1 : 0.18 + (9 - back) * 0.02;
    thickLine(ctx, a[0], a[1], v[0], v[1], back === 0 ? tone.hi : tone.main, tone.deep);
    thickLine(ctx, v[0], v[1], b[0], b[1], back === 0 ? tone.hi : tone.main, tone.deep);
  }
  ctx.globalAlpha = 1;
}

/**
 * The star: a five-pointed star polygon (points at the outer radius, notches at the inner one,
 * placed in polar coordinates) filled by scanline and spun about its middle. While it spins up a
 * thin ring closes in around it.
 */
function drawStar(ctx: CanvasRenderingContext2D, s: Solid, tone: Tone): void {
  const grow = Math.min(1, 0.35 + s.clock / 10);
  const r = s.hw * grow;
  const cx = Math.round(s.x);
  const cy = Math.round(s.y);
  if (s.clock < STAR_SPIN_UP) {
    const ring = Math.round(r + 2 + (STAR_SPIN_UP - s.clock) * 0.4);
    ctx.globalAlpha = 0.5;
    plotCircle(ctx, cx, cy, ring, tone.hi);
    ctx.globalAlpha = 1;
  }
  const outer = starPolygon(cx, cy, r, r * 0.45, 5, s.aim);
  const inner = starPolygon(cx - 0.5, cy - 0.5, r * 0.6, r * 0.27, 5, s.aim);
  fillPolygon(ctx, outer, tone.main);
  fillPolygon(ctx, inner, tone.hi);
  plotPolyline(
    ctx,
    outer.map((p) => [Math.round(p[0]), Math.round(p[1])] as Point),
    OUTLINE,
    true,
  );
  // The five crossing lines of the star, point to every second point, drawn over it.
  const tips = [0, 4, 8, 2, 6].map((k) => {
    const p = outer[k]!;
    return [Math.round(p[0]), Math.round(p[1])] as Point;
  });
  ctx.globalAlpha = 0.85;
  plotPolyline(ctx, tips, "#ffffff", true);
  ctx.globalAlpha = 1;
  plot(ctx, [[cx, cy]], "#ffffff");
}

/**
 * The sword: a blade, a guard, and a hilt made in its own frame (the blade along x), then scaled,
 * turned to where it flies, and moved to its place (scale, rotate, translate). It grows from
 * nothing to full size where it was drawn, and leaves a fading trail as it flies.
 */
function drawSword(ctx: CanvasRenderingContext2D, s: Solid, tone: Tone): void {
  const t = Math.min(1, s.clock / SWORD_GROW);
  // Grows with a little overshoot, then settles: an ease-out-back curve.
  const k = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
  const L = s.hw;
  const W = Math.max(1.5, s.hh + 0.5);
  const place = (pts: Point[], back = 0): Point[] =>
    pts.map((p) =>
      translate2d(
        rotate2d(scale2d(p, k), s.aim),
        s.x - Math.cos(s.aim) * back,
        s.y - Math.sin(s.aim) * back,
      ),
    );
  const blade: Point[] = [
    [L, 0],
    [L * 0.75, -W],
    [-L * 0.5, -W],
    [-L * 0.5, W],
    [L * 0.75, W],
  ];
  const upper: Point[] = [
    [L, 0],
    [L * 0.75, -W],
    [-L * 0.5, -W],
    [-L * 0.5, 0],
  ];
  const guard: Point[] = [
    [-L * 0.5, -W - 2.5],
    [-L * 0.5 - 2, -W - 2.5],
    [-L * 0.5 - 2, W + 2.5],
    [-L * 0.5, W + 2.5],
  ];
  const hilt: Point[] = [
    [-L * 0.5 - 2, -1],
    [-L, -1],
    [-L, 1],
    [-L * 0.5 - 2, 1],
  ];
  const flying = s.clock > SWORD_GROW && !s.settled;
  if (flying) {
    // The trail: the blade drawn faintly a little behind, twice.
    for (const [back, alpha] of [
      [5, 0.3],
      [10, 0.14],
    ] as const) {
      ctx.globalAlpha = alpha;
      fillPolygon(ctx, place(blade, back), tone.hi);
    }
    ctx.globalAlpha = 1;
  }
  fillPolygon(ctx, place(blade), tone.main);
  fillPolygon(ctx, place(upper), tone.hi);
  fillPolygon(ctx, place(guard), cssColor(THEME.ui.gold));
  fillPolygon(ctx, place(hilt), tone.deep);
  plotPolyline(
    ctx,
    place(blade).map((p) => [Math.round(p[0]), Math.round(p[1])] as Point),
    OUTLINE,
    true,
  );
  // The point glints while it grows.
  if (!flying && !s.settled) {
    const tip = place([[L, 0]])[0]!;
    plot(ctx, [[Math.round(tip[0]), Math.round(tip[1])]], "#ffffff");
  }
}

/** Draws every solid; one that is about to expire blinks. */
export function drawSolids(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const s of battle.solids) {
    if (s.kind !== "slash" && s.kind !== "sword" && s.life < 45 && (tick >> 2) & 1) continue;
    const tone = toneOf(s.element);
    if (s.kind === "cube") drawCube(ctx, s, tone);
    else if (s.kind === "pyramid") drawPyramid(ctx, s, tone);
    else if (s.kind === "slash") drawSlash(ctx, s, battle, tone);
    else if (s.kind === "mirror") drawMirror(ctx, s, tone);
    else if (s.kind === "boomerang") drawBoomerang(ctx, s, tone);
    else if (s.kind === "star") drawStar(ctx, s, tone);
    else if (s.kind === "sword") drawSword(ctx, s, tone);
    else drawSphere(ctx, s, battle.groundY, tone);
  }
}
