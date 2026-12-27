// The bodies in a blow. The hero's pictures are put together from the parts of the resting one, each
// turned about its joint (2D rotations, looked up backwards so no holes appear), with legs drawn anew
// for the stride. Both feet stand on the same two spots in every picture. The foe's are bent by an
// image warp (see foes.ts). Each picture is painted once and kept, and held for a few steps, the way
// a drawn animation holds its keys.

import { BODIES, KEYS, type Body, type BlowStep, type Key } from "./blowkeys";
import { ARM, HERO_ART_HEIGHT, HERO_ART_WIDTH, OUTLINE, REACH_ROOM } from "./heroes";
import { bakeGrid, picture, type Box, type Grid } from "./heroes";
import type { CharacterId } from "../game/party/characters";
import type { Aura } from "../game/battle/types";
import type { Point } from "./shapes";

export type { BlowStep } from "./blowkeys";

/**
 * Steps she is seen drawn back before the cut. The hit has counted in the step the key was pressed;
 * the world waits, and what the hit looks like follows (see Effects.drawBack).
 */
export const WIND_UP = 3;

/** The key at an age of the cut. */
export function blowStep(age: number): BlowStep {
  return age < 5 ? "cut" : age < 10 ? "through" : "rise";
}

/** Where her feet stand in all of them: the ankle behind and the ankle in front. */
const FEET: readonly [Point, Point] = [
  [13, 82],
  [45, 82],
];

/** The hip in every resting picture, and the root of Ember's tail of hair. */
const HIP: Point = [28, 52];
const TAIL: Point = [40, 12];
/** Room above the head is not needed: she is lower than at rest in every key. */
const W = HERO_ART_WIDTH + 2 * REACH_ROOM;
const H = HERO_ART_HEIGHT;

const turned = ([x, y]: Point, a: number): Point => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];
/** Where a point of the resting picture is once the chest leans. */
const onChest = (key: Key, [x, y]: Point): Point => {
  const [dx, dy] = turned([x - HIP[0], y - HIP[1]], key.chest);
  return [key.hip[0] + dx, key.hip[1] + dy];
};

/** Whether an arm reaches back behind the head. */
const reachesBack = (angle: number): boolean => angle < -Math.PI / 2;

/** The shoulder of the weapon arm in a key: it comes forward with the blow, and goes far back before it. */
function shoulder(key: Key, body: Body): Point {
  const [x, y] = onChest(key, body.shoulder);
  return reachesBack(key.arm) ? [x - 9, y - 5] : [x - 1, y + 1];
}

/** One moment of a blow: whose, the key, and the angle at which Ember's blade is held out to the foe. */
export interface Blow {
  who: CharacterId;
  step: BlowStep;
  aim: number;
}

/** Between two pictures of the cut, which are painted for the height of the foe. */
const AIM = Math.PI / 16;
const keyOf = ({ who, step, aim }: Blow): Key =>
  who === "pyro" && step === "cut"
    ? { ...KEYS.pyro.cut, arm: Math.round(aim / AIM) * AIM }
    : KEYS[who][step];

/** The angle of the weapon in a moment of a blow. */
export function blowArm(blow: Blow): number {
  const key = keyOf(blow);
  return key.weapon ?? key.arm;
}

/** Whether the weapon is held behind the body then. */
export const heldBehind = (blow: Blow): boolean => keyOf(blow).behind ?? false;

/** Where the shoulder is that Ember's cut turns about. */
export const cutShoulder = (): Point => shoulder(KEYS.pyro.cut, BODIES.pyro);

/** The hand that holds the weapon, in sprite pixels of the hero's box. */
export function blowHand(blow: Blow): Point {
  const key = keyOf(blow);
  const [x, y] = shoulder(key, BODIES[blow.who]);
  return [x + Math.cos(key.arm) * ARM, y + Math.sin(key.arm) * ARM];
}

/** A part of a body: its color at a point, and the box outside which there is nothing of it. */
interface Part {
  at(x: number, y: number): string | null | undefined;
  readonly box: Box;
}

function paintKey(who: CharacterId, key: Key): Grid {
  const art = picture(who);
  const body = BODIES[who];
  const out: Grid = Array.from({ length: H }, () => new Array<string | null>(W).fill(null));
  // Draws one part and rings it where it lies over another, so the parts stay apart.
  // From the row `sewn` on it goes over into what it lies on.
  const lay = ({ at, box }: Part, sewn = H): void => {
    const placed: Grid = [];
    const left = Math.max(0, Math.floor(box.x) + REACH_ROOM - 1);
    const right = Math.min(W - 1, Math.ceil(box.x + box.w) + REACH_ROOM + 1);
    const top = Math.max(0, Math.floor(box.y) - 1);
    const bottom = Math.min(H - 1, Math.ceil(box.y + box.h) + 1);
    for (let y = top; y <= bottom; y++) {
      const row = (placed[y] = new Array<string | null>(W).fill(null));
      for (let x = left; x <= right; x++) row[x] = at(x - REACH_ROOM, y) || null;
    }
    for (let y = top; y <= bottom; y++) {
      const [over, row, under, to] = [placed[y - 1], placed[y]!, placed[y + 1], out[y]!];
      for (let x = left; x <= right; x++) {
        if (row[x]) to[x] = row[x]!;
        else if (y < sewn && to[x] && (row[x - 1] || row[x + 1] || over?.[x] || under?.[x]))
          to[x] = OUTLINE;
      }
    }
  };
  /** The part of the resting picture in a box, turned by `a` about its joint, which lands on `to`. */
  const part = (
    joint: Point,
    to: Point,
    a: number,
    from: Box,
    cut: (x: number, y: number) => boolean = () => true,
    flip = false,
  ): Part => {
    const cos = Math.cos(-a);
    const sin = Math.sin(-a);
    // It stays within a circle around the joint, as wide as its farthest corner.
    const far =
      1 +
      Math.hypot(
        Math.max(joint[0] - from.x, from.x + from.w - joint[0]),
        Math.max(joint[1] - from.y, from.y + from.h - joint[1]),
      );
    return {
      box: { x: to[0] - far, y: to[1] - far, w: far * 2, h: far * 2 },
      at: (x, y) => {
        const dx = (x - to[0]) * cos - (y - to[1]) * sin;
        const dy = (x - to[0]) * sin + (y - to[1]) * cos;
        const sx = Math.round(joint[0] + (flip ? -dx : dx));
        const sy = Math.round(joint[1] + dy);
        if (sx < from.x || sy < from.y || sx >= from.x + from.w || sy >= from.y + from.h)
          return null;
        return cut(sx, sy) ? art[sy]![sx] : null;
      },
    };
  };
  const tail: Box = { x: 40, y: 8, w: HERO_ART_WIDTH - 40, h: 33 };

  // From back to front: the tail of hair, the arm behind, the legs, the coat, the chest, the head
  // and the arm with the weapon.
  const neck = onChest(key, body.neck);
  const nod = key.chest + key.head;
  if (key.hair !== undefined) {
    const [bx, by] = turned([19 - body.neck[0], 13 - body.neck[1]], nod);
    lay(part(TAIL, [neck[0] + bx, neck[1] + by], key.hair, tail, undefined, true));
  }
  const rest = Math.PI / 2;
  const [ox, oy] = body.offShoulder;
  const off = part(body.offShoulder, onChest(key, [ox + 2, oy]), key.off - rest, body.off);
  lay(off);
  const arm = part(body.shoulder, shoulder(key, body), key.arm - rest, body.arm);
  if (reachesBack(key.arm)) lay(arm);
  for (const back of [true, false]) lay(leg(key, body, back));
  const long = body.hem - HIP[1] + 5;
  const coat = (x: number, y: number): string | null | undefined => {
    // Every row lies farther behind than the one above it, and the side left behind flies.
    const side = Math.max(0, Math.min(1, (key.hip[0] - x) / 22));
    const t = Math.max(0, (y + key.fly * side - key.hip[1] + 4) / long);
    if (t <= 0 || t > 1) return null;
    const sx = Math.round(HIP[0] + (x - key.hip[0] + key.coat * t ** 1.2) / (1 + 0.3 * t));
    const sy = Math.round(HIP[1] - 4 + t * long);
    if (sy > body.hem || sx < 13 || sx > 43) return null;
    if (sy < body.flare && (sx < body.sides[0] || sx > body.sides[1])) return null;
    return art[sy]?.[sx];
  };
  const flies = Math.max(0, key.fly);
  lay({ at: coat, box: { x: -REACH_ROOM, y: key.hip[1] - 5 - flies, w: W, h: long + 3 + flies } });
  const slim = (x: number, y: number): boolean =>
    y < body.shoulders || (x <= body.waist && x >= body.sides[0]);
  lay(part(HIP, key.hip, key.chest, body.chest, slim), body.sewn ? key.hip[1] - 9 : H);
  lay(part(body.neck, neck, nod, body.head, body.hair));
  if (!reachesBack(key.arm)) lay(arm);
  return out;
}

/** A leg of the stride: thigh and shin around a knee that pushes forward, and the boot. */
function leg(key: Key, body: Body, back: boolean): Part {
  const hip: Point = [key.hip[0] + (back ? -4 : 3), key.hip[1] + 2];
  const [fx, fy] = FEET[back ? 0 : 1];
  const knee: Point = back
    ? [(hip[0] + fx) / 2 + 2, (hip[1] + fy) / 2 - 1]
    : [Math.max(hip[0], fx) + 2, (hip[1] + fy) / 2 - 3];
  const near = (x: number, y: number, a: Point, b: Point): [number, number] => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
    // Which side of the bone it is on, so the light falls on the front of the leg.
    return [Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t), t];
  };
  const tones = back ? body.far : body.near;
  const at: Part["at"] = (x, y) => {
    // The boot: a sole on the ground with a buckle over the ankle.
    if (y >= fy && y <= H - 1 && x >= fx - 4 && x <= fx + 3 + (y - fy > 2 ? 3 : 0)) {
      return y === H - 1 ? body.sole : y === fy ? body.trim : x > fx ? tones[0] : tones[2];
    }
    const [d1, t1] = near(x, y, hip, knee);
    const [d2, t2] = near(x, y, knee, [fx, fy]);
    const thigh = d1 <= 4.4 - t1 * 0.9;
    if (d2 <= 3.4 - t2 * 0.4) {
      if (t2 > 0.08 && t2 < 0.2) return body.trim;
      return x > knee[0] + (fx - knee[0]) * t2 + 1 ? tones[1] : tones[0];
    }
    return thigh ? (y < hip[1] + (knee[1] - hip[1]) * t1 - 1 ? tones[1] : tones[0]) : null;
  };
  const x = Math.min(hip[0], knee[0], fx) - 6;
  const y = Math.min(hip[1], knee[1]) - 6;
  return { at, box: { x, y, w: Math.max(hip[0], knee[0], fx) + 8 - x, h: H - y } };
}

const kept = new Map<string, HTMLCanvasElement>();

/** A hero in a key of its blow, painted once. Its box starts REACH_ROOM left of the hero's. */
export function blowSprite(blow: Blow): HTMLCanvasElement {
  const key = keyOf(blow);
  const name = `${blow.who}:${blow.step}:${key.arm.toFixed(2)}`;
  let sprite = kept.get(name);
  if (!sprite) kept.set(name, (sprite = bakeGrid(paintKey(blow.who, key))));
  return sprite;
}

/** The same as a grid of colors, for the tests. */
export const blowGrid = (blow: Blow): Grid => paintKey(blow.who, keyOf(blow));

/** How a struck foe holds itself: driven in, thrown back, and coming up again. */
export type Flinch = "struck" | "thrown" | "rising";

/** How far the points of one row of a picture are bent, in its own pixels. */
export interface Bend {
  readonly dx: Float64Array;
  readonly dy: Float64Array;
  /** Works them out for the row at `v`, from 0 at the top to 1 at the feet. */
  row(v: number): void;
}

/** The bend of a picture `w` by `h` at the places `us` across it (0 to 1), row by row. */
export function flinchBend(pose: Flinch, us: Float64Array, w: number, h: number): Bend {
  const dx = new Float64Array(us.length);
  const dy = new Float64Array(us.length);
  // A long beast on four legs is hit in its head: that goes up and back, and the haunches stay.
  if (w > h * 1.15) {
    const by = { struck: 0.14, thrown: 0.33, rising: 0.12 }[pose] * h;
    const front = us.map((u) => (1 - u) ** 1.6);
    front.forEach((f, i) => (dx[i] = by * 1.1 * f));
    return {
      dx,
      dy,
      row: (v) => {
        const lift = -by * (1 - v * 0.6);
        for (let i = 0; i < dy.length; i++) dy[i] = lift * front[i]!;
      },
    };
  }
  // One that stands is bent about its feet. First the middle gives way and the head is left behind,
  // then the whole body goes over backward, then it comes up.
  return {
    dx,
    dy,
    row: (v) => {
      const up = 1 - v;
      if (pose === "struck") {
        dx.fill(0.2 * h * Math.sin(Math.PI * Math.min(1, up * 1.05)));
        dy.fill(0.07 * h * up);
        return;
      }
      const by = pose === "thrown" ? 1 : 0.4;
      dx.fill(by * 0.46 * h * up ** 1.35);
      dy.fill(by * 0.1 * h * up * up);
    },
  };
}

/** The most a picture is bent to a side, for the room around it. */
export const flinchRoom = (w: number, h: number): number =>
  Math.ceil((w > h * 1.15 ? 0.37 : 0.46) * h);

/** Steps after the blow until which each pose is held. The flash of a hard blow ends with the first. */
const STRUCK = 6;
const THROWN = 14;
const RISING = 22;
const flinches = new WeakMap<object, { age: number; knock: number; aura: Aura | null }>();

interface Struck {
  aura: Aura | null;
  knock: number;
  struckHard: boolean;
}

/** Counts the steps since the last hard blow on a foe; once in every step of the game. */
export function stepFlinch(foe: Struck): void {
  const f = flinches.get(foe);
  if (!f) flinches.set(foe, { age: 99, knock: foe.knock, aura: foe.aura });
  else {
    f.age = foe.struckHard && foe.knock > f.knock ? 0 : f.age + 1;
    f.knock = foe.knock;
    f.aura = foe.aura;
  }
}

/** The element a foe carried before a blow that is not seen yet (see Effects.drawBack). */
export const auraBefore = (foe: Struck): Aura | null => flinches.get(foe)?.aura ?? null;

/**
 * How far a boss is shoved out of its place by a hard blow, in cells: hardly while the blow drives in,
 * then far, and home again. Only how it looks: hits still land where it stands.
 */
export function shoveOf(foe: Struck): number {
  const pose = flinchOf(foe);
  if (!pose) return 0;
  const age = Math.min(RISING, flinches.get(foe)?.age ?? 0);
  return pose === "struck" ? 1 : 7 * (1 - (age - STRUCK) / (RISING - STRUCK)) ** 1.5;
}

/** The pose a foe is in after a hard blow, or null once it stands again. Only how it looks. */
export function flinchOf(foe: Struck): Flinch | null {
  const f = flinches.get(foe);
  if (!f) return null;
  const age = foe.struckHard && foe.knock > f.knock ? 0 : f.age;
  return age < STRUCK ? "struck" : age < THROWN ? "thrown" : age < RISING ? "rising" : null;
}
