import { Rng } from "../core/rng";
import { mix, pack } from "./color";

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
  /** Background, one packed pixel per grid cell. Empty cells of the grid show this. */
  background: Uint32Array;
  /** The floor look (grass and dirt), for the rows from groundY down. */
  floor: Uint32Array;
  /** Color for small drifting lights, matching the stage. */
  moteColor: string;
  /** The color the sky sinks into during a boss fight (see Renderer.setMood). */
  moodColor: string;
}

interface Palette {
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
  moteColor: string;
  moodColor: string;
}

// Colors follow docs/art-direction.md: bright painterly day, warm golden hour, navy and teal night.
const PALETTES: Record<Stage, Palette> = {
  day: {
    skyTop: 0x6aa6e2,
    skyBottom: 0xf7f2e6,
    cloud: 0xffffff,
    cloudShade: 0xdbe3f0,
    rock: 0x8c9db6,
    rockLit: 0xbccbde,
    hillFar: 0x93c38a,
    hillNear: 0x6ca872,
    treeDark: 0x3d7a62,
    treeLight: 0x6fae7c,
    grass: 0x8bc470,
    grassDark: 0x6faa62,
    dirt: 0xa08060,
    dirtDark: 0x806548,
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
    moteColor: "#ffffff",
    moodColor: "#2c4f86", // the dragon's cold, not a red dusk
  },
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Builds the painted backdrop and the floor once per stage. */
export function buildScenery(
  stage: Stage,
  width: number,
  height: number,
  groundY: number,
): Scenery {
  const p = PALETTES[stage];
  const rng = new Rng(9001);
  const px = new Uint32Array(width * height);
  const put = (x: number, y: number, rgb: number): void => {
    if (x >= 0 && y >= 0 && x < width && y < height) px[y * width + x] = pack(rgb);
  };

  // Sky: gradient in 10 bands with ordered dithering between them.
  const bands = 10;
  for (let y = 0; y < groundY; y++) {
    for (let x = 0; x < width; x++) {
      const level = (y / (groundY - 1)) * bands;
      const base = Math.floor(level);
      const threshold = BAYER[(y & 3) * 4 + (x & 3)]! / 16;
      const idx = Math.min(bands, base + (level - base > threshold ? 1 : 0));
      put(x, y, mix(p.skyTop, p.skyBottom, idx / bands));
    }
  }

  if (stage === "night") {
    for (let i = 0; i < 70; i++) {
      const bright = rng.chance(0.2);
      put(rng.int(width), rng.int(Math.floor(groundY * 0.65)), bright ? 0xffffff : 0x9fb3e8);
    }
    disc(put, 78, 20, 7, 0xf3efd0);
    disc(put, 81, 18, 6, mix(p.skyTop, p.skyBottom, 0.25)); // cut-out makes a crescent
  } else if (stage === "dusk") {
    disc(put, 112, groundY - 18, 9, 0xffe2a0);
    disc(put, 112, groundY - 18, 6, 0xfff1c9);
  } else if (stage === "frost") {
    // A pale winter sun and snow hanging in the air.
    disc(put, 140, 22, 8, 0xf7fbff);
    for (let i = 0; i < 90; i++) put(rng.int(width), rng.int(groundY - 6), 0xffffff);
  }

  // Clouds: a few chunky puffs, lit on top and shaded underneath.
  const clouds: [number, number, number][] = [
    [30, 22, 10],
    [96, 14, 12],
    [150, 26, 9],
    [186, 12, 7],
  ];
  for (const [cx, cy, r] of clouds) cloud(put, cx, cy, r, p.cloud, p.cloudShade);

  // Far rock spires with strata lines, lit from the left.
  const spires: [number, number, number][] = [
    [88, 22, 54],
    [118, 14, 36],
    [58, 12, 30],
  ];
  const horizon = groundY - 8;
  for (const [cx, w, h] of spires) spire(put, cx, w, h, horizon, p.rock, p.rockLit);
  if (stage === "day" || stage === "dusk")
    waterfall(put, 88 - 5, horizon - 54 + 10, horizon, stage === "day" ? 0xe9f7ff : 0xffe3c8);

  // Hills: two soft rolling layers.
  for (let x = 0; x < width; x++) {
    const far = Math.round(groundY - 14 + 4 * Math.sin(x / 17) + 2 * Math.sin(x / 7 + 1));
    for (let y = far; y < groundY; y++)
      put(x, y, y - far < 2 ? mix(p.hillFar, 0xffffff, 0.15) : p.hillFar);
    const near = Math.round(groundY - 6 + 3 * Math.sin(x / 11 + 2));
    for (let y = near; y < groundY; y++)
      put(x, y, y - near < 1 ? mix(p.hillNear, 0xffffff, 0.12) : p.hillNear);
  }

  // Trees framing the view.
  for (const [tx, th] of [
    [44, 16],
    [132, 13],
    [186, 18],
    [6, 20],
  ] as const) {
    tree(put, tx, groundY - 4, th, p.treeDark, p.treeLight);
  }

  // Floor: grass on top, dirt below with dithered bands and pebbles.
  const floorRows = height - groundY;
  const floor = new Uint32Array(width * floorRows);
  for (let y = 0; y < floorRows; y++) {
    for (let x = 0; x < width; x++) {
      let color: number;
      if (y === 0) color = (x * 7 + 3) % 5 === 0 ? mix(p.grass, 0xffffff, 0.25) : p.grass;
      else if (y === 1) color = (x + y) % 3 === 0 ? p.grassDark : p.grass;
      else {
        const t = (y - 2) / Math.max(1, floorRows - 3);
        const threshold = BAYER[(y & 3) * 4 + (x & 3)]! / 16;
        color = t > threshold * 0.8 + 0.1 ? p.dirtDark : p.dirt;
        if (rng.chance(0.03)) color = mix(color, 0xffffff, 0.18);
      }
      floor[y * width + x] = pack(color);
    }
  }

  return { stage, background: px, floor, moteColor: p.moteColor, moodColor: p.moodColor };
}

type Put = (x: number, y: number, rgb: number) => void;

function disc(put: Put, cx: number, cy: number, r: number, color: number): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) put(cx + x, cy + y, color);
  }
}

function cloud(put: Put, cx: number, cy: number, r: number, light: number, shade: number): void {
  const puffs: [number, number, number][] = [
    [0, 0, r],
    [-r * 0.9, r * 0.25, r * 0.7],
    [r * 0.95, r * 0.3, r * 0.65],
    [r * 0.2, -r * 0.35, r * 0.65],
  ];
  for (const [dx, dy, pr] of puffs) {
    for (let y = -Math.ceil(pr); y <= Math.ceil(pr); y++) {
      for (let x = -Math.ceil(pr); x <= Math.ceil(pr); x++) {
        if (x * x + y * y * 1.6 > pr * pr) continue;
        const py = Math.round(cy + dy + y);
        put(Math.round(cx + dx + x), py, py > cy + r * 0.35 ? shade : light);
      }
    }
  }
}

/** A tall tapering tower of rock standing on the horizon. */
function spire(
  put: Put,
  cx: number,
  width: number,
  height: number,
  base: number,
  rock: number,
  lit: number,
): void {
  for (let i = 0; i < height; i++) {
    const t = i / height; // 0 at the base, 1 at the top
    const half = Math.max(2, Math.round((width / 2) * (1 - 0.55 * t) + (i % 9 === 0 ? 1 : 0)));
    const y = base - i;
    for (let x = -half; x <= half; x++) {
      const stratum = Math.floor(i / 5) % 2 === 0;
      let color = x < -half * 0.2 ? lit : rock;
      if (stratum && x > half * 0.3) color = mix(rock, 0x000000, 0.12);
      put(cx + x, y, color);
    }
  }
  // Grassy cap
  for (let x = -3; x <= 3; x++) put(cx + x, base - height, 0x6fb868);
}

function waterfall(put: Put, x: number, top: number, bottom: number, color: number): void {
  for (let y = top; y < bottom; y++) {
    put(x, y, color);
    if (y % 3 !== 0) put(x + 1, y, mix(color, 0x88b8e8, 0.4));
  }
}

function tree(put: Put, x: number, baseY: number, h: number, dark: number, light: number): void {
  for (let y = 0; y < Math.round(h * 0.45); y++) {
    put(x, baseY - y, dark);
    put(x + 1, baseY - y, dark);
  }
  const top = baseY - Math.round(h * 0.45);
  const r = Math.max(4, Math.round(h * 0.38));
  disc(put, x, top - 2, r, dark);
  disc(put, x - 2, top - 4, Math.round(r * 0.7), light);
  disc(put, x + 3, top - 1, Math.round(r * 0.55), dark);
}
