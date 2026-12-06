import type { CharacterId } from "../game/party/characters";
import { css } from "./color";
import { ART_HEIGHT, ART_WIDTH, HERO_ART, type ArtLayer, type HeroArt } from "./heroart";
import { THEME } from "./palette";
import { bake, type Draw } from "./sprites";

/**
 * The party members as pixel sprites at two pixels per cell (28 by 44, plus an outline), built
 * from the layered art in heroart.ts. The pose is added here: legs that walk or brace, arms that
 * rest, cast, or cheer, and a little breathing bob. The same sprite is cropped for the party
 * portraits and the burst cut-in.
 */

const cache = new Map<string, HTMLCanvasElement>();

/**
 * How the hero carries itself: standing, braced while an attack is coming (feet apart, a little
 * lower), parrying (weapon up, body set), cheering with both arms up after a wave is cleared, or
 * kneeling when the shrine falls.
 */
export type HeroPose = "idle" | "guard" | "parry" | "cheer" | "kneel";

/** The spark in a casting hand, in the hero's element. */
const SPARK: Record<CharacterId, { main: string; hi: string }> = {
  pyro: { main: css(THEME.pyro.main), hi: css(THEME.pyro.hi) },
  hydro: { main: css(THEME.hydro.main), hi: css(THEME.hydro.hi) },
  geo: { main: css(THEME.geo.main), hi: css(THEME.geo.hi) },
  electro: { main: css(THEME.electro.main), hi: css(THEME.electro.hi) },
  cryo: { main: css(THEME.cryo.main), hi: css(THEME.cryo.hi) },
};

function stack(
  rect: (c: string, x: number, y: number, w: number, h: number) => void,
  art: HeroArt,
  layer: ArtLayer,
  down: number,
): void {
  layer.rows.forEach((row, dy) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]!;
      if (ch === ".") continue;
      // Runs of the same letter become one rectangle.
      let run = 1;
      while (row[x + run] === ch) run++;
      rect(art.palette[ch] ?? "#ff00ff", x, layer.y + dy + down, run, 1);
      x += run - 1;
    }
  });
}

/** A party member. `cast` raises an arm with a spark; `bob` is the idle breathing frame. */
export function heroSprite(
  id: CharacterId,
  cast: boolean,
  bob: 0 | 1,
  walk: 0 | 1 | 2 = 0,
  pose: HeroPose = "idle",
): HTMLCanvasElement {
  const key = `${id}:${cast}:${bob}:${walk}:${pose}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const art = HERO_ART[id];
  const p = art.palette;
  const color = (ch: string): string => p[ch] ?? "#ff00ff";
  const braced = pose === "guard" || pose === "parry";
  const cheer = pose === "cheer";
  const kneel = pose === "kneel";
  // Braced, the body sits a cell lower; kneeling, four cells lower.
  const down = kneel ? 8 : braced ? 2 : bob;

  const draw: Draw = (rect) => {
    stack(rect, art, art.back, down);

    // Legs and boots (they do not bob). Walking lifts one foot at a time; braced, the feet
    // are set wide apart.
    if (kneel) {
      rect(color(art.boot), 7, 40, 14, 3);
      rect(color("B"), 7, 43, 14, 1);
    } else {
      const [lx, rx] = braced ? [8, 16] : [9, 15];
      for (const [x0, lift] of [
        [lx, walk === 1 ? 2 : 0],
        [rx, walk === 2 ? 2 : 0],
      ] as const) {
        rect(color(art.leg), x0 + 1, 35, 3, 6 - lift);
        rect(color(art.boot), x0 + 1, 40 - lift, 3, 3);
        rect(color(art.boot), x0 + 1, 43 - lift, 4, 1);
        rect(color("B"), x0 + 1, 43 - lift, 4, 1);
        rect(color(art.boot), x0 + 4, 42 - lift, 1, 1);
      }
    }

    stack(rect, art, art.head, down);
    stack(rect, art, art.body, down);

    // Arms: at rest by the sides, or raised. The raised hand of a cast holds a spark.
    const sleeve = color(art.sleeve);
    const cuff = color(art.cuff);
    const skin = color("s");
    const restArm = (x: number): void => {
      rect(sleeve, x, 21 + down, 3, 9);
      rect(cuff, x, 30 + down, 3, 1);
      rect(skin, x, 31 + down, 3, 2);
    };
    const raisedArm = (x: number): void => {
      rect(sleeve, x, 10 + down, 3, 11);
      rect(cuff, x, 9 + down, 3, 1);
      rect(skin, x, 7 + down, 3, 2);
    };
    if (cheer) raisedArm(4);
    else restArm(5);
    if (cast || cheer) {
      raisedArm(21);
      const s = SPARK[id];
      rect(s.main, 20, 2 + down, 5, 5);
      rect(s.hi, 21, 3 + down, 3, 3);
      rect("#ffffff", 22, 4 + down, 1, 1);
    } else if (pose === "parry") {
      // The weapon arm is thrust forward to catch the hit.
      rect(sleeve, 20, 21 + down, 6, 3);
      rect(cuff, 25, 21 + down, 1, 3);
      rect(skin, 26, 21 + down, 2, 3);
    } else {
      restArm(20);
    }
  };

  const sprite = bake(ART_WIDTH, ART_HEIGHT, "#14121f", draw);
  cache.set(key, sprite);
  return sprite;
}

/** Pixels of the sprite (outline included) kept for a portrait: the head and shoulders. */
const CROP = { x: 3, y: 0, size: 24 };

/**
 * Draws the head and shoulders of a party member, scaled up without smoothing.
 * `size` is the width and height of the square to draw into.
 */
export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  id: CharacterId,
  x: number,
  y: number,
  size: number,
): void {
  const sprite = heroSprite(id, false, 0);
  const wasSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, CROP.x, CROP.y, CROP.size, CROP.size, x, y, size, size);
  ctx.imageSmoothingEnabled = wasSmooth;
}
