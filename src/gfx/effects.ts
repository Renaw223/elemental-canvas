// Visual feedback drawn over the field: particles in fixed-size typed arrays (no allocation per
// frame), damage numbers, reaction words, rings, sigils, screen shake, flashes, and hit stop.
// It reacts to battle and ability events and never changes the game state.

import { CastLight } from "./castlight";
import { CONFIG } from "../config";
import { Rng } from "../core/rng";
import type { ReactionEvent, ReactionKind } from "../core/simulation";
import type { AbilityEvent } from "../game/party/abilities";
import {
  GRID_REACTION_NAMES,
  type Battle,
  type BattleEvent,
  type Aura,
} from "../game/battle/battle";
import type { Enemy, Rect } from "../game/battle/types";
import type { Character, CharacterId } from "../game/party/characters";
import {
  GLYPH_HEIGHT,
  TITLE_HEIGHT,
  drawOutlined,
  drawText,
  drawTitle,
  textWidth,
  titleWidth,
} from "./font";
import { drawPortrait } from "./heroes";
import { FOE_PX, foeSprite } from "./foes";
import type { EnemyKind } from "../game/battle/enemies";
import { ATTACKS, type SignatureAttack } from "../game/battle/attacks";
import type { ReactionName } from "../game/battle/reactions";
import { isHardBlow, HIT_STOP_COOLDOWN } from "../game/battle/impact";
import type { Recognized, ShapeKind } from "../game/drawing/gesture";
import { SOLIDS, type SolidElement } from "../game/drawing/solids";
import {
  fillPolygon,
  lightningPath,
  plotCircle,
  plotLine,
  plotPolyline,
  type Point,
} from "./shapes";
import { SIGIL_OF, drawSigil, type Sigil, type SigilKind } from "./sigils";
import { REACTION_COLOR, THEME, cssColor } from "./palette";
import { DamageNumbers } from "./numbers";
import { Blasts } from "./blast";
import { iceAge, IceShards } from "./icetomb";
import { Kindle } from "./kindle";
import { aimAt, pathTo, type Laying } from "./flameswing";
import {
  blowArm,
  blowHand,
  blowStep,
  cutShoulder,
  stepFlinch,
  WIND_UP,
  type Blow,
} from "./blowpose";
import { ARM, handOf } from "./heroes";
import { foeBody } from "./overlay";
import { SkillShapes } from "./skillshapes";
import { drawBlowMark } from "./blowmarks";
import { FLASH_AT, MAUL, TRAIL_AT, maulFlash, maulTrail } from "./maulswing";
import { KINDLED_AT, KINDLINGS, Strikes, kindling } from "./strike";
import { SWORD_LENGTH } from "./weaponfx";
import { HERO_HEIGHT } from "../game/battle/hero";

/** Colors come from the shared palette (see docs/effects.md). */
const COLOR = {
  fire: cssColor(THEME.pyro.main),
  fireHi: cssColor(THEME.pyro.hi),
  water: cssColor(THEME.hydro.main),
  waterHi: cssColor(THEME.hydro.hi),
  electro: cssColor(THEME.electro.main),
  electroHi: cssColor(THEME.electro.hi),
  stone: cssColor(THEME.geo.main),
  stoneHi: cssColor(THEME.geo.hi),
  steam: cssColor(THEME.steam),
  red: cssColor(THEME.rose),
  white: cssColor(THEME.white),
  gold: cssColor(THEME.ui.gold),
  ice: "#bfeeff",
  iceMain: cssColor(THEME.cryo.main),
  iceHi: cssColor(THEME.cryo.hi),
  iceDeep: cssColor(THEME.cryo.deep),
  hex: "#b77cff",
  dust: "#8a7a66",
  vaporize: REACTION_COLOR.Vaporize,
  melt: REACTION_COLOR.Melt,
  overloaded: REACTION_COLOR.Overloaded,
  charged: REACTION_COLOR["Electro-Charged"],
  freeze: REACTION_COLOR.Freeze,
  shatter: REACTION_COLOR.Shatter,
  crystallize: REACTION_COLOR.Crystallize,
} as const;

/** Main and highlight color of each character's element. */
/** Which party member's colors a solid of each element wears. */
const SOLID_TONE: Record<SolidElement, CharacterId> = {
  fire: "pyro",
  water: "hydro",
  geo: "geo",
  electro: "electro",
  ice: "cryo",
};

const TONE_COLORS: Record<CharacterId, readonly [string, string]> = {
  pyro: [COLOR.fire, COLOR.fireHi],
  hydro: [COLOR.water, COLOR.waterHi],
  geo: [COLOR.stone, COLOR.stoneHi],
  electro: [COLOR.electro, COLOR.electroHi],
  cryo: [COLOR.iceMain, COLOR.iceHi],
};

/** The enemy a blow landed on: the one whose box is nearest to the box in the event. */
function nearestFoe(battle: Battle, box: Rect): Enemy {
  let best = battle.enemy;
  let least = Infinity;
  for (const f of battle.foes) {
    const d = Math.abs(f.rect.x - box.x) + Math.abs(f.rect.y - box.y);
    if (d < least) [best, least] = [f, d];
  }
  return best;
}

/** The place on a boss that its damage numbers stand in front of: under its head, on the near side. */
function frontOf(boss: Enemy): Rect {
  const body = foeBody(boss);
  return { x: body.x, y: body.y + Math.min(body.h * 0.4, 20), w: 8, h: 8 };
}

/** Where a skill lands: the middle of a foe, or the head of a wide boss. */
function landing(battle: Battle, x: number, y: number): [number, number] {
  const foe = battle.enemy;
  const body = foeBody(foe);
  if (!foe.boss || body.w <= 36) return [x, y];
  return [body.x + 17, body.y + body.h * 0.26];
}

/** Colors of each sigil kind: (main, highlight). */
const SIGIL_TONES: Record<SigilKind, readonly [string, string]> = {
  ripples: TONE_COLORS.hydro,
  hexes: TONE_COLORS.geo,
  orbit: TONE_COLORS.geo,
  bolt: TONE_COLORS.electro,
  crystal: TONE_COLORS.geo,
  flake: TONE_COLORS.cryo,
  sun: [COLOR.fire, COLOR.fireHi],
  guard: [COLOR.gold, COLOR.white],
};

/** What the screen says when the player undoes a signature attack. */
const BROKEN_WORD: Record<SignatureAttack, readonly [word: string, color: string]> = {
  erase: ["THE COLOR HOLDS", COLOR.gold],
  thunder: ["SILENCED", COLOR.electroHi],
  quake: ["IT HOLDS", COLOR.stoneHi],
  scorch: ["PUT OUT", COLOR.waterHi],
  flash: ["CAUGHT", COLOR.white],
  tide: ["THE SEA PARTS", COLOR.waterHi],
  thread: ["THREAD CUT", COLOR.fireHi],
  snap: ["WARD HOLDS", COLOR.iceHi],
};

const CUT_IN_STEPS = 48;
/** Steps the hero is seen in the keys of its blow, after it was drawn back. */
const BLOW_STEPS = 24;
/** How hard each reaction shakes the screen. */
/** The element whose light a reaction throws on the world. */
const REACTION_TONE: Record<ReactionName, CharacterId> = {
  Overloaded: "pyro",
  Vaporize: "hydro",
  Melt: "pyro",
  "Electro-Charged": "electro",
  Freeze: "cryo",
  Shatter: "cryo",
  Crystallize: "geo",
};
const REACTION_SHAKE: Record<ReactionName, number> = {
  Vaporize: 0.8,
  Overloaded: 2.2,
  "Electro-Charged": 1,
  Crystallize: 0.6,
  Melt: 1.4,
  Freeze: 0.8,
  Shatter: 2,
};
/** Reactions between painted cells, the heaviest first: only one is shown at a time. */
const FIELD_ORDER: readonly ReactionKind[] = [
  "overblast",
  "melt",
  "shatter",
  "freeze",
  "chainShock",
  "steamBurst",
];
/** Steps before the same reaction is named over the field again, and before any other is. */
const FIELD_AGAIN = 50;
const FIELD_GAP = 16;
/** Cells of the field a reaction there fills, as if a small foe stood in it. */
const FIELD_SIZE = 11;
/** Labels stay above this row: below it the party and the buttons lie on the field. */
const LABEL_FLOOR = CONFIG.grid.height - 9;
const SKILL_BANNER_STEPS = 46;
/** Steps the blow has to itself before the name of the skill comes up. */
const NAME_AFTER = 16;
/** Steps the name of an enemy's attack stays up. */
const TAG_STEPS = 54;
/** The signs that open behind the enemy they strike. The others stand in front of the fighters. */
const BEHIND: ReadonlySet<SigilKind> = new Set(["ripples", "hexes", "flake", "bolt"]);
const BANNER_STEPS = 110;
/** How far a spark reaches from its middle, in canvas pixels, with its tail. */
const SPARK_REACH = 12;
/** The heroes whose skill is one of the great shapes in skillshapes.ts. */
const SHAPED: ReadonlySet<CharacterId> = new Set(["hydro", "geo", "cryo"]);
/** Steps the Electro cells of a bolt stay on the field. */
const COLUMN_STEPS = CONFIG.sim.lifetime.electro + 2;

const PALETTE: string[] = Object.values(COLOR);
const idx = (c: string): number => PALETTE.indexOf(c);

const AURA_COLOR: Record<Aura, string> = {
  fire: COLOR.fire,
  water: COLOR.water,
  electro: COLOR.electro,
  ice: COLOR.iceMain,
};

interface FloatingText {
  text: string;
  x: number;
  y: number;
  age: number;
  life: number;
  color: string;
  /** Letter pixel size in cells: LABEL, CALLOUT, or SHOUT. */
  size: number;
}

/**
 * Sizes of words in the field. Most are labels in half-size letters (two canvas pixels each), so
 * they name what happens without covering it; a callout is a beat the player must answer; a
 * shout is a big moment.
 */
const LABEL = 0.5;
const CALLOUT = 0.75;
const SHOUT = 1;

interface NameTag {
  title: string;
  sub: string;
  x: number;
  y: number;
  age: number;
}

/** The band behind the name of a skill or an attack, in canvas pixels. */
const BAND_SLANT = 7;
const BAND_HEIGHT = 5 + TITLE_HEIGHT * 2 + 4 + GLYPH_HEIGHT * LABEL * CONFIG.grid.renderScale + 6;

/** The same band with the technique on the same line. */
const LINE_HEIGHT = 5 + TITLE_HEIGHT * 2 + 7;
const LINE_GAP = 12;

function bandWidth(title: string, sub: string, line = false): number {
  const name = titleWidth(title, 2) + 2;
  const quiet = textWidth(sub, LABEL) * CONFIG.grid.renderScale;
  const text = line ? name + LINE_GAP + quiet : Math.max(name, quiet);
  return text + BAND_SLANT * 2 + 12;
}

/** Canvas pixels are a quarter of a cell: snapping to them keeps small letters sharp. */
const snapPx = (v: number): number =>
  Math.round(v * CONFIG.grid.renderScale) / CONFIG.grid.renderScale;

interface Ring {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
}

/**
 * Particles, floating numbers, rings, screen shake, flashes, and hit stops.
 * Step it once per simulation step; draw it after the grid. Pure data, no timers.
 */
/** How long the fusion of a drawing into a solid lasts, in steps. */
const FUSION_STEPS = 30;

/** How long a lightning zap from a painted spark stays on screen, in steps. */
const ZAP_STEPS = 8;

/** How long the afterimages of a flash step last, in steps. */
const GHOST_STEPS = 16;

interface Ghost {
  kind: EnemyKind;
  /** Middle of the body where it left and where it arrived. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  age: number;
}

/**
 * The trail of a flash step: pictures of the boss along the way, the later ones brighter, between
 * speed lines that shrink toward where it went.
 */
function drawGhost(ctx: CanvasRenderingContext2D, g: Ghost): void {
  const left = 1 - g.age / GHOST_STEPS;
  const sprite = foeSprite(g.kind, "boss", 0).canvas;
  const w = sprite.width / FOE_PX;
  const h = sprite.height / FOE_PX;
  const far = Math.hypot(g.x1 - g.x0, g.y1 - g.y0);
  const n = far < 8 ? 0 : Math.min(5, 1 + Math.floor(far / 14));
  for (let k = 0; k < n; k++) {
    const t = k / n;
    ctx.globalAlpha = 0.5 * left * (0.35 + 0.65 * t);
    const x = g.x0 + (g.x1 - g.x0) * t - w / 2;
    const y = g.y0 + (g.y1 - g.y0) * t - h / 2;
    ctx.drawImage(sprite, Math.round(x), Math.round(y), w, h);
  }
  for (let k = -3; k <= 3; k++) {
    const from = 1 - left * (0.9 - Math.abs(k) * 0.12);
    const y = k * 4;
    ctx.globalAlpha = 0.85 * left;
    plotLine(
      ctx,
      g.x0 + (g.x1 - g.x0) * from,
      g.y0 + (g.y1 - g.y0) * from + y,
      g.x1,
      g.y1 + y,
      k % 2 ? COLOR.electroHi : COLOR.white,
    );
  }
}

interface Zap {
  path: Point[];
  age: number;
}

interface Fusion extends Recognized {
  age: number;
  main: string;
  hi: string;
}

/** The corners of the clean shape the game recognized, scaled about its middle by `s`. */
function fusionOutline(f: Fusion, s: number): [number, number][] {
  const kind: ShapeKind = f.shape;
  if ((kind === "line" || kind === "chevron") && f.ends) {
    // The clean line, or the clean V with its arms straightened, shrinking toward its middle.
    const pts =
      kind === "line" || !f.vertex ? [f.ends[0], f.ends[1]] : [f.ends[0], f.vertex, f.ends[1]];
    return pts.map((p): [number, number] => [f.cx + (p.x - f.cx) * s, f.cy + (p.y - f.cy) * s]);
  }
  if (kind === "star") {
    // Five crossing lines: each point joined to the point two along (polar coordinates).
    const r = (Math.max(f.w, f.h) / 2) * s;
    return Array.from({ length: 5 }, (_, k) => {
      const a = -Math.PI / 2 + (k * 2 * Math.PI * 2) / 5;
      return [f.cx + Math.cos(a) * r, f.cy + Math.sin(a) * r] as [number, number];
    });
  }
  if (kind === "sword") {
    // A blade along its axis: the point, the two edges, and the base.
    const L = (f.w / 2) * s;
    const W = Math.max(1.5, f.h / 2) * s;
    const c = Math.cos(f.angle);
    const n = Math.sin(f.angle);
    const at = (u: number, v: number): [number, number] => [
      f.cx + u * c - v * n,
      f.cy + u * n + v * c,
    ];
    return [at(L, 0), at(L * 0.7, -W), at(-L, -W), at(-L, W), at(L * 0.7, W)];
  }
  if (kind === "triangle") {
    // Three corners round a circle, one of them where the tip points.
    const r = (Math.max(f.w, f.h) / 2) * s;
    return [0, 1, 2].map((k) => {
      const a = f.angle + (k * Math.PI * 2) / 3;
      return [f.cx + Math.cos(a) * r, f.cy + Math.sin(a) * r];
    });
  }
  const hw = (f.w / 2) * s;
  const hh = (f.h / 2) * s;
  return [
    [f.cx - hw, f.cy - hh],
    [f.cx + hw, f.cy - hh],
    [f.cx + hw, f.cy + hh],
    [f.cx - hw, f.cy + hh],
  ];
}

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/**
 * The "correct!" moment of a drawing: the clean shape the game recognized flashes and pops past
 * its size (a scale about its middle), then shrinks into the solid. A check mark drawn with
 * Bresenham lines pops in over it with the word Perfect, so the player knows at once that the
 * drawing was read right.
 */
function drawFusion(ctx: CanvasRenderingContext2D, f: Fusion): void {
  const a = f.age;
  const t = a / FUSION_STEPS;
  const scale =
    a < 6
      ? 1 + 0.35 * easeOut(a / 6)
      : a < 12
        ? 1.35 - (0.35 * (a - 6)) / 6
        : Math.max(0.15, 1 - (a - 12) / 16);
  ctx.globalAlpha = Math.max(0, 1 - t * t);
  const color = a < 10 ? ((a >> 1) & 1 ? f.hi : COLOR.white) : f.hi;
  // A thick outline (drawn three times, one cell apart) while it pops, a thin one as it shrinks.
  const offsets: readonly [number, number][] =
    a < 12
      ? [
          [0, 0],
          [1, 0],
          [0, 1],
        ]
      : [[0, 0]];
  for (const [ox, oy] of offsets) {
    if (f.shape === "circle") {
      plotCircle(ctx, f.cx + ox, f.cy + oy, ((f.w + f.h) / 4) * scale, color);
    } else {
      const outline = fusionOutline(f, scale).map(([x, y]) => [x + ox, y + oy] as [number, number]);
      plotPolyline(ctx, outline, color, f.shape !== "line" && f.shape !== "chevron");
    }
  }
  drawCheck(ctx, f);
  ctx.globalAlpha = 1;
}

/** The check mark and the word over a recognized drawing: pops in big, settles, then fades. */
function drawCheck(ctx: CanvasRenderingContext2D, f: Fusion): void {
  const a = f.age;
  const pop = a < 5 ? (1.5 * a) / 5 : a < 9 ? 1.5 - (0.5 * (a - 5)) / 4 : 1;
  ctx.globalAlpha = a > 22 ? Math.max(0, (FUSION_STEPS - a) / 8) : 1;
  const x = Math.max(8, Math.min(CONFIG.grid.width - 8, Math.round(f.cx)));
  const y = Math.max(16, Math.round(f.cy - f.h / 2 - 5));
  // The check: a short stroke down and a long stroke up, scaled about its corner.
  const p = (dx: number, dy: number): [number, number] => [
    Math.round(x + dx * pop),
    Math.round(y + dy * pop),
  ];
  const [l, c, r] = [p(-4, -1), p(-1, 2), p(5, -5)];
  for (const [ox, oy, col] of [
    [1, 1, "#0b0f1a"],
    [0, 0, COLOR.gold],
    [0, -1, COLOR.white],
  ] as const) {
    plotLine(ctx, l[0] + ox, l[1] + oy, c[0] + ox, c[1] + oy, col);
    plotLine(ctx, c[0] + ox, c[1] + oy, r[0] + ox, r[1] + oy, col);
  }
  if (a >= 3) {
    const word = "Perfect!";
    const wide = textWidth(word, CALLOUT);
    const left = Math.max(2, Math.min(CONFIG.grid.width - wide - 2, x - wide / 2));
    drawOutlined(ctx, word, snapPx(left), snapPx(Math.max(2, y - 10)), COLOR.gold, CALLOUT);
  }
}

export class Effects {
  /** Simulation steps the game should freeze. The game loop counts it down. */
  hitStop = 0;
  /** Screen shake in cells (decays by itself). */
  shake = 0;
  private flash = 0;
  private flashColor: string = COLOR.white;

  private readonly max = CONFIG.effects.maxParticles;
  private count = 0;
  private readonly x = new Float32Array(this.max);
  private readonly y = new Float32Array(this.max);
  private readonly vx = new Float32Array(this.max);
  private readonly vy = new Float32Array(this.max);
  private readonly gravity = new Float32Array(this.max);
  private readonly life = new Uint16Array(this.max);
  private readonly maxLife = new Uint16Array(this.max);
  private readonly color = new Uint8Array(this.max);
  private readonly size = new Uint8Array(this.max);

  private readonly texts: FloatingText[] = [];
  /** The names of the attacks being wound up, each on its own small band. */
  private readonly tags: NameTag[] = [];
  private readonly rings: Ring[] = [];
  private readonly rng = new Rng(CONFIG.sim.seed + 3);
  /** Reactions of painted cells in this step, and how long until each may be shown again. */
  private readonly field: Partial<Record<ReactionKind, { x: number; y: number; n: number }>> = {};
  private readonly fieldWait: Partial<Record<ReactionKind, number>> = {};
  private fieldGap = 0;

  /** Damage numbers: drawn last of all, see drawNumbers. */
  readonly numbers = new DamageNumbers();
  /** A boss moving in the blink of an eye leaves pictures of itself on the way. */
  private ghosts: Ghost[] = [];
  /** Steps before a hit may freeze the game again, so a stream of hits never stutters. */
  private stopCooldown = 0;
  /** Reduce motion is on: no shake, flashes, or freezes. */
  readonly reduced: boolean;
  private cutIn: { character: Character; age: number } | null = null;
  /** A boss's ultimate cut-in: which boss, the name, and its age in steps. */
  private bossCut: { enemy: EnemyKind; name: string; age: number } | null = null;
  private banner: { title: string; sub: string; age: number } | null = null;
  private sigils: Sigil[] = [];
  private readonly strikes = new Strikes();
  /** The light of a blow on the world, drawn by the renderer under everything that fights. */
  readonly light = new CastLight();
  private readonly shapes = new SkillShapes();
  /** Drawings that are just now fusing into solids: the clean shape snapping in. */
  private fusions: Fusion[] = [];
  /** Lightning from painted sparks to the shots they struck. */
  private zaps: Zap[] = [];
  /**
   * The columns of Electro cells that Volt's bolts leave from the sky down. The cells still spark
   * and stop shots, but the painted bolt is the picture, so the renderer shows them faintly.
   */
  private columns: { x: number; left: number }[] = [];
  /** Each reaction's own blast and light over the foe (see blast.ts). */
  readonly blasts: Blasts;
  /** The shards of broken ice, and the fighters that ice holds now (see icetomb.ts). */
  readonly ice: IceShards;
  private readonly iced = new Map<object, Rect>();
  private skillBanner: { character: Character; age: number } | null = null;
  /** 0 (calm) to 1 (the shrine is about to fall): drives the red edge pulse. */
  private urgency = 0;
  private pulse = 0;
  private castSteps = 0;
  /** Whose skill it is that the hero is seen striking with. */
  private striker: CharacterId | null = null;
  /** The angle Ember holds her blade out at in the swing that is on. */
  private aim = 0;
  /** Steps left in which she is seen drawing back, and what is shown once she lets go. */
  private windUp = 0;
  private readonly held: (() => void)[] = [];
  /** The fire of the coming cut, laid out while she draws back, and her blade that catches it. */
  private laid: Laying | null = null;
  private blade: readonly [x: number, y: number, which: number] | null = null;
  /** How the weapon is held in the blow of a skill, or null for the cast of a burst. */
  private blowAngle: number | null = null;

  /** Width of the field in cells, used for effects that cover the whole screen. */
  private readonly width = CONFIG.grid.width;

  constructor() {
    this.reduced =
      CONFIG.effects.reducedMotion ||
      (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    this.blasts = new Blasts(this.reduced);
    this.ice = new IceShards(this.reduced);
  }

  get particleCount(): number {
    return this.count;
  }

  /** Drops everything still on screen, so a new fight does not start under the last one's confetti. */
  clear(): void {
    this.hitStop = 0;
    this.shake = 0;
    this.flash = 0;
    this.count = 0;
    this.texts.length = 0;
    this.tags.length = 0;
    this.rings.length = 0;
    this.numbers.clear();
    for (const kind of FIELD_ORDER) {
      delete this.field[kind];
      delete this.fieldWait[kind];
    }
    this.fieldGap = 0;
    this.ghosts = [];
    this.stopCooldown = 0;
    this.cutIn = null;
    this.bossCut = null;
    this.banner = null;
    this.sigils = [];
    this.strikes.clear();
    this.kindle.clear();
    this.light.clear();
    this.shapes.clear();
    this.fusions = [];
    this.zaps = [];
    this.blasts.clear();
    this.ice.clear();
    this.iced.clear();
    this.columns = [];
    this.skillBanner = null;
    this.urgency = 0;
    this.pulse = 0;
    this.castSteps = 0;
    this.striker = null;
    this.windUp = 0;
    this.held.length = 0;
    this.laid = null;
  }

  // Events -------------------------------------------------------------------------------------

  handleReaction(e: ReactionEvent): void {
    const seen = (this.field[e.kind] ??= { x: 0, y: 0, n: 0 });
    seen.x += e.x;
    seen.y += e.y;
    seen.n++;
    switch (e.kind) {
      case "melt":
        this.burst(e.x, e.y, 5, [COLOR.steam, COLOR.melt, COLOR.waterHi], 0.5, 26, -0.02);
        break;
      case "freeze":
        this.burst(e.x, e.y, 3, [COLOR.iceHi, COLOR.freeze], 0.35, 20, 0);
        break;
      case "shatter":
        this.burst(e.x, e.y, 10, [COLOR.shatter, COLOR.iceHi, COLOR.white], 1.2, 22, 0.03);
        this.addShake(0.8);
        break;
      case "steamBurst":
        this.burst(e.x, e.y, 14, [COLOR.steam, COLOR.waterHi, COLOR.fireHi], 0.6, 40, -0.02);
        this.addShake(1);
        break;
      case "chainShock":
        this.burst(e.x, e.y, 18, [COLOR.electro, COLOR.electroHi], 1.2, 22, 0);
        this.addShake(1);
        this.addFlash(COLOR.electroHi, 0.2);
        this.addHitStop(CONFIG.effects.hitStopSteps.chainShock);
        break;
      case "overblast":
        this.ring(e.x, e.y, e.size + 6, COLOR.fireHi);
        this.burst(e.x, e.y, 28, [COLOR.fire, COLOR.fireHi, COLOR.electroHi], 1.6, 28, 0);
        this.addShake(CONFIG.effects.maxShake);
        this.addFlash(COLOR.white, 0.4);
        this.addHitStop(CONFIG.effects.hitStopSteps.overblast);
        break;
    }
  }

  /**
   * Paint that reacts far from any foe has its blast and its name too, small and where it happened.
   * It is shown one at a time, and a reaction that has just gone off on a foe is not said twice.
   */
  private showField(): void {
    if (this.fieldGap > 0) this.fieldGap--;
    for (const kind of FIELD_ORDER) {
      const wait = this.fieldWait[kind] ?? 0;
      if (wait > 0) this.fieldWait[kind] = wait - 1;
      const e = this.field[kind];
      if (!e) continue;
      delete this.field[kind];
      if (wait > 0 || this.fieldGap > 0) continue;
      this.fieldWait[kind] = FIELD_AGAIN;
      this.fieldGap = FIELD_GAP;
      const name = GRID_REACTION_NAMES[kind];
      // The middle of all the paint that reacted in this step.
      const x = e.x / e.n;
      const y = e.y / e.n;
      const half = FIELD_SIZE / 2;
      const seed = this.rng.int(0x40000000);
      this.numbers.word(name, { x: x - half, y: y - half, w: FIELD_SIZE, h: FIELD_SIZE });
      this.blasts.add(name, x, y, FIELD_SIZE, FIELD_SIZE, seed);
      if (kind === "shatter") {
        this.ice.burst(x, y, FIELD_SIZE, FIELD_SIZE, seed, 0.6);
      }
    }
  }

  /** True for a moment after a skill or burst, so the hero shows the casting pose. */
  get casting(): boolean {
    return this.castSteps > 0 || this.windUp > 0;
  }

  /** The angle of the hero's weapon while a skill's blow is held, or null. */
  get blow(): number | null {
    if (this.windUp > 0) return this.aim;
    return this.castSteps > 0 ? this.blowAngle : null;
  }

  /** A title across the middle of the screen, for example at the start of a wave. */
  showBanner(title: string, sub = ""): void {
    this.banner = { title, sub, age: 0 };
  }

  /** True while a boss's ultimate cut-in is on screen. */
  get bossCutActive(): boolean {
    return this.bossCut !== null;
  }

  /** True while the burst cut-in is on screen. */
  get cutInActive(): boolean {
    return this.cutIn !== null;
  }

  /**
   * A hero's skill has struck. The hero is seen drawing back first: what this step has set off is
   * kept, and shown with the blow. The hit itself has counted already.
   */
  drawBack(who: CharacterId, battle: Battle): void {
    if (this.reduced) return;
    this.windUp = WIND_UP;
    this.striker = who;
    this.blade = null;
    if (who !== "pyro") return;
    this.laid = this.layCut(battle);
    this.kindle.light(battle.enemy.rect);
    const S = CONFIG.grid.renderScale;
    const { hero, groundY } = battle;
    const [hx, hy] = blowHand({ who, step: "wind", aim: 0 });
    this.blade = [
      Math.round(hero.x) * S + Math.round(hx),
      (groundY - HERO_HEIGHT - Math.round(hero.lift)) * S + Math.round(hy),
      this.rng.int(KINDLINGS),
    ];
  }

  /** Whether the hero is still drawn back, so that no foe shows the blow yet. */
  get drawnBack(): boolean {
    return this.windUp > 0;
  }

  /** Does what belongs to the blow, such as its sound: now, or once it is seen. */
  withBlow(show: () => void): void {
    if (this.windUp > 0) this.held.push(show);
    else show();
  }

  /** One step of drawing back. True while the world waits for it; then the blow is let go. */
  waitForBlow(): boolean {
    if (this.windUp === 0) return false;
    if (--this.windUp > 0) {
      this.laid?.more(1 / (WIND_UP - 1));
      return true;
    }
    for (const show of this.held.splice(0)) show();
    return false;
  }

  handleAbility(e: AbilityEvent, battle: Battle): void {
    if (this.windUp > 0) {
      this.held.push(() => this.handleAbility(e, battle));
      return;
    }
    const [main, hi] = TONE_COLORS[e.character.id];
    switch (e.kind) {
      case "skill":
        this.castSteps = BLOW_STEPS;
        this.striker = e.character.id;
        this.burst(...landing(battle, e.x, e.y), 14, [main, hi, COLOR.white], 1.1, 28, 0);
        this.skillLook(e.character.id, e.x, e.y, battle);
        if (!this.reduced) this.light.strike(...landing(battle, e.x, e.y), e.character.id);
        this.blowAngle = this.skillBlow(e.character.id, battle);
        this.skillSigils(e.character.id, e.x, e.y, battle);
        // First the blow, then its name.
        this.skillBanner = { character: e.character, age: -NAME_AFTER };
        this.addShake(1);
        break;
      case "strike":
        // One hit of a multi-hit burst. Volt's is a fractal bolt, Terra's a falling crystal,
        // Ember's the sun landing: a pillar of fire through the enemy.
        if (e.character.id === "pyro") {
          this.pillar(e.x, battle.groundY, [COLOR.fire, COLOR.fireHi, COLOR.white]);
          this.ring(e.x, e.y, 26, COLOR.fireHi);
          this.ring(e.x, battle.groundY - 2, 40, COLOR.fire);
          this.burst(e.x, e.y, 40, [COLOR.fire, COLOR.fireHi, COLOR.white], 2, 36, -0.01);
          this.addFlash(COLOR.white, 0.55);
          this.addShake(CONFIG.effects.maxShake);
          this.addHitStop(8);
          if (!this.texts.some((t) => t.text === "INFERNO")) {
            this.addText("INFERNO", e.x, Math.max(4, e.y - 30), COLOR.fireHi, 60, SHOUT);
          }
          break;
        }
        if (e.character.id === "geo") {
          this.addSigil("crystal", e.x, e.y + 6, 14, 1, false);
          this.burst(e.x, e.y + 4, 10, [COLOR.stone, COLOR.stoneHi, COLOR.white], 1, 18, 0.02);
          this.addFlash(COLOR.stoneHi, 0.16);
        } else {
          this.addSigil("bolt", e.x, e.y + 6, 14, 1, false);
          this.addColumn(e.x);
          this.burst(e.x, e.y + 4, 10, [COLOR.electroHi, COLOR.white], 1, 18, 0);
          this.addFlash(COLOR.electroHi, 0.22);
        }
        this.addShake(1.5);
        break;
      case "burst":
        // The press: the cut-in, while the world waits (see Abilities.burstPending).
        this.castSteps = CUT_IN_STEPS + 30;
        this.striker = null;
        if (!this.reduced) this.cutIn = { character: e.character, age: 0 };
        // The cut-in shows the name. With reduced motion there is no cut-in, so show it as text.
        if (this.reduced) {
          this.addText(e.character.burstName, e.x, Math.max(6, e.y - 22), hi, 70, SHOUT);
        }
        this.addFlash(hi, 0.2);
        break;
      case "burstLand":
        // The burst takes effect on an open field, after the cut-in.
        this.ring(e.x, e.y, 30, main);
        this.burst(e.x, e.y, 36, [main, hi, COLOR.white], 1.8, 40, 0);
        this.burstLook(e.character.id, e.x, e.y, battle);
        this.burstSigils(e.character.id, e.x, e.y, battle);
        this.addShake(CONFIG.effects.maxShake);
        this.addFlash(hi, 0.3);
        this.addHitStop(3);
        break;
      case "switch":
        this.burst(battle.shrine.x + 18, battle.groundY - 14, 10, [main, hi], 0.5, 18, -0.01);
        break;
    }
  }

  handleBattle(e: BattleEvent, battle: Battle): void {
    if (this.windUp > 0) {
      this.held.push(() => this.handleBattle(e, battle));
      return;
    }
    switch (e.kind) {
      case "damage": {
        const enemy = e.rect;
        const foe = nearestFoe(battle, enemy);
        // The number keeps clear of the picture, which is often wider than the box, but not of all
        // of a wide boss.
        const seen = foeBody(foe);
        const left = Math.max(seen.x, enemy.x - 8);
        const right = Math.min(seen.x + seen.w, enemy.x + enemy.w + 8);
        // A foe that is thrown back leans into the place of its number, which makes room.
        const room = isHardBlow(e.impact.tier, e.heavy ?? false) ? 6 : 0;
        const rect = foe.boss ? frontOf(foe) : { ...enemy, x: left, w: right - left + room };
        this.numbers.hit({ ...e, rect, front: foe.boss });
        // The juice of a hit (game/battle/impact.ts): sparks bounce off the side that was struck, back
        // toward the hero, then a tiny shake and a freeze of a few frames.
        const { impact } = e;
        const hi = e.aura ? AURA_COLOR[e.aura] : COLOR.gold;
        this.spray(
          enemy.x,
          enemy.y + enemy.h * (0.3 + this.rng.next() * 0.4),
          impact.sparks,
          [COLOR.white, COLOR.gold, hi],
          impact.tier === "light" ? 0.9 : 1.6,
        );
        // A blow of an element has a burst or a blast of its own.
        if (impact.tier === "huge" && !e.element)
          this.ring(enemy.x + 1, enemy.y + enemy.h / 2, 10, COLOR.white);
        if (e.element && !e.reaction && isHardBlow(impact.tier, e.heavy ?? false))
          this.addBurst(foe, SOLID_TONE[e.element]);
        this.addShake(impact.shake);
        // A huge blow always freezes; smaller ones wait out the cooldown of the last freeze.
        if (impact.stop > 0 && (this.stopCooldown === 0 || impact.tier === "huge")) {
          this.addHitStop(impact.stop);
          if (!this.reduced) this.stopCooldown = HIT_STOP_COOLDOWN;
        }
        break;
      }
      case "warning": {
        // The enemy is charging an attack: a red pulse, and the name of the attack with the
        // graphics technique behind it.
        const enemy = e.rect;
        this.ring(e.x, e.y, 9, COLOR.red);
        this.burst(e.x, e.y, 5, [COLOR.red, COLOR.white], 0.5, 12, 0);
        const info = ATTACKS[e.attack];
        const foe = nearestFoe(battle, enemy);
        const seen = foe.boss ? foeBody(foe) : enemy;
        // Above the marks over the enemy (its shield's bar and its element badges), or under its
        // feet when it flies too high for that.
        const above = seen.y - (foe.boss ? 21 : 31);
        const y = above >= 10 ? above : foe.boss ? 10 : enemy.y + enemy.h + 9;
        this.addTag(info.name, info.technique, seen.x + Math.min(seen.w / 2, 24), y);
        break;
      }
      case "projectileFired":
        this.burst(e.x, e.y, 6, [COLOR.red, COLOR.white], 0.7, 14, 0);
        break;
      case "heroAttack": {
        // A few sparks in the weapon's element where it was used; more, and a name, for a finisher.
        const [main, hi] = TONE_COLORS[e.weapon.id];
        const count = e.finisher ? 12 : e.weapon.melee ? 5 : 3;
        this.burst(e.x + 2, e.y - 2, count, [main, hi, COLOR.white], e.finisher ? 1 : 0.6, 12, 0);
        if (e.finisher) {
          // On the ground strip under the hero, clear of the enemy's attack labels.
          const name = e.weapon.finisher;
          this.addText(name, e.x, battle.groundY + 2, hi, 40);
          this.addShake(0.6);
        }
        break;
      }
      case "reaction": {
        // Each reaction has a blast of its own (see blast.ts) and its own weight.
        for (const kind of FIELD_ORDER) {
          if (GRID_REACTION_NAMES[kind] !== e.name) continue;
          this.fieldWait[kind] = FIELD_AGAIN;
          this.fieldGap = FIELD_GAP;
        }
        const box = { x: e.x - e.w / 2, y: e.y - e.h / 2, w: e.w, h: e.h };
        const foe = nearestFoe(battle, box);
        this.numbers.word(e.name, foe.boss ? frontOf(foe) : box, foe.boss);
        const seed = this.rng.int(0x40000000);
        if (foe.boss) {
          // On a boss it goes off in the chest of the picture, and fills more of it. On a long one it
          // opens over the back, so that the head stands clear of it.
          const body = foeBody(foe);
          const w = Math.min(body.w, 46);
          const x = body.x + Math.max(w / 2, body.w * 0.37);
          const y = body.y + body.h * (body.w > 52 ? 0.26 : 0.55);
          this.blasts.add(e.name, x, y, w, body.h, seed, true, true);
          // The fire of an explosion there is a wheel of flame behind the shoulders, white where the
          // blow has struck.
          if (e.name === "Overloaded") {
            const [hx, hy] = landing(battle, x, y);
            this.strikes.burst(hx + 9, hy + 5, 25, "pyro", seed % 100000, 8);
          }
          this.light.react(...landing(battle, x, y), REACTION_TONE[e.name]);
        } else {
          // Ice and charged water take the size of the figure, which is often wider than its box.
          const icy = e.name === "Freeze" || e.name === "Shatter" || e.name === "Electro-Charged";
          const at = icy ? foeBody(foe) : box;
          // It is thrown back in the same moment, and what lies around it goes with it.
          const x = at.x + at.w * (e.name === "Electro-Charged" ? 0.8 : icy ? 0.68 : 0.5);
          this.blasts.add(e.name, x, at.y + at.h / 2, at.w, at.h, seed);
          this.light.react(e.x, e.y, REACTION_TONE[e.name]);
        }
        // The frost on the foe breaks into large shards of ice.
        if (e.name === "Shatter") {
          const at = foe.boss ? frontOf(foe) : foeBody(foe);
          this.ice.burst(at.x + at.w * 0.68, at.y + at.h / 2, at.w, at.h, seed, 1.15);
        }
        this.strikes.douse();
        this.addShake(REACTION_SHAKE[e.name]);
        if (e.name === "Overloaded") {
          this.addFlash(COLOR.overloaded, 0.12);
          this.addHitStop(2);
        }
        break;
      }
      case "heroHurt":
        this.burst(e.x, e.y, 12, [COLOR.red, COLOR.white], 1.1, 18, 0.03);
        this.ring(e.x, e.y, 9, COLOR.white);
        this.addShake(1.2);
        break;
      case "hexWarn":
        // The witch takes aim: a purple ring tightens around the hero.
        this.ring(e.x, e.y, 14, COLOR.hex);
        this.burst(e.x, e.y, 8, [COLOR.hex, COLOR.white], 0.6, 16, 0);
        break;
      case "hex":
        this.ring(e.x, e.y, 18, COLOR.hex);
        this.burst(e.x, e.y, 22, [COLOR.hex, COLOR.electroHi, COLOR.white], 1.2, 26, 0);
        this.addText("SEALED", e.x, e.y - 24, COLOR.hex, 70, CALLOUT);
        this.addFlash(COLOR.hex, 0.18);
        this.addShake(1.2);
        break;
      case "armorBroke":
        this.shatter(e.x - e.w / 2, e.y - e.h / 2, e.w, e.h);
        this.burst(e.x, e.y, 26, [COLOR.stone, COLOR.stoneHi, COLOR.white], 1.6, 28, 0.05);
        this.ring(e.x, e.y, Math.round(Math.max(e.w, e.h) * 0.8), COLOR.stoneHi);
        this.addText("SHIELD BROKEN", e.x, e.y - e.h / 2 - 12, COLOR.gold, 70, CALLOUT);
        this.addShake(2);
        this.addHitStop(4);
        break;
      case "healed": {
        // Fire feeds the drake: a green-gold plus instead of a damage number.
        const label = e.amount > 0 ? `+${e.amount}` : "IMMUNE";
        this.addText(label, e.x, e.y - 8, COLOR.fireHi, 40);
        this.burst(e.x, e.y + 4, 6, [COLOR.fire, COLOR.fireHi], 0.6, 16, -0.03);
        break;
      }
      case "split":
        this.burst(e.x, e.y, 24, [COLOR.water, COLOR.waterHi, COLOR.white], 1.4, 26, 0.05);
        this.ring(e.x, e.y, 16, COLOR.waterHi);
        this.addShake(1);
        break;
      case "heroFrozen":
        this.burst(e.x, e.y, 18, [COLOR.ice, COLOR.white, COLOR.waterHi], 1, 22, 0.02);
        this.ring(e.x, e.y, 12, COLOR.ice);
        this.addText("FROZEN", e.x, e.y - 22, COLOR.ice, 55, CALLOUT);
        this.addShake(1.2);
        break;
      case "heroThawed":
        this.burst(e.x, e.y, 16, [COLOR.fire, COLOR.fireHi, COLOR.ice], 1, 20, -0.02);
        this.addText("THAWED", e.x, e.y - 22, COLOR.fireHi, 45, CALLOUT);
        break;
      case "absoluteZero":
        if (e.on) {
          const w = CONFIG.grid.width;
          this.addText("ABSOLUTE ZERO", w / 2, 30, COLOR.ice, 90, SHOUT);
          this.addFlash(COLOR.white, 0.55);
          this.addShake(CONFIG.effects.maxShake);
          this.addHitStop(6);
        } else {
          this.addFlash(COLOR.fireHi, 0.2);
        }
        break;
      case "waterFroze":
        // Painted water freezes and shatters into glittering shards.
        for (let k = 0; k < e.points.length; k += 2) {
          this.burst(e.points[k]!, e.points[k + 1]!, 1, [COLOR.ice, COLOR.white], 0.5, 16, 0.04);
        }
        break;
      case "enemyBlink":
        // A purple puff where the phantom vanishes or appears.
        this.ring(e.x, e.y, e.appear ? 12 : 8, COLOR.electroHi);
        this.burst(e.x, e.y, 16, [COLOR.electro, COLOR.electroHi, COLOR.white], 1.1, 22, 0);
        break;
      case "solidMade": {
        // The drawing snaps into a solid: a ring, sparks in its element, and its name and technique.
        const [main, hi] = TONE_COLORS[SOLID_TONE[e.element]];
        this.ring(e.x, e.y, 14, hi);
        this.burst(e.x, e.y, 18, [main, hi, COLOR.white], 1.1, 24, 0.01);
        const info = SOLIDS[e.solid];
        const label = `${info.name} - ${info.technique}`;
        this.addText(label, e.x, battle.groundY + 2, hi, 55);
        this.addShake(0.5);
        break;
      }
      case "solidHit":
        if (e.solid === "slash") {
          // The cut lands: a bright spray and a small jolt.
          this.burst(e.x, e.y, 16, [COLOR.white, COLOR.gold], 1.4, 16, 0);
          this.ring(e.x, e.y, 9, COLOR.white);
          this.addShake(1);
          this.addHitStop(1);
        } else if (e.solid === "mirror") {
          // A shot turned around: a ring of light where it met the mirror.
          this.burst(e.x, e.y, 10, [COLOR.white, COLOR.electroHi], 1, 14, 0);
          this.ring(e.x, e.y, 6, COLOR.white);
        } else {
          this.burst(e.x, e.y, 6, [COLOR.white, COLOR.stoneHi], 0.8, 12, 0.02);
        }
        break;
      case "solidBroke":
        this.burst(e.x, e.y, 16, [COLOR.stone, COLOR.stoneHi, COLOR.white], 1, 24, 0.05);
        if (e.solid === "cube") this.addShake(0.8);
        break;
      case "shotStopped":
        if (e.by === "fire") {
          // Burned up in the flames: embers fly and a small ring of heat.
          this.burst(e.x, e.y, 12, [COLOR.fire, COLOR.fireHi, COLOR.white], 1, 18, -0.03);
          this.ring(e.x, e.y, 5, COLOR.fireHi);
        } else if (e.by === "ice") {
          // Frozen in the air: it turns to ice and falls in shards.
          this.shards(e.x, e.y, 8);
          this.ring(e.x, e.y, 5, COLOR.iceHi);
        } else {
          // A bolt from the spark to the shot (midpoint displacement), and a pop where it hits.
          this.zaps.push({
            path: lightningPath([e.fromX, e.fromY], [e.x, e.y], () => this.rng.next(), 0.35, 3),
            age: 0,
          });
          this.burst(e.x, e.y, 10, [COLOR.electro, COLOR.electroHi, COLOR.white], 1.1, 14, 0);
          this.ring(e.x, e.y, 4, COLOR.electroHi);
        }
        this.addShake(0.4);
        break;
      case "shotLanded":
        if (e.style === "arrow") {
          // Tide Bow: ripples spread from where the arrow landed (two midpoint circles).
          this.ring(e.x, e.y, 7, COLOR.waterHi);
          this.ring(e.x, e.y, 4, COLOR.white);
          this.burst(e.x, e.y, 6, [COLOR.water, COLOR.waterHi], 0.8, 12, 0.06);
        }
        break;
      case "projectileBlocked":
        this.burst(
          e.x,
          e.y,
          10,
          e.on === "water"
            ? [COLOR.steam, COLOR.water, COLOR.waterHi]
            : [COLOR.stone, COLOR.stoneHi, COLOR.red],
          0.9,
          20,
          0.04,
        );
        this.addShake(0.8);
        break;
      case "shrineHit":
        this.burst(
          battle.shrine.x + battle.shrine.w / 2,
          battle.shrine.y + battle.shrine.h / 2,
          14,
          [COLOR.red, COLOR.white],
          1,
          24,
          0.03,
        );
        this.addShake(2);
        this.addFlash(COLOR.red, 0.25);
        this.addText(
          `-${Math.round(e.amount)}`,
          battle.shrine.x + battle.shrine.w / 2,
          battle.shrine.y - 6,
          COLOR.red,
          50,
          CALLOUT,
        );
        break;
      case "enemyDefeated": {
        // The killing blow freezes a little longer, and the body breaks into chunks that fall.
        // The last enemy of a wave (and a boss above all) gets the biggest send-off.
        const enemy = e;
        const big = e.boss ? 2 : e.last ? 1 : 0.6;
        this.addHitStop(e.boss ? 12 : e.last ? 6 : 4);
        this.shatter(enemy.x, enemy.y, enemy.w, enemy.h);
        if (e.boss) this.shatter(enemy.x, enemy.y, enemy.w, enemy.h);
        this.ring(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, Math.round(18 * big), COLOR.white);
        this.burst(
          enemy.x + enemy.w / 2,
          enemy.y + enemy.h / 2,
          Math.round(40 * big),
          [COLOR.electro, COLOR.white, COLOR.fireHi],
          1.8,
          36,
          0.01,
        );
        this.addShake(2 * Math.min(1.5, big));
        this.addFlash(COLOR.white, e.boss ? 0.6 : 0.35 * Math.min(1, big));
        break;
      }
      case "bossUltimate": {
        // The boss's ultimate: its own cut-in (or a big label with reduced motion).
        if (this.reduced) {
          const t = `ULTIMATE ${e.name.toUpperCase()}`;
          this.addText(t, e.x, 6, COLOR.red, 80, SHOUT);
        } else {
          this.bossCut = { enemy: e.enemy, name: e.name, age: 0 };
        }
        this.ring(e.x, e.y, 30, COLOR.red);
        this.addShake(2.5);
        this.addFlash(COLOR.red, 0.3);
        break;
      }
      case "enemyBurst": {
        // The enemy announces its burst: a red ring, its name big over it, and a rumble.
        const r = e.rect;
        this.ring(e.x, e.y, Math.round(Math.max(r.w, r.h) * 0.9), COLOR.red);
        this.ring(e.x, e.y, Math.round(Math.max(r.w, r.h) * 0.5), COLOR.white);
        this.burst(e.x, e.y, 24, [COLOR.red, COLOR.white, COLOR.gold], 1.4, 30, 0);
        const title = `${e.boss ? "BOSS " : ""}BURST`;
        const by = Math.max(12, r.y - 17);
        this.addText(title, e.x, by, COLOR.red, 80, CALLOUT);
        this.addText(e.name.toUpperCase(), e.x, by + GLYPH_HEIGHT * CALLOUT + 1.5, COLOR.gold, 80);
        this.addShake(1.4);
        this.addFlash(COLOR.red, 0.15);
        break;
      }
      case "shock": {
        // One Electro-Charged shock: a crackle of sparks over the enemy, and the ring of charged water
        // stands around it again for a moment.
        this.burst(e.x, e.y, 8, [COLOR.electro, COLOR.electroHi, COLOR.white], 0.9, 12, 0);
        const foe = nearestFoe(battle, { x: e.x - e.w / 2, y: e.y - e.h / 2, w: e.w, h: e.h });
        const at = foeBody(foe);
        const w = foe.boss ? Math.min(at.w, 46) : at.w;
        const seed = this.rng.int(0x40000000);
        this.blasts.add("Electro-Charged", at.cx, at.cy, w, at.h, seed, foe.boss, false, 14);
        this.addShake(0.4);
        break;
      }
      case "blast": {
        // A sphere bursts: a ring as wide as the blast, debris in its element, a shake and a freeze.
        const hi = e.element === "geo" ? COLOR.stoneHi : AURA_COLOR[e.element];
        this.ring(e.x, e.y, e.r, COLOR.white);
        this.ring(e.x, e.y, Math.round(e.r * 0.6), hi);
        this.burst(e.x, e.y, 30, [hi, COLOR.white, COLOR.gold], 1.7, 26, 0.03);
        this.addShake(1.6);
        this.addHitStop(3);
        this.addFlash(hi, 0.18);
        break;
      }
      case "parryStart":
        // The guard goes up: a faint arc in front of the hero.
        this.addSigil("guard", e.x + 5, e.y, 14, 1, false);
        break;
      case "opening": {
        // The enemy's combo is done: it is open, so this is the time to strike back.
        this.ring(e.x, e.y + e.rect.h / 2, Math.max(e.rect.w, e.rect.h) / 2 + 4, COLOR.gold);
        // Beside the enemy, on the hero's side: above it are the element badge and attack names.
        // A boss has its numbers before its face, and the lines under its bar above that, so the
        // word stands under its breast, clear of the blow.
        const foe = nearestFoe(battle, e.rect);
        const body = foe.boss ? foeBody(foe) : e.rect;
        const [x, y] = foe.boss
          ? [body.x + 6, Math.min(battle.groundY - 9, body.y + body.h + 14)]
          : [body.x, e.y + e.rect.h / 2 - 3];
        this.addText("OPEN", x - textWidth("OPEN", LABEL) / 2 - 3, y, COLOR.gold, 60);
        break;
      }
      case "parried":
        // A clean parry: a bright arc, a burst of gold, a short freeze, and the word.
        this.addSigil("guard", e.x, e.y, 20, 1.4, true);
        this.ring(e.x, e.y, e.guardBreak ? 18 : 11, COLOR.white);
        this.burst(e.x, e.y, e.guardBreak ? 26 : 14, [COLOR.gold, COLOR.white], 1.5, 18, 0);
        this.addText(
          e.guardBreak ? "GUARD BREAK" : "PARRY",
          e.x,
          Math.max(4, e.y - 16),
          COLOR.gold,
          50,
          CALLOUT,
        );
        this.addFlash(COLOR.white, e.guardBreak ? 0.35 : 0.2);
        this.addShake(e.guardBreak ? 2 : 1);
        this.addHitStop(e.guardBreak ? 7 : 4);
        break;
      case "bodyAttack":
        // A body attack is about to land: dust kicks up where the enemy pushes off.
        this.burst(e.x, e.rect.y + e.rect.h, 10, [COLOR.dust, COLOR.red], 0.8, 18, 0.03);
        this.ring(e.x, e.rect.y + e.rect.h / 2, 8, COLOR.red);
        break;
      case "wallSplat":
        // A rush or dive into a wall: the enemy bounces off, dazed.
        this.burst(e.x, e.y, 18, [COLOR.dust, COLOR.stoneHi, COLOR.white], 1.3, 22, 0.05);
        this.ring(e.x, e.y, 10, COLOR.white);
        this.addText("STUNNED", e.x, Math.max(4, e.y - 18), COLOR.white, 45);
        this.addShake(1.6);
        this.addHitStop(3);
        break;
      case "flashStep":
        this.ghosts.push({ kind: e.enemy, x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, age: 0 });
        this.burst(e.x0, e.y0 + 8, 8, [COLOR.white, COLOR.dust], 1, 14, 0.02);
        this.ring(e.x1, e.y1, 12, COLOR.white);
        this.addShake(0.6);
        break;
      case "signature":
        this.signatureLook(e.attack, e.x, e.y, e.w);
        break;
      case "signatureBroken": {
        // The player found the answer: a gold ring and a word for what they did.
        const [word, color] = BROKEN_WORD[e.attack];
        if (!this.texts.some((t) => t.text === word && t.age < 30)) {
          this.addText(word, e.x, Math.max(20, e.y - 18), color, 60, CALLOUT);
        }
        this.ring(e.x, e.y, 16, COLOR.gold);
        this.burst(e.x, e.y, 16, [color, COLOR.gold, COLOR.white], 1.3, 22, 0.01);
        this.addShake(0.8);
        break;
      }
      case "runeErupt":
        // A rune breaks open: a column of violet light over its whole width.
        for (let x = e.x0; x <= e.x1; x += 2) {
          this.column(x, e.y - 30 - this.rng.int(8), e.y, [COLOR.hex, COLOR.white, COLOR.hex]);
        }
        this.ring((e.x0 + e.x1) / 2, e.y - 4, 12, COLOR.hex);
        this.addShake(1.4);
        break;
      default:
        break;
    }
  }

  /** A signature attack lands (gfx/hazards.ts draws the attack itself). */
  private signatureLook(attack: SignatureAttack, x: number, y: number, w: number): void {
    switch (attack) {
      case "thunder":
        this.burst(x, y - 2, 16, [COLOR.electro, COLOR.electroHi, COLOR.white], 1.5, 20, 0.03);
        this.ring(x, y - 1, 14, COLOR.electroHi);
        this.addFlash(COLOR.electroHi, 0.28);
        this.addShake(1.8);
        break;
      case "quake":
        this.burst(x, y - 3, 14, [COLOR.stone, COLOR.dust, COLOR.fireHi], 1.7, 30, 0.07);
        this.addShake(CONFIG.effects.maxShake);
        this.addHitStop(3);
        break;
      case "scorch":
        this.burst(x, y - 4, 12, [COLOR.fire, COLOR.fireHi, COLOR.white], 1.1, 26, -0.02);
        this.ring(x, y - 2, w + 5, COLOR.fireHi);
        this.addShake(1);
        break;
      case "flash":
        this.burst(x, y, 10, [COLOR.white, COLOR.electroHi], 1.7, 12, 0);
        this.addShake(1);
        this.addHitStop(2);
        break;
      case "tide":
        this.burst(x, y, 34, [COLOR.water, COLOR.waterHi, COLOR.white], 1.9, 34, 0.06);
        this.addShake(2.4);
        break;
      case "erase":
        this.burst(x, y, 22, [COLOR.red, COLOR.white, COLOR.dust], 1.5, 26, 0.03);
        this.addShake(1.8);
        break;
      case "thread":
        this.ring(x, y, 16, COLOR.hex);
        this.burst(x, y, 16, [COLOR.hex, COLOR.white], 1.2, 22, 0);
        this.addShake(1.4);
        break;
      case "snap":
        this.shards(x, y - 6, 12);
        this.ring(x, y - 6, w + 6, COLOR.iceHi);
        this.addFlash(COLOR.ice, 0.14);
        this.addShake(1.4);
        break;
    }
  }

  /** Ice breaking: small light chunks thrown out, then falling. */
  private shards(x: number, y: number, amount: number): void {
    for (let i = 0; i < amount; i++) {
      const a = this.rng.next() * Math.PI * 2;
      const sp = 0.5 + this.rng.next() * 1.1;
      this.spawn(
        x,
        y,
        Math.cos(a) * sp,
        Math.sin(a) * sp - 0.6,
        24 + this.rng.int(14),
        this.rng.chance(0.5) ? COLOR.iceHi : this.rng.chance(0.5) ? COLOR.iceMain : COLOR.white,
        0.07,
        this.rng.chance(0.4) ? 2 : 1,
      );
    }
  }

  /** A pillar of fire from the ground up to the top of the field. */
  private pillar(x: number, ground: number, colors: readonly string[]): void {
    for (let i = 0; i < 80; i++) {
      this.spawn(
        x + (this.rng.next() - 0.5) * 16,
        ground - this.rng.next() * ground,
        (this.rng.next() - 0.5) * 0.25,
        -0.8 - this.rng.next() * 1.4,
        36 + this.rng.int(20),
        colors[this.rng.int(colors.length)]!,
        -0.01,
        this.rng.chance(0.4) ? 2 : 1,
      );
    }
  }

  // Building blocks ----------------------------------------------------------------------------

  /** Sprays particles in all directions. Speed is the max cells per step. */
  burst(
    x: number,
    y: number,
    amount: number,
    colors: readonly string[],
    speed: number,
    life: number,
    gravity: number,
  ): void {
    for (let i = 0; i < amount; i++) {
      const angle = this.rng.next() * Math.PI * 2;
      const s = speed * (0.35 + this.rng.next() * 0.65);
      this.spawn(
        x,
        y,
        Math.cos(angle) * s,
        Math.sin(angle) * s,
        life * (0.6 + this.rng.next() * 0.4),
        colors[this.rng.int(colors.length)]!,
        gravity,
        this.rng.chance(0.25) ? 2 : 1,
      );
    }
  }

  /**
   * Impact sparks: a fan that bounces off the point that was struck, up and back toward the hero
   * on the left (flying right they would vanish against the enemy while it flashes white). Fast
   * and short-lived, so they read as a hit, not as smoke.
   */
  private spray(
    x: number,
    y: number,
    amount: number,
    colors: readonly string[],
    speed: number,
  ): void {
    for (let i = 0; i < amount; i++) {
      // Centered up and to the left, spread over 110 degrees.
      const angle = Math.PI + 0.5 + (this.rng.next() - 0.5) * 1.9;
      const s = speed * (0.5 + this.rng.next() * 0.5);
      this.spawn(
        x,
        y,
        Math.cos(angle) * s,
        Math.sin(angle) * s,
        8 + this.rng.int(8),
        colors[this.rng.int(colors.length)]!,
        0.05,
        i < 2 ? 2 : 1,
      );
    }
  }

  /** The defeated enemy bursts into square chunks of its own colors, which fall to the ground. */
  private shatter(x: number, y: number, w: number, h: number): void {
    const colors = [COLOR.electro, COLOR.electroHi, COLOR.white];
    for (let i = 0; i < 18; i++) {
      const px = x + this.rng.next() * w;
      const py = y + this.rng.next() * h;
      // Each chunk flies out from the middle, faster the farther out it started.
      const dx = (px - (x + w / 2)) / (w / 2);
      const dy = (py - (y + h / 2)) / (h / 2);
      this.spawn(
        px,
        py,
        dx * 1.1 + (this.rng.next() - 0.5) * 0.6,
        dy * 0.6 - 0.9 - this.rng.next() * 0.6,
        40 + this.rng.int(20),
        colors[this.rng.int(colors.length)]!,
        0.06,
        this.rng.chance(0.4) ? 3 : 2,
      );
    }
  }

  /**
   * How the weapon is held in a skill's blow: Terra's maul is slammed down, Volt's staff is thrust
   * upright, Marin's pistol and Rime's lance point at the foe, and Ember swings her sword over her head (flameSwing).
   */
  private skillBlow(id: CharacterId, battle: Battle): number {
    const [hx, hy] = this.strikingHand(id, battle);
    const r = battle.enemy.rect;
    const S = CONFIG.grid.renderScale;
    const aim = Math.atan2((r.y + r.h / 2) * S - hy, (r.x + r.w / 2) * S - hx);
    switch (id) {
      case "pyro":
        this.flameSwing(battle);
        this.kindle.light(battle.enemy.rect);
        return 0.35;
      case "geo":
        return 0.45;
      case "electro":
        return -1.1;
      default:
        return Math.max(-0.7, Math.min(0.3, aim));
    }
  }

  /** The weapon hand in a lunge, in canvas pixels. */
  private strikingHand(id: CharacterId, battle: Battle): [number, number] {
    const S = CONFIG.grid.renderScale;
    const [px, py] = handOf(id, "strike", false, 0);
    const { hero, groundY } = battle;
    return [Math.round(hero.x) * S + px, (groundY - HERO_HEIGHT - Math.round(hero.lift)) * S + py];
  }

  /**
   * Ember's Flame Arc (see flameswing.ts): a swing over her head that opens out into a wave of fire
   * and comes down on the foe.
   */
  private flameSwing(battle: Battle): void {
    this.strikes.cut((this.laid ?? this.layCut(battle)).done());
    this.laid = null;
  }

  /** The fire of the cut that would reach the foe now, and the angle at which her blade starts it. */
  private layCut(battle: Battle): Laying {
    const S = CONFIG.grid.renderScale;
    const { hero, groundY } = battle;
    const body = foeBody(battle.enemy);
    const [sx, sy] = cutShoulder();
    const x = Math.round(hero.x) * S + sx;
    const y = (groundY - HERO_HEIGHT - Math.round(hero.lift)) * S + sy;
    const tx = (body.w > 36 ? body.x + 18 : body.cx + 2) * S;
    const ty = (body.cy + body.h * (body.w > 36 ? 0.05 : 0.2)) * S;
    // A foe close by gets a wide swing around her.
    const x1 = Math.max(tx, x + 120);
    const width = Math.min(66, Math.max(48, Math.hypot(x1 - x, ty - y) * 0.145));
    // It starts at the blade, which she holds out to where it goes.
    this.aim = aimAt(Math.atan2(ty - y, x1 - x));
    const path = pathTo(x, y, ARM + SWORD_LENGTH * 0.25, x1, ty);
    return this.strikes.lay(path, width, this.rng.int(100000));
  }

  /** The key of its blow the hero is in, or null. */
  get swing(): Blow | null {
    const who = this.striker;
    if (who === null || (this.windUp === 0 && this.castSteps === 0)) return null;
    const step = this.windUp > 0 ? "wind" : blowStep(BLOW_STEPS - this.castSteps);
    return { who, step, aim: this.aim };
  }

  /** Each character's skill has its own shape and color. */
  private skillLook(id: CharacterId, x: number, y: number, battle: Battle): void {
    switch (id) {
      case "pyro": // a sweeping flame arc: sparks shoot sideways with a little lift
        for (let i = 0; i < 22; i++) {
          const dir = this.rng.chance(0.5) ? 1 : -1;
          this.spawn(
            x + (this.rng.next() - 0.5) * 10,
            y + (this.rng.next() - 0.5) * 8,
            dir * (0.8 + this.rng.next() * 1.2),
            -0.3 - this.rng.next() * 0.4,
            26,
            this.rng.chance(0.5) ? COLOR.fireHi : COLOR.fire,
            0.03,
            this.rng.chance(0.3) ? 2 : 1,
          );
        }
        break;
      case "hydro": // drops around the torrent (see skillshapes.ts)
        for (let i = 0; i < 24; i++) {
          this.spawn(
            x + (this.rng.next() - 0.5) * 26,
            -this.rng.next() * 20,
            0,
            1.2 + this.rng.next() * 0.6,
            70,
            this.rng.chance(0.5) ? COLOR.waterHi : COLOR.water,
            0.02,
            1,
          );
        }
        break;
      case "geo": // dust at the base and crystal glints rising along the pillar
        this.burst(
          x,
          battle.groundY - 1,
          16,
          [COLOR.stone, "#a08060", COLOR.stoneHi],
          0.7,
          26,
          0.04,
        );
        for (let i = 0; i < 10; i++) {
          this.spawn(
            x + (this.rng.next() - 0.5) * 6,
            y + 18 - i * 3,
            0,
            -0.25,
            40,
            COLOR.stoneHi,
            0,
            1,
          );
        }
        break;
      case "electro": // the bolt itself is a sign (see sigils.ts): here, its sparks where it lands
        this.burst(
          ...landing(battle, x, y),
          12,
          [COLOR.electroHi, COLOR.white, COLOR.electro],
          1.6,
          18,
          0.02,
        );
        this.addColumn(x);
        this.addFlash(COLOR.electroHi, 0.18);
        break;
      case "cryo": {
        // Frost runs along the ground from Rime to the enemy, the cluster (see skillshapes.ts) throws
        // off a spray of shards, and the wall by her side sparkles as it rises.
        const g = battle.groundY;
        const from = battle.hero.centerX + 14;
        for (let i = 0; i <= 24; i++) {
          const fx = from + ((x - from) * i) / 24;
          this.spawn(
            fx,
            g - 1,
            0,
            -0.15 - this.rng.next() * 0.2,
            18 + i,
            i & 1 ? COLOR.iceHi : COLOR.white,
            0,
            1,
          );
        }
        this.shards(x, g - 2, 22);
        this.shards(from, g - 4, 8);
        this.burst(x, y, 18, [COLOR.iceMain, COLOR.iceHi, COLOR.white], 1.1, 28, -0.02);
        this.addFlash(COLOR.iceHi, 0.22);
        this.addShake(1.5);
        if (battle.enemy.frozen > 0)
          this.addText("PINNED", x, Math.max(4, y - 26), COLOR.iceHi, 50);
        break;
      }
    }
  }

  /** Each burst also leaves its own lasting look on top of the cut-in. */
  private burstLook(id: CharacterId, x: number, y: number, battle: Battle): void {
    const w = this.width;
    switch (id) {
      case "pyro": {
        // A sun swells over the enemy (the sigil), with a halo of fire around Ember below it.
        const h = battle.hero;
        const hx = h.centerX;
        const hy = battle.groundY - 12;
        this.addSigil("sun", x, y, 50, 1, true);
        this.ring(hx, hy, 16, COLOR.fireHi);
        for (let i = 0; i < 36; i++) {
          // Embers spaced around a circle behind the hero, drifting up: the halo.
          const a = (i / 36) * Math.PI * 2;
          this.spawn(
            hx + Math.cos(a) * 11,
            hy - 4 + Math.sin(a) * 11,
            Math.cos(a) * 0.15,
            -0.3 - this.rng.next() * 0.3,
            40 + this.rng.int(20),
            this.rng.chance(0.4) ? COLOR.fireHi : COLOR.fire,
            -0.004,
            this.rng.chance(0.3) ? 2 : 1,
          );
        }
        for (let i = 0; i < 30; i++) {
          // Heat drawn up into the sun.
          this.spawn(
            x + (this.rng.next() - 0.5) * 50,
            y + 20 + this.rng.next() * 20,
            0,
            -0.5 - this.rng.next() * 0.5,
            30,
            this.rng.chance(0.5) ? COLOR.fireHi : COLOR.fire,
            -0.01,
            1,
          );
        }
        this.addFlash(COLOR.fireHi, 0.35);
        break;
      }
      case "hydro": // rain streaks across the whole field for a while
        for (let i = 0; i < 90; i++) {
          this.spawn(
            this.rng.next() * w,
            -this.rng.next() * 140,
            -0.15,
            1.6 + this.rng.next() * 0.6,
            120,
            this.rng.chance(0.4) ? COLOR.waterHi : COLOR.water,
            0,
            1,
          );
        }
        break;
      case "geo": // a golden ring around the shrine and floating shards
        this.ring(
          battle.shrine.x + battle.shrine.w / 2,
          battle.groundY - battle.shrine.h / 2,
          28,
          COLOR.stoneHi,
        );
        this.burst(
          battle.shrine.x + battle.shrine.w / 2,
          battle.groundY - battle.shrine.h / 2,
          30,
          [COLOR.stone, COLOR.stoneHi, COLOR.white],
          1,
          50,
          -0.01,
        );
        break;
      case "electro": // sparks crackling over the enemy while the storm builds
        this.burst(x, y - 10, 30, [COLOR.electro, COLOR.electroHi, COLOR.white], 1.4, 30, 0);
        break;
      case "cryo": // snow over the whole field, and every enemy turns to ice
        for (let i = 0; i < 110; i++) {
          this.spawn(
            this.rng.next() * w,
            -this.rng.next() * 100,
            (this.rng.next() - 0.5) * 0.3,
            0.4 + this.rng.next() * 0.5,
            150,
            this.rng.chance(0.5) ? COLOR.white : COLOR.iceHi,
            0,
            this.rng.chance(0.3) ? 2 : 1,
          );
        }
        for (const foe of battle.alive) {
          const r = foe.rect;
          this.shards(r.x + r.w / 2, r.y + r.h / 2, 14);
          this.addSigil("flake", r.x + r.w / 2, r.y + r.h / 2, 50, 1, false);
        }
        this.addFlash(COLOR.iceHi, 0.4);
        this.addHitStop(5);
        break;
    }
  }

  addSigil(kind: SigilKind, x: number, y: number, life: number, scale: number, big: boolean): void {
    if (this.sigils.length > 24) this.sigils.shift();
    this.sigils.push({ kind, x, y, age: 0, life, scale, big, seed: this.rng.int(100000) });
  }

  /** The burst behind an enemy at a heavy blow, in the tones of the element (see strike.ts). */
  private addBurst(enemy: Enemy, tone: CharacterId): void {
    // A skill with a great shape of its own needs no wheel of flame behind the foe.
    if (SHAPED.has(tone) && this.shapes.fresh) return;
    const body = foeBody(enemy);
    // Behind the middle of its body, which the blow has just pushed back; on a wide boss, behind the
    // side that was struck.
    const x = (body.w > 36 ? body.x + 16 : body.cx) + Math.min(3, enemy.knock * 0.35);
    const y = (body.cy + body.y + body.h / 2) / 2;
    const reach = Math.max(body.w, body.h) / 2 + 8;
    // The white heart lies where the blow lands: on a small foe at its near side, never behind it.
    const heart = enemy.boss ? 0 : body.w * 0.42;
    // It flies on the way the blow went. A bolt comes from above, and a boss would hide it.
    const aimed = !enemy.boss && tone !== "electro";
    this.strikes.burst(x, y, reach, tone, this.rng.int(100000), heart, aimed);
  }

  /** The signature picture of a skill: one technique per character. */
  private skillSigils(id: CharacterId, x: number, y: number, battle: Battle): void {
    switch (id) {
      case "geo": {
        // A fang over each of the four spikes on the field, and the greatest under the foe.
        const from = battle.shrine.x + battle.shrine.w + 12;
        const to = battle.enemy.rect.x - 8;
        this.strikes.quiet(id);
        const feet = [0, 1, 2, 3].map((k) => Math.round(from + ((to - from) * k) / 3));
        this.shapes.fangs(feet, battle.groundY, this.rng.int(100000));
        this.riseUnder(battle, true);
        break;
      }
      case "cryo":
        this.strikes.quiet(id);
        this.riseUnder(battle, false);
        break;
      case "hydro": {
        this.strikes.quiet(id);
        const bodies = battle.alive.map(foeBody);
        const at = bodies.map((b) => (b.w > 52 ? b.x + b.w * 0.37 : b.cx));
        const half = Math.max(...bodies.map((b) => Math.min(b.w, 40) / 2));
        this.shapes.downpour(at, half, battle.groundY, this.rng.int(100000));
        this.addSigil("ripples", x, y, 34, 1, false);
        break;
      }
      case "electro":
        this.addSigil("bolt", ...landing(battle, x, y), 16, 1, false);
        break;
      case "pyro":
        this.addBurst(battle.enemy, id);
        break;
      default:
        this.addSigil(SIGIL_OF[id], x, y, 34, 1, false);
    }
  }

  /** Stone or ice bursts out of the ground beneath the foe in focus and stands up behind it. */
  private riseUnder(battle: Battle, stone: boolean): void {
    const body = foeBody(battle.enemy);
    const x = body.w > 52 ? body.x + body.w * 0.37 : body.cx;
    // Past the head of a foe on the ground, and up to the heart of one that flies.
    const top = Math.min(body.y - 8, body.y + body.h * 0.5 - 14);
    const height = Math.max(50, Math.min(64, battle.groundY - top));
    this.shapes.cluster(stone, x, battle.groundY, height, this.rng.int(100000));
  }

  /** The bigger version for a burst. */
  private burstSigils(id: CharacterId, x: number, y: number, battle: Battle): void {
    switch (id) {
      case "geo":
        this.addSigil(
          "orbit",
          battle.shrine.x + battle.shrine.w / 2,
          battle.groundY - battle.shrine.h / 2,
          70,
          1,
          true,
        );
        break;
      case "hydro":
        this.addSigil("ripples", this.width / 2, 40, 60, 1.6, true);
        break;
      case "electro":
        for (const dx of [-14, 0, 14]) this.addSigil("bolt", x + dx, y, 22, 1, true);
        break;
      case "pyro":
        break; // the sun (see burstLook)
      default:
        this.addSigil(SIGIL_OF[id], x, y, 56, 1.6, true);
    }
  }

  private addColumn(x: number): void {
    this.columns.push({ x: Math.round(x), left: COLUMN_STEPS });
  }

  /** How the flames of Flame Arc catch on a foe. */
  readonly kindle = new Kindle();

  /** Whether an Electro cell in this column belongs to a bolt that is already painted. */
  isBoltColumn(x: number): boolean {
    for (const c of this.columns) if (Math.abs(x - c.x) <= 6) return true;
    return false;
  }

  /** A vertical line of sparks, used for lightning. */
  private column(x: number, top: number, bottom: number, colors: readonly string[]): void {
    for (let y = top; y < bottom; y += 2) {
      this.spawn(
        x + this.rng.int(3) - 1,
        y,
        (this.rng.next() - 0.5) * 0.2,
        0,
        10 + this.rng.int(8),
        colors[this.rng.int(colors.length)]!,
        0,
        1,
      );
    }
  }

  /** Tiny sparkles where the brush just painted. */
  paintSparkle(x: number, y: number, element: CharacterId): void {
    if (!this.rng.chance(0.5)) return;
    const [main, hi] = TONE_COLORS[element];
    this.spawn(
      x + this.rng.int(5) - 2,
      y + this.rng.int(5) - 2,
      (this.rng.next() - 0.5) * 0.4,
      -0.2 - this.rng.next() * 0.3,
      16,
      this.rng.chance(0.5) ? hi : main,
      0.01,
      1,
    );
  }

  /** Gold and cream confetti over the whole field, for a cleared level. */
  celebrate(): void {
    const w = this.width;
    for (let i = 0; i < 80; i++) {
      this.spawn(
        this.rng.next() * w,
        -this.rng.next() * 60,
        (this.rng.next() - 0.5) * 0.4,
        0.5 + this.rng.next() * 0.6,
        150,
        [COLOR.gold, COLOR.white, COLOR.fireHi, COLOR.waterHi][this.rng.int(4)]!,
        0.004,
        this.rng.chance(0.3) ? 2 : 1,
      );
    }
    this.addFlash(COLOR.gold, 0.25);
  }

  /** A slow floating spark, used for ambience. */
  mote(x: number, y: number, color: string): void {
    this.spawn(
      x,
      y,
      (this.rng.next() - 0.5) * 0.08,
      -0.05 - this.rng.next() * 0.08,
      260,
      color,
      0,
      // Mostly a single pixel, so it reads as dust in the air.
      this.rng.chance(0.25) ? 1 : 0,
    );
  }

  private spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    color: string,
    gravity: number,
    size: number,
  ): void {
    if (this.count >= this.max) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.gravity[i] = gravity;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.color[i] = idx(color);
    this.size[i] = size;
  }

  /**
   * What a clean drawing did to the ink, under the drawing: "INK +2" in gold when it gave ink back,
   * "INK -20" when it cost some (still far less than painting it would have).
   */
  inkChange(amount: number, x: number, y: number): void {
    const text = `INK ${amount >= 0 ? "+" : ""}${amount}`;
    const top = Math.max(4, Math.min(CONFIG.grid.height - 7, Math.round(y)));
    this.addText(text, x, top, amount >= 0 ? COLOR.gold : COLOR.waterHi, 45);
  }

  /** A short note where a drawing failed to become a solid (no ink, or drawn too soon). */
  crumble(cells: readonly number[]): void {
    // Old stone falling apart: dust from every few cells (x, y pairs).
    for (let k = 0; k < cells.length; k += 12) {
      this.burst(cells[k]!, cells[k + 1]!, 2, [COLOR.stone, COLOR.stoneHi], 0.35, 22, 0.06);
    }
  }

  /** A short note over a drawing that did not work. */
  refuse(text: string, x: number, y: number): void {
    this.addText(text, x, Math.max(4, Math.round(y) - 3), COLOR.white, 40);
  }

  /**
   * The fusion: a finished drawing flows into its middle, and the clean shape the game recognized
   * pops over it with a check mark and shrinks into the solid. `path` is where the stroke went.
   */
  fuse(shape: Recognized, path: readonly { x: number; y: number }[], element: SolidElement): void {
    const [main, hi] = TONE_COLORS[SOLID_TONE[element]];
    this.fusions.push({ ...shape, age: 0, main, hi });
    const every = Math.max(1, Math.floor(path.length / 30));
    for (let i = 0; i < path.length; i += every) {
      const p = path[i]!;
      const life = 14 + (i % 6);
      this.spawn(
        p.x,
        p.y,
        (shape.cx - p.x) / life,
        (shape.cy - p.y) / life,
        life,
        i % 3 === 0 ? COLOR.white : i % 2 ? hi : main,
        0,
        1,
      );
    }
    // Two rings race out from the middle and gold sparks fly: the drawing was read right.
    this.ring(shape.cx, shape.cy, Math.max(shape.w, shape.h) * 0.9 + 6, COLOR.white);
    this.ring(shape.cx, shape.cy, Math.max(shape.w, shape.h) * 0.6 + 4, hi);
    this.burst(shape.cx, shape.cy, 14, [COLOR.gold, COLOR.white, hi], 1.3, 20, 0.02);
    this.addFlash(hi, 0.22);
    this.addShake(0.6);
    this.addHitStop(2);
  }

  ring(x: number, y: number, maxRadius: number, color: string): void {
    this.rings.push({ x, y, radius: 1, maxRadius, color });
  }

  /**
   * Names the hero who just stepped in, with their element and weapon, over their head. This is
   * the small caption that keeps a new player from wondering who is who.
   */
  introduce(character: Character, battle: Battle): void {
    const [, hi] = TONE_COLORS[character.id];
    const weapon = character.weapon;
    const line = `${character.elementName} ${weapon.name}`;
    const x = battle.hero.centerX;
    this.addText(character.name, x, battle.groundY - 32, COLOR.white, 70);
    this.addText(line, x, battle.groundY - 32 + GLYPH_HEIGHT * LABEL + 1.5, hi, 70);
  }

  /** A label centered on x, kept on the screen. `size` is LABEL unless the moment is bigger. */
  addText(text: string, x: number, y: number, color: string, life = 42, size = LABEL): void {
    const half = textWidth(text, size) / 2;
    x = Math.max(half + 2, Math.min(CONFIG.grid.width - half - 2, x));
    y = Math.min(y, LABEL_FLOOR - GLYPH_HEIGHT * size);
    // Stack on top of recent labels at the same spot instead of drawing over them.
    let ty = y;
    for (let tries = 0; tries < 4; tries++) {
      const clash = this.texts.find(
        (t) =>
          t.age < 30 &&
          Math.abs(t.x - x) < half + textWidth(t.text, t.size) / 2 + 2 &&
          Math.abs(t.y - ty) < GLYPH_HEIGHT * Math.max(size, t.size) + 1.5,
      );
      if (!clash) break;
      ty = clash.y - GLYPH_HEIGHT * size - 1.5;
    }
    this.texts.push({ text, x, y: Math.max(2, ty), age: 0, life, color, size });
  }

  private addShake(amount: number): void {
    if (this.reduced) return;
    this.shake = Math.min(CONFIG.effects.maxShake, Math.max(this.shake, amount));
  }

  private addFlash(color: string, alpha: number): void {
    if (this.reduced) return;
    this.flash = Math.max(this.flash, alpha);
    this.flashColor = color;
  }

  private addHitStop(steps: number): void {
    if (!this.reduced) this.hitStop = Math.max(this.hitStop, steps);
  }

  // Update and draw ----------------------------------------------------------------------------

  /** One simulation step. */
  step(battle: Battle): void {
    // Particles: move, age, and remove by swapping with the last one.
    for (let i = this.count - 1; i >= 0; i--) {
      if (--this.life[i]! <= 0) {
        const last = --this.count;
        this.x[i] = this.x[last]!;
        this.y[i] = this.y[last]!;
        this.vx[i] = this.vx[last]!;
        this.vy[i] = this.vy[last]!;
        this.gravity[i] = this.gravity[last]!;
        this.life[i] = this.life[last]!;
        this.maxLife[i] = this.maxLife[last]!;
        this.color[i] = this.color[last]!;
        this.size[i] = this.size[last]!;
        continue;
      }
      this.vy[i] = this.vy[i]! + this.gravity[i]!;
      this.x[i] = this.x[i]! + this.vx[i]!;
      this.y[i] = this.y[i]! + this.vy[i]!;
    }

    for (const t of this.texts) {
      t.age++;
      t.y -= 0.18;
    }
    for (let i = this.tags.length - 1; i >= 0; i--) {
      // The names of attacks step back while a blow lands, and lose none of their time.
      if (this.light.now > 0.4) continue;
      if (++this.tags[i]!.age >= TAG_STEPS) this.tags.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      if (this.texts[i]!.age >= this.texts[i]!.life) this.texts.splice(i, 1);
    }
    for (const r of this.rings) r.radius += (r.maxRadius - r.radius) * 0.18 + 0.2;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      if (this.rings[i]!.radius >= this.rings[i]!.maxRadius - 0.5) this.rings.splice(i, 1);
    }

    this.shake *= 0.9;
    if (this.shake < 0.05) this.shake = 0;
    if (this.stopCooldown > 0) this.stopCooldown--;
    this.flash *= 0.85;
    if (this.castSteps > 0) this.castSteps--;
    if (this.cutIn && ++this.cutIn.age >= CUT_IN_STEPS) this.cutIn = null;
    if (this.bossCut && ++this.bossCut.age >= CUT_IN_STEPS) this.bossCut = null;
    if (this.banner && ++this.banner.age >= BANNER_STEPS) this.banner = null;
    if (this.skillBanner && ++this.skillBanner.age >= SKILL_BANNER_STEPS) this.skillBanner = null;
    for (const s of this.sigils) s.age++;
    this.sigils = this.sigils.filter((s) => s.age < s.life);
    this.strikes.step();
    this.kindle.step();
    this.light.step();
    this.shapes.step();
    for (const f of this.fusions) f.age++;
    this.fusions = this.fusions.filter((f) => f.age < FUSION_STEPS);
    for (const z of this.zaps) z.age++;
    this.blasts.step();
    this.showField();
    this.breakIce(battle);
    if (this.windUp === 0) for (const foe of battle.foes) stepFlinch(foe);
    this.ice.step(battle.groundY);
    this.columns = this.columns.filter((c) => --c.left > 0);
    this.zaps = this.zaps.filter((z) => z.age < ZAP_STEPS);
    this.pulse++;
    // Urgency follows the shrine's health: nothing above 40%, full at 10%.
    const target = Math.min(1, Math.max(0, (0.4 - battle.baseHp / CONFIG.base.hp) / 0.3));
    this.urgency += (battle.phase === "fighting" ? target : 0) > this.urgency ? 0.05 : -0.05;
    this.urgency = Math.min(1, Math.max(0, this.urgency));
    for (const g of this.ghosts) g.age++;
    this.ghosts = this.ghosts.filter((g) => g.age < GHOST_STEPS);
    // A hero's cut-in covers the screen: the numbers wait behind it and go on afterwards.
    if (!this.cutIn) this.numbers.step();
  }

  /** Ice that lets go of a fighter, or whose fighter has fallen, breaks into shards. */
  private breakIce(battle: Battle): void {
    const now = new Map<object, Rect>();
    for (const foe of battle.foes)
      if (iceAge(foe, foe.frozen) >= 0 && foe.frozen > 0 && !foe.dead && foe.vanish <= 0)
        now.set(foe, foeBody(foe));
    const h = battle.hero;
    if (iceAge(h, h.frozen) >= 0 && h.frozen > 0)
      now.set(h, { x: h.x, y: battle.groundY - h.lift - 23, w: 14, h: 23 });
    for (const [who, r] of this.iced) {
      if (now.has(who)) continue;
      this.ice.burst(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, this.rng.int(0x40000000), 0.75);
    }
    this.iced.clear();
    for (const [who, r] of now) this.iced.set(who, r);
  }

  /** The damage numbers. The renderer calls this last, after the letterbox of the drawing mode. */
  drawNumbers(ctx: CanvasRenderingContext2D): void {
    if (!this.cutIn) this.numbers.draw(ctx);
  }

  /**
   * What lies behind the fighters: the burst of a heavy blow, the sign of a skill, and the balls of
   * fire of the reactions. They set the struck enemy off instead of covering it.
   */
  drawBehind(ctx: CanvasRenderingContext2D): void {
    this.drawKindling(ctx);
    this.strikes.drawBehind(ctx);
    this.shapes.drawBehind(ctx);
    for (const s of this.sigils) if (BEHIND.has(s.kind)) this.drawSign(ctx, s);
    this.blasts.drawBehind(ctx);
    this.ice.draw(ctx, true);
  }

  /** The fire on her blade while she draws it back. */
  private drawKindling(ctx: CanvasRenderingContext2D): void {
    if (this.windUp === 0 || !this.blade) return;
    const [x, y, which] = this.blade;
    const u = 1 / CONFIG.grid.renderScale;
    const angle = blowArm({ who: "pyro", step: "wind", aim: 0 });
    const fire = kindling(this.windUp, which, angle, SWORD_LENGTH);
    const [ox, oy] = KINDLED_AT;
    ctx.drawImage(fire, (x - ox) * u, (y - oy) * u, fire.width * u, fire.height * u);
  }

  /** The way of Terra's maul and the light where it lands, behind her and the foes. */
  drawMaul(ctx: CanvasRenderingContext2D, battle: Battle): void {
    if (this.striker !== "geo" || this.windUp > 0 || this.castSteps === 0) return;
    if (battle.phase !== "fighting" || this.blow === null) return;
    const age = BLOW_STEPS - this.castSteps;
    const trail = maulTrail(age);
    if (!trail) return;
    const u = 1 / CONFIG.grid.renderScale;
    const { hero, groundY } = battle;
    const x = Math.round(hero.x);
    const y = groundY - HERO_HEIGHT - Math.round(hero.lift);
    const [tx, ty] = TRAIL_AT;
    ctx.drawImage(trail, x - tx * u, y - ty * u, trail.width * u, trail.height * u);
    const flash = maulFlash(age);
    if (!flash) return;
    const cut = { who: "geo", step: "cut", aim: 0 } as const;
    const lands = Math.round(blowHand(cut)[0] + Math.cos(blowArm(cut)) * MAUL);
    const [fx, fy] = FLASH_AT;
    const [w, h] = [flash.width * u, flash.height * u];
    ctx.drawImage(flash, x + (lands - fx) * u, groundY - (fy + 1) * u, w, h);
  }

  /** The mark of a blow where the weapon of the hero is. */
  drawMark(ctx: CanvasRenderingContext2D, battle: Battle): void {
    const blow = this.swing;
    if (!blow || blow.who === "pyro" || battle.phase !== "fighting" || this.blow === null) return;
    const S = CONFIG.grid.renderScale;
    const { hero, groundY } = battle;
    const [px, py] = blowHand(blow);
    const hand: Point = [
      Math.round(hero.x) * S + Math.round(px),
      (groundY - HERO_HEIGHT - Math.round(hero.lift)) * S + Math.round(py),
    ];
    const age = this.windUp > 0 ? -this.windUp : BLOW_STEPS - this.castSteps;
    ctx.save();
    ctx.scale(1 / S, 1 / S);
    drawBlowMark(ctx, blow.who, age, hand, blowArm(blow), groundY * S);
    ctx.restore();
  }

  private drawSign(ctx: CanvasRenderingContext2D, s: Sigil): void {
    const [main, hi] = SIGIL_TONES[s.kind];
    drawSigil(ctx, s, { main, hi, white: COLOR.white }, CONFIG.grid.renderScale);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const g of this.ghosts) drawGhost(ctx, g);
    ctx.globalAlpha = 1;
    ctx.globalAlpha = 1;
    for (const r of this.rings) {
      ctx.globalAlpha = Math.max(0.15, 1 - r.radius / r.maxRadius);
      ctx.fillStyle = r.color;
      const n = Math.max(12, Math.round(r.radius * 5));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        ctx.fillRect(
          Math.round(r.x + Math.cos(a) * r.radius),
          Math.round(r.y + Math.sin(a) * r.radius),
          1,
          1,
        );
      }
    }
    ctx.globalAlpha = 1;

    for (const s of this.sigils) if (!BEHIND.has(s.kind)) this.drawSign(ctx, s);
    ctx.globalAlpha = 1;
    for (const f of this.fusions) drawFusion(ctx, f);
    ctx.globalAlpha = 1;
    for (const z of this.zaps) {
      // The bolt flickers between white and yellow, then fades.
      ctx.globalAlpha = 1 - z.age / ZAP_STEPS;
      plotPolyline(ctx, z.path, (z.age >> 1) & 1 ? COLOR.electroHi : COLOR.white, false);
    }
    ctx.globalAlpha = 1;

    this.drawParticles(ctx);
    this.blasts.draw(ctx);
    this.ice.draw(ctx, false);

    for (const t of this.tags) this.drawTag(ctx, t);
    for (const t of this.texts) {
      ctx.globalAlpha = t.age > t.life - 10 ? Math.max(0, (t.life - t.age) / 10) : 1;
      const left = snapPx(t.x - textWidth(t.text, t.size) / 2);
      drawOutlined(ctx, t.text, left, snapPx(t.y), t.color, t.size);
    }
    ctx.globalAlpha = 1;

    if (this.flash > 0.02) {
      ctx.globalAlpha = Math.min(0.2, this.flash);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, CONFIG.grid.width, CONFIG.grid.height);
      ctx.globalAlpha = 1;
    }

    if (this.cutIn) this.drawCutIn(ctx, this.cutIn.character, this.cutIn.age);
    else if (this.bossCut) this.drawBossCutIn(ctx, this.bossCut);
    else if (this.banner) this.drawBanner(ctx, this.banner.title, this.banner.sub, this.banner.age);
    if (this.skillBanner && this.skillBanner.age >= 0 && !this.cutIn) {
      this.drawSkillBanner(ctx, this.skillBanner.character, this.skillBanner.age);
    }
    this.drawUrgency(ctx);
  }

  /**
   * Sparks at the sprites' pixel size: a bright head, and behind it a tail as long as the spark is
   * fast, so a quick one reads as a streak and a slow ember as a dot. Size 3 is a chunk. There are
   * hundreds of them: colors are set only as they change, a tail goes down in rows and columns, and
   * what has left the field is not drawn at all.
   */
  private drawParticles(ctx: CanvasRenderingContext2D): void {
    const { count, x, y, vx, vy, life, maxLife, color, size } = this;
    const S = CONFIG.grid.renderScale;
    const u = 1 / S;
    const right = CONFIG.grid.width * S + SPARK_REACH;
    const bottom = CONFIG.grid.height * S + SPARK_REACH;
    let tone = -1;
    let shown = -1;
    for (let i = 0; i < count; i++) {
      if (color[i] !== tone) {
        tone = color[i]!;
        ctx.fillStyle = PALETTE[tone]!;
      }
      const hx = Math.round(x[i]! * S) | 0;
      const hy = Math.round(y[i]! * S) | 0;
      if (hx < -SPARK_REACH || hy < -SPARK_REACH || hx > right || hy > bottom) continue;
      const fade = life[i]! / maxLife[i]!;
      const alpha = fade < 0.3 ? fade / 0.3 : 1;
      const s = size[i]!;
      const head = s >= 3 ? 5 : s + 1;
      if (s < 3) {
        const speed = Math.hypot(vx[i]!, vy[i]!);
        const tail = Math.min(7, Math.round(speed * S * 1.5)) | 0;
        if (tail > 1) {
          if (shown !== alpha * 0.6) ctx.globalAlpha = shown = alpha * 0.6;
          this.drawTail(ctx, hx, hy, -vx[i]! / speed, -vy[i]! / speed, head / 2, tail, u);
        }
      }
      if (shown !== alpha) ctx.globalAlpha = shown = alpha;
      const h0 = head >> 1;
      ctx.fillRect((hx - h0) * u, (hy - h0) * u, head * u, head * u);
    }
    ctx.globalAlpha = 1;
  }

  /** The dots behind a spark, one after the other along (ux, uy); a row or a column is one rectangle. */
  private drawTail(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    ux: number,
    uy: number,
    from: number,
    tail: number,
    u: number,
  ): void {
    let x0 = Math.round(ux * from) | 0;
    let y0 = Math.round(uy * from) | 0;
    let x1 = x0;
    let y1 = y0;
    for (let k = 1; k <= tail; k++) {
      let tx = x1;
      let ty = y1;
      if (k < tail) {
        tx = Math.round(ux * (from + k)) | 0;
        ty = Math.round(uy * (from + k)) | 0;
        const across = ty === y1 && y0 === y1 && (tx === x1 + 1 || tx === x1 - 1);
        const down = tx === x1 && x0 === x1 && (ty === y1 + 1 || ty === y1 - 1);
        if (across || down) {
          x1 = tx;
          y1 = ty;
          continue;
        }
      }
      const left = x0 < x1 ? x0 : x1;
      const top = y0 < y1 ? y0 : y1;
      const wide = (x0 < x1 ? x1 - x0 : x0 - x1) + 1;
      const tall = (y0 < y1 ? y1 - y0 : y0 - y1) + 1;
      ctx.fillRect((hx + left) * u, (hy + top) * u, wide * u, tall * u);
      x0 = x1 = tx;
      y0 = y1 = ty;
    }
  }

  /**
   * The skill's name on a dark band in the sky, clear of the interface, painted at the
   * sprites' pixel size: the name in the title font, and under it who casts it and the graphics
   * technique behind it.
   */
  private drawSkillBanner(ctx: CanvasRenderingContext2D, character: Character, age: number): void {
    const [main, hi] = TONE_COLORS[character.id];
    const S = CONFIG.grid.renderScale;
    const outT = Math.max(0, (age - (SKILL_BANNER_STEPS - 9)) / 9);
    // It stands in place from the first step, so it reads as the skill lands; the letters settle in
    // from a little to the left, and at the end the band rushes off to the right.
    // In canvas pixels from here on, so every edge falls on the sprites' pixel grid.
    const dx = Math.round(outT * outT * 240 * S);
    const settle = Math.round(14 * (1 - Math.min(1, age / 5)) ** 3);
    // A quiet caption on the strip of earth, clear of the fight, the party and the buttons.
    const w = bandWidth(character.skillName, character.technique, true);
    // A little right of the middle: in a narrow window the party reaches further than the abilities.
    const left = Math.round((CONFIG.grid.width * S - w) / 2) + 32;
    const top = CONFIG.grid.height * S - LINE_HEIGHT - 3;
    this.drawBand(ctx, character.skillName, character.technique, left + dx, top, {
      main,
      hi,
      flash: age < 3,
      settle,
      speed: age * 9,
      line: true,
    });
  }

  private addTag(title: string, sub: string, x: number, y: number): void {
    // One band per enemy: a new attack takes the place of the last one.
    const near = this.tags.findIndex((t) => Math.abs(t.x - x) < 30 && Math.abs(t.y - y) < 12);
    if (near >= 0) this.tags.splice(near, 1);
    this.tags.push({ title, sub, x, y, age: 0 });
  }

  /** The name of an attack over the enemy that winds it up. */
  private drawTag(ctx: CanvasRenderingContext2D, tag: NameTag): void {
    const S = CONFIG.grid.renderScale;
    const w = bandWidth(tag.title, tag.sub);
    const left = Math.round(tag.x * S - w / 2);
    const x = Math.max(4, Math.min(CONFIG.grid.width * S - w - 4, left));
    const out = Math.max(0, (tag.age - (TAG_STEPS - 8)) / 8);
    // A number that comes up where it stands pushes it higher, or off a screen without room.
    const h = BAND_HEIGHT / S;
    const free = this.numbers.above(x / S, (x + w) / S, tag.y, tag.y + h);
    const top = free < tag.y + h ? free - h - 2 : tag.y;
    if (top < 9 && top < tag.y) return;
    this.drawBand(ctx, tag.title, tag.sub, x, Math.round(top * S), {
      main: COLOR.red,
      hi: "#ffc2d1",
      flash: tag.age < 3,
      settle: Math.round(10 * (1 - Math.min(1, tag.age / 5)) ** 3),
      speed: tag.age * 4,
      alpha: (1 - out) * (1 - Math.min(1, this.light.now * 2.5)),
    });
  }

  /**
   * A small dark band that leans to the right, with a name on it and the graphics technique behind it
   * in quiet letters. `left` and `top` are canvas pixels.
   */
  private drawBand(
    ctx: CanvasRenderingContext2D,
    title: string,
    sub: string,
    left: number,
    top: number,
    look: {
      main: string;
      hi: string;
      flash: boolean;
      settle: number;
      speed: number;
      alpha?: number;
      line?: boolean;
    },
  ): void {
    const S = CONFIG.grid.renderScale;
    const { main, hi, flash, settle, speed, alpha = 1, line = false } = look;
    const w = bandWidth(title, sub, line);
    const h = line ? LINE_HEIGHT : BAND_HEIGHT;
    const row = (y: number, color: string, from = 0, to = w) => {
      // The ends lean like the band is rushing to the right.
      const lean = Math.round((BAND_SLANT * (h - 1 - y)) / (h - 1));
      ctx.fillStyle = color;
      ctx.fillRect((left + lean + from) / S, (top + y) / S, (to - from) / S, 1 / S);
    };
    ctx.globalAlpha = 0.85 * alpha;
    for (let y = 1; y < h - 2; y++) row(y, "#0b0f1a");
    ctx.globalAlpha = alpha;
    row(0, flash ? "#ffffff" : hi);
    row(h - 2, flash ? "#ffffff" : main);
    row(h - 1, "#0b0f1a");
    // A bar of its color in front, and speed lines racing to the left inside the band.
    for (let y = 1; y < h - 2; y++) row(y, y < h / 2 ? hi : main, 0, 4);
    ctx.globalAlpha = 0.24 * alpha;
    for (let k = 0; k < 5; k++) {
      const len = 10 + ((k * 13) % 26);
      const y = 4 + ((k * 11) % (h - 9));
      const x = (((k * 71 - speed) % w) + w) % w;
      row(y, k % 3 === 0 ? hi : main, x, Math.min(w, x + len));
    }
    ctx.globalAlpha = alpha;
    const tx = left + BAND_SLANT + 6 - settle;
    drawTitle(ctx, title, tx + 2, top + 5, 2, S, "#ffffff", hi);
    // On one line the technique stands on the same foot as the name.
    ctx.globalAlpha = (line ? 0.8 : 0.62) * alpha;
    const under = line ? TITLE_HEIGHT * 2 - GLYPH_HEIGHT * LABEL * S : TITLE_HEIGHT * 2 + 4;
    const quiet = snapPx((top + 5 + under) / S);
    const qx = line ? tx + titleWidth(title, 2) + 2 + LINE_GAP : tx;
    drawText(ctx, sub, qx / S, quiet, "#d8d3e6", undefined, LABEL);
    ctx.globalAlpha = 1;
  }

  /** A red pulse around the edges of the screen when the shrine is nearly broken. */
  private drawUrgency(ctx: CanvasRenderingContext2D): void {
    if (this.urgency < 0.02) return;
    const w = CONFIG.grid.width;
    const h = CONFIG.grid.height;
    const beat = 0.55 + 0.45 * Math.sin(this.pulse * 0.24);
    ctx.fillStyle = COLOR.red;
    for (let i = 0; i < 7; i++) {
      ctx.globalAlpha = this.urgency * 0.2 * beat * (1 - i / 7);
      ctx.fillRect(i, 0, 1, h);
      ctx.fillRect(w - 1 - i, 0, 1, h);
      ctx.fillRect(0, i, w, 1);
      ctx.fillRect(0, h - 1 - i, w, 1);
    }
    ctx.globalAlpha = 1;
  }

  /** A soft dark band with the title in large pixel letters; fades in and out. */
  private drawBanner(ctx: CanvasRenderingContext2D, title: string, sub: string, age: number): void {
    const w = CONFIG.grid.width;
    const fadeIn = Math.min(1, age / 10);
    const fadeOut = Math.min(1, (BANNER_STEPS - age) / 16);
    const a = Math.min(fadeIn, fadeOut);
    const top = 30;
    const h = sub ? 30 : 22;
    ctx.globalAlpha = 0.6 * a;
    ctx.fillStyle = "#0a0e1c";
    ctx.fillRect(0, top, w, h);
    ctx.globalAlpha = a;
    ctx.fillStyle = COLOR.gold;
    ctx.fillRect(0, top, w, 1);
    ctx.fillRect(0, top + h - 1, w, 1);
    const slide = Math.round((1 - fadeIn) * 12);
    const tw = textWidth(title, 2);
    drawText(ctx, title, Math.round((w - tw) / 2) - slide, top + 6, "#ffffff", "#14121f", 2);
    if (sub) {
      drawText(ctx, sub, Math.round((w - textWidth(sub)) / 2) + slide, top + 20, COLOR.gold);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * A boss's ultimate cut-in: the hero's burst cut-in seen from the other side. The screen goes
   * dark, focus lines close in on the boss, a dark red band slams in from the right with the boss
   * itself breaking out of it (its sprite scaled up with nearest neighbour), and the name of the
   * ultimate lands with a shake. Then it whips away to the left.
   */
  private drawBossCutIn(
    ctx: CanvasRenderingContext2D,
    cut: { enemy: EnemyKind; name: string; age: number },
  ): void {
    const w = CONFIG.grid.width;
    const h = CONFIG.grid.height;
    const { age } = cut;
    const inT = Math.min(1, age / 9);
    const outT = Math.max(0, (age - (CUT_IN_STEPS - 11)) / 11);
    const strength = Math.min(1, age / 3) * (1 - outT);
    const back = 1 + 2.7 * (inT - 1) ** 3 + 1.7 * (inT - 1) ** 2;
    const away = Math.round(outT * outT * 260);
    const red = COLOR.red;

    ctx.globalAlpha = 0.75 * strength;
    ctx.fillStyle = "#07030a";
    ctx.fillRect(0, 0, w, h);

    const cx = w - 52;
    const cy = 50;
    const seed = age >> 1;
    ctx.globalAlpha = 0.6 * strength;
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2 + (((seed * 29 + k * 19) % 13) / 13) * 0.12;
      const near = 36 + ((seed * 5 + k * 23) % 30);
      plotLine(
        ctx,
        cx + Math.cos(a) * 160,
        cy + Math.sin(a) * 160,
        cx + Math.cos(a) * near,
        cy + Math.sin(a) * near,
        k % 3 === 0 ? red : "#ffffff",
      );
    }

    const top = 32;
    const bandH = 42;
    const tilt = 10;
    const dx = -Math.round((back - 1) * 260) - away;
    const band: [number, number][] = [
      [-30 + dx, top - tilt],
      [w + 30 + dx, top + tilt],
      [w + 30 + dx, top + bandH + tilt],
      [-30 + dx, top + bandH - tilt],
    ];
    ctx.globalAlpha = strength;
    fillPolygon(ctx, band, age < 4 ? "#ffffff" : "#3a0c18");
    plotLine(ctx, band[0]![0], band[0]![1], band[1]![0], band[1]![1], red);
    plotLine(ctx, band[3]![0], band[3]![1], band[2]![0], band[2]![1], red);
    ctx.globalAlpha = 0.5 * strength;
    for (let k = 0; k < 16; k++) {
      const y = top + 4 + ((k * 7) % (bandH - 8));
      const x = ((((k * 61 + age * 13) % (w + 60)) + w + 60) % (w + 60)) - 30 + dx;
      ctx.fillStyle = k % 3 === 0 ? "#ffffff" : red;
      ctx.fillRect(x, y, 8 + ((k * 5) % 16), 1);
    }

    // The boss breaks out of the band on the right, scaled up.
    const sprite = foeSprite(cut.enemy, "boss", Math.floor(age / 6)).canvas;
    const scale = 68 / sprite.height;
    const sw = Math.round(sprite.width * scale);
    const sh = Math.round(sprite.height * scale);
    ctx.globalAlpha = strength;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, w - sw - 12 + Math.round(dx * 1.1), top + bandH - sh + 10, sw, sh);

    const shake = age < 14 ? ((age & 1) * 2 - 1) * Math.max(0, 3 - (age - 9) * 0.6) : 0;
    const title = cut.name.toUpperCase();
    const tw = textWidth(title, 2);
    const room = w - sw - 16;
    const tx = Math.max(4, Math.round((room - tw) / 2)) + dx + Math.round(shake);
    drawText(ctx, title, tx, top + 12, "#ffffff", "#14121f", 2);
    const sub = "BOSS ULTIMATE";
    drawText(
      ctx,
      sub,
      Math.max(4, Math.round((room - textWidth(sub)) / 2)) + dx,
      top + 27,
      COLOR.gold,
    );
    ctx.globalAlpha = 1;
  }

  /**
   * The burst cut-in, anime style, bigger than the skill banner:
   * - a white flash, then the screen goes dark;
   * - manga focus lines: streaks on rays from the edge of the screen toward the hero's portrait
   *   (polar coordinates: an angle and a distance from the centre), redrawn every few steps;
   * - two diagonal bands cross: a wide one in the element's color from the left, a thin bright
   *   one from the right, both easing out with a small overshoot;
   * - the portrait breaks out of the wide band, and the burst name shakes as it lands.
   * Then everything whips away to the right.
   */
  private drawCutIn(ctx: CanvasRenderingContext2D, character: Character, age: number): void {
    const w = CONFIG.grid.width;
    const h = CONFIG.grid.height;
    const [main, hi] = TONE_COLORS[character.id];
    const inT = Math.min(1, age / 9);
    const outT = Math.max(0, (age - (CUT_IN_STEPS - 11)) / 11);
    const strength = Math.min(1, age / 3) * (1 - outT);
    const back = 1 + 2.7 * (inT - 1) ** 3 + 1.7 * (inT - 1) ** 2;
    const away = Math.round(outT * outT * 260);

    ctx.globalAlpha = 0.7 * strength;
    ctx.fillStyle = "#05070f";
    ctx.fillRect(0, 0, w, h);

    // Focus lines toward the portrait.
    const cx = 58;
    const cy = 52;
    const seed = age >> 1;
    ctx.globalAlpha = 0.6 * strength;
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2 + (((seed * 31 + k * 17) % 13) / 13) * 0.12;
      const far = 150;
      const near = 34 + ((seed * 7 + k * 23) % 30);
      plotLine(
        ctx,
        cx + Math.cos(a) * far,
        cy + Math.sin(a) * far,
        cx + Math.cos(a) * near,
        cy + Math.sin(a) * near,
        k % 4 === 0 ? hi : "#ffffff",
      );
    }

    // The wide band from the left and the thin bright band from the right.
    const top = 32;
    const bandH = 42;
    const tilt = 10;
    const dx = Math.round((back - 1) * 260) + away;
    const wide: [number, number][] = [
      [-30 + dx, top + tilt],
      [w + 30 + dx, top - tilt],
      [w + 30 + dx, top + bandH - tilt],
      [-30 + dx, top + bandH + tilt],
    ];
    ctx.globalAlpha = strength;
    fillPolygon(
      ctx,
      wide.map(([x, y], i) => [x, y + (i < 2 ? -2 : 2)] as [number, number]),
      "#0b0f1a",
    );
    fillPolygon(ctx, wide, age < 4 ? "#ffffff" : main);
    plotLine(ctx, wide[0]![0], wide[0]![1], wide[1]![0], wide[1]![1], hi);
    plotLine(ctx, wide[0]![0], wide[0]![1] + 2, wide[1]![0], wide[1]![1] + 2, "#ffffff");
    plotLine(ctx, wide[3]![0], wide[3]![1], wide[2]![0], wide[2]![1], hi);
    // Speed lines inside the wide band.
    ctx.globalAlpha = 0.5 * strength;
    for (let k = 0; k < 16; k++) {
      const y = top + 4 + ((k * 7) % (bandH - 8));
      const lean = Math.round(((y - top) / bandH - 0.5) * tilt * 2);
      const x = ((((k * 61 - age * 13) % (w + 60)) + w + 60) % (w + 60)) - 30 + dx;
      ctx.fillStyle = k % 3 === 0 ? "#ffffff" : hi;
      ctx.fillRect(x - lean, y, 8 + ((k * 5) % 16), 1);
    }
    const thinDx = Math.round((1 - back) * 260) + away;
    const thinTop = top + bandH + 6;
    ctx.globalAlpha = strength;
    fillPolygon(
      ctx,
      [
        [-30 + thinDx, thinTop + tilt],
        [w + 30 + thinDx, thinTop - tilt],
        [w + 30 + thinDx, thinTop + 4 - tilt],
        [-30 + thinDx, thinTop + 4 + tilt],
      ],
      hi,
    );

    // The portrait breaks out over the top of the wide band.
    const size = 60;
    drawPortrait(ctx, character.id, Math.round(14 + dx * 1.1), top + bandH - size + 8, size);

    // The burst name lands with a short shake.
    const shake = age < 14 ? ((age & 1) * 2 - 1) * Math.max(0, 3 - (age - 9) * 0.6) : 0;
    const tx = Math.round(84 + dx * 0.9 + (age >= 9 ? shake : 0));
    drawText(ctx, character.burstName.toUpperCase(), tx, top + 12, "#ffffff", "#14121f", 2);
    drawText(
      ctx,
      `${character.name} - ${character.technique}`.toUpperCase(),
      tx + 2,
      top + 26,
      hi,
      "#14121f",
    );
    ctx.globalAlpha = 1;
  }
}
