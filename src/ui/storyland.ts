/**
 * The land behind the people of a story scene, under the sky of the level: far mountains, a forest,
 * an aqueduct that nobody mends, and the dead sisters of the shrine. A thousand years went over it,
 * and only one tower still has a lamp in its window.
 *
 * Every pixel knows how far away it is. So the light behind the speaker finds the edge of every
 * ridge, stone and cluster of leaves by itself, and the air in between glows with it.
 */

import { flatStep } from "./pixelstage";

/** How far away the sky is, and the layers in front of it, from the mountains to the frame of leaves. */
const SKY = 9;
const FAR = { mountains: 8, forest: 7, ruins: 6, hill: 5, trees: 4, frame: 3 } as const;

/** A number from 0 to 1 that looks like chance and is the same every time. */
const chance = (x: number, y: number): number => {
  let h = Math.imul(x * 8, 374761393) + Math.imul(y * 8, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

type Tone = readonly number[];
const blend = (a: Tone, b: Tone, t: number): number[] => a.map((v, k) => v + (b[k]! - v) * t);

/** The land of one scene: its picture, and how far away each pixel is (SKY where there is only air). */
export interface Land {
  picture: ImageData;
  depth: Float32Array;
}

/** What things are made of. */
type Stuff = "stone" | "leaf" | "earth";

/** The height of the hill the ruins stand on and of the one before it, `x` pixels from the middle. */
export const ruinHill = (x: number): number =>
  Math.round(33 + 7 * Math.sin(x * 0.017 + 0.6) + 3 * Math.sin(x * 0.047 + 2));
export const nearHill = (x: number): number =>
  Math.round(17 + 7 * Math.sin(x * 0.021 + 3.6) + 2.5 * Math.sin(x * 0.061));

/**
 * Paints the land over the lower part of `scene`, whose first `ground` rows lie above the grass.
 * `sky` tells which of its pixels are sky; `grass` is the tone of the grass, and `boughs` whether
 * leaves frame the upper corners.
 */
export function paintLand(...land: Parameters<typeof landSteps>): Land {
  const steps = landSteps(...land);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** The same in small steps, for a screen that is open already. */
export function* landSteps(
  scene: ImageData,
  sky: Uint8Array,
  ground: number,
  grass: Tone,
  boughs = true,
): Generator<void, Land> {
  const { width: w } = scene;
  const picture = new ImageData(new Uint8ClampedArray(scene.data), w, scene.height);
  const d = picture.data;
  const depth = new Float32Array(w * ground).fill(SKY);
  const mid = Math.floor(w / 2);

  // The sky goes on behind everything the level had in front of it.
  let row: Tone = [20, 18, 40];
  for (let y = 0; y < ground; y++) {
    if (y % 10 === 0) yield;
    const sum = [0, 0, 0];
    let found = 0;
    for (let x = 0; x < w; x++) {
      if (!sky[y * w + x]) continue;
      found++;
      for (let k = 0; k < 3; k++) sum[k]! += d[(y * w + x) * 4 + k]!;
    }
    if (found > w * 0.12)
      row = blend(
        row,
        sum.map((v) => v / found),
        0.5,
      );
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const grain = chance(x, y) > 0.985 ? 1.16 : 1;
      for (let k = 0; k < 3; k++) d[i + k] = row[k]! * grain;
      d[i + 3] = 255;
    }
  }
  const horizon = row;

  // Five tones for every stuff at every distance; far away all of them turn into the air.
  const ramps: Record<Stuff, number[][][]> = { stone: [], leaf: [], earth: [] };
  const rampOf = (stuff: Stuff, layer: number): number[][] => {
    const known = ramps[stuff][layer];
    if (known) return known;
    const own: Tone =
      stuff === "leaf"
        ? grass.map((v) => v * 0.72)
        : stuff === "stone"
          ? blend(grass, [92, 86, 108], 0.62)
          : blend(grass, [66, 52, 62], 0.5);
    const haze = Math.max(0, (layer - 3) / 5.6);
    const base = blend(own, horizon, haze);
    const spread = 1 - haze * 0.55;
    const ramp = [0.46, 0.7, 0.96, 1.28, 1.62].map((v) =>
      base.map((c) => c * (1 + (v - 1) * spread) * (layer <= FAR.frame ? 0.5 : 0.92)),
    );
    ramps[stuff][layer] = ramp;
    return ramp;
  };
  /** One pixel, `x` from the middle and `up` over the grass. What is nearer stays in front. */
  const put = (x: number, up: number, far: number, stuff: Stuff, level: number): void => {
    const [cx, cy] = [mid + Math.round(x), ground - 1 - Math.round(up)];
    if (cx < 0 || cx >= w || cy < 0 || cy >= ground) return;
    const at = cy * w + cx;
    if (depth[at]! < far) return;
    depth[at] = far;
    const tone = rampOf(stuff, Math.round(far))[Math.max(0, Math.min(4, Math.round(level)))]!;
    for (let k = 0; k < 3; k++) d[at * 4 + k] = tone[k]!;
  };

  /** A cluster of leaves: a ragged ball, light on top, dark below. */
  const cluster = (cx: number, cy: number, r: number, far: number): void => {
    for (let dy = -r - 1; dy <= r + 1; dy++)
      for (let dx = -r - 1; dx <= r + 1; dx++) {
        const turn = Math.atan2(dy, dx);
        const edge =
          r * (0.86 + 0.16 * Math.sin(turn * 5 + cx) + 0.1 * Math.sin(turn * 9 + cy * 2));
        if (dx * dx * 0.82 + dy * dy > edge * edge) continue;
        const speck = chance(cx + dx, cy + dy);
        const level = 2 + (dy > r * 0.35 ? 1 : 0) - (dy < -r * 0.3 ? 1 : 0);
        put(cx + dx, cy + dy, far, "leaf", level + (speck > 0.88 ? 1 : speck < 0.12 ? -1 : 0));
      }
  };
  /** Ivy that hangs down a wall. */
  const ivy = (x: number, top: number, long: number, far: number): void => {
    for (let n = 0; n < long; n++) {
      const sway = Math.round(Math.sin(n * 0.7 + x) * 1.2);
      const wide = n > long * 0.7 ? 1 : 2;
      for (let dx = -wide; dx <= wide; dx++)
        if (chance(x + dx * 3, top - n) > 0.24)
          put(x + sway + dx, top - n, far - 0.02, "leaf", 1 + chance(x + dx, n) * 2.6);
    }
  };
  /** The tone of a wall of cut stones: a dark seam around each, and no two alike. */
  const masonry = (x: number, up: number, course: number, long: number): number => {
    const line = Math.floor(up / course);
    const along = x + (line % 2) * Math.floor(long / 2) + 4000;
    if (up % course === 0 || along % long === 0) return 1;
    return 2 + (chance(Math.floor(along / long), line) > 0.72 ? 1 : 0);
  };

  for (let x = -mid; x < mid; x++) {
    if (x % 24 === 0) yield;
    // Mountains: each peak has a side for the light and a side for the dark, with a jagged ridge.
    for (const [px, top, slope] of PEAKS) {
      const off = x - px;
      const high = top - Math.abs(off) * slope + Math.sin(x * 0.9 + px) * 1.4;
      for (let up = 0; up < high; up++) {
        const ridge = Math.sin(up * 0.42 + px) * 3 + Math.sin(up * 0.17) * 5;
        const gully = chance(Math.floor((off + up * 0.7) / 5), px) > 0.7 ? 1 : 0;
        put(x, up, FAR.mountains + (60 - top) / 200, "stone", (off < ridge ? 3 : 1) + gully);
      }
    }
    // The hills of the ruins and the near one, with tufts in rows.
    const back = ruinHill(x);
    for (let up = 0; up <= back; up++) {
      const tuft = tufts(x, back - up, 7, 4);
      put(x, up, FAR.ruins + 0.2, "earth", back - up < 2 ? 3 : 1.7 + tuft);
    }
    const front = nearHill(x);
    for (let up = 0; up <= front; up++) {
      const tuft = tufts(x, front - up, 9, 5);
      put(x, up, FAR.hill - (tuft > 0 ? 0.03 : 0), "leaf", front - up < 2 ? 3 : 1.5 + tuft * 1.3);
    }
  }

  // The forest: rows of pines, the ones behind a little higher.
  for (let rank = 0; rank < 2; rank++) {
    let trees = 0;
    for (let x = -mid - 6; x < mid + 6; x += 4 + Math.floor(chance(x, rank) * 5)) {
      if (trees++ % 12 === 0) yield;
      const foot = 34 + (1 - rank) * 7 + 5 * Math.sin(x * 0.024 + 1.4);
      const tall = 12 + chance(x, 7 + rank) * 13;
      const far = FAR.forest + (1 - rank) * 0.2 + chance(x, 3) * 0.08;
      for (let up = 0; up < tall; up++) {
        const wide = ((tall - up) * 0.34 * (0.62 + 0.38 * (1 - (up % 4) / 4))) | 0;
        for (let dx = -wide; dx <= wide; dx++)
          put(x + dx, foot + up, far, "leaf", 1.6 - (dx > 0 ? 0.8 : 0) + (up % 4 === 0 ? 1 : 0));
      }
      for (let up = 0; up < foot; up++)
        for (let dx = -4; dx <= 4; dx++) put(x + dx, up, far + 0.1, "leaf", 1);
    }
  }

  // The aqueduct: it came over the hills once. One span has fallen.
  const deck = 74;
  const span = 27;
  for (const [from, to] of [
    [118, 196],
    [216, 420],
    [-420, -178],
  ] as const)
    for (let x = from; x < to; x++) {
      if (x % 48 === 0) yield;
      const torn = Math.min(x - from, to - 1 - x);
      const ragged = torn < 9 ? (9 - torn) * 1.5 + chance(x, 5) * 4 : 0;
      const inSpan = (((x + 9 * span) % span) + span) % span;
      const off = inSpan - span / 2;
      for (let up = 0; up <= deck; up++) {
        const rail = up > deck - 7;
        // Two storeys of arches between the piers.
        const arch = (foot: number, rise: number): boolean =>
          Math.abs(off) < 9 && up >= foot && up < foot + rise + Math.sqrt(81 - off * off);
        if (arch(0, 34) || arch(51, 5)) continue;
        if (rail && up > deck - 2 && x % 7 < 2) continue;
        if (up > deck - ragged) continue;
        const cornice = up === 47 || up === deck - 7;
        put(x, up, FAR.ruins + (cornice ? -0.03 : 0), "stone", cornice ? 3 : masonry(x, up, 5, 9));
      }
    }
  for (const [x, top, long] of [
    [124, 58, 26],
    [139, 73, 17],
    [166, 73, 30],
    [189, 62, 24],
    [221, 70, 22],
    [-186, 66, 30],
    [-208, 73, 18],
  ] as const)
    ivy(x, top, long, FAR.ruins);
  // What fell lies on the slope.
  for (const [x, size] of [
    [199, 5],
    [206, 7],
    [213, 4],
    [111, 5],
    [104, 3],
  ] as const)
    for (let dx = 0; dx < size; dx++)
      for (let up = 0; up < size * 0.7; up++)
        put(x + dx, ruinHill(x) - 1 + up, FAR.ruins - 0.05, "stone", up > size * 0.4 ? 3 : 1.6);

  // The sisters of the shrine: the same towers, without roof, without lamp.
  for (const [cx, high, half, lean] of SISTERS) {
    yield;
    const foot = ruinHill(cx) - 2;
    for (let up = 0; up < high; up++)
      for (let dx = -half - 3; dx <= half + 3; dx++) {
        const storey = up > high * 0.56;
        const wide = storey ? half - 3 : half;
        const eave = Math.abs(up - high * 0.56) < 2.5;
        const torn = high - 5 + Math.sin(dx * 1.3 + cx) * 3 + dx * lean;
        if (up > torn || Math.abs(dx) > (eave ? half + 3 - Math.abs(up - high * 0.56) : wide))
          continue;
        const low = up < high * 0.56;
        const door = Math.abs(dx) < 3 && (low ? up < 11 : up > high * 0.66 && up < high * 0.66 + 8);
        put(
          cx + dx,
          foot + up,
          FAR.ruins - 0.1 - (eave ? 0.04 : 0),
          "stone",
          door ? 0 : eave ? 3 : masonry(dx, up, 4, 7),
        );
      }
    ivy(cx - half + 2, foot + high * 0.5, high * 0.42, FAR.ruins - 0.12);
    ivy(cx + half - 4, foot + high * 0.86, high * 0.3, FAR.ruins - 0.12);
  }

  yield;
  // On the near hill: a wall of field stones with gaps, bushes, and markers for those who left.
  for (let x = -mid; x < mid; x++) {
    if (chance(Math.floor(x / 23), 11) < 0.42) continue;
    const foot = nearHill(x);
    for (let up = 0; up < 5 + chance(Math.floor(x / 4), 2) * 2; up++)
      put(x, foot + up, FAR.hill - 0.06, "stone", masonry(x, up + 1, 3, 5));
  }
  for (let x = -mid; x < mid; x += 17 + Math.floor(chance(x, 21) * 26)) {
    const r = 3 + Math.floor(chance(x, 22) * 4);
    for (const [dx, more] of [
      [-r, 0],
      [r, 1],
      [0, 2],
    ] as const)
      cluster(x + dx, nearHill(x) + more, r, FAR.hill - 0.08 - more * 0.02);
  }
  for (const [x, high, lean] of [
    [-14, 11, 0.12],
    [-3, 8, -0.2],
    [126, 12, -0.1],
    [137, 9, 0.18],
    [-92, 10, 0.1],
  ] as const)
    for (let up = 0; up < high; up++)
      for (let dx = -2; dx <= 2; dx++)
        if (up < high - 1 || Math.abs(dx) < 2)
          put(x + dx + up * lean, nearHill(x) - 3 + up, FAR.hill - 0.2, "stone", dx < 0 ? 3 : 1.6);

  // Trees: a trunk that forks, and a crown of many clusters.
  for (const [cx, high, wide] of [
    [176, 78, 30],
    [-196, 86, 34],
    [262, 92, 36],
    [-286, 80, 32],
  ] as const) {
    yield;
    for (let up = 0; up < high * 0.72; up++) {
      const thick = 4.6 - (up / high) * 3.4 + (up < 5 ? (5 - up) * 0.7 : 0);
      for (const [fork, start] of [
        [0, 0],
        [0.55, 0.3],
        [-0.6, 0.36],
      ] as const) {
        const over = up - high * start;
        if (over < 0) continue;
        for (let dx = -thick; dx <= thick; dx++)
          put(
            cx + dx + fork * over + Math.sin(up * 0.16 + cx) * 1.6,
            up,
            FAR.trees + 0.3,
            "earth",
            (dx < 0 ? 2 : 1) + (chance(dx + cx, up >> 2) > 0.8 ? 1 : 0),
          );
      }
    }
    for (let n = 0; n < 26; n++) {
      if (n % 9 === 0) yield;
      const turn = n * 2.39996;
      const out = Math.sqrt((n + 0.5) / 26);
      const y = high * 0.72 + Math.sin(turn) * out * high * 0.27;
      const r = 6 + Math.floor(chance(n, cx) * 4);
      cluster(
        Math.round(cx + Math.cos(turn) * out * wide),
        Math.round(y),
        r,
        FAR.trees + 0.2 - n * 0.006,
      );
    }
  }

  // Tall grass along the edge of the ground the people stand on.
  for (let x = -mid; x < mid; x++) {
    const bunch = 0.5 + 0.5 * Math.sin(x * 0.19 + 3 * Math.sin(x * 0.043));
    const high = 1 + Math.floor(chance(x, 41) * (2 + bunch * bunch * 6));
    for (let up = 0; up < high; up++)
      put(x, up, FAR.trees - 0.3, "leaf", up === high - 1 ? 3 : 1.6);
  }

  // A frame in the upper corners: boughs of trees that stand beside the viewer.
  const sides = boughs ? [-1, 1] : [];
  for (const side of sides)
    for (let n = 0; n < 110; n++) {
      const y = 166 - n * 0.16 - 5 * Math.sin(n * 0.045);
      const thick = 3.4 * (1 - n / 118);
      for (let dy = -thick; dy <= thick; dy++)
        put(side * (242 - n), y + dy, FAR.frame + 0.4, "earth", dy > 0 ? 2 : 1);
    }
  for (const side of sides)
    for (let n = 0; n < 46; n++) {
      const along = n / 46;
      const x = side * (246 - along * 118 + chance(n, 31) * 14);
      const y = 150 + along * 6 + (chance(n, 32) - 0.42) * 34 * (1 - along * 0.6);
      cluster(
        Math.round(x),
        Math.round(y),
        5 + Math.floor(chance(n, 33) * 4),
        FAR.frame + 0.3 - n * 0.008,
      );
    }

  return { picture, depth };
}

/** The mountains: how far their peak is from the middle, how high it is, and how steep. */
const PEAKS = [
  [-232, 92, 0.72],
  [-168, 74, 0.6],
  [-96, 88, 0.78],
  [-28, 70, 0.55],
  [38, 82, 0.62],
  [104, 96, 0.8],
  [168, 78, 0.6],
  [236, 90, 0.7],
  [300, 74, 0.6],
  [-300, 80, 0.66],
] as const;

/** The dead towers: where they stand, how high they still are, half their width, how they broke. */
const SISTERS = [
  [-6, 47, 10, 0.5],
  [-150, 56, 11, -0.4],
  [92, 40, 9, -0.6],
] as const;

/** How much light an edge takes, by its distance from the thing or the air behind it, in pixels. */
const RIM = [0, 1, 0.46, 0.24, 0.12, 0.05] as const;

/**
 * The land in the light behind the speaker: every edge that is turned to it shines, the more the
 * deeper the air behind that edge is, and the far layers sink into the glow. Gives the rows `from`
 * up to `to`.
 */
export function lightLand(
  { picture, depth }: Land,
  lightX: number,
  lightY: number,
  color: number,
  shade: number,
  from: number,
  to: number,
): ImageData {
  const { width: w } = picture;
  const rows = depth.length / w;
  const image = new ImageData(picture.data.slice(from * w * 4, to * w * 4), w, to - from);
  const d = image.data;
  const lamp = [16, 8, 0].map((s) => (color >> s) & 255);
  for (let y = from; y < to; y++)
    for (let x = 0; x < w; x++) {
      const at = y * w + x;
      const own = depth[at]!;
      if (own >= SKY) continue;
      const [ox, oy] = [lightX - x, lightY - y];
      const far = Math.max(1, Math.sqrt(ox * ox + oy * oy));
      let rim = 0;
      for (let s = 1; s < RIM.length; s++) {
        const [tx, ty] = [Math.round(x + (ox / far) * s), Math.round(y + (oy / far) * s)];
        if (tx < 0 || tx >= w || ty < 0 || ty >= rows) break;
        const gap = depth[ty * w + tx]! - own;
        if (gap <= 0.004) continue;
        rim = RIM[s]! * Math.min(1, 0.3 + gap * 0.5);
        break;
      }
      const carry = Math.max(0.12, 1 - far / 290);
      const lit = rim > 0 ? flatStep(rim * carry, x, y, 8, 0.7) : 0;
      const haze = flatStep(
        Math.max(0, (own - FAR.trees) / 5) * 0.42 * Math.max(0, 1 - far / 190),
        x,
        y,
        20,
        0.8,
      );
      const i = (at - from * w) * 4;
      for (let k = 0; k < 3; k++) {
        const base = d[i + k]! * shade;
        const air = base + (lamp[k]! * 0.7 - base) * haze;
        d[i + k] = air + (lamp[k]! - air) * lit * 0.72;
      }
    }
  return image;
}

/** Tufts of grass on a slope, `under` pixels below its edge: 1 on a blade, -1 in its shadow, 0 between. */
function tufts(x: number, under: number, wide: number, high: number): number {
  const line = Math.floor(under / high);
  const along = x + line * 5 + 4000;
  const cell = Math.floor(along / wide);
  if (chance(cell, line + 50) > 0.42) return 0;
  const off = Math.abs((along % wide) - wide / 2);
  const down = under % high;
  if (down === high - 1) return off < wide / 3 ? -1 : 0;
  return off < 0.7 + down * 0.8 && (x + down) % 2 === 0 ? 1 : 0;
}

/** Where there is only air: 1, elsewhere 0. */
export function airOf({ depth }: Land): Uint8Array<ArrayBuffer> {
  const air = new Uint8Array(depth.length);
  for (let k = 0; k < air.length; k++) air[k] = depth[k]! >= SKY ? 1 : 0;
  return air;
}
