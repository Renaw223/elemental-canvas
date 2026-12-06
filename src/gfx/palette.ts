/**
 * The one place that defines the game's colors. Elements, effects, sprites, and the HUD all read
 * from here, so changing a color changes it everywhere. Values are 0xRRGGBB.
 *
 * The look: soft, slightly desaturated hues with a pale highlight and a deeper shade for each
 * element, warm gold for UI frames, and a cool navy for panels.
 */
export interface Tone {
  main: number;
  /** Highlight: surfaces, sparks, glints. */
  hi: number;
  /** Shade: undersides and fading cells. */
  deep: number;
}

export const THEME = {
  pyro: { main: 0xee8a4c, hi: 0xffe0a3, deep: 0xb5503c } satisfies Tone,
  hydro: { main: 0x62b9e4, hi: 0xe2f5ff, deep: 0x3377b8 } satisfies Tone,
  electro: { main: 0xa97fe0, hi: 0xf2e8ff, deep: 0x6b48ad } satisfies Tone,
  geo: { main: 0xdfae4e, hi: 0xfff1c4, deep: 0x9c7430 } satisfies Tone,
  cryo: { main: 0x9fe6f2, hi: 0xf2fdff, deep: 0x5aa9c9 } satisfies Tone,
  steam: 0xeef3f8,
  /** Hydro carrying an electric charge. */
  charged: 0xd8ecff,
  /** The enemy's shots and damage to the shrine. */
  rose: 0xe0587a,
  roseDeep: 0x8e2f55,
  white: 0xffffff,
  ui: {
    gold: 0xe8c987,
    cream: 0xf6f0e2,
    navy: 0x0e1424,
  },
} as const;

/** The tone of each element key (see core/elements.ts). */
export const TONE_OF = {
  fire: THEME.pyro,
  water: THEME.hydro,
  electro: THEME.electro,
  ice: THEME.cryo,
  geo: THEME.geo,
} as const satisfies Record<string, Tone>;

export function cssColor(rgb: number): string {
  return `#${rgb.toString(16).padStart(6, "0")}`;
}
