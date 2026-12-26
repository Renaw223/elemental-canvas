import { CONFIG } from "../config";
import { Rng } from "../core/rng";
import { bayer, hash, heap, put, tint, wave, type Pic } from "./brush";
import { mix, pack } from "./color";
import {
  airAndLight,
  aqueduct,
  bushes,
  cloudbank,
  Depths,
  FAR,
  meadowAt,
  oldTree,
  oldWall,
  peaks,
  pines,
  road,
  sisters,
  slope,
  slopeAt,
  TONES,
} from "./land";
import { canopy, gate, glow, viaduct, REST } from "./landmarks";

export type Stage = "day" | "dusk" | "night" | "frost";

/** Day for the first waves, then golden hour, then night for the last ones. */
export function stageForWave(wave: number, waves: number): Stage {
  const t = wave / waves;
  if (t <= 0.4) return "day";
  if (t <= 0.8) return "dusk";
  return "night";
}

export interface Scenery {
  stage: Stage;
  /** The same place under the eclipse of a boss fight. */
  arena: boolean;
  /**
   * The backdrop and the floor, painted at the sprites' pixel size: `scale` pixels to a grid cell
   * each way, row by row. Empty cells of the grid and the floor show it.
   */
  picture: Uint32Array;
  /** Pixels of the picture to one grid cell, each way. */
  scale: number;
  /** The picture at one pixel per grid cell, each the mean of its block, for small copies. */
  background: Uint32Array;
  /** The same for the floor, the rows from groundY down. */
  floor: Uint32Array;
  /** Color for small drifting lights, matching the stage. */
  moteColor: string;
  /** The color the sky sinks into during a boss fight (see Renderer.setMood). */
  moodColor: string;
}

export interface Palette {
  skyTop: number;
  skyBottom: number;
  cloud: number;
  cloudShade: number;
  rock: number;
  rockLit: number;
  hillFar: number;
  hillNear: number;
  treeDark: number;
  treeLight: number;
  grass: number;
  grassDark: number;
  dirt: number;
  dirtDark: number;
  /** Small flowers in the grass. */
  flowers: readonly number[];
  moteColor: string;
  moodColor: string;
}

// Colors follow docs/art-direction.md: bright painterly day, warm golden hour, navy and teal night.
const PALETTES: Record<Stage, Palette> = {
  day: {
    skyTop: 0x3f7cc4,
    skyBottom: 0xb4d6e0,
    cloud: 0xffffff,
    cloudShade: 0xdbe3f0,
    rock: 0x8c9db6,
    rockLit: 0xbccbde,
    hillFar: 0x74ad80,
    hillNear: 0x4a8a62,
    treeDark: 0x2a5e52,
    treeLight: 0x5a9c6c,
    grass: 0x8bc470,
    grassDark: 0x6faa62,
    dirt: 0xa08060,
    dirtDark: 0x806548,
    flowers: [0xfff3a0, 0xffffff, 0xffb3c8],
    moteColor: "#fff59d",
    moodColor: "#7a2440",
  },
  dusk: {
    skyTop: 0x4a3a8c,
    skyBottom: 0xf6ab5c,
    cloud: 0xffd2a0,
    cloudShade: 0xc9788a,
    rock: 0x5b4a7a,
    rockLit: 0x8a6a8f,
    hillFar: 0x58704f,
    hillNear: 0x3a5a46,
    treeDark: 0x243b3a,
    treeLight: 0x3f6a50,
    grass: 0x6a9a4a,
    grassDark: 0x4f7f42,
    dirt: 0x7a5236,
    dirtDark: 0x5a3b2a,
    flowers: [0xffd166, 0xff9f7a],
    moteColor: "#ffd166",
    moodColor: "#7a2440",
  },
  night: {
    skyTop: 0x0a1030,
    skyBottom: 0x2b4080,
    cloud: 0x3a4a85,
    cloudShade: 0x242f5e,
    rock: 0x1c2549,
    rockLit: 0x2f3d70,
    hillFar: 0x1c3b45,
    hillNear: 0x12292f,
    treeDark: 0x0d1c24,
    treeLight: 0x1a3a3f,
    grass: 0x2f7a5a,
    grassDark: 0x246650,
    dirt: 0x3f3047,
    dirtDark: 0x2c2234,
    flowers: [0x9fe6f2, 0xb98cff],
    moteColor: "#ffab40",
    moodColor: "#7a2440",
  },
  // The last level: a pale winter sky over snow, ice-blue rock, frosted trees.
  frost: {
    skyTop: 0x7d9cc4,
    skyBottom: 0xe8f1fa,
    cloud: 0xf4f8ff,
    cloudShade: 0xc8d6e8,
    rock: 0x8fa6c4,
    rockLit: 0xe6eef8,
    hillFar: 0xc9d8ea,
    hillNear: 0xa9bfd8,
    treeDark: 0x3d5a6e,
    treeLight: 0xdfeaf5,
    grass: 0xf2f7fc,
    grassDark: 0xd3e1ef,
    dirt: 0x8796ad,
    dirtDark: 0x66748a,
    flowers: [],
    moteColor: "#ffffff",
    moodColor: "#2c4f86", // the dragon's cold, not a red dusk
  },
};

interface Arena extends Palette {
  /** The light around the eclipse, from its rim outward. */
  corona: readonly [number, number, number];
}

// A boss fights under an eclipse: the sky sinks to near black, the land becomes a dark cutout in
// front of its light, and the ground cracks open. Each region keeps its own hue.
const ARENAS: Record<Stage, Arena> = {
  day: {
    skyTop: 0x0a1230,
    skyBottom: 0x4f86a8,
    cloud: 0x2c4468,
    cloudShade: 0x16244a,
    rock: 0x1c2b4a,
    rockLit: 0x46668e,
    hillFar: 0x1d4650,
    hillNear: 0x123038,
    treeDark: 0x0a1c26,
    treeLight: 0x1c4448,
    grass: 0x4f9a68,
    grassDark: 0x2f6e56,
    dirt: 0x3f3a44,
    dirtDark: 0x2a2734,
    flowers: [0xffe9b0],
    corona: [0xfff3cf, 0xf2b95a, 0x8a6a58],
    moteColor: "#ffe9b0",
    moodColor: "#b9a0b4",
  },
  dusk: {
    skyTop: 0x14061c,
    skyBottom: 0xc23a26,
    cloud: 0x5c1c30,
    cloudShade: 0x2e0e22,
    rock: 0x1e0e22,
    rockLit: 0x6e2834,
    hillFar: 0x34131f,
    hillNear: 0x1c0b16,
    treeDark: 0x10060e,
    treeLight: 0x32131c,
    grass: 0x8a4a2c,
    grassDark: 0x4e2620,
    dirt: 0x3c1f20,
    dirtDark: 0x261216,
    flowers: [0xff9f5a],
    corona: [0xffe2a8, 0xff8a3c, 0xa8322c],
    moteColor: "#ff9f5a",
    moodColor: "#c89a96",
  },
  night: {
    skyTop: 0x05040f,
    skyBottom: 0x43287a,
    cloud: 0x2a1c56,
    cloudShade: 0x150e34,
    rock: 0x0c0a1e,
    rockLit: 0x3e2f74,
    hillFar: 0x17143a,
    hillNear: 0x0b0a20,
    treeDark: 0x060612,
    treeLight: 0x1a1640,
    grass: 0x3e6a78,
    grassDark: 0x25405a,
    dirt: 0x2a2140,
    dirtDark: 0x1a142c,
    flowers: [0xc9a8ff],
    corona: [0xf0e4ff, 0xa27cf0, 0x55389c],
    moteColor: "#c9a8ff",
    moodColor: "#b0a0c8",
  },
  frost: {
    skyTop: 0x07122c,
    skyBottom: 0x4a86b8,
    cloud: 0x284a78,
    cloudShade: 0x142a50,
    rock: 0x16294a,
    rockLit: 0x6f9cc8,
    hillFar: 0x2a4a74,
    hillNear: 0x1a3258,
    treeDark: 0x0c1c34,
    treeLight: 0x3e6690,
    grass: 0xcfe6f7,
    grassDark: 0x8fb4d6,
    dirt: 0x3e5676,
    dirtDark: 0x293c58,
    flowers: [],
    corona: [0xf4fcff, 0x8fd6f6, 0x3f78b0],
    moteColor: "#dff4ff",
    moodColor: "#9fb4d0",
  },
};

/** The land of an arena fades into the glowing haze of its horizon, the far hills most. */
const hazy = (a: Arena): Arena => ({
  ...a,
  hillFar: mix(a.hillFar, a.skyBottom, 0.62),
  hillNear: mix(a.hillNear, a.skyBottom, 0.3),
});

/** Where the eclipse stands and how large its disc is, in cells. */
const ECLIPSE = { x: 134, y: 42, r: 19 } as const;

/** The round gate of stone that the fight stands in, in cells. */
const GATE = { x: 97, y: 92, r: 91 } as const;
/** Where the sun or the moon stands in it: between the hero and the foes, above most attacks. */
const LIGHT = { x: 108, y: 36 } as const;

/**
 * Builds the painted backdrop and the floor once per stage, at the sprites' pixel size: the sky in
 * hard bands with dithered seams, the land in layers of distance (see land.ts), and a floor of turf
 * over layered dirt. Each stage is painted once and kept. `arena` paints it as a boss fights in it:
 * a quieter, older painting of the same place, dark under an eclipse.
 */
export function buildScenery(
  stage: Stage,
  width: number,
  height: number,
  groundY: number,
  scale: number = CONFIG.grid.renderScale,
  arena = false,
): Scenery {
  const key = `${stage}${arena ? ":arena" : ""}:${width}x${height}:${groundY}:${scale}`;
  const kept = painted.get(key);
  if (kept) return kept;
  // One that was begun ahead of time only has to be finished.
  const layers = begun.get(key) ?? paintLayers(stage, width, height, groundY, scale, arena);
  let layer = layers.next();
  while (!layer.done) layer = layers.next();
  begun.delete(key);
  painted.set(key, layer.value);
  return layer.value;
}

/** Pictures that are being painted ahead, one layer at a time. */
const begun = new Map<string, Generator<void, Scenery>>();

/**
 * Paints one more layer of a picture that will be needed soon, a boss arena if not told otherwise,
 * and tells whether it is done. A slow phone takes a second for the whole picture, which would stop
 * the game if done at once.
 */
export function paintAhead(
  stage: Stage,
  width: number,
  height: number,
  groundY: number,
  arena = true,
): boolean {
  const scale = CONFIG.grid.renderScale;
  const key = `${stage}${arena ? ":arena" : ""}:${width}x${height}:${groundY}:${scale}`;
  if (painted.has(key)) return true;
  let layers = begun.get(key);
  if (!layers) begun.set(key, (layers = paintLayers(stage, width, height, groundY, scale, arena)));
  const layer = layers.next();
  if (!layer.done) return false;
  begun.delete(key);
  painted.set(key, layer.value);
  return true;
}

/** Paints a backdrop from back to front, with a pause after every layer. */
function* paintLayers(
  stage: Stage,
  width: number,
  height: number,
  groundY: number,
  scale: number,
  arena: boolean,
): Generator<void, Scenery> {
  const pal = arena ? hazy(ARENAS[stage]) : PALETTES[stage];
  const k = scale;
  const p: Pic = { px: new Uint32Array(width * k * height * k), w: width * k, h: height * k };
  const rng = new Rng(9001);
  const ground = groundY * k;

  if (arena) yield* bossLand(p, stage, pal, k, groundY, rng);
  else yield* openLand(p, stage, pal, k, groundY, rng);
  floor(p, arena ? pal : turfOf(pal, stage), ground, stage, rng);
  if (!arena) sunlight(p, ground, LAMPS[stage].x * k, k);
  yield;
  if (arena) {
    paving(p, ground, pal, k);
    yield;
    // Snow throws more of the light back.
    gloom(p, ECLIPSE.x * k, ECLIPSE.y * k, ground, k, stage === "frost" ? 0.68 : 0.88);
    yield;
    cracks(p, ground, ARENAS[stage].corona, k);
    yield;
  }

  const scenery: Scenery = {
    stage,
    arena,
    picture: p.px,
    scale: k,
    background: cells(p, k, 0, height),
    floor: cells(p, k, groundY, height - groundY),
    moteColor: pal.moteColor,
    moodColor: pal.moodColor,
  };
  return scenery;
}

/** The floor in the colors of the land behind it. */
function turfOf(pal: Palette, stage: Stage): Palette {
  const { leaf, earth } = TONES[stage];
  // At night the turf takes the light of the moon, so the line the fight stands on is easy to see.
  const lit = stage === "night" ? 1 : 0;
  const [top, under] =
    stage === "frost" ? [earth[4], earth[3]] : [leaf[(3 + lit) as 3 | 4], leaf[(2 + lit) as 2 | 3]];
  return { ...pal, grass: top, grassDark: under, dirt: earth[2], dirtDark: earth[1] };
}

/** The floor is brightest where the light of the sky falls on it, and darker to both sides. */
function sunlight(p: Pic, ground: number, cx: number, k: number): void {
  const STEPS = 8;
  for (let y = ground; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const v = 1.14 - Math.abs(x - cx) / (190 * k) - (y - ground) / (p.h * 0.32);
      const t = Math.floor(v * STEPS + bayer(x, y)) / STEPS;
      const i = y * p.w + x;
      const c = p.px[i]!;
      const r = Math.min(255, (c & 255) * t);
      const g = Math.min(255, ((c >> 8) & 255) * t);
      const b = Math.min(255, ((c >> 16) & 255) * (0.12 + 0.88 * t));
      p.px[i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    }
  }
}

/** The land of a stage as its waves are fought in it: see land.ts. */
function* openLand(
  p: Pic,
  stage: Stage,
  pal: Palette,
  k: number,
  groundY: number,
  rng: Rng,
): Generator<void, void> {
  const t = TONES[stage];
  const ground = groundY * k;
  const horizon = (groundY - 8) * k;
  const at = LAMPS[stage];
  const lamp = { x: at.x * k, y: at.y * k, r: at.r * k };
  sky(p, { ...pal, skyTop: t.skyTop, skyBottom: t.skyBottom }, ground);
  yield;
  if (stage === "night") stars(p, rng, horizon);
  cloudbank(p, k, t, lamp);
  yield;
  // Pale air first, then the light itself, so blue and gold never mix to gray.
  if (stage === "day") {
    glow(p, lamp.x, lamp.y, 96 * k, 0xaedfe6, 0.55);
    yield;
  }
  glow(p, lamp.x, lamp.y, (stage === "day" ? 52 : 74) * k, t.lamp, stage === "night" ? 0.32 : 0.44);
  yield;
  if (stage === "night") moon(p, lamp.x, lamp.y, lamp.r);
  else if (stage === "dusk") sun(p, lamp.x, lamp.y, lamp.r, 0xffd08a, 0xf8b468, 0xf6a464);
  else if (stage === "frost") sun(p, lamp.x, lamp.y, lamp.r, 0xe8f0fa, 0xd0dff0, 0xd8e4f2);
  else sun(p, lamp.x, lamp.y, lamp.r, 0xfaeec4, 0xf2dca4, 0xf2e4b8);
  if (stage === "frost") snow(p, rng, horizon);
  const depths = new Depths(p);
  yield;
  const wood = (groundY - 17) * k;
  yield* peaks(p, k, t, lamp, ground, wood, PEAKS_FAR, 11, 9);
  depths.mark(FAR.peaks);
  yield;
  yield* peaks(p, k, t, lamp, ground, wood, PEAKS_NEAR, 31, 0);
  depths.mark(FAR.range);
  yield;
  aqueduct(p, k, t, lamp, (groundY - 46) * k, ground);
  depths.mark(FAR.bridge);
  yield;
  pines(p, k, t, lamp, (xc) => groundY - 21 - 3 * Math.sin(xc / 21), 11, 41);
  depths.mark(FAR.pines + 0.4);
  yield;
  pines(p, k, t, lamp, (xc) => groundY - 15 - 3 * Math.sin(xc / 16 + 2), 13, 42);
  depths.mark(FAR.pines);
  yield;
  const rock = {
    ...pal,
    rock: t.stone[1],
    rockLit: t.stone[3],
    grass: t.leaf[3],
    grassDark: t.leaf[2],
  };
  spire(p, 60 * k, 22 * k, 66 * k, horizon, rock, 40);
  yield;
  spire(p, 40 * k, 13 * k, 42 * k, horizon, rock, 47);
  if (stage === "day" || stage === "dusk") {
    waterfall(p, 55 * k - 2, (groundY - 58) * k, horizon, stage === "day" ? 0xe9f7ff : 0xffe3c8);
  }
  depths.mark(FAR.rocks);
  yield;
  sisters(p, k, t, groundY, lamp);
  depths.mark(FAR.meadow + 0.3);
  yield;
  const turf = stage === "frost" ? t.earth : t.leaf;
  slope(p, k, turf, groundY, lamp, meadowAt, 9, 51);
  road(p, k, t, groundY);
  depths.mark(FAR.meadow);
  yield;
  const stone = { ...rock, rock: t.stone[1], rockLit: t.stone[2], skyBottom: t.air };
  yield* gate(p, GATE.x * k, GATE.y * k, GATE.r * k, stone, t.lamp, stage === "frost", 0.42);
  depths.mark(FAR.gate);
  yield;
  slope(p, k, turf, groundY, lamp, slopeAt, 12, 61);
  depths.mark(FAR.slope);
  yield;
  oldTree(p, k, t, lamp, 7, groundY - 2, 46, 17, 5);
  yield;
  oldTree(p, k, t, lamp, 187, groundY - 2, 54, 19, 8);
  depths.mark(FAR.trees);
  yield;
  oldWall(p, k, t, lamp, groundY);
  depths.mark(FAR.wall);
  bushes(p, k, t, lamp, groundY);
  depths.mark(FAR.wall - 0.4);
  yield;
  canopy(p, k, { ...pal, treeDark: t.leaf[0], treeLight: t.leaf[2] }, t.lamp, stage === "frost");
  depths.mark(FAR.leaves);
  yield;
  yield* airAndLight(p, depths, t, lamp, ground, k);
  yield;
}

/** The mountains of the land: where each stands and how high it is, in cells, and how steep. */
const PEAKS_FAR = [
  [16, 60, 1],
  [58, 54, 0.9],
  [146, 57, 0.95],
  [184, 66, 1.1],
  [100, 44, 0.75],
] as const;
const PEAKS_NEAR = [
  [-4, 44, 0.8],
  [36, 38, 0.7],
  [76, 33, 0.62],
  [122, 35, 0.66],
  [166, 43, 0.8],
  [200, 40, 0.8],
] as const;

/** The land under the eclipse of a boss: quiet and dark, so the boss carries the picture. */
function* bossLand(
  p: Pic,
  stage: Stage,
  pal: Palette,
  k: number,
  groundY: number,
  rng: Rng,
): Generator<void, void> {
  const ground = groundY * k;
  const horizon = (groundY - 8) * k;
  sky(p, pal, ground);
  yield;
  if (stage === "night") stars(p, rng, horizon);
  yield* eclipse(p, ECLIPSE.x * k, ECLIPSE.y * k, ECLIPSE.r * k, ARENAS[stage]);
  yield;
  if (stage === "frost") snow(p, rng, horizon);
  // Under the eclipse the clouds are drawn out into thin streaks.
  streaks(p, ARENAS[stage], horizon);
  yield;
  range(p, pal, horizon, ground, stage);
  yield;
  const light = ARENAS[stage].corona[1];
  viaduct(p, k, pal, (groundY - 40) * k, horizon);
  yield;
  const spires: [number, number, number][] = [
    [66, 24, 64],
    [44, 13, 38],
  ];
  for (const [i, [cx, w, h]] of spires.entries()) {
    spire(p, cx * k, w * k, h * k, horizon, pal, 40 + i * 7);
    yield;
  }
  yield* gate(p, GATE.x * k, GATE.y * k, GATE.r * k, pal, light, stage === "frost", 0.28);
  yield;
  settle(p, ground, 0.12, { x: ECLIPSE.x * k, y: ECLIPSE.y * k, r: ECLIPSE.r * k });
  yield;
  hills(p, pal, k, groundY, light);
  yield;
  for (const [tx, th] of [
    [44, 16],
    [132, 13],
    [186, 18],
    [6, 20],
  ] as const) {
    tree(p, tx * k, (groundY - 4) * k, th * k, pal, tx);
  }
  yield;
  canopy(p, k, pal, light, stage === "frost");
  yield;
}

/** Stages already painted, by stage and size. */
const painted = new Map<string, Scenery>();

// Painting -----------------------------------------------------------------------------------------

/** The sun or the moon of each region. */
const LAMPS: Record<Stage, { x: number; y: number; r: number }> = {
  day: { ...LIGHT, r: 7.5 },
  dusk: { x: LIGHT.x, y: 44, r: 10.5 },
  night: { ...LIGHT, r: 9 },
  frost: { ...LIGHT, r: 7.5 },
};

/**
 * Lays the air of the distance over everything painted so far: each row moves toward its own mean
 * color, so sky, stone and clouds come closer together in tone. The fighters and their fire, which
 * are drawn over the picture, then have the strongest contrast on the screen.
 */
function settle(
  p: Pic,
  bottom: number,
  pull: number,
  light: { x: number; y: number; r: number },
): void {
  const { px, w } = p;
  for (let y = 0; y < bottom; y++) {
    const from = y * w;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = from; i < from + w; i++) {
      const c = px[i]!;
      r += c & 255;
      g += (c >> 8) & 255;
      b += (c >> 16) & 255;
    }
    r /= w;
    g /= w;
    b /= w;
    for (let i = from; i < from + w; i++) {
      const c = px[i]!;
      const cr = c & 255;
      const cg = (c >> 8) & 255;
      const cb = (c >> 16) & 255;
      // The sun or the moon keeps its own light, and its halo fades into the air.
      const near = Math.hypot(i - from - light.x, y - light.y) / light.r;
      const air = Math.min(1, Math.max(0, (near - 1) * 1.4));
      const by = pull * air;
      const nr = cr + (r - cr) * by;
      const ng = cg + (g - cg) * by;
      const nb = cb + (b - cb) * by;
      px[i] = ((c & 0xff000000) | (nb << 16) | (ng << 8) | nr) >>> 0;
    }
  }
}

/** Sky: hard bands of color, each dithering into the next over its last rows. */
function sky(p: Pic, pal: Palette, bottom: number): void {
  const bands = 14;
  const colors: number[] = [];
  for (let i = 0; i <= bands; i++) colors.push(pack(mix(pal.skyTop, pal.skyBottom, i / bands)));
  for (let y = 0; y < bottom; y++) {
    const level = (y / (bottom - 1)) * bands;
    const base = Math.floor(level);
    const seam = (level - base - 0.55) / 0.45;
    for (let x = 0; x < p.w; x++) {
      const next = seam > bayer(x, y) ? 1 : 0;
      p.px[y * p.w + x] = colors[Math.min(bands, base + next)]!;
    }
  }
}

/** Stars thinning toward the horizon; a few bright ones wear a small cross. */
function stars(p: Pic, rng: Rng, horizon: number): void {
  for (let i = 0; i < 300; i++) {
    const x = rng.int(p.w);
    const y = Math.floor(Math.pow(rng.next(), 1.6) * horizon * 0.85);
    const b = rng.next();
    if (b > 0.94) {
      put(p, x, y, 0xffffff);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        tint(p, x + dx, y + dy, 0xc8d6ff, 0.55);
      }
    } else {
      tint(p, x, y, b > 0.6 ? 0xeef2ff : 0xa9bbee, b > 0.6 ? 0.85 : 0.55);
    }
  }
}

/** A crescent moon with a few craters, the dark part faintly lit, in a soft halo. */
function moon(p: Pic, cx: number, cy: number, r: number): void {
  const halo = r * 1.7;
  const cutX = cx + r * 0.45;
  const cutY = cy - r * 0.3;
  const cut = r * 0.86;
  const craters: [number, number, number][] = [
    [-0.55, 0.12, 0.16],
    [-0.32, -0.5, 0.1],
    [-0.7, -0.22, 0.09],
    [-0.22, 0.58, 0.12],
    [-0.48, 0.45, 0.07],
  ];
  for (let y = Math.floor(cy - halo); y <= cy + halo; y++) {
    for (let x = Math.floor(cx - halo); x <= cx + halo; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > halo) continue;
      if (d > r) {
        const a = 1 - (d - r) / (halo - r);
        if (a * a > bayer(x, y)) tint(p, x, y, 0x6f80c0, d < r + 3 ? 0.4 : 0.22);
        continue;
      }
      const inCut = Math.hypot(x - cutX, y - cutY) < cut;
      if (inCut) {
        tint(p, x, y, 0x3a4c8a, 0.45);
        continue;
      }
      let c = d > r - 1.5 ? 0xe6e5d6 : 0xd5d5c8;
      if (Math.hypot(x - cutX, y - cutY) < cut + 2.5) c = 0xb9b7ac;
      for (const [ox, oy, or] of craters) {
        if (Math.hypot(x - (cx + ox * r), y - (cy + oy * r)) < or * r) c = 0xb4b2a6;
      }
      put(p, x, y, c);
    }
  }
}

/** A low sun: a bright core, a warmer rim, and a halo dithered out into the sky. */
function sun(
  p: Pic,
  cx: number,
  cy: number,
  r: number,
  core: number,
  rim: number,
  glow: number,
): void {
  const halo = r * 2;
  for (let y = Math.floor(cy - halo); y <= cy + halo; y++) {
    for (let x = Math.floor(cx - halo); x <= cx + halo; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > halo) continue;
      if (d > r) {
        const a = 1 - (d - r) / (halo - r);
        if (a * a * 0.9 > bayer(x, y)) tint(p, x, y, glow, 0.3 + 0.25 * a);
      } else {
        put(p, x, y, d > r - 3 ? rim : core);
      }
    }
  }
}

/**
 * A black sun: a disc nearly without light, a thin bright rim, and a corona that falls off outward in
 * a few hard steps with ragged edges, like the clouds and the hills. Its reach changes around the
 * circle (noise over the angle), so it flares out in a few broad tongues. It stays dim, so the boss
 * in front of it is the brightest thing there. The corona is painted in blocks of two pixels.
 */
function* eclipse(p: Pic, cx: number, cy: number, r: number, pal: Arena): Generator<void, void> {
  const [hot, main, low] = pal.corona;
  const far = r * 2.6;
  const steps = [0.18, 0.34, 0.56].map((t) => mix(pal.skyTop, low, t * 1.5));
  const tones = [...steps, mix(low, main, 0.35), mix(main, hot, 0.35)];
  const disc = [mix(pal.skyTop, 0x000000, 0.45), mix(pal.skyTop, low, 0.22)].map(pack);
  for (let y = 0; y < Math.min(p.h, cy + far); y++) {
    if (y % REST === REST - 1) yield;
    for (let x = Math.max(0, Math.floor(cx - far)); x < Math.min(p.w, cx + far); x++) {
      const at = y * p.w + x;
      const near = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (near < r) {
        // The faintest shine along the lower inside edge keeps it round.
        const lit = Math.max(0, near / r - 0.62) * (0.7 + (0.6 * (y - cy)) / r);
        p.px[at] = near > r - 1.6 ? pack(hot) : disc[lit > bayer(x, y) * 0.42 ? 1 : 0]!;
        continue;
      }
      const bx = (x >> 1) * 2 + 1;
      const by = (y >> 1) * 2 + 1;
      const d = Math.hypot(bx - cx, by - cy);
      const turn = ((Math.atan2(by - cy, bx - cx) / Math.PI + 1) / 2) * 48;
      const flare = 0.6 + 0.55 * wave(turn * 0.5, 72) ** 2 + 0.22 * wave(turn, 71);
      const ragged = (hash(bx, by, 74) - 0.5) * 0.35;
      const heat = Math.exp(-(d - r) / r / (0.36 * flare)) * 5.6 + ragged;
      const level = Math.floor(heat);
      if (level > 0) {
        // Its outer steps only tint the sky behind them, so they sink into it without a seam.
        const tone = tones[Math.min(tones.length, level) - 1]!;
        if (level === 1) tint(p, x, y, tone, 0.55);
        else p.px[at] = pack(tone);
      }
    }
  }
}

/** Long thin clouds across the sky, lit along the side that faces the eclipse. */
function streaks(p: Pic, pal: Arena, horizon: number): void {
  const body = pack(pal.cloud);
  const shade = pack(pal.cloudShade);
  const edge = pack(mix(pal.cloud, pal.corona[1], 0.55));
  const cy = ECLIPSE.y * (p.w / 192);
  for (let i = 0; i < 9; i++) {
    const y0 = 34 + ((horizon - 120) * i) / 9 + hash(i, 1, 81) * 14;
    const from = (hash(i, 2, 81) * 1.25 - 0.25) * p.w;
    const length = p.w * (0.22 + 0.34 * hash(i, 3, 81));
    const thick = 5 + 9 * hash(i, 4, 81);
    for (let x = Math.max(0, Math.floor(from)); x < Math.min(p.w, from + length); x++) {
      const t = (x - from) / length;
      const swell = Math.sin(Math.PI * t) ** 0.7 * (0.45 + 0.9 * wave(x / 26, 82 + i));
      const top = Math.round(y0 - thick * 0.5 * swell + (wave(x / 60, 90 + i) - 0.5) * 10);
      const rows = Math.round(thick * swell);
      for (let j = 0; j < rows; j++) {
        const lit = y0 > cy ? j === 0 : j === rows - 1;
        if (top + j < 0 || top + j >= p.h) continue;
        p.px[(top + j) * p.w + x] = lit ? edge : j / rows > bayer(x, j) ? shade : body;
      }
    }
  }
}

/** The ground splits: crooked cracks with light in them, widest at the top. */
function cracks(p: Pic, ground: number, corona: Arena["corona"], k: number): void {
  const [hot, main, low] = corona;
  for (let i = 0; i < 13; i++) {
    let x = (8 + i * 14.5 + (hash(i, 1, 91) - 0.5) * 9) * k;
    const deep = (p.h - ground) * (0.45 + 0.5 * hash(i, 2, 91));
    let lean = hash(i, 3, 91) - 0.5;
    for (let y = 3; y < deep; y++) {
      if (hash(i, y >> 2, 92) < 0.34) lean = (hash(i, y, 93) - 0.5) * 2.6;
      x += lean * 0.8;
      const half = Math.max(0.5, 2.4 * (1 - y / deep));
      for (let dx = -Math.ceil(half) - 1; dx <= Math.ceil(half) + 1; dx++) {
        const d = Math.abs(dx);
        const c = d < half * 0.5 ? hot : d <= half ? main : low;
        if (d <= half + 1) put(p, Math.round(x + dx), ground + y, c);
      }
    }
  }
}

/** Snow hanging in the air, mostly single flakes, a few bigger ones. */
function snow(p: Pic, rng: Rng, bottom: number): void {
  for (let i = 0; i < 420; i++) {
    const x = rng.int(p.w);
    const y = rng.int(bottom);
    if (rng.chance(0.12)) {
      put(p, x, y, 0xffffff);
      tint(p, x + 1, y, 0xffffff, 0.5);
      tint(p, x, y + 1, 0xffffff, 0.5);
    } else {
      tint(p, x, y, 0xffffff, 0.75);
    }
  }
}

/** A far mountain range in the haze: a lit rim on the ridge, paler toward its foot. */
function range(p: Pic, pal: Palette, horizon: number, bottom: number, stage: Stage): void {
  const snowy = stage === "frost";
  // Darker than the sky at night, paler than the rock by day.
  const far = mix(pal.skyBottom, pal.rock, stage === "night" ? 0.62 : snowy ? 0.5 : 0.32);
  const rim = pack(mix(far, 0xffffff, 0.2));
  const body = pack(far);
  const foot = pack(mix(far, pal.skyBottom, 0.35));
  const cap = pack(0xf4f8ff);
  for (let x = 0; x < p.w; x++) {
    const n = wave(x / 90, 11) * 0.62 + wave(x / 31, 12) * 0.28 + wave(x / 9, 13) * 0.1;
    const top = Math.round(horizon - 14 - n * 50);
    const capDepth = snowy ? 2 + Math.round(wave(x / 7, 14) * 5 + n * 6) : 0;
    for (let y = top; y < bottom; y++) {
      const d = y - top;
      const haze = (y - (horizon - 30)) / 40;
      let c = d < 1 ? rim : haze > bayer(x, y) ? foot : body;
      if (d < capDepth) c = d < capDepth - 1 || bayer(x, y) < 0.5 ? cap : c;
      p.px[y * p.w + x] = c;
    }
  }
}

/** A tall tower of rock: rough sides, lit from the left, strata seams, moss on top and on ledges. */
function spire(
  p: Pic,
  cx: number,
  w: number,
  h: number,
  base: number,
  pal: Palette,
  seed: number,
): void {
  const edge = mix(pal.rockLit, 0xffffff, 0.22);
  const dark = mix(pal.rock, 0x000000, 0.2);
  const seamDark = mix(pal.rock, 0x000000, 0.34);
  const moss = pal.grass;
  const mossDark = pal.grassDark;
  const lefts: number[] = [];
  const rights: number[] = [];
  // Seams at uneven heights, so the rock reads as layers laid down over time.
  const seam = new Uint8Array(h + 8);
  for (let i = 4; i < h; i += 7 + Math.floor(hash(i, 4, seed) * 10)) seam[i] = 1;
  for (let i = 0; i < h; i++) {
    const y = base - i;
    const half = (w / 2) * (1 - 0.5 * (i / h));
    const ledge = wave(i / 6, seed + 5) > 0.84 ? 4 : 0;
    const left = Math.round(cx - half - ledge + (wave(i / 9, seed) - 0.5) * 7);
    const right = Math.round(cx + half + ledge / 2 + (wave(i / 9, seed + 1) - 0.5) * 7);
    lefts.push(left);
    rights.push(right);
    for (let x = left; x <= right; x++) {
      const u = (x - left) / Math.max(1, right - left);
      // Facets: the light boundary steps around blocks of rock.
      const facet =
        (hash(Math.floor((x - left) / 6), Math.floor((i + (x & 3)) / 9), seed + 6) - 0.5) * 0.3;
      const v = u + facet + (bayer(x, y) - 0.5) * 0.1;
      let c = v < 0.06 ? edge : v < 0.42 ? pal.rockLit : v < 0.8 ? pal.rock : dark;
      const row = i + Math.round((wave(x / 14, seed + 2) - 0.5) * 4);
      if (row >= 0 && seam[row] && wave(x / 8 + row, seed + 7) > 0.28) c = seamDark;
      else if (row >= 1 && seam[row - 1] && v < 0.8) c = mix(c, 0xffffff, 0.12);
      if (hash(x, y, seed) < 0.05) c = mix(c, 0x000000, 0.12);
      put(p, x, y, c);
    }
  }
  // A few cracks running down the face.
  for (let n = 0; n < 4; n++) {
    let i = Math.floor(h * (0.2 + 0.7 * hash(n, 9, seed)));
    let x = Math.round(lefts[i]! + (rights[i]! - lefts[i]!) * (0.25 + 0.5 * hash(n, 8, seed)));
    const len = 8 + Math.floor(hash(n, 7, seed) * 18);
    for (let j = 0; j < len && i > 0; j++, i--) {
      put(p, x, base - i, seamDark);
      if (hash(j, n, seed + 3) < 0.3) x += hash(j, n, seed + 4) < 0.5 ? -1 : 1;
    }
  }
  // Moss on the top, with strands hanging down the sides.
  const top = base - h + 1;
  const tl = lefts[h - 1]!;
  const tr = rights[h - 1]!;
  for (let x = tl - 1; x <= tr + 1; x++) {
    const tuft = Math.floor(hash(x, 1, seed) * 3);
    for (let y = top - tuft; y < top + 4; y++)
      put(p, x, y, y < top - tuft + 1 ? mix(moss, 0xffffff, 0.2) : y > top + 2 ? mossDark : moss);
    if (hash(x, 2, seed) < 0.22) {
      const len = 3 + Math.floor(hash(x, 3, seed) * 12);
      for (let y = top + 4; y < top + 4 + len; y++) put(p, x, y, mossDark);
    }
  }
  // Moss on the ledges.
  for (let i = 1; i < h - 1; i++) {
    const jut = lefts[i - 1]! - lefts[i]!;
    if (jut >= 3) {
      for (let x = lefts[i]!; x < lefts[i]! + jut + 2; x++) {
        put(p, x, base - i, moss);
        put(p, x, base - i + 1, mossDark);
      }
    }
  }
}

/** Water falling from a ledge in streaks, with spray at its foot. */
function waterfall(p: Pic, x: number, top: number, bottom: number, color: number): void {
  const mid = mix(color, 0x88b8e8, 0.35);
  const deep = mix(color, 0x5a86c0, 0.45);
  for (let y = top; y < bottom; y++) {
    for (let c = 0; c < 6; c++) {
      const v = (y + c * 7 + Math.floor(hash(c, 3, 77) * 9)) % 10;
      put(p, x + c, y, c === 0 || c === 5 ? deep : v < 3 ? mid : color);
    }
  }
  for (let c = -1; c < 7; c++) put(p, x + c, top, 0xffffff);
  for (let i = 0; i < 90; i++) {
    const a = hash(i, 1, 78) * Math.PI;
    const d = hash(i, 2, 78) * 12;
    tint(
      p,
      Math.round(x + 3 + Math.cos(a) * d * 1.4),
      Math.round(bottom - Math.sin(a) * d * 0.7),
      0xffffff,
      0.7,
    );
  }
}

/** Two rows of hills: far ones with small trees on the ridge, near ones with grass strokes. */
function hills(p: Pic, pal: Palette, k: number, groundY: number, light: number): void {
  const ground = groundY * k;
  const farTop: number[] = [];
  /** How much of the light in the gate falls on a ridge at this column, from 0 to 1. */
  const sunlit = (x: number): number => Math.max(0, 1 - Math.abs(x / k - LIGHT.x) / 90);
  const farShade = mix(pal.hillFar, pal.hillNear, 0.55);
  const nearShade = mix(mix(pal.hillNear, pal.treeDark, 0.5), 0x000000, 0.08);
  for (let x = 0; x < p.w; x++) {
    const xc = x / k;
    const far = Math.round(
      (groundY - 14 + 4 * Math.sin(xc / 17) + 2 * Math.sin(xc / 7 + 1)) * k +
        (wave(x / 6, 21) - 0.5) * 2,
    );
    farTop.push(far);
    for (let y = far; y < ground; y++) {
      const d = y - far;
      let c =
        d < 1
          ? mix(pal.hillFar, 0xffffff, 0.22)
          : d < 3
            ? mix(pal.hillFar, 0xffffff, 0.1)
            : (d - 14) / 60 > bayer(x, y)
              ? farShade
              : pal.hillFar;
      if (d < 3) c = mix(c, light, sunlit(x) * (d < 1 ? 0.7 : 0.35));
      if (d > 3 && hash(x, y, 22) < 0.03 + d * 0.002) c = mix(pal.hillFar, 0x000000, 0.1);
      put(p, x, y, c);
    }
  }
  // Small trees along the far ridge.
  const bush = mix(pal.hillFar, pal.treeDark, 0.45);
  const bushLit = mix(bush, pal.treeLight, 0.35);
  for (let x0 = 4; x0 < p.w; x0 += 7 + Math.floor(hash(x0, 0, 23) * 12)) {
    if (hash(x0, 1, 23) < 0.45) continue;
    const r = 2 + Math.floor(hash(x0, 2, 23) * 3);
    const cy = farTop[x0]! - r + 1;
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r + 1) continue;
        put(p, x0 + x, cy + y, x + y < -r * 0.6 ? bushLit : bush);
      }
    }
  }
  for (let x = 0; x < p.w; x++) {
    const xc = x / k;
    const near = Math.round(
      (groundY - 6 + 3 * Math.sin(xc / 11 + 2)) * k + (wave(x / 5, 24) - 0.5) * 2,
    );
    for (let y = near; y < ground; y++) {
      const d = y - near;
      let c =
        d < 2
          ? mix(mix(pal.hillNear, 0xffffff, 0.16), light, sunlit(x) * (d < 1 ? 0.5 : 0.2))
          : (d - 4) / 26 > bayer(x, y)
            ? nearShade
            : pal.hillNear;
      const s = hash(x, y >> 1, 25);
      if (d > 1 && s < 0.08) c = mix(c, 0xffffff, 0.08);
      else if (d > 1 && s > 0.9) c = mix(c, 0x000000, 0.1);
      put(p, x, y, c);
    }
  }
}

/** A tree: a trunk with bark, and a crown of leafy clumps lit from the upper left. */
function tree(p: Pic, x: number, baseY: number, h: number, pal: Palette, seed: number): void {
  const bark = mix(pal.dirtDark, pal.treeDark, 0.45);
  const barkLit = mix(bark, 0xffffff, 0.15);
  const barkDark = mix(bark, 0x000000, 0.25);
  const trunkH = Math.round(h * 0.45);
  const tw = Math.max(4, Math.round(h * 0.1));
  for (let y = 0; y < trunkH; y++) {
    const flare = y < 3 ? 3 - y : 0;
    for (let dx = -flare; dx < tw + flare; dx++) {
      const c =
        dx <= 0
          ? barkLit
          : dx >= tw - 1
            ? barkDark
            : hash(dx, y >> 2, seed) < 0.2
              ? barkDark
              : bark;
      put(p, x + dx, baseY - y, c);
    }
  }
  const r = Math.max(14, Math.round(h * 0.36));
  const cx = x + tw / 2;
  const cy = baseY - trunkH - r * 0.45;
  const clumps: [number, number, number][] = [
    [0, 0, r],
    [-0.72 * r, 0.15 * r, 0.6 * r],
    [0.75 * r, 0.2 * r, 0.58 * r],
    [-0.3 * r, -0.7 * r, 0.6 * r],
    [0.38 * r, -0.62 * r, 0.56 * r],
    [0.05 * r, 0.42 * r, 0.6 * r],
  ];
  for (let i = 0; i < 5; i++) {
    const a = hash(i, 5, seed) * Math.PI * 2;
    clumps.push([
      Math.cos(a) * r * 0.95,
      Math.sin(a) * r * 0.8,
      (0.28 + 0.12 * hash(i, 6, seed)) * r,
    ]);
  }
  const mid = mix(pal.treeDark, pal.treeLight, 0.5);
  const deep = mix(pal.treeDark, 0x000000, 0.25);
  const light = pack(pal.treeLight);
  const midP = pack(mid);
  const darkP = pack(pal.treeDark);
  const deepP = pack(deep);
  const hp = heap(clumps.map(([ox, oy, or]) => [cx + ox, cy + oy, or] as const));
  for (let j = 0; j < hp.h; j++) {
    const y = hp.y0 + j;
    if (y < 0 || y >= p.h) continue;
    for (let i = 0; i < hp.w; i++) {
      const x = hp.x0 + i;
      const at = j * hp.w + i;
      if (hp.depth[at]! <= 0 || x < 0 || x >= p.w) continue;
      const below = j + 1 < hp.h && hp.depth[at + hp.w]! > 0;
      const v = -0.55 * hp.nx[at]! - 0.83 * hp.ny[at]! + (hash(x >> 1, y >> 1, seed) - 0.5) * 0.5;
      p.px[y * p.w + x] = !below
        ? deepP
        : v > 0.45
          ? light
          : v > -0.1
            ? midP
            : v > -0.55
              ? darkP
              : deepP;
    }
  }
}

/** The floor: a turf of grass (or snow) with blades over the line, then layered dirt and pebbles. */
function floor(p: Pic, pal: Palette, ground: number, stage: Stage, rng: Rng): void {
  const rows = p.h - ground;
  const hi = mix(pal.grass, 0xffffff, stage === "night" ? 0.12 : 0.22);
  const lip = mix(pal.grassDark, 0x000000, 0.2);
  const snowy = stage === "frost";
  for (let x = 0; x < p.w; x++) {
    const turf = 6 + Math.round(wave(x / 5, 31) * 3) + (hash(x, 1, 31) < 0.15 ? 2 : 0);
    for (let y = 0; y < rows; y++) {
      let c: number;
      if (y < turf) {
        c = y === 0 ? hi : y < 3 ? pal.grass : pal.grassDark;
        const s = hash(x, y >> 1, 32);
        if (!snowy && y > 0 && s < 0.18) c = mix(pal.grass, 0xffffff, 0.1);
        else if (!snowy && y > 1 && s > 0.86) c = mix(pal.grassDark, 0x000000, 0.1);
        if (y === turf - 1) c = lip;
      } else {
        const wobble = (wave(x / 23, 33) - 0.5) * 6;
        const layer = Math.floor((y + wobble) / 7);
        const seam = (y + wobble) / 7 - layer;
        c = layer % 2 ? pal.dirtDark : pal.dirt;
        if (seam > 0.8 && seam - 0.8 > bayer(x, y) * 0.2) c = layer % 2 ? pal.dirt : pal.dirtDark;
        if (y > rows - 8 && bayer(x, y) < (y - (rows - 8)) / 10) c = mix(c, 0x000000, 0.2);
        if (hash(x, y, 34) < 0.03) c = mix(c, 0xffffff, 0.12);
      }
      put(p, x, ground + y, c);
    }
    // Blades of grass over the line, or lumps of snow.
    const b = hash(x, 0, 35);
    if (snowy) {
      const lump = Math.round(wave(x / 4, 36) * 2.4);
      for (let i = 1; i <= lump; i++) put(p, x, ground - i, i === lump ? 0xffffff : pal.grass);
      if (b < 0.04) put(p, x, ground - lump - 1, 0xffffff);
    } else if (b < 0.55) {
      const bh = 1 + Math.floor(b * 7);
      for (let i = 1; i <= bh; i++) put(p, x, ground - i, i === bh ? hi : pal.grass);
      if (b < 0.035 && pal.flowers.length) {
        put(p, x, ground - bh - 1, pal.flowers[Math.floor(hash(x, 2, 35) * pal.flowers.length)]!);
      }
    }
  }
  // Pebbles in the dirt.
  const stone = mix(pal.dirt, 0xffffff, 0.22);
  const stoneLit = mix(pal.dirt, 0xffffff, 0.42);
  const stoneDark = mix(pal.dirtDark, 0x000000, 0.2);
  for (let i = 0; i < 70; i++) {
    const x = rng.int(p.w);
    const y = ground + 12 + rng.int(Math.max(1, rows - 14));
    const rw = 1 + rng.int(3);
    const rh = 1 + rng.int(2);
    for (let dy = -rh; dy <= rh; dy++) {
      for (let dx = -rw; dx <= rw; dx++) {
        if ((dx * dx) / (rw * rw + 0.5) + (dy * dy) / (rh * rh + 0.5) > 1) continue;
        put(p, x + dx, y + dy, dy === rh ? stoneDark : dx + dy < -1 ? stoneLit : stone);
      }
    }
  }
}

/** The floor of an arena: worn slabs of stone in rows, each with a lit edge and a dark joint. */
function paving(p: Pic, ground: number, pal: Palette, k: number): void {
  const rows = p.h - ground;
  let y0 = 0;
  for (let row = 0; y0 < rows; row++) {
    // The slabs grow toward the viewer.
    const tall = Math.round((2 + row * 0.9) * k);
    const wide = Math.round((9 + row * 4) * k);
    for (let y = y0; y < Math.min(rows, y0 + tall); y++) {
      for (let x = 0; x < p.w; x++) {
        const at = x + (row % 2) * (wide >> 1) + (y - y0) * 0.5;
        const n = Math.floor(at / wide);
        const u = at - n * wide;
        const tone =
          0.1 + 0.34 * hash(n, row, 91) + (hash(x >> 1, (ground + y) >> 1, 92) - 0.5) * 0.1;
        let c = mix(pal.rock, pal.rockLit, tone);
        const v = y - y0;
        if (v === 0) c = mix(pal.rockLit, 0xffffff, 0.12);
        else if (v === 1 && bayer(x, y) < 0.5) c = pal.rockLit;
        if (v >= tall - 2 || u < 2) c = mix(pal.rock, 0x000000, 0.55);
        else if (u >= wide - 2) c = mix(pal.rockLit, 0xffffff, 0.06);
        // A chipped corner here and there.
        if (hash(n, row, 93) < 0.3 && u + v * 1.4 < 9) c = mix(pal.rock, 0x000000, 0.4);
        put(p, x, ground + y, c);
      }
    }
    y0 += tall;
  }
}

/**
 * The dark of an arena: the farther from the eclipse, the less light, in even steps with an ordered
 * dither between them. Only the light side of the stage keeps its colors.
 */
function gloom(p: Pic, cx: number, cy: number, ground: number, k: number, deep: number): void {
  const STEPS = 7;
  // The light for each distance, looked up by its square, so no pixel needs a root or a power.
  const FINE = 1024;
  const byFar = new Float32Array(FINE + 1);
  for (let i = 0; i <= FINE; i++) byFar[i] = 1.06 - 0.86 * (i / FINE) ** 0.45;
  const scale = FINE / (112 * k) ** 2;
  // What is left of a color in each step, and the little of the dark's own color that comes in.
  const keep = Array.from({ length: STEPS + 1 }, (_, i) => 1 - (1 - i / STEPS) * deep);
  for (let y = 0; y < p.h; y++) {
    const dy2 = (y - cy) ** 2;
    for (let x = 0; x < p.w; x++) {
      const dx = (x - cx) * 0.8;
      let light = byFar[Math.min(FINE, Math.floor((dx * dx + dy2) * scale))]!;
      // Low over the land the light of the eclipse lies in the haze, so the fight stands against it.
      const low = 1 - (ground - y) / (52 * k);
      if (low > 0 && y < ground) {
        light = Math.max(light, 0.3 + 0.62 * Math.min(1, low * 2.2) - Math.abs(x - cx) / (260 * k));
      }
      // The floor is lit where the eclipse stands over it.
      if (y >= ground) light = Math.max(light, 0.86 - Math.abs(x - cx) / (120 * k));
      const step = Math.floor(Math.min(0.999, light) * STEPS + bayer(x, y));
      if (step >= STEPS) continue;
      const t = keep[step]!;
      const i = y * p.w + x;
      const v = p.px[i]!;
      const r = (v & 255) * t + 4 * (1 - t);
      const g = ((v >>> 8) & 255) * t + 3 * (1 - t);
      const b = ((v >>> 16) & 255) * t + 10 * (1 - t);
      p.px[i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    }
  }
}

/** The picture at one pixel per cell: each cell gets the mean color of its block. */
function cells(p: Pic, k: number, fromRow: number, rows: number): Uint32Array {
  const cols = p.w / k;
  const out = new Uint32Array(cols * rows);
  const n = k * k;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let y = 0; y < k; y++) {
        for (let x = 0; x < k; x++) {
          const v = p.px[((fromRow + cy) * k + y) * p.w + cx * k + x]!;
          r += v & 255;
          g += (v >>> 8) & 255;
          b += (v >>> 16) & 255;
        }
      }
      out[cy * cols + cx] =
        (0xff000000 | (Math.round(b / n) << 16) | (Math.round(g / n) << 8) | Math.round(r / n)) >>>
        0;
    }
  }
  return out;
}
