// Every tunable number of the game lives here. Change a value, save, and the dev server reloads.
// Keep this file free of logic: only data, so balancing never touches game code.

export type Language = "en" | "id";

export const CONFIG = {
  /** UI language. Strings live in src/i18n (added in the next step). */
  language: "en" as Language,

  /** The battlefield is a grid of pixels. Each cell is one simulated particle. */
  grid: {
    width: 192,
    height: 108, // 16:9, so it fits landscape phones and desktop windows.
  },

  loop: {
    /** Simulation steps per second. The renderer still draws at the display refresh rate. */
    simHz: 60,
    /** Max steps caught up after a slow frame. Prevents a "spiral of death" on weak phones. */
    maxCatchUpSteps: 4,
  },

  sim: {
    /** Seed for the simulation random numbers. Same seed and same input give the same result. */
    seed: 1337,
    /** Cell lifetimes in simulation steps. */
    lifetime: { fire: 45, electro: 6, steam: 140, charged: 5 },
    /** Chain Shock: max connected water cells that get charged by one spark. */
    chainShockLimit: 400,
    /** Overblast: radius in cells of the cleared area. */
    overblastRadius: 4,
  },

  brush: {
    /** Radius in cells. */
    radius: 2,
    /** Chance (0..1) that a cell inside the brush gets filled. Lower looks like a spray. */
    density: 0.85,
  },

  ink: {
    max: 100,
    regenPerSecond: 14,
    /** Ink spent per painted cell. */
    cost: { fire: 0.6, water: 0.35, electro: 1.2, stone: 0.9 },
  },

  base: {
    /** Health of the shrine the player defends. */
    hp: 100,
  },

  enemy: {
    baseHp: 300,
    /** HP multiplier applied each wave. */
    hpGrowthPerWave: 1.25,
    attackIntervalSec: 5,
    /** Attack interval multiplier applied each wave (smaller = faster). */
    attackIntervalFactorPerWave: 0.93,
  },

  debug: {
    showFps: false,
    showBrushPath: false,
  },
} as const;

export type Config = typeof CONFIG;
