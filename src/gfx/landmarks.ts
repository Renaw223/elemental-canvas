import { bayer, hash, heap, put, tint, wave, type Pic } from "./brush";
import { mix, pack } from "./color";
import type { Palette } from "./scenery";

/*
 * The large shapes that carry the upper half of the picture: a round gate of stone that the whole
 * fight stands in, a broken bridge far behind it, and dark leaves close to the eye above.
 * All of it is painted once into the backdrop, behind everything that moves.
 */

/** Light that fills the air around a point, strongest in the middle, dithered out into the sky. */
export function glow(
  p: Pic,
  cx: number,
  cy: number,
  far: number,
  rgb: number,
  strength: number,
): void {
  const steps = 7;
  for (let y = Math.max(0, Math.floor(cy - far)); y < Math.min(p.h, cy + far); y++) {
    for (let x = Math.max(0, Math.floor(cx - far)); x < Math.min(p.w, cx + far); x++) {
      const near = 1 - Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / far;
      if (near <= 0) continue;
      const level = near * Math.sqrt(near) * steps;
      const step = Math.floor(level + bayer(x, y) * 0.9);
      if (step > 0) tint(p, x, y, rgb, (step / steps) * strength);
    }
  }
}

/** The parts of the ring that have fallen, as angles from the right, clockwise, in radians. */
const GAPS: readonly (readonly [number, number])[] = [
  [-0.94, -0.74],
  [-2.3, -2.25],
];

/** Rows of a large part that are painted before it pauses, so a slow phone never waits long. */
export const REST = 48;

/**
 * A round gate of cut stone, as wide as the screen, that the whole fight stands in: two courses of
 * blocks with a molding between them, an inner face that catches the light behind it, moss where
 * water stands, and a piece missing. The largest part of the picture, so it pauses on the way.
 */
export function* gate(
  p: Pic,
  cx: number,
  cy: number,
  r: number,
  pal: Palette,
  light: number,
  snowy: boolean,
  haze: number,
): Generator<void, void> {
  const thick = r * 0.15;
  const inner = r - thick;
  const deep = Math.round(r * 0.025);
  const air = pal.skyBottom;
  const far = (c: number): number => mix(c, air, haze);
  const stone = far(mix(pal.rock, 0x000000, 0.12));
  const lit = far(mix(pal.rock, pal.rockLit, 0.55));
  const bright = far(pal.rockLit);
  const dark = far(mix(pal.rock, 0x000000, 0.34));
  const seam = far(mix(pal.rock, 0x000000, 0.36));
  const moss = snowy ? 0xffffff : far(pal.grass);
  const mossDark = snowy ? far(pal.grass) : far(pal.grassDark);
  const rim = mix(bright, light, 0.5);
  const blocks = 40;

  /** How much of the ring stands at an angle: negative inside a gap, with ragged ends. */
  const stands = (turn: number, d: number): boolean => {
    const bite = (hash(Math.floor(d / 7), 3, 51) - 0.5) * 0.1;
    return !GAPS.some(([a, b]) => turn > a + bite && turn < b + bite * 0.6);
  };
  const inside = (x: number, y: number): number => {
    const d = Math.hypot(x - cx, y - cy);
    if (d > r + 3 || d < inner - 2) return 0;
    const turn = Math.atan2(y - cy, x - cx);
    const rough = (wave(turn * 34 + 200, 52) - 0.5) * 4;
    if (d > r + rough || d < inner + rough * 0.6) return 0;
    return stands(turn, d) ? d : 0;
  };

  const x0 = Math.max(0, Math.floor(cx - r - 6));
  const x1 = Math.min(p.w - 1, Math.ceil(cx + r + deep + 6));
  const y1 = Math.min(p.h - 1, Math.ceil(cy + r + 6));
  // Where stone stands, found once: its distance from the middle, or 0.
  const wide = x1 - x0 + 1;
  const mask = new Float32Array(wide * (y1 + 1));
  for (let y = 0; y <= y1; y++) {
    if (y % REST === REST - 1) yield;
    for (let x = x0; x <= x1; x++) mask[y * wide + x - x0] = inside(x, y);
  }
  const at = (x: number, y: number): number =>
    x < x0 || x > x1 || y < 0 || y > y1 ? 0 : mask[y * wide + x - x0]!;
  for (let y = 0; y <= y1; y++) {
    if (y % REST === 0) yield;
    for (let x = x0; x <= x1; x++) {
      const d = at(x, y);
      if (!d) {
        // The depth of the stone, seen past its edge: it faces the light behind the ring.
        if (at(x - deep, y + Math.round(deep * 0.5)))
          put(p, x, y, bayer(x, y) < 0.4 ? mix(dark, light, 0.22) : dark);
        continue;
      }
      const turn = Math.atan2(y - cy, x - cx);
      const u = (d - inner) / thick;
      const course = u < 0.36 ? 0 : u < 0.5 ? 1 : 2;
      const cut = ((turn / Math.PI + 1) / 2) * blocks * (course === 1 ? 2 : 1) + course * 0.37;
      const block = Math.floor(cut);
      const along = (cut - block) * ((2 * Math.PI * d) / blocks) * (course === 1 ? 0.5 : 1);
      // Each block has a tone of its own, brighter toward the upper left of the ring.
      const facing = -0.45 * Math.cos(turn) - 0.6 * Math.sin(turn);
      const v =
        0.42 +
        facing * 0.22 +
        (hash(block, course, 53) - 0.5) * 0.34 +
        (wave(x / 11, 54) + wave(y / 9, 55) - 1) * 0.2 +
        (bayer(x, y) - 0.5) * 0.16;
      let c = v > 0.68 ? bright : v > 0.42 ? lit : v > 0.2 ? stone : dark;
      const edge = course === 0 ? u : course === 1 ? u - 0.36 : u - 0.5;
      if (along < 1.6 || edge * thick < 1.4) c = seam;
      else if (along < 3 || edge * thick < 2.8) c = mix(c, 0xffffff, 0.14);
      if (hash(x >> 1, y >> 1, 56) < 0.05) c = mix(c, 0x000000, 0.16);
      if (d - inner < 3.2) c = rim;
      // A round mark is cut into every third block of the outer course.
      if (course === 2 && block % 3 === 0) {
        const mid = ((block + 0.5 - course * 0.37) / blocks) * 2 * Math.PI - Math.PI;
        const m = Math.hypot(
          x - cx - Math.cos(mid) * (inner + thick * 0.75),
          y - cy - Math.sin(mid) * (inner + thick * 0.75),
        );
        if (m < thick * 0.15 && m > thick * 0.08) c = mix(seam, light, 0.3);
      }
      put(p, x, y, c);
    }
  }

  yield;
  // Moss, or snow, lies on every edge that looks up, and hangs from it.
  for (let x = x0; x <= x1; x++) {
    let was = false;
    for (let y = 0; y <= y1; y++) {
      const now = at(x, y) > 0;
      if (now && !was && y > 0) {
        const depth = 2 + Math.round(wave(x / 5, 57) * 5);
        for (let j = -1; j < depth; j++) put(p, x, y + j, j < 1 ? moss : mossDark);
      }
      if (was && !now && y < cy && !snowy && hash(x, 4, 58) < 0.12) {
        const len = 6 + Math.floor(hash(x, 5, 58) * 46);
        for (let j = 0; j < len; j++) {
          put(p, x + Math.round((wave(j / 7, x) - 0.5) * 3), y + j, mossDark);
          if (j % 4 === 1) put(p, x + (j & 4 ? 1 : -1), y + j, moss);
        }
      }
      was = now;
    }
  }
  // What fell from the gap still hangs in the air, held by the gate.
  for (const [a, out, size] of [
    [-0.88, 0.96, 0.036],
    [-0.8, 0.9, 0.026],
    [-0.78, 0.99, 0.02],
    [-0.86, 0.84, 0.015],
  ] as const) {
    const bx = cx + Math.cos(a) * r * out;
    const by = cy + Math.sin(a) * r * out;
    const half = size * r;
    for (let y = Math.floor(by - half); y <= by + half; y++) {
      for (let x = Math.floor(bx - half); x <= bx + half; x++) {
        const dx = (x - bx) / half;
        const dy = (y - by) / half;
        if (Math.abs(dx) * 0.8 + Math.abs(dy) * 0.7 + Math.abs(dx - dy) * 0.25 > 0.92) continue;
        put(p, x, y, dx + dy < -0.5 ? bright : dx + dy > 0.35 ? dark : lit);
      }
    }
  }
}

/**
 * Leaves close to the eye, dark against the sky: deep in both upper corners and thin in the middle,
 * so they frame the fight. Their lower edges catch the light, and strands hang from them.
 */
export function canopy(p: Pic, k: number, pal: Palette, light: number, snowy: boolean): void {
  const body = mix(mix(pal.treeDark, pal.skyTop, 0.2), 0x000000, 0.45);
  const tones = [
    mix(body, 0x000000, 0.25),
    body,
    mix(body, pal.treeLight, 0.3),
    mix(mix(body, pal.treeLight, 0.5), light, 0.28),
  ].map(pack);
  /** How far down the leaves reach at a column, in cells. */
  const reach = (xc: number): number => {
    const left = Math.max(0, 1 - xc / 62);
    const right = Math.max(0, 1 - (192 - xc) / 40);
    return 6 + 25 * left ** 1.4 + 34 * right ** 1.6 + (wave(xc / 9, 61) - 0.5) * 7;
  };
  const blobs: [number, number, number][] = [];
  for (let i = 0; i < 330; i++) {
    const xc = hash(i, 1, 62) * 200 - 4;
    const size = 2.2 + hash(i, 3, 62) * 3.6;
    const y = (reach(xc) - size) * hash(i, 2, 62) ** 0.6;
    blobs.push([xc * k, y * k, size * k]);
  }
  const hp = heap(blobs, 1.25);
  for (let j = 0; j < hp.h; j++) {
    const y = hp.y0 + j;
    if (y < 0 || y >= p.h) continue;
    for (let i = 0; i < hp.w; i++) {
      const x = hp.x0 + i;
      const at = j * hp.w + i;
      if (hp.depth[at]! <= 0 || x < 0 || x >= p.w) continue;
      // Ragged with single leaves at the edge of each clump.
      const leaf = hash(x >> 1, y >> 1, 63);
      if (hp.depth[at]! < 0.16 && leaf < 0.42) continue;
      const v = 0.75 * hp.ny[at]! + 0.25 * hp.nx[at]! + (leaf - 0.5) * 0.7;
      p.px[y * p.w + x] = tones[v > 0.82 ? 3 : v > 0.42 ? 2 : v > -0.15 ? 1 : 0]!;
    }
  }
  // Strands, or icicles, hang down from it.
  for (let i = 0; i < 46; i++) {
    const xc = hash(i, 1, 64) * 192;
    const from = Math.max(0, reach(xc) - 3) * k;
    const len = (snowy ? 2 + hash(i, 2, 64) * 6 : 4 + hash(i, 2, 64) ** 2 * 20) * k;
    for (let j = 0; j < len; j++) {
      const y = Math.round(from + j);
      if (snowy) {
        const half = Math.round((1 - j / len) * 3);
        for (let dx = -half; dx <= half; dx++) {
          put(p, Math.round(xc * k) + dx, y, dx < 0 ? 0xf4fbff : mix(pal.rockLit, pal.rock, 0.4));
        }
        continue;
      }
      const x = Math.round(xc * k + (wave(j / 16, 65 + i) - 0.5) * 8);
      if (x < 0 || x >= p.w || y >= p.h) continue;
      p.px[y * p.w + x] = tones[1]!;
      if (j % 6 < 3) {
        const side = j % 12 < 6 ? 1 : -1;
        for (let n = 1; n <= 3 - (j % 6); n++) {
          if (x + side * n >= 0 && x + side * n < p.w) p.px[y * p.w + x + side * n] = tones[2]!;
        }
      }
    }
  }
}

/**
 * A bridge on high arches far behind the fight, pale in the haze: one flat tone with a lit upper
 * edge, so it fills the distance and stays quiet. Some of its spans have fallen.
 */
export function viaduct(p: Pic, k: number, pal: Palette, deck: number, foot: number): void {
  const body = mix(pal.skyBottom, pal.rock, 0.58);
  const lit = pack(mix(body, pal.skyBottom, 0.5));
  const shade = pack(mix(body, pal.rock, 0.3));
  const plain = pack(body);
  const span = 15 * k;
  const pier = 2.1 * k;
  const open = (span - pier) / 2;
  for (let x = 0; x < p.w; x++) {
    const n = Math.floor(x / span);
    const at = x - n * span;
    const mid = at - pier - open;
    const fallen = hash(n, 1, 66) < 0.24;
    const top = Math.round(
      fallen && at > pier * 1.4 && at < span - pier * 0.4
        ? foot
        : deck + (hash(x >> 2, 2, 66) < 0.2 ? 2 : 0),
    );
    const arch =
      Math.abs(mid) < open ? deck + 3.4 * k + open - Math.sqrt(open ** 2 - mid ** 2) : foot;
    for (let y = top; y < foot; y++) {
      if (y > arch) break;
      const haze = (y - deck) / (foot - deck);
      const v = haze * 0.9 + 0.1 > bayer(x, y) ? lit : at < 3 ? shade : plain;
      p.px[y * p.w + x] = y < top + 2 ? lit : v;
    }
  }
}
