// The hero of the Heroes screen: feet apart, one hand around the weapon, lit from behind by the
// element. The arms are drawn like those of the cheering party (cheer.ts), the hand over the grip.

import type { CharacterId } from "../game/party/characters";
import { mix } from "../gfx/color";
import { HERO_ART_HEIGHT, HERO_ART_WIDTH, OUTLINE, RIG, bakeGrid, type Grid } from "../gfx/heroes";
import type { Tone } from "../gfx/palette";
import { REACH, turnParts } from "../gfx/weaponfx";
import { CHEER_ROOM, openGrid, raise, type Reach } from "./cheer";
import { ARMS } from "./heroarms";

/** Empty pixels beside and above the hero, for the weapon. */
export const FIGURE = {
  side: 64,
  top: 60,
  w: HERO_ART_WIDTH + 128,
  h: HERO_ART_HEIGHT + 60,
} as const;

interface Stance {
  /** The arm that holds the weapon, and the angle of the weapon: 0 is ahead, less than 0 is up. */
  hold: Reach;
  angle: number;
  /** Where the hand closes around the weapon, along it and across it. */
  grip: readonly [number, number];
  /** The other arm, or nothing where it hangs at rest. */
  free?: Reach;
}

const ON_HIP: Reach = { elbow: [9, 8], hand: [2, 17] };
const ON_POLE: Reach = { elbow: [8, 6], hand: [15, -6] };
const UPRIGHT = -Math.PI / 2;

export const STANCE: Record<CharacterId, Stance> = {
  pyro: {
    hold: { elbow: [9, 3], hand: [16, -10] },
    angle: -1.1,
    grip: [-3, 0],
    free: ON_HIP,
  },
  hydro: {
    hold: { elbow: [8, 7], hand: [15, -6] },
    angle: -1.05,
    grip: [-1, 5],
    free: ON_HIP,
  },
  // The head of the maul is wide, so it stands further away.
  geo: { hold: { elbow: [9, 7], hand: [19, -4] }, angle: UPRIGHT, grip: [0, 0], free: ON_HIP },
  electro: { hold: ON_POLE, angle: UPRIGHT, grip: [0, 0] },
  cryo: { hold: ON_POLE, angle: UPRIGHT, grip: [0, 0] },
};

/** Where the weapon's own origin lies, in pixels of the picture. */
export function weaponAt(id: CharacterId, breath: 0 | 1): [number, number] {
  const { hold, angle, grip } = STANCE[id];
  const { right } = RIG[id];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // A pole stands on the ground, and the hand slides on it as the hero breathes.
  const down = angle === UPRIGHT ? 0 : breath;
  return [
    Math.round(FIGURE.side + right.x + 2 + hold.hand[0] - (grip[0] * cos - grip[1] * sin)),
    Math.round(FIGURE.top + right.y + 3 + hold.hand[1] + down - (grip[0] * sin + grip[1] * cos)),
  ];
}

/** Lays a weapon over a grid. Its outline is kept only on the body: the rest is outlined later. */
function lay(out: Grid, from: HTMLCanvasElement, left: number, top: number): void {
  const ctx = from.getContext("2d");
  if (!ctx) return;
  const { data } = ctx.getImageData(0, 0, from.width, from.height);
  for (let y = 0; y < from.height; y++)
    for (let x = 0; x < from.width; x++) {
      const i = (y * from.width + x) * 4;
      const row = out[top + y];
      if (data[i + 3]! < 128 || !row || left + x < 0 || left + x >= row.length) continue;
      const rgb = (data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!;
      const color = `#${rgb.toString(16).padStart(6, "0")}`;
      if (color !== OUTLINE || row[left + x]) row[left + x] = color;
    }
}

/** The edge toward the light behind the hero, a pixel wide, takes on its color. */
function lightEdge(out: Grid, tone: Tone): void {
  const open = (x: number, y: number): boolean => !out[y]?.[x];
  const lit: [number, number][] = [];
  out.forEach((row, y) =>
    row.forEach((color, x) => {
      if (color && color !== OUTLINE && (open(x - 1, y) || open(x, y - 1))) lit.push([x, y]);
    }),
  );
  for (const [x, y] of lit) {
    const color = mix(parseInt(out[y]![x]!.slice(1), 16), tone.hi, 0.6);
    out[y]![x] = `#${color.toString(16).padStart(6, "0")}`;
  }
}

const kept = new Map<string, HTMLCanvasElement>();

/** The hero with their weapon. In the second picture the body has sunk a pixel, for a breath. */
export function heroFigure(id: CharacterId, tone: Tone, breath: 0 | 1): HTMLCanvasElement {
  const key = `${id}:${breath}`;
  const had = kept.get(key);
  if (had) return had;
  const { hold, angle, free } = STANCE[id];
  const { left, right, feet } = RIG[id];
  const body = openGrid(id, free ? "both" : "right");
  const out: Grid = Array.from({ length: FIGURE.h }, () =>
    new Array<string | null>(FIGURE.w).fill(null),
  );
  const paste = (from: number, to: number, down: number): void => {
    for (let y = from; y < to; y++)
      body[y]!.forEach((color, x) => {
        if (color) out[FIGURE.top + y + down]![FIGURE.side - CHEER_ROOM + x] = color;
      });
  };
  // Feet first, so that the coat sinks over them.
  paste(feet, body.length, 0);
  paste(0, feet, breath);
  const box = [FIGURE.side, FIGURE.top + breath] as const;
  if (free) raise(out, id, left, -1, free, box);
  lightEdge(out, tone);
  const [x, y] = weaponAt(id, breath);
  lay(out, turnParts(ARMS[id], angle), x - REACH - 1, y - REACH - 1);
  raise(out, id, right, 1, hold, box);
  const canvas = bakeGrid(out);
  kept.set(key, canvas);
  return canvas;
}
