import type { CharacterId } from "../game/party/characters";
import { css } from "./color";
import { THEME } from "./palette";
import { bake, type Draw } from "./sprites";

/**
 * The four party members as small pixel sprites (14x22 plus outline), built from rectangles like
 * the other sprites. Each has its own hair shape and palette. The same sprite is cropped for the
 * party portraits and the burst cut-in.
 */

interface Look {
  hair: string;
  hairDark: string;
  outfit: string;
  outfitDark: string;
  accent: string;
  trim: string;
  eye: string;
}

const SKIN = "#f3dcc6";
const SKIN_SHADE = "#dfbfa6";

const LOOKS: Record<CharacterId, Look> = {
  pyro: {
    hair: "#c04a30",
    hairDark: "#8f3223",
    outfit: "#2d2530",
    outfitDark: "#1f1a24",
    accent: css(THEME.pyro.main),
    trim: css(THEME.ui.gold),
    eye: "#7a2a1d",
  },
  hydro: {
    hair: "#d6eaf7",
    hairDark: "#a6c8e2",
    outfit: "#2a4580",
    outfitDark: "#1d3363",
    accent: css(THEME.hydro.main),
    trim: "#f4f8fc",
    eye: "#2f6aa8",
  },
  geo: {
    hair: "#e9c56e",
    hairDark: "#b78f3c",
    outfit: "#efe3c8",
    outfitDark: "#c9b894",
    accent: css(THEME.geo.main),
    trim: "#8a6a3c",
    eye: "#8a6320",
  },
  electro: {
    hair: "#6b4cab",
    hairDark: "#473380",
    outfit: "#2c2641",
    outfitDark: "#1e1a2e",
    accent: css(THEME.electro.main),
    trim: css(THEME.electro.hi),
    eye: "#d06ad0",
  },
};

const cache = new Map<string, HTMLCanvasElement>();

/**
 * How the hero carries itself: standing, braced while an attack is coming (feet apart, a little
 * lower), cheering with both arms up after a wave is cleared, or kneeling when the shrine falls.
 */
export type HeroPose = "idle" | "guard" | "cheer" | "kneel";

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

  const l = LOOKS[id];
  const guard = pose === "guard";
  const cheer = pose === "cheer";
  const kneel = pose === "kneel";
  // Braced, the body sits one cell lower; kneeling, four cells lower (drawn through `r`).
  const b = guard ? 1 : bob;
  const down = kneel ? 4 : 0;
  const draw: Draw = (raw) => {
    const r = (c: string, x: number, y: number, w: number, h: number): void =>
      raw(c, x, y + down, w, h);
    // Hair behind the body
    switch (id) {
      case "pyro":
        r(l.hairDark, 11, 4 + b, 2, 7); // ponytail
        r(l.hair, 11, 4 + b, 1, 5);
        break;
      case "hydro":
        r(l.hairDark, 2, 4 + b, 2, 12); // long hair
        r(l.hairDark, 10, 4 + b, 2, 12);
        break;
      case "geo":
        r(l.hair, 2, 0 + b, 3, 3); // twin buns
        r(l.hair, 9, 0 + b, 3, 3);
        r(l.trim, 3, 2 + b, 1, 1);
        break;
      case "electro":
        r(l.hairDark, 10, 5 + b, 2, 10); // braid
        r(l.accent, 10, 14 + b, 2, 1);
        break;
    }

    // Legs and boots (do not bob)
    // While walking, one leg lifts at a time.
    const up1 = walk === 1 ? 1 : 0;
    const up2 = walk === 2 ? 1 : 0;
    if (kneel) {
      // Folded legs on the ground (drawn without the downward shift)
      raw(l.outfitDark, 3, 19, 8, 2);
      raw(l.trim, 3, 21, 8, 1);
    } else {
      // Braced, the feet are set wide apart.
      const [lx, rx] = guard ? [3, 9] : [4, 8];
      r(l.outfitDark, lx, 19, 2, 3 - up1);
      r(l.outfitDark, rx, 19, 2, 3 - up2);
      r(l.trim, lx, 21 - up1, 2, 1);
      r(l.trim, rx, 21 - up2, 2, 1);

      // Skirt
      r(l.outfit, 3, 16, 8, 3);
      r(l.accent, 3, 18, 8, 1);
    }

    // Torso, belt, and gem
    r(l.outfit, 3, 10 + b, 8, 6);
    r(l.trim, 3, 15 + b, 8, 1);
    r(l.accent, 6, 11 + b, 2, 2);

    // Arms
    if (cheer) {
      // Both arms thrown up in joy, with a little sparkle above one hand.
      r(l.outfitDark, 2, 5 + b, 1, 6);
      r(SKIN, 2, 4 + b, 1, 1);
      r(l.accent, 1, 1 + b, 1, 2);
      r(l.accent, 0, 2 + b, 3, 1);
    } else {
      r(l.outfitDark, 2, 10 + b, 1, 5);
      r(SKIN, 2, 15 + b, 1, 1);
    }
    if (cast || cheer) {
      r(l.outfitDark, 11, 5 + b, 1, 6);
      r(SKIN, 11, 4 + b, 1, 1);
      r(l.accent, 11, 1 + b, 3, 3); // spark in the raised hand
      r("#ffffff", 12, 2 + b, 1, 1);
    } else {
      r(l.outfitDark, 11, 10 + b, 1, 5);
      r(SKIN, 11, 15 + b, 1, 1);
    }

    // Collar, head, face
    r(l.trim, 5, 9 + b, 4, 1);
    r(SKIN, 4, 3 + b, 6, 6);
    r(SKIN_SHADE, 4, 8 + b, 6, 1);
    r(l.eye, 5, 6 + b, 1, 2);
    r(l.eye, 8, 6 + b, 1, 2);
    r("#eeb7b0", 5, 8 + b, 1, 1); // blush

    // Hair on top and sides
    r(l.hair, 3, 1 + b, 8, 3);
    r(l.hair, 4, 4 + b, 6, 1);
    r(l.hair, 3, 4 + b, 1, 4);
    r(l.hair, 10, 4 + b, 1, 4);
  };

  const sprite = bake(14, 22, "#14121f", draw);
  cache.set(key, sprite);
  return sprite;
}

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
  // The sprite has a 1 pixel outline margin: crop the top 15 rows of the 16 wide image.
  ctx.drawImage(sprite, 0, 0, 16, 15, x, y + size * 0.03, size, size * 0.94);
  ctx.imageSmoothingEnabled = wasSmooth;
}
