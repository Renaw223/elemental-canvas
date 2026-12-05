import type { EnemyKind } from "../game/battle/enemies";
import { css, mix } from "./color";
import { THEME } from "./palette";

/**
 * Pixel sprites built from a few rectangles and then given a one pixel outline, so the art
 * stays easy to tweak in code. Each sprite is baked once into a small canvas and reused.
 */

export type Draw = (
  rect: (color: string, x: number, y: number, w: number, h: number) => void,
) => void;

const PAD = 1; // room for the outline

export function bake(
  width: number,
  height: number,
  outline: string,
  draw: Draw,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width + PAD * 2;
  canvas.height = height + PAD * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not supported");

  draw((color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + PAD, y + PAD, w, h);
  });

  // Outline pass: every empty pixel next to a filled one gets the outline color.
  const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const out = ctx.createImageData(src.width, src.height);
  out.data.set(src.data);
  const alpha = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= src.width || y >= src.height
      ? 0
      : src.data[(y * src.width + x) * 4 + 3]!;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(outline.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      if (alpha(x, y) > 0) continue;
      if (alpha(x - 1, y) || alpha(x + 1, y) || alpha(x, y - 1) || alpha(x, y + 1)) {
        const i = (y * src.width + x) * 4;
        out.data[i] = r;
        out.data[i + 1] = g;
        out.data[i + 2] = b;
        out.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

// Hit flash --------------------------------------------------------------------------------------

const whiteCache = new Map<string, HTMLCanvasElement>();

/** The same sprite with every filled pixel turned white, shown for a few frames after a hit. */
function whiteVersion(key: string, source: () => HTMLCanvasElement): HTMLCanvasElement {
  const cached = whiteCache.get(key);
  if (cached) return cached;
  const src = source();
  const canvas = document.createElement("canvas");
  canvas.width = src.width;
  canvas.height = src.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return src;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  whiteCache.set(key, canvas);
  return canvas;
}

// Enemy ------------------------------------------------------------------------------------------

/** Accent color of each wave's enemy (lining, crystals, eyes): violet, teal, rose, jade, gold. */
const ENEMY_ACCENTS = [0x9a78e0, 0x45b0be, 0xe0607e, 0x55b890, 0xe3b855];

const enemyCache = new Map<string, HTMLCanvasElement>();

/**
 * A tall hooded herald in a flowing cloak, 16x24 plus outline. Floating crystals circle it.
 * `glow` tints the outline and the eyes when the enemy carries an aura.
 */
export function enemySprite(
  kind: EnemyKind,
  wave: number,
  glow: number | null,
  bob: 0 | 1,
  flash = false,
): HTMLCanvasElement {
  if (flash) {
    return whiteVersion(`enemy:${kind}:${wave}:${bob}`, () => enemySprite(kind, wave, glow, bob));
  }
  if (kind !== "herald") return otherEnemySprite(kind, wave, glow, bob);
  const key = `${wave}:${glow ?? "none"}:${bob}`;
  const cached = enemyCache.get(key);
  if (cached) return cached;

  const accent = ENEMY_ACCENTS[(wave - 1) % ENEMY_ACCENTS.length]!;
  const cloak = "#2a3150";
  const cloakLight = "#3f4b78";
  const trim = "#cfd8ec";
  const mask = "#eef0f6";
  const maskShade = "#c9cfde";
  const eye = css(glow ?? mix(accent, 0xffffff, 0.35));
  const lining = css(accent);
  const y = bob; // the upper body bobs by one pixel
  const sy = 1 - bob; // the crystals bob the other way

  const sprite = bake(16, 24, glow === null ? "#10152b" : css(glow), (r) => {
    // Hood and mask
    r(cloak, 5, 0 + y, 6, 2);
    r(cloak, 4, 2 + y, 8, 7);
    r(cloakLight, 4, 2 + y, 1, 7);
    r(mask, 6, 3 + y, 4, 5);
    r(maskShade, 6, 7 + y, 4, 1);
    r(eye, 6, 5 + y, 1, 1);
    r(eye, 9, 5 + y, 1, 1);
    r(trim, 7, 1 + y, 2, 1); // crest

    // Shoulders and mantle
    r(trim, 2, 9 + y, 12, 1);
    r(cloak, 2, 10 + y, 12, 3);
    r(cloakLight, 2, 10 + y, 1, 3);

    // Arms folded in the cloak
    r(cloakLight, 1, 11 + y, 1, 6);
    r(cloak, 14, 11 + y, 1, 6);

    // Robe
    r(cloak, 3, 13 + y, 10, 4);
    r(cloak, 2, 17, 12, 3);
    r(cloakLight, 2, 17, 1, 3);
    r(lining, 7, 13 + y, 2, 7 - y); // sash
    r(trim, 7, 14 + y, 2, 1);
    r(css(glow ?? accent), 7, 11 + y, 2, 2); // chest gem

    // Tattered hem
    for (let x = 1; x < 15; x++) r(cloak, x, 20, 1, 2 + (x % 3));

    // Floating crystals
    r(lining, 0, 12 + sy, 2, 3);
    r(trim, 0, 12 + sy, 1, 1);
    r(lining, 14, 15 + sy, 2, 3);
    r(trim, 14, 15 + sy, 1, 1);
  });
  enemyCache.set(key, sprite);
  return sprite;
}

/** Every other kind, drawn like the herald from a few rectangles. */
function otherEnemySprite(
  kind: Exclude<EnemyKind, "herald">,
  wave: number,
  glow: number | null,
  bob: 0 | 1,
): HTMLCanvasElement {
  const key = `${kind}:${wave}:${glow ?? "none"}:${bob}`;
  const cached = enemyCache.get(key);
  if (cached) return cached;

  const accent = ENEMY_ACCENTS[(wave - 1) % ENEMY_ACCENTS.length]!;
  const lining = css(accent);
  const eye = css(glow ?? mix(accent, 0xffffff, 0.35));
  const outline = glow === null ? "#10152b" : css(glow);
  const b = bob;
  let sprite: HTMLCanvasElement;

  if (kind === "wisp") {
    const body = "#3a3f6b";
    const light = "#6a73b8";
    sprite = bake(12, 14, outline, (r) => {
      r(lining, 5, 0 + b, 2, 1); // a spark on top
      r(body, 4, 1 + b, 4, 1);
      r(body, 2, 2 + b, 8, 2);
      r(body, 1, 4 + b, 10, 5);
      r(body, 2, 9 + b, 8, 2);
      r(light, 3, 3 + b, 4, 2);
      r(light, 1, 5 + b, 1, 3);
      r("#ffffff", 3, 5 + b, 2, 3); // two big eyes
      r("#ffffff", 7, 5 + b, 2, 3);
      r(eye, 4, 6 + b, 1, 2);
      r(eye, 8, 6 + b, 1, 2);
      r(body, 3, 11, 6, 1); // a wavering tail
      r(lining, 4 + b, 12, 2, 1);
      r(lining, 6 - b, 13, 2, 1);
    });
  } else if (kind === "brute") {
    const stone = "#5b6178";
    const dark = "#3d4258";
    const light = "#7d84a0";
    sprite = bake(22, 28, outline, (r) => {
      // Head
      r(stone, 7, 0 + b, 8, 6);
      r(light, 7, 0 + b, 8, 1);
      r(dark, 7, 1 + b, 1, 5);
      r(eye, 9, 2 + b, 2, 1);
      r(eye, 13, 2 + b, 2, 1);
      r(dark, 9, 4 + b, 4, 1);
      // Shoulders and arms
      r(stone, 2, 6 + b, 18, 5);
      r(light, 2, 6 + b, 18, 1);
      r(dark, 0, 8 + b, 3, 12);
      r(stone, 19, 8 + b, 3, 12);
      r(stone, 0, 19, 4, 4);
      r(stone, 18, 19, 4, 4);
      r(light, 0, 19, 4, 1);
      r(light, 18, 19, 4, 1);
      // Torso with a glowing core
      r(stone, 5, 11 + b, 12, 10);
      r(dark, 5, 11 + b, 1, 10);
      r(lining, 9, 13 + b, 4, 4);
      r("#ffffff", 10, 14 + b, 1, 1);
      r(dark, 7, 18 + b, 8, 1);
      // Legs and feet
      r(dark, 5, 21, 5, 5);
      r(dark, 12, 21, 5, 5);
      r(stone, 4, 26, 7, 2);
      r(stone, 11, 26, 7, 2);
      // A crack
      r(dark, 15, 12 + b, 1, 3);
      r(dark, 16, 15 + b, 1, 2);
    });
  } else if (kind === "slime") {
    // A drop of living water: a dome that squashes as it bobs, with a shine and a crest of foam.
    const water = css(THEME.hydro.main);
    const deep = css(mix(THEME.hydro.main, 0x10152b, 0.45));
    const shine = css(THEME.hydro.hi);
    sprite = bake(14, 11, glow === null ? "#0f2a3d" : outline, (r) => {
      const t = b; // squashed one pixel lower on the bob
      r(water, 5, 0 + t, 4, 1);
      r(water, 3, 1 + t, 8, 2);
      r(water, 1, 3 + t, 12, 3);
      r(water, 0, 6, 14, 4);
      r(deep, 0, 9, 14, 2);
      r(deep, 1, 6, 1, 3);
      r(shine, 4, 2 + t, 2, 1); // the shine
      r(shine, 3, 3 + t, 1, 2);
      r("#ffffff", 4, 5 + t, 2, 2); // eyes
      r("#ffffff", 8, 5 + t, 2, 2);
      r(eye, 5, 6 + t, 1, 1);
      r(eye, 9, 6 + t, 1, 1);
      r(deep, 6, 8, 2, 1); // a small mouth
      r(lining, 6, 0 + t, 2, 1); // a crest of the wave's color
    });
  } else if (kind === "drake") {
    // A lizard of living flame walking toward the shrine (head on the left), flames on its back.
    const body = "#b8432c";
    const light = "#e87a3a";
    const dark = "#6e2418";
    const belly = "#f3c26b";
    const flame = css(THEME.pyro.main);
    const flameHi = css(THEME.pyro.hi);
    sprite = bake(24, 15, outline, (r) => {
      // Head and jaw
      r(body, 1, 3 + b, 7, 5);
      r(light, 1, 3 + b, 7, 1);
      r(dark, 0, 7 + b, 6, 1);
      r(body, 0, 5 + b, 1, 2);
      r("#ffffff", 3, 4 + b, 2, 2);
      r(eye, 3, 5 + b, 1, 1);
      r(dark, 1, 5 + b, 1, 1);
      r(light, 6, 1 + b, 1, 2); // a horn
      // Neck, body, belly
      r(body, 7, 5 + b, 3, 4);
      r(body, 9, 5 + b, 12, 6);
      r(light, 9, 5 + b, 12, 1);
      r(belly, 10, 10 + b, 10, 1);
      r(dark, 9, 8 + b, 1, 2);
      // Flames along the back, and a burning tail
      r(flame, 10, 3 + b, 1, 2);
      r(flame, 13, 2 + b, 1, 3);
      r(flameHi, 13, 2 + b, 1, 1);
      r(flame, 16, 3 + b, 1, 2);
      r(flame, 19, 3 + b, 1, 2);
      r(lining, 11, 6 + b, 8, 1);
      r(body, 21, 6 + b, 2, 3);
      r(body, 22, 5 + b, 2, 2);
      r(flame, 23, 2 + b, 1, 3);
      r(flameHi, 23, 2 + b, 1, 1);
      // Legs: the pairs take turns on the bob
      r(dark, 9, 11, 2, 3 + b);
      r(dark, 12, 11, 2, 4 - b);
      r(dark, 16, 11, 2, 3 + b);
      r(dark, 19, 11, 2, 4 - b);
    });
  } else if (kind === "witch") {
    // A witch in a tall hat with a staff tipped by a glowing orb.
    const hat = "#2b1d40";
    const robe = "#3a2552";
    const robeLight = "#563878";
    const skin = "#e9dcf0";
    const hair = "#c7b8ff";
    sprite = bake(14, 22, outline, (r) => {
      r(hat, 6, 0 + b, 2, 2);
      r(hat, 5, 2 + b, 4, 2);
      r(hat, 4, 4 + b, 6, 2);
      r(lining, 4, 5 + b, 6, 1);
      r(hat, 2, 6 + b, 10, 1);
      r(hair, 4, 7 + b, 1, 4);
      r(hair, 9, 7 + b, 1, 4);
      r(skin, 5, 7 + b, 4, 3);
      r(eye, 5, 8 + b, 1, 1);
      r(eye, 8, 8 + b, 1, 1);
      r(robe, 4, 10 + b, 6, 4);
      r(robeLight, 4, 10 + b, 1, 4);
      r(lining, 6, 11 + b, 2, 7);
      r(robeLight, 10, 11 + b, 2, 2); // the arm that holds the staff
      r(robe, 3, 14, 8, 6);
      r(robeLight, 3, 14, 1, 6);
      for (let x = 3; x < 11; x++) r(robe, x, 20, 1, 1 + ((x + b) % 2));
      r("#7a5a3a", 12, 6 + b, 1, 15);
      r(lining, 11, 3 + b, 3, 3);
      r("#ffffff", 12, 4 + b, 1, 1);
    });
  } else if (kind === "dragon") {
    // An ice dragon in flight, head on the left, wings raised (they beat with the bob).
    const ice = "#bfe6ff";
    const mid = "#7fc4ec";
    const dark = "#3f7fb0";
    const belly = "#e6f6ff";
    sprite = bake(30, 20, glow === null ? "#13304d" : outline, (r) => {
      // Wings: rows that step up and to the right, a bone along the front edge
      r(dark, 12, 8 + b, 10, 2);
      r(dark, 13, 6 + b, 10, 2);
      r(dark, 15, 4 + b, 9, 2);
      r(dark, 18, 2 + b, 7, 2);
      r(dark, 21, 0 + b * 2, 4, 2);
      for (let k = 0; k < 10; k++) r(ice, 13 + k, 9 - k + (k > 8 ? b : b), 1, 1);
      // Head, horns, jaw
      r(mid, 0, 7 + b, 7, 4);
      r(ice, 1, 7 + b, 6, 1);
      r(dark, 1, 11 + b, 5, 1);
      r(eye, 3, 8 + b, 1, 1);
      r(ice, 5, 5 + b, 1, 2);
      r(ice, 6, 4 + b, 1, 1);
      r(belly, 7, 2 + b, 1, 3);
      // Neck and body
      r(mid, 6, 9 + b, 4, 3);
      r(mid, 9, 10 + b, 13, 6);
      r(ice, 9, 10 + b, 13, 1);
      r(belly, 10, 15 + b, 11, 1);
      r(lining, 12, 12 + b, 7, 1);
      // Tail
      r(mid, 22, 12 + b, 4, 3);
      r(mid, 25, 13 + b, 3, 2);
      r(dark, 27, 14 + b, 2, 1);
      r(ice, 29, 13 + b, 1, 2);
      // Legs and claws
      r(dark, 11, 16, 2, 3);
      r(dark, 18, 16, 2, 3);
      r(belly, 10, 19, 3, 1);
      r(belly, 17, 19, 3, 1);
    });
  } else {
    const cloak = "#241f3d";
    const cloakLight = "#3a3162";
    const mask = "#e6e2f2";
    sprite = bake(14, 24, outline, (r) => {
      // Hood and mask
      r(cloak, 4, 0 + b, 6, 2);
      r(cloak, 3, 2 + b, 8, 6);
      r(cloakLight, 3, 2 + b, 1, 6);
      r(mask, 5, 3 + b, 4, 4);
      r(eye, 5, 4 + b, 1, 2);
      r(eye, 8, 4 + b, 1, 2);
      r(lining, 6, 7 + b, 2, 1);
      // Body and drifting sleeves
      r(cloak, 2, 8 + b, 10, 8);
      r(cloakLight, 2, 8 + b, 1, 8);
      r(lining, 6, 9 + b, 2, 9);
      r(cloakLight, 0, 10 - b, 2, 5);
      r(cloakLight, 12, 11 + b, 2, 5);
      r(lining, 0, 14 - b, 2, 1);
      r(lining, 12, 15 + b, 2, 1);
      // A robe that frays into wisps instead of feet
      r(cloak, 3, 16, 8, 3);
      for (let x = 3; x < 11; x++) r(cloak, x, 19, 1, 2 + ((x + b) % 3));
    });
  }
  enemyCache.set(key, sprite);
  return sprite;
}

// Boss look ---------------------------------------------------------------------------------------

/** Extra room around a boss sprite for horns and crowns: two columns each side, eight rows on top. */
const BOSS_SIDE = 2;
const BOSS_TOP = 8;

type Part = [color: string, x: number, y: number, w: number, h: number];

const BONE = "#e2d6c0";
const BONE_DARK = "#8c7b66";
const BLOOD = "#c0203a";
const EMBER = "#ff4a5c";
const GLARE = "#ffe0e4";
const CROWN = "#e8c987";
const INK = "#16081a";

/** Mirrors parts across the middle of a sprite `width` wide (for horns that come in pairs). */
function pair(width: number, parts: Part[]): Part[] {
  return parts.flatMap((p) => [p, [p[0], width - p[1] - p[3], p[2], p[3], p[4]] as Part]);
}

/**
 * What makes each kind a boss, in the sprite's own pixels (y can go above the top): horns, a crown,
 * spikes, a burning core, and eyes that glow red. Drawn over the kind's own sprite, so it stays the
 * same creature, only grown dangerous.
 */
function bossParts(kind: EnemyKind, b: number): Part[] {
  switch (kind) {
    case "herald":
      return [
        // Ram horns curling up and out of the hood.
        ...pair(16, [
          [BONE, 4, 0 + b, 1, 2],
          [BONE, 3, -2 + b, 1, 2],
          [BONE, 2, -4 + b, 1, 2],
          [BONE_DARK, 2, -6 + b, 1, 2],
          [BONE_DARK, 3, -7 + b, 1, 1],
          // Spiked mantle.
          [BLOOD, 1, 8 + b, 2, 1],
          [BLOOD, 0, 7 + b, 1, 1],
        ]),
        // Burning eyes and a blood-red sash and gem.
        [EMBER, 6, 4 + b, 1, 2],
        [EMBER, 9, 4 + b, 1, 2],
        [GLARE, 6, 5 + b, 1, 1],
        [GLARE, 9, 5 + b, 1, 1],
        [BLOOD, 7, 13 + b, 2, 7 - b],
        [EMBER, 7, 11 + b, 2, 2],
      ];
    case "brute":
      return [
        // Great horns, and spikes on the shoulders.
        ...pair(22, [
          [BONE, 6, 0 + b, 2, 1],
          [BONE, 4, -1 + b, 2, 2],
          [BONE, 3, -3 + b, 2, 2],
          [BONE_DARK, 3, -5 + b, 1, 2],
          [BONE_DARK, 2, -6 + b, 1, 1],
          [BONE, 1, 4 + b, 2, 2],
          [BONE_DARK, 1, 2 + b, 1, 2],
        ]),
        [EMBER, 9, 2 + b, 2, 1],
        [EMBER, 13, 2 + b, 2, 1],
        // A molten core and glowing cracks.
        [BLOOD, 9, 13 + b, 4, 4],
        [EMBER, 10, 14 + b, 2, 2],
        [GLARE, 10, 14 + b, 1, 1],
        [EMBER, 15, 12 + b, 1, 3],
        [EMBER, 16, 15 + b, 1, 2],
        [EMBER, 6, 8 + b, 1, 3],
      ];
    case "wisp":
      return [
        // A crown of flame.
        [EMBER, 2, -1 + b, 1, 2],
        [EMBER, 4, -3 + b, 1, 4],
        [GLARE, 4, -3 + b, 1, 1],
        [EMBER, 6, -4 + b, 1, 5],
        [GLARE, 6, -4 + b, 1, 1],
        [EMBER, 8, -3 + b, 1, 4],
        [EMBER, 10, -1 + b, 1, 2],
        // Slit pupils, a scowl, and a mouth of fangs.
        [INK, 3, 4 + b, 3, 1],
        [INK, 7, 4 + b, 3, 1],
        [EMBER, 4, 6 + b, 1, 2],
        [EMBER, 8, 6 + b, 1, 2],
        [INK, 3, 9 + b, 6, 1],
        [GLARE, 4, 9 + b, 1, 1],
        [GLARE, 7, 9 + b, 1, 1],
      ];
    case "phantom":
      return [
        // Horns through the hood and a halo of thorns.
        ...pair(14, [
          [BONE, 3, 0 + b, 1, 2],
          [BONE, 2, -2 + b, 1, 2],
          [BONE_DARK, 1, -3 + b, 1, 1],
          [EMBER, 0, -6 + b, 1, 1],
          [EMBER, 3, -7 + b, 1, 1],
        ]),
        [EMBER, 6, -7 + b, 2, 1],
        // Red slits for eyes and a cut of a mouth.
        [EMBER, 5, 4 + b, 1, 2],
        [EMBER, 8, 4 + b, 1, 2],
        [INK, 6, 6 + b, 2, 1],
        [BLOOD, 6, 9 + b, 2, 9],
      ];
    case "drake":
      return [
        // A crown of fire over the head, curved horns, and molten eyes.
        [EMBER, 2, 0 + b, 1, 3],
        [GLARE, 4, -2 + b, 1, 4],
        [EMBER, 6, -3 + b, 1, 4],
        [BONE, 7, 0 + b, 2, 1],
        [BONE_DARK, 8, -1 + b, 1, 1],
        [EMBER, 3, 4 + b, 2, 1],
        [GLARE, 3, 5 + b, 1, 1],
        [BLOOD, 11, 6 + b, 8, 1],
      ];
    case "witch":
      return [
        // A crooked hat tip, a blood-red band, burning eyes, and a skull orb.
        [INK, 7, -2 + b, 2, 2],
        [INK, 8, -4 + b, 2, 2],
        [BLOOD, 4, 5 + b, 6, 1],
        [EMBER, 5, 8 + b, 1, 1],
        [EMBER, 8, 8 + b, 1, 1],
        [BONE, 11, 3 + b, 3, 3],
        [INK, 12, 4 + b, 1, 1],
      ];
    case "dragon":
      return [
        // A crown of ice spikes along the head and back, and frost-bright eyes.
        ["#e9fbff", 4, 3 + b, 1, 3],
        ["#e9fbff", 6, 1 + b, 1, 4],
        ["#e9fbff", 8, -1 + b, 1, 4],
        ["#9fe8ff", 11, 8 + b, 1, 2],
        ["#9fe8ff", 14, 8 + b, 1, 2],
        ["#9fe8ff", 17, 8 + b, 1, 2],
        ["#7ff6ff", 2, 8 + b, 2, 1],
        ["#ffffff", 3, 8 + b, 1, 1],
      ];
    case "slime":
      return [
        // A heavy crown, angry brows, and fangs.
        [CROWN, 4, -1 + b, 7, 1],
        [CROWN, 4, -3 + b, 1, 2],
        [CROWN, 7, -4 + b, 1, 3],
        [CROWN, 10, -3 + b, 1, 2],
        [EMBER, 7, -2 + b, 1, 1],
        [INK, 4, 4 + b, 2, 1],
        [INK, 9, 4 + b, 2, 1],
        [EMBER, 5, 6 + b, 1, 1],
        [EMBER, 9, 6 + b, 1, 1],
        [GLARE, 6, 8, 1, 1],
        [GLARE, 8, 8, 1, 1],
      ];
  }
}

const bossCache = new Map<string, HTMLCanvasElement>();

/**
 * A boss: the kind's own sprite with horns, a crown or spikes, and burning eyes added on top, each
 * extra part with a dark outline. The canvas has room above and to the sides for them, so it is
 * drawn `ox`, `oy` sprite pixels up and left of where the plain sprite would be.
 */
export function bossSprite(
  kind: EnemyKind,
  bob: 0 | 1,
  flash: boolean,
): { canvas: HTMLCanvasElement; ox: number; oy: number } {
  const at = { ox: BOSS_SIDE, oy: BOSS_TOP };
  const key = `${kind}:${bob}`;
  if (flash) {
    return {
      canvas: whiteVersion(`boss:${key}`, () => bossSprite(kind, bob, false).canvas),
      ...at,
    };
  }
  const cached = bossCache.get(key);
  if (cached) return { canvas: cached, ...at };
  const base = enemySprite(kind, 6, kind === "dragon" ? 0x9fe8ff : THEME.rose, bob);
  const canvas = document.createElement("canvas");
  canvas.width = base.width + BOSS_SIDE * 2;
  canvas.height = base.height + BOSS_TOP;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const parts = bossParts(kind, bob);
    const ox = BOSS_SIDE + PAD;
    const oy = BOSS_TOP + PAD;
    // Outlines first, then the creature, then the parts over it.
    ctx.fillStyle = INK;
    for (const [, x, y, w, h] of parts) ctx.fillRect(ox + x - 1, oy + y - 1, w + 2, h + 2);
    ctx.drawImage(base, BOSS_SIDE, BOSS_TOP);
    for (const [color, x, y, w, h] of parts) {
      ctx.fillStyle = color;
      ctx.fillRect(ox + x, oy + y, w, h);
    }
  }
  bossCache.set(key, canvas);
  return { canvas, ...at };
}

// Shrine -----------------------------------------------------------------------------------------

const shrineCache = new Map<number, HTMLCanvasElement>();

/**
 * The shrine tower: two teal roofs, a lantern window, marble walls, and a stepped base, 18x34
 * plus outline. damage is 0, 1, or 2.
 */
export function shrineSprite(damage: 0 | 1 | 2, flash = false): HTMLCanvasElement {
  if (flash) return whiteVersion(`shrine:${damage}`, () => shrineSprite(damage));
  const cached = shrineCache.get(damage);
  if (cached) return cached;
  const marble = ["#f1ece1", "#d9d2c2", "#bdb5a4"][damage]!;
  const shade = "#c4bcab";
  const stone = "#a79e8c";
  const roof = "#3f7c85";
  const roofDark = "#2e5f6a";
  const dark = "#24323a";
  const crack = "#7a7262";
  const gold = css(THEME.ui.gold);
  const sprite = bake(18, 34, "#1c2a30", (r) => {
    // Top roof: a pointed cap in tiers
    r(gold, 8, 0, 2, 1);
    r(roof, 7, 1, 4, 2);
    r(roof, 5, 3, 8, 2);
    r(roofDark, 3, 5, 12, 2);
    r(gold, 3, 7, 12, 1);
    // Upper room with an arched lantern window
    r(marble, 5, 8, 8, 6);
    r(shade, 5, 8, 1, 6);
    r(shade, 12, 8, 1, 6);
    r(dark, 8, 9, 2, 1);
    r(dark, 7, 10, 4, 4);
    r(gold, 8, 11, 2, 2);
    // Middle roof, wider than the top one
    r(roof, 3, 14, 12, 2);
    r(roofDark, 0, 16, 18, 2);
    r(gold, 1, 18, 16, 1);
    // Main walls with gold-capped pillars, two slit windows, and the door
    r(marble, 2, 19, 14, 12);
    r(shade, 2, 19, 2, 12);
    r(shade, 14, 19, 2, 12);
    r(gold, 2, 19, 2, 1);
    r(gold, 14, 19, 2, 1);
    r(dark, 5, 21, 2, 3);
    r(dark, 11, 21, 2, 3);
    r(dark, 7, 25, 4, 6);
    r(dark, 8, 24, 2, 1);
    r(gold, 8, 26, 2, 2);
    // Stepped base
    r(shade, 1, 31, 16, 1);
    r(stone, 0, 32, 18, 2);
    if (damage >= 1) {
      r(crack, 12, 21, 1, 3);
      r(crack, 13, 24, 1, 3);
      r(crack, 6, 11, 1, 2);
    }
    if (damage >= 2) {
      r(crack, 4, 24, 1, 4);
      r(crack, 5, 28, 2, 1);
      r(crack, 9, 19, 1, 3);
      r(crack, 11, 8, 1, 3);
      r(dark, 3, 16, 2, 2);
    }
  });
  shrineCache.set(damage, sprite);
  return sprite;
}
