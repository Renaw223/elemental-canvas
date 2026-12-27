// The way of Terra's maul from behind her head to the ground, and the light where it lands. Each is a
// few small pictures at the sprites' pixel size, painted once and kept, so a blow only copies them.
//
// The trail is swept: the hand and the angle go from the key in which she is drawn back to the key of
// the blow, and the head of the maul leaves a band behind it. The band is laid in thin streaks that
// begin at different places, so its end is torn, and it burns away toward the maul. The light is half
// a star that stands on the ground: rays of different length around a white heart, open for a moment
// and then only their points. Everything is drawn in the five tones of stone, with no half tones.

import { hash } from "./blast";
import { blowArm, blowHand } from "./blowpose";
import { RAMP } from "./strike";
import type { Point } from "./shapes";

/** Steps the trail and the light are seen, from the step of the blow. */
export const TRAIL_STEPS = 9;
export const FLASH_STEPS = 7;

/** Side of the picture of the trail, and where the top left corner of her sprite lies in it. */
export const TRAIL_W = 200;
export const TRAIL_H = 140;
export const TRAIL_AT: Point = [56, 44];
/** The picture of the light, and the point of the ground under the maul in it. */
export const FLASH_W = 232;
export const FLASH_H = 104;
export const FLASH_AT: Point = [116, 103];
/** The head of the maul: from the hand to its near and its far side, and to its middle. */
const NEAR = 31;
const FAR = 57;
export const MAUL = 46;

const WIND = { who: "geo", step: "wind", aim: 0 } as const;
const CUT = { who: "geo", step: "cut", aim: 0 } as const;

/** Paints the trail at an age into `out`, TRAIL_W by TRAIL_H pixels. */
export function paintTrail(age: number, out: Uint32Array): void {
  out.fill(0);
  const ramp = RAMP.geo;
  const [ax, ay] = blowHand(WIND);
  const [bx, by] = blowHand(CUT);
  const [from, to] = [blowArm(WIND), blowArm(CUT)];
  const gone = age / TRAIL_STEPS;
  const parts = 420;
  for (let r = NEAR; r <= FAR; r++) {
    // How far out in the band it lies: 0 at the near side of the maul, 1 at the far side.
    const o = (r - NEAR) / (FAR - NEAR);
    const streak = Math.floor((r - NEAR) / 2);
    // The far side is seen longest, and every streak begins somewhere else.
    const start = 0.06 + 0.5 * (1 - o) + 0.24 * hash(91, streak) + 0.95 * gone;
    for (let k = Math.max(0, Math.ceil(start * parts)); k <= parts; k++) {
      const s = k / parts;
      // The maul gets faster on its way down.
      const angle = from + (to - from) * s;
      const x = Math.round(ax + (bx - ax) * s + Math.cos(angle) * r + TRAIL_AT[0]);
      const y = Math.round(ay + (by - ay) * s + Math.sin(angle) * r + TRAIL_AT[1]);
      if (x < 1 || y < 0 || x >= TRAIL_W - 1 || y >= TRAIL_H) continue;
      // Gaps between the streaks, wider the further behind the maul they are.
      const near = (s - start) / Math.max(0.05, 1 - start);
      if (hash(streak + 7, Math.floor(s * 26)) > 0.62 + near * 0.9 - gone * 0.5) continue;
      const heat = near * 0.75 + o * 0.55 - gone * 0.55 + (streak % 3 === 0 ? 0.12 : 0);
      const tone = heat > 1 ? 4 : heat > 0.66 ? 3 : heat > 0.34 ? 2 : 1;
      const at = y * TRAIL_W + x;
      out[at] = ramp[tone]!;
      out[at + 1] = ramp[tone]!;
    }
  }
}

/** The rays of the light: where they point (0 along the ground to the foe, 1 back) and how long. */
const RAYS: readonly (readonly [at: number, long: number])[] = [
  [0.02, 1],
  [0.12, 0.6],
  [0.22, 0.94],
  [0.36, 0.52],
  [0.47, 0.76],
  [0.64, 0.46],
  [0.76, 0.6],
  [0.975, 0.66],
];

/** Paints the light where the maul lands at an age into `out`, FLASH_W by FLASH_H pixels. */
export function paintFlash(age: number, out: Uint32Array): void {
  out.fill(0);
  const ramp = RAMP.geo;
  const open = age < 3 ? 1 : 1.08;
  const cool = Math.max(0, (age - 1) / (FLASH_STEPS - 2));
  const reach = 104 * open;
  for (let y = 0; y <= FLASH_AT[1]; y++) {
    for (let x = 0; x < FLASH_W; x++) {
      const dx = x + 0.5 - FLASH_AT[0];
      const dy = (FLASH_AT[1] - y + 0.5) * 1.14;
      const d = Math.hypot(dx, dy) / reach;
      if (d > 1) continue;
      const turn = Math.atan2(dy, dx) / Math.PI;
      let rim = 0.34;
      for (const [at, long] of RAYS) {
        const off = 1 - Math.abs(turn - at) / 0.085;
        if (off > 0) rim = Math.max(rim, 0.34 + (long - 0.34) * off * off);
      }
      // It empties from the middle, and only the points of the rays are left.
      const inside = rim - d;
      if (inside <= 0 || d < cool * 0.8) continue;
      const heat = inside * 5 + (1 - d) * 0.22 - cool * 0.8;
      const tone = heat > 0.66 ? 4 : heat > 0.46 ? 3 : heat > 0.3 ? 2 : heat > 0.2 ? 1 : 0;
      out[y * FLASH_W + x] = ramp[tone]!;
    }
  }
}

const kept = new Map<string, HTMLCanvasElement>();
function keep(
  name: "trail" | "flash",
  age: number,
  w: number,
  h: number,
  paint: (age: number, out: Uint32Array) => void,
): HTMLCanvasElement {
  const key = name + age;
  const have = kept.get(key);
  if (have) return have;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not supported");
  const image = ctx.createImageData(w, h);
  paint(age, new Uint32Array(image.data.buffer));
  ctx.putImageData(image, 0, 0);
  kept.set(key, canvas);
  return canvas;
}

/** The picture that is shown at an age: the first for three steps, so it is seen, then two steps each. */
const shown = (age: number): number => (age < 3 ? 0 : (age - 1) & ~1);

/** The trail at an age of the blow, or null once it is gone. */
export const maulTrail = (age: number): HTMLCanvasElement | null =>
  age < 0 || age >= TRAIL_STEPS ? null : keep("trail", shown(age), TRAIL_W, TRAIL_H, paintTrail);

/** The light where the maul lands at an age of the blow, or null once it is gone. */
export const maulFlash = (age: number): HTMLCanvasElement | null =>
  age < 0 || age >= FLASH_STEPS ? null : keep("flash", shown(age), FLASH_W, FLASH_H, paintFlash);

/** All of these pictures, to be painted one by one while nothing is happening. */
export const maulWork = (): (() => void)[] => [
  ...[0, 3, 5, 7].map((age) => () => void maulTrail(age)),
  ...[0, 3, 5].map((age) => () => void maulFlash(age)),
];
