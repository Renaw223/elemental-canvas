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
    /**
     * The canvas has this many pixels per cell. The grid fills each cell with one color, but the
     * heroes are drawn with four pixels per cell, so they get four times the detail.
     */
    renderScale: 4,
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
    /**
     * Cell lifetimes in simulation steps. Water ages once every `waterAgeEvery` steps, so its 150
     * is about 10 seconds: a pool held by a wall dries up instead of staying forever.
     */
    lifetime: {
      fire: 60,
      electro: 70,
      steam: 140,
      charged: 5,
      water: 150,
      /** Ice ages every other step, so 200 is nearly 7 seconds before it melts into water. */
      ice: 200,
    },
    waterAgeEvery: 4,
    iceAgeEvery: 2,
    /**
     * A flood guard: when more cells than this hold water, all water dries every step instead,
     * so the field never stays flooded (about a ninth of the field).
     */
    floodCells: 2200,
    /** Chain Shock: max connected water cells that get charged by one spark. */
    chainShockLimit: 400,
    /** Overblast: radius in cells of the cleared area. */
    overblastRadius: 4,
    /** Melt: radius in cells of the bite one flame takes out of the ice it touches. */
    meltRadius: 2,
    /** Shatter: radius in cells of ice that breaks when Electro touches it. */
    shatterRadius: 3,
    /**
     * Water held by painted stone (see Simulation.floorY) seeps through walls up to this thick:
     * each step a stuck cell passes down with `downChance`, or sideways with `sideChance`.
     */
    seep: { maxThickness: 8, downChance: 0.3, sideChance: 0.15 },
    /** Chance each step that an ice cell freezes a water cell beside it. */
    freezeChance: 0.04,
  },

  brush: {
    /** Radius in cells. */
    radius: 2,
    /** Chance (0..1) that a cell inside the brush gets filled. Lower looks like a spray. */
    density: 0.85,
  },

  ink: {
    max: 240,
    regenPerSecond: 36,
    /** Ink spent per painted cell. */
    cost: {
      fire: 0.3,
      water: 0.18,
      electro: 0.6,
      stone: 0.45,
      ice: 0.42,
    },
  },

  base: {
    /**
     * Health of the shrine the player defends. The tower is big (18 by 34 cells), so nearly every
     * shot connects: this is about twice what the old, small shrine needed.
     */
    hp: 200,
  },

  battle: {
    /** Rows of stone at the bottom that form the floor. */
    groundHeight: 8,
    /** Waves to clear to win. */
    waves: 5,
    /** Damage multiplier when Geo hits an enemy that carries an aura (it uses the aura up). */
    crystallizeMultiplier: 1.8,
    /** Tuning for the shape attacks (see src/game/battle/attacks.ts). */
    attacks: {
      /** How many cells a rolling wheel can chew through before it shatters. */
      wheelPower: 150,
      /** Blast radius in cells when each shape lands. */
      squareBlast: 5,
      cubeBlast: 4,
      pyramidBlast: 3,
    },
    /** The enemy flashes and a warning sounds this long before each shot. */
    warningSec: 0.7,
    intermissionSec: 2.5,
    /** Shrine position (cells from the left edge) and size. */
    shrine: { x: 8, w: 18, h: 34 },
    /**
     * The most painted stone that can stand at once, in cells (about two tall walls). Painting
     * more makes the oldest crumble.
     */
    maxPaintedStone: 340,
    /** Enemy distance from the right edge and size. */
    enemy: { rightMargin: 24, w: 16, h: 24 },
    projectile: {
      speedCellsPerSec: 40,
      damage: 9,
      /** Cells eaten around an impact. Bigger wears walls down faster. */
      blastRadius: 2,
      /** Every this many waves the enemy fires one more shot per volley, up to maxVolley. */
      wavesPerExtraShot: 2,
      maxVolley: 2,
    },
    /**
     * What painted Pyro and Electro do to the enemy's shots: a shot that flies into this many
     * flames burns up, and a spark this many cells away (or closer) zaps it with lightning.
     */
    paint: { burnFlames: 2, zapRange: 5 },
    /**
     * Parry: pressed just before a hit, the hero sends a shot back at whoever threw it (`power`
     * times its damage) and stops a rush or a strike cold, stunning the enemy. The window is
     * short; a miss leaves a cooldown, a parry clears it so they can chain.
     */
    parry: {
      windowSec: 0.32,
      missCooldownSec: 0.4,
      /** Cells in front of the hero (and above) that the parry covers. */
      reach: 10,
      power: 3,
      stunSec: 1.8,
      counterDamage: 40,
    },
    /**
     * Attacks made with the enemy's own body instead of a thrown shape (see game/battle/actions.ts).
     * Speeds are in cells per step.
     */
    body: {
      chargeSpeed: 2.1,
      /** A rush into a painted wall breaks the wall and stuns the enemy this long. */
      wallStunSec: 1.3,
      /**
       * A rush or dive stops at a wall that loses at least this many cells to it. One stroke of Geo
       * or Cryo paint gives about 30 here, so a real wall always stops it, while a thin scribble or
       * a lone spike does not. Each stop breaks a hole, so the wall needs mending.
       */
      wallStopCells: 22,
      /** Steps a dive takes down to the shrine, and back up. */
      swoopSteps: 56,
      swoopBackSteps: 44,
      slamSpeed: 1.05,
      /** How many wall cells a ground shockwave breaks before it dies out: about one wall. */
      slamPower: 26,
      /** Seconds a rune glows before it erupts, and how wide its pillar is in cells. */
      runeSec: 1.3,
      runeWidth: 9,
      /**
       * A rune pillar that meets at least this many painted cells spends itself on them and spares
       * the shrine.
       */
      runeWallCells: 6,
      /** Seconds a blink strike is wound up after the enemy appears, and its reach in cells. */
      slashWindupSec: 0.75,
      slashReach: 18,
      /** A blink strike at the shrine is stopped by a wall with at least this many cells. */
      slashWallCells: 10,
      /** A beam burns one wall cell every this many steps, so a wall holds it for a while. */
      beamBurnEvery: 3,
    },
    /** How long an element stays on the enemy and can react with the next one. */
    auraSec: 4,
    /**
     * Damage multiplier when an element hits an enemy carrying a different aura (see
     * src/game/battle/reactions.ts). Vaporize is stronger when Hydro lands on a Pyro aura.
     */
    reactionMultiplier: {
      vaporize: 2.4,
      vaporizeReverse: 1.8,
      overloaded: 2,
      electroCharged: 1.5,
      melt: 2.4,
      meltReverse: 1.8,
      freeze: 1.3,
      shatter: 2.2,
    },
    /**
     * Damage a reaction adds on top of the multiplied hit, so even a light weapon hit that reacts
     * lands hard and the reaction is always worth making.
     */
    reactionFlat: 12,
    /**
     * Player damage scales: skills and bursts, and the shapes the player draws, hit this many times
     * harder than their base numbers in abilities.ts and solids.ts.
     */
    power: { skills: 1.25, shapes: 1.95 },
    /** Freeze: the enemy is locked in ice this long (a boss half as long). */
    freezeSec: 1.1,
    /** Overloaded pushes the enemy's next attack back by this many seconds. */
    overloadedStaggerSec: 0.6,
    /**
     * Electro-Charged hurts over time instead of all at once: the first shock comes `firstSec`
     * after the reaction, then one every `everySec` while the charge lasts (`forSec`). Charging an
     * enemy again only makes it last longer. A field reaction adds `poolBonus` damage per cell of
     * charged water to each shock, at most `poolBonusMax`.
     */
    electroCharged: {
      tickDamage: 10,
      everySec: 1,
      forSec: 4,
      firstSec: 0.3,
      poolBonus: 0.04,
      poolBonusMax: 10,
    },
    /**
     * A field reaction near an enemy hurts it at most once per this many seconds, for each kind,
     * however many painted cells react (like the internal cooldown of action RPGs).
     */
    gridReactionGapSec: {
      steamBurst: 0.4,
      chainShock: 0.5,
      overblast: 0.6,
      melt: 0.4,
      freeze: 0.8,
      shatter: 0.6,
    },
    /** Crystallize: shrine health mended, and the size of the crystal shard that rises. */
    crystallize: { heal: 1, shardHeight: 9, shardHalfWidth: 2 },
    /** Reaction side effects (stagger, shocks, shards) wait this long before they can repeat. */
    reactionCooldownSec: 0.5,
    /** Damage of a grid reaction that happens close to the enemy. */
    reactionBurst: {
      steamBurst: 18,
      chainShock: 14,
      overblast: 48,
      melt: 20,
      freeze: 10,
      shatter: 38,
    },
    /** Max distance in cells from the enemy center for a grid reaction to hurt it. */
    reactionRange: 24,
  },

  enemy: {
    /**
     * Every enemy charges a burst (see enemies.ts): the first after `firstSec`, then one every
     * `everySec` (a boss every `bossEverySec`). It is announced `warnSec` ahead, and its shapes
     * come `gapSec` apart.
     */
    burst: { firstSec: 12, everySec: 21, bossEverySec: 14, warnSec: 1.4, gapSec: 0.45 },
    /** A boss's ultimate: first after `firstSec`, then every `everySec`; the cut-in holds it
     * back `cutInSec`, and its shapes come `gapSec` apart. */
    ultimate: { firstSec: 12, everySec: 26, cutInSec: 0.85, gapSec: 0.35 },
    /** A boss's signature attack (signatures.ts): first after `firstSec`, then every `everySec`. */
    signature: { firstSec: 7, everySec: 17 },
    baseHp: 1430,
    /** HP multiplier applied each wave. */
    hpGrowthPerWave: 1.25,
    attackIntervalSec: 3.1,
    /** Attack interval multiplier applied each wave (smaller = faster). */
    attackIntervalFactorPerWave: 0.93,
    /**
     * The enemies of a wave take turns: an attack is announced only `turnGapSec` after the one
     * before it (scaled by the level's attackScale, never under `turnGapMinSec`), so their attacks
     * never pile up. A burst keeps the turn `burstTurnSec` longer, an ultimate its whole barrage.
     */
    turnGapSec: 1.2,
    turnGapMinSec: 0.8,
    burstTurnSec: 1.5,
    /**
     * Attacks come in combos of `comboMin` to `comboMax`; after the last one the enemy opens up
     * for `openingSec` (a boss `bossOpeningSec`): it holds its fire and takes `openingDamage`
     * times the damage. Parry, then strike back.
     */
    comboMin: 2,
    comboMax: 3,
    openingSec: 2,
    bossOpeningSec: 1.4,
    openingDamage: 1.5,
  },

  /** Energy rules. Each character has a bar of their own; costs and cooldowns are in characters.ts. */
  party: {
    energyMax: 100,
    energyPerReaction: 7.5,
    /** Energy for each point of damage dealt to an enemy. */
    energyPerDamage: 0.075,
    energyPerSkill: 4,
    /**
     * Share of reaction and damage energy that the members off the field also get. With five
     * members the bench is bigger, so each gets less (the party earns about what four did).
     */
    benchShare: 0.15,
    /** Extra energy from each character's specialty (Character.charge). */
    specialty: {
      hitScale: 2,
      reaction: 3,
      block: 2,
      spark: 2,
      shock: 3,
      parry: 7,
    },
    /** Energy the hero on the field earns for each parry. */
    energyPerParry: 6,
    /** Seconds before another burst, of anyone, can start after one. */
    burstLockoutSec: 10,
    /** Seconds before a member can use their own burst again. */
    burstCooldownSec: 18,
    /** Reactions charge the bars at most once per this many seconds. */
    reactionEnergyGapSec: 0.5,
    /** Seconds after a burst lands during which its hits charge no energy. */
    burstHitsSec: 5,
    /** Seconds before another member can step in after a swap. */
    swapGapSec: 1,
    /** Seconds after any skill before the next skill, of anyone, can be used. */
    skillGapSec: 2,
    /** Shrine health Terra's Crystal Ring mends. */
    domeHeal: 20,
    /** Seconds Rime's Frost Spire pins the enemy in focus (a boss for half as long). */
    spireFreezeSec: 1.6,
    /** Seconds Volt's Thunderfall pushes the next attack of every foe back. */
    boltStaggerSec: 0.8,
  },

  /** Slow motion while a stroke is being drawn (see game/drawing/drawtime.ts). */
  draw: {
    /** Game speed while drawing: 0.35 is about a third of normal speed. */
    slowScale: 0.35,
    /** Real milliseconds of slow motion one stroke can get. */
    slowMaxMs: 3000,
    /** How quickly time eases in and out of slow motion, in real milliseconds. */
    easeMs: 90,
  },

  effects: {
    maxParticles: 300,
    /** Max screen shake in cells. */
    maxShake: 3,
    /** Simulation steps the game freezes on a reaction. */
    hitStopSteps: { chainShock: 1, overblast: 3 },
    /** Skips shake, flashes, and freezes. Also turned on by the system "reduce motion" setting. */
    reducedMotion: false,
    /** Steps between floating damage numbers while damage keeps coming. */
    damageNumberEvery: 12,
  },

  audio: {
    master: 0.7,
    music: 0.32,
    sfx: 0.8,
  },

  debug: {
    showFps: false,
    showBrushPath: false,
  },
} as const;

export type Config = typeof CONFIG;
