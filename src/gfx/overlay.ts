// Draws the battle actors on top of the grid from the state in Battle: the shrine, the hero, the
// enemies with their aura marks, attack warnings, every shot in flight, and the Absolute Zero frost.

import { drawBall, drawTail, drawTurning } from "./comet";
import { CONFIG } from "../config";
import { type BossKind, ENEMIES, type EnemyKind } from "../game/battle/enemies";
import { bezier, swoopControl } from "../game/battle/actions";
import { defeatPose, enemyOffset, enterPose } from "../game/battle/motion";
import { ELEMENTS, Element, isSolidCell } from "../core/elements";
import {
  BOSS_SCALE,
  ENTER_STEPS,
  FALL_STEPS,
  beamAngles,
  type Aura,
  type Battle,
  shieldOf,
  type Enemy,
  type Rect,
} from "../game/battle/battle";
import type { CharacterId } from "../game/party/characters";
import type { Projectile } from "../game/battle/types";
import type { WeaponStyle } from "../game/battle/weapons";
import { handOf, heroSprite, poseRoom, type HeroPose } from "./heroes";
import { cssColor, THEME } from "./palette";
import {
  CUBE_EDGES,
  CUBE_VERTICES,
  PYRAMID_EDGES,
  PYRAMID_VERTICES,
  fillPolygon,
  linePixels,
  plotCircle,
  plotLine,
  plotPolyline,
  projectShape,
  rotate2d,
  starPolygon,
} from "./shapes";
import { ENEMY_PIXELS } from "./enemypixels";
import { drawHazards } from "./hazards";
import { drawCharge, drawElementMark, drawGlow, drawShield } from "./marks";
import { drawTomb, iceAge, type TombPlace } from "./icetomb";
import {
  blowArm,
  blowHand,
  blowSprite,
  heldBehind,
  auraBefore,
  flinchOf,
  shoveOf,
  type Blow,
} from "./blowpose";
import { maulWork } from "./maulswing";
import { drawSolids } from "./solidfx";
import { SHRINE_H, SHRINE_PAD, shrinePicture } from "./shrine";
import { againstLight } from "./backlight";
import type { Stage } from "./scenery";
import { drawPool, isPale, standingOut } from "./standout";
import {
  BOSS_RIM,
  FOE_PX,
  foeFrame,
  foeShape,
  FOE_FRAMES,
  foeSprite,
  type FoeRank,
  type FoeSprite,
} from "./foes";
import { drawComboPips, drawHeroShots, drawHeroWeapon } from "./weaponfx";

const AURA_ELEMENT = {
  fire: Element.Fire,
  water: Element.Water,
  electro: Element.Electro,
  ice: Element.Ice,
} as const;

function auraColor(aura: Aura): number {
  return ELEMENTS[AURA_ELEMENT[aura]].color;
}

const ROSE = cssColor(THEME.rose);
const ROSE_DEEP = cssColor(THEME.roseDeep);
const GOLD = cssColor(THEME.ui.gold);
const HEX = "#b77cff";

/** The color of the eclipse while a boss is fought, or null under a plain sky. */
function eclipseLight(battle: Battle): number | null {
  if (!battle.isBossWave || battle.phase !== "fighting") return null;
  const kind = battle.level.boss?.kind;
  return kind ? BOSS_RIM[kind] : null;
}

/** The keys of a hero's blow. Ember's cut is held out toward the foe: level, or higher in the air. */
const swingKeys = (who: CharacterId): Blow[] => [
  { who, step: "wind", aim: 0 },
  { who, step: "cut", aim: -0.8 },
  ...(who === "pyro" ? [{ who, step: "cut", aim: -1 } as const] : []),
  { who, step: "through", aim: 0 },
  { who, step: "rise", aim: 0 },
];

/**
 * The pictures that change their light when this boss arrives, each as a small piece of work that can
 * be done ahead: the shrine in its three states, and every hero standing, walking and braced.
 */
export function eclipsePictures(boss: BossKind, heroes: readonly CharacterId[]): (() => void)[] {
  const rim = BOSS_RIM[boss];
  const work = ([0, 1, 2] as const).map(
    (damage) => () => void againstLight(shrinePicture(damage, false), rim, 0.5),
  );
  const poses = [
    [0, 0, "idle"],
    [1, 0, "idle"],
    [0, 1, "idle"],
    [0, 2, "idle"],
    [0, 0, "guard"],
  ] as const;
  for (const blow of heroes.flatMap(swingKeys))
    work.push(() => void againstLight(blowSprite(blow), rim, 1));
  for (const id of heroes) {
    for (const [bob, walk, pose] of poses)
      work.push(() => void againstLight(heroSprite(id, false, bob, walk, pose), rim, 1));
  }
  return work;
}

/** Every light a blow can throw on a foe, and the frames of the bright and the dark ones. */
export const BLOW_LIGHTS = ["fire", "water", "geo", "electro", "ice", "plain"] as const;

/** What a blow can leave on a foe: Ember's and nothing come first and most often, then the others. */
export const FIRST_AURAS = ["fire", null] as const;
export const OTHER_AURAS = ["water", "electro", "ice"] as const;
/** The poses a hard blow bends a foe into. */
const BENT = ["struck", "thrown", "rising"] as const;

/** The same for a boss: bent by a hard blow, in every ring it can have. */
export const bentBoss = (kind: BossKind): (() => void)[] =>
  [...FIRST_AURAS, ...OTHER_AURAS].flatMap((aura) =>
    BENT.map(
      (pose) => () => void foeSprite(kind, "giant", 0, aura && auraColor(aura), null, false, pose),
    ),
  );

/**
 * The pictures of the small foes of a level, each as a small piece of work that can be done ahead:
 * their idle motion in the light of the land, and how they look as each element strikes them.
 */
export function smallFoePictures(kinds: readonly EnemyKind[], stage: Stage): (() => void)[] {
  const work: (() => void)[] = [];
  for (const kind of new Set(kinds)) {
    const rank = ENEMY_PIXELS[kind].lesser ? "lesser" : "boss";
    for (let f = 0; f < FOE_FRAMES; f++)
      work.push(() => void standingOut(foeSprite(kind, rank, f).canvas, stage, -1, true));
    for (const light of BLOW_LIGHTS) {
      work.push(() => void foeSprite(kind, rank, 0, null, light));
      // A blow without an element throws no shadow.
      if (light !== "plain")
        work.push(
          () =>
            void standingOut(
              foeSprite(kind, rank, 0, null, light, true, "struck").canvas,
              null,
              -1,
              true,
            ),
        );
    }
  }
  return work;
}

/**
 * The small foes of a level bent by a hard blow, with a ring in the color of the element that it left,
 * or none.
 */
export function bentFoePictures(
  kinds: readonly EnemyKind[],
  stage: Stage,
  auras: readonly (Aura | null)[],
): (() => void)[] {
  const work: (() => void)[] = [];
  for (const aura of auras)
    for (const kind of new Set(kinds)) {
      const rank = ENEMY_PIXELS[kind].lesser ? "lesser" : "boss";
      const glow = aura && auraColor(aura);
      for (const pose of BENT)
        work.push(
          () =>
            void standingOut(
              foeSprite(kind, rank, 0, glow, null, false, pose).canvas,
              stage,
              -1,
              !glow,
            ),
        );
    }
  return work;
}

/** The same for the heroes: standing, walking, casting and striking, and the keys of their blows. */
export function heroPictures(heroes: readonly CharacterId[], stage: Stage): (() => void)[] {
  const work: (() => void)[] = [];
  const add = (paint: () => HTMLCanvasElement): void => {
    work.push(() => void standingOut(paint(), stage, 1, false));
  };
  // The blows take the longest to paint and may come first of all.
  for (const blow of heroes.flatMap(swingKeys)) add(() => blowSprite(blow));
  if (heroes.includes("geo")) work.push(...maulWork());
  for (const id of heroes) {
    for (const bob of [0, 1] as const) {
      for (const walk of [0, 1, 2] as const) add(() => heroSprite(id, false, bob, walk));
      add(() => heroSprite(id, true, bob));
      add(() => heroSprite(id, false, bob, 0, "strike"));
    }
  }
  return work;
}

/** Which heroes and which small foes are pale as a whole. */
const palePeople: Partial<Record<CharacterId | EnemyKind, boolean>> = {};

/** The pools of mist or shade on the land behind the hero and every small foe (see standout.ts). */
export function drawPools(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  stage: Stage,
  hero?: HeroView,
): void {
  if (battle.phase === "ready") return;
  if (hero) {
    const { x, lift } = battle.hero;
    const pale = (palePeople[hero.id] ??= isPale(heroSprite(hero.id, false, 0)));
    drawPool(ctx, stage, pale, x + 7, battle.groundY - 11 - lift, battle.groundY);
  }
  for (const e of battle.foes) {
    if (e.dead || e.boss || e.enter > 0 || e.vanish > 0) continue;
    const { cx, cy } = foeBody(e);
    const pale = (palePeople[e.kind] ??= isPale(foeSprite(e.kind, foeZoom(e).rank, 0).canvas));
    drawPool(ctx, stage, pale, cx, cy, battle.groundY);
  }
}

/**
 * Draws the enemy, the hero, and the shots on top of the grid. `tick` drives small idle motion;
 * `stage` is the land whose light lies on their edges, or null under the eclipse of a boss.
 */
export function drawBattle(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  tick: number,
  hero?: HeroView,
  stage: Stage | null = null,
): void {
  drawEnemy(ctx, battle, tick, stage, hero?.drawnBack ?? false);
  drawWarning(ctx, battle, tick);
  drawSolids(ctx, battle, tick);
  drawHazards(ctx, battle, tick, "behind");
  if (hero) {
    drawHero(ctx, battle, tick, hero, stage);
    // Not in the moment of a heavy blow, which has the screen to itself.
    if (!battle.foes.some((f) => f.struckHard && f.knock > 0)) drawComboPips(ctx, battle);
  }
  drawHeroShots(ctx, battle, tick);
  drawProjectiles(ctx, battle, tick);
  drawFrostShots(ctx, battle, tick);
  drawHazards(ctx, battle, tick, "front");
  drawAbsoluteZero(ctx, battle, tick);
}

const ICE = "#bfeeff";
const ICE_EDGE = "#f2fdff";

/** The Ice Dragon's shots glitter with frost, and its breath is an icy line. */
function drawFrostShots(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const p of battle.projectiles) {
    if (!p.frost || p.kind === "rune" || p.kind === "slam") continue;
    ctx.globalAlpha = 0.85;
    if (p.kind === "beam") {
      plotLine(ctx, p.x, p.y, p.endX, p.endY, ICE);
    } else {
      const s = Math.max(2, Math.round(p.size)) + 1;
      ctx.strokeStyle = ICE;
      ctx.lineWidth = 0.5;
      ctx.strokeRect(Math.round(p.x) - s + 0.75, Math.round(p.y) - s + 0.75, s * 2, s * 2);
      ctx.fillStyle = ICE_EDGE;
      if ((tick >> 2) & 1) ctx.fillRect(Math.round(p.x), Math.round(p.y) - s - 1, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Absolute Zero: the field turns pale, frost creeps in from the edges, and snow falls. It fades
 * in its last moments.
 */
function drawAbsoluteZero(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  if (!battle.chilled) return;
  const w = battle.grid.width;
  const h = battle.grid.height;
  const fade = Math.min(1, battle.chill / 40);
  ctx.fillStyle = "#cfefff";
  ctx.globalAlpha = 0.18 * fade;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ICE_EDGE;
  for (let i = 0; i < 6; i++) {
    ctx.globalAlpha = (0.34 - i * 0.055) * fade;
    ctx.fillRect(0, i, w, 1);
    ctx.fillRect(0, h - 1 - i, w, 1);
    ctx.fillRect(i, 0, 1, h);
    ctx.fillRect(w - 1 - i, 0, 1, h);
  }
  // Snowflakes: each falls at its own speed and sways on a sine wave.
  ctx.globalAlpha = 0.9 * fade;
  ctx.fillStyle = "#ffffff";
  for (let k = 0; k < 46; k++) {
    const y = (k * 29 + tick * (0.12 + (k % 3) * 0.07)) % battle.groundY;
    const x = (k * 47 + Math.sin(tick * 0.02 + k) * 3 + w) % w;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  ctx.globalAlpha = 1;
}

/** How each weapon is held to parry, in radians: across the body, or up for the short ones. */
const PARRY: Record<WeaponStyle, number> = {
  sword: 0.9,
  hammer: 0.7,
  bow: -1.1,
  orb: -1.3,
  spear: 0.8,
};

/** The active party member. Where it stands and how it moves come from `battle.hero`. */
export interface HeroView {
  id: CharacterId;
  /** Show the casting pose. */
  casting: boolean;
  /** The angle of the weapon while a skill's blow is held, in radians: 0 points at the foe. */
  blow?: number | null;
  /** The key of a swing that takes the whole body, or null (see blowpose.ts). */
  swing?: Blow | null;
  /** The hero draws back for a blow that has counted: no foe shows it yet. */
  drawnBack?: boolean;
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  tick: number,
  view: HeroView,
  stage: Stage | null,
): void {
  const hero = battle.hero;
  // A stunned hero blinks, but never quite out of sight.
  // She blinks after a hit, but not in the middle of her own blow.
  ctx.globalAlpha = hero.stagger > 0 && !view.swing && (tick >> 1) & 1 ? 0.5 : 1;
  // The pose tells the story: braced while an attack is coming, cheering after a wave is won,
  // kneeling when the shrine falls.
  const blow = view.blow ?? null;
  const pose: HeroPose =
    battle.phase === "lost"
      ? "kneel"
      : battle.phase === "intermission" || battle.phase === "won"
        ? "cheer"
        : battle.parrying
          ? "parry"
          : blow !== null || (battle.weapon.melee && battle.swingLeft > 0)
            ? "strike"
            : battle.warning && hero.grounded && !view.casting
              ? "guard"
              : "idle";
  const casting = view.casting && pose !== "strike";
  const bob = (tick >> 5) & 1 ? 1 : 0;
  let sprite = heroSprite(view.id, casting, bob, pose === "idle" ? hero.walkFrame : 0, pose);
  const swing = pose === "strike" && view.swing?.who === view.id ? view.swing : null;
  if (swing !== null) sprite = blowSprite(swing);
  const eclipse = eclipseLight(battle);
  if (eclipse !== null) sprite = againstLight(sprite, eclipse, 1);
  else if (stage) sprite = standingOut(sprite, stage, 1, false);
  // A soft shadow on the ground, shrinking as the hero jumps.
  ctx.fillStyle = "rgba(8, 12, 24, 0.35)";
  const shrink = Math.min(4, Math.round(hero.lift / 2));
  ctx.fillRect(Math.round(hero.x) + 2 + shrink, battle.groundY - 1, 10 - shrink * 2, 1);
  // The sprite has four pixels per cell (and a quarter-cell outline), so it is drawn at a
  // quarter of its size.
  const body = (): void =>
    ctx.drawImage(
      sprite,
      Math.round(hero.x) - 0.25 - poseRoom(pose) / 4,
      battle.groundY - 22 - 0.25 - Math.round(hero.lift),
      sprite.width / 4,
      sprite.height / 4,
    );
  // The weapon lies over the body, but for one that is held back over the shoulder.
  const behind = swing !== null && heldBehind(swing);
  if (!behind) body();
  const [px, py] =
    swing !== null ? blowHand(swing) : handOf(view.id, pose, casting || pose === "parry", bob);
  drawHeroWeapon(ctx, battle, tick, {
    x: Math.round(hero.x) + px / 4,
    y: battle.groundY - 22 - Math.round(hero.lift) + py / 4,
    angle:
      pose === "parry"
        ? PARRY[battle.weapon.style]
        : pose === "strike"
          ? swing
            ? blowArm(swing)
            : blow
          : null,
  });
  if (behind) body();
  ctx.globalAlpha = 1;
  if (battle.blazing) {
    // Blazing Blade: flames lick up from Ember's sword hand.
    const hand = battle.heroHand;
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k & 1 ? cssColor(THEME.pyro.hi) : cssColor(THEME.pyro.main);
      ctx.fillRect(
        Math.round(hand.x) + k * 2 - 2,
        Math.round(hand.y) - 2 - (((tick + k * 5) >> 2) % 4),
        1,
        2,
      );
    }
  }
  if (hero.frozen > 0) {
    // Frozen: the same block of clear ice as around a foe.
    const place: TombPlace = {
      x: Math.round(hero.x) + 6.5,
      foot: battle.groundY - Math.round(hero.lift),
      w: 14,
      h: 23,
      seed: 1,
      flies: hero.lift > 3,
    };
    drawTomb(ctx, place, iceAge(hero, hero.frozen), hero.frozen, "front");
  }
}

/**
 * The weight of a boss on the ground: a deep shadow under it that spreads over the stones toward the
 * hero, away from the eclipse, a row at a time as an ellipse in steps. It pales as the boss rises.
 */
function drawWeight(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  width: number,
  height: number,
): void {
  const S = CONFIG.grid.renderScale;
  const rows = 5 * S;
  ctx.fillStyle = "#05060e";
  for (const [share, alpha] of [
    [1, 0.3],
    [0.72, 0.4],
  ] as const) {
    ctx.globalAlpha = alpha * (1 - Math.min(0.7, height / 40));
    for (let i = 0; i < rows * share; i++) {
      const half = width * 0.95 * share * Math.sqrt(1 - (i / (rows * share)) ** 2);
      const x = Math.round((cx - half * 1.15) * S) / S;
      ctx.fillRect(x, groundY + i / S, Math.round(half * 2 * S) / S, 1 / S);
    }
  }
  ctx.globalAlpha = 1;
}

export function drawShrine(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  const { x, y } = battle.shrine;
  const hp = battle.baseHp / CONFIG.base.hp;
  const damage = hp > 0.66 ? 0 : hp > 0.33 ? 1 : 2;
  const flash = battle.shrineFlash > 0 && (battle.shrineFlash & 2) !== 0;
  const S = CONFIG.grid.renderScale;
  const { w, h } = battle.shrine;
  const eclipse = flash ? null : eclipseLight(battle);
  const plain = shrinePicture(damage, flash);
  const tower = eclipse === null ? plain : againstLight(plain, eclipse, 0.5);
  // It stands on the ground line, over the middle of its box, and is a little wider than it.
  const left = x + w / 2 - tower.width / S / 2;
  const top = y + h - (SHRINE_H + SHRINE_PAD) / S;
  // The lamps breathe: a warm halo behind the tower while it still stands.
  if (battle.baseHp > 0) {
    ctx.globalAlpha = 0.16 + Math.sin(tick * 0.05) * 0.04;
    drawGlow(ctx, x + w / 2, y + h * 0.42, 17, 0xffbe5c);
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(tower, left, top, tower.width / S, tower.height / S);
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  tick: number,
  stage: Stage | null,
  unaware: boolean,
): void {
  // The one at the back first, so the front one stands over it.
  const order = [...battle.foes].sort((a, b) => b.slot - a.slot);
  for (const e of order) {
    const frame = foeFrame(e.kind, tick + e.slot * 41);
    if (e.dead) {
      if (e.fallen < FALL_STEPS) drawFallingEnemy(ctx, battle, e, frame, unaware);
    } else {
      drawFoe(ctx, battle, e, tick, frame, stage, unaware);
    }
  }
}

/**
 * The picture of a foe and how much it is enlarged: the boss art is already drawn at boss size.
 * Only the Tide King and his slimes share a kind with two pictures.
 */
function foeZoom(enemy: Enemy): { rank: FoeRank; zoom: number } {
  const rank = enemy.boss ? "giant" : ENEMY_PIXELS[enemy.kind].lesser ? "lesser" : "boss";
  return { rank, zoom: enemy.scale / (rank === "lesser" ? 1 : BOSS_SCALE) / FOE_PX };
}

/**
 * The part of the field an enemy's picture fills, in cells, and the middle of its body. The picture
 * is often wider and taller than the box that hits land on.
 */
export function foeBody(enemy: Enemy): Rect & { cx: number; cy: number } {
  const { rank, zoom } = foeZoom(enemy);
  const s = foeShape(enemy.kind, rank);
  const x = enemy.rect.x + enemy.rect.w / 2;
  const y = enemy.rect.y + enemy.rect.h;
  return {
    x: x + s.left * zoom,
    y: y + s.top * zoom,
    w: (s.right - s.left) * zoom,
    h: -s.top * zoom,
    cx: x + s.midX * zoom,
    cy: y + s.midY * zoom,
  };
}

/** Draws a foe standing on the bottom middle of its box. Positions snap to the art's own pixels. */
function drawFoeSprite(
  ctx: CanvasRenderingContext2D,
  sprite: FoeSprite,
  x: number,
  y: number,
  zoom: number,
): void {
  const smooth = ctx.imageSmoothingEnabled;
  // Art drawn smaller than it is made gets smoothing, which keeps its thin lines whole.
  ctx.imageSmoothingEnabled = zoom < 1 / FOE_PX;
  const snap = (v: number): number => Math.round(v * FOE_PX) / FOE_PX;
  ctx.drawImage(
    sprite.canvas,
    snap(x - sprite.centerX * zoom),
    snap(y - sprite.baseY * zoom),
    sprite.canvas.width * zoom,
    sprite.canvas.height * zoom,
  );
  ctx.imageSmoothingEnabled = smooth;
}

/** The widest glow around an enemy, so the light of a boss never washes out its sky. */
const GLOW_MAX = 30;

function drawFoe(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  enemy: Enemy,
  tick: number,
  frame: number,
  stage: Stage | null,
  /** The blow that has struck it is not seen yet. */
  unaware: boolean,
): void {
  const aura = unaware ? auraBefore(enemy) : enemy.aura;
  const glow = aura ? auraColor(aura) : null;
  const def = ENEMIES[enemy.kind];
  // Marks and glows lie around the box of a plain enemy, and around the picture of a boss.
  const r: Rect = enemy.boss ? foeBody(enemy) : enemy.rect;
  // A hit lights it up for a few frames in the tones of its element (see game/battle/impact.ts).
  // Frozen, it stands still and dark in a block of clear ice (see icetomb.ts).
  const ice = iceAge(enemy, enemy.frozen);
  const iced = enemy.frozen > 0 && enemy.vanish <= 0;
  const flash = enemy.flash > 0 && !unaware ? (enemy.struckBy ?? "plain") : null;
  const light = iced && (!flash || flash === "ice") ? "ice" : flash;
  // A heavy blow with an element has a bright burst behind it: the enemy stands dark against it.
  const dark = iced ? light === "ice" : flash !== null && flash !== "plain" && enemy.struckHard;
  const arriving =
    enemy.enter > 0 ? enterPose(enemy.kind, Math.min(1, enemy.enter / ENTER_STEPS)) : null;
  const move = enemyOffset(
    tick + enemy.slot * 37,
    battle.warningOf(enemy),
    // Knockback pushes it back the way a lunge pulls it forward.
    unaware ? enemy.recoil : enemy.recoil - enemy.knock,
    unaware ? 0 : enemy.flash,
    def.move !== "march" && def.move !== "hop",
  );
  if (enemy.boss && !unaware) move.dx += Math.round(shoveOf(enemy) * FOE_PX) / FOE_PX;
  // Floating enemies get a shadow on the ground; its size shows how high they are.
  // One that slips away in the very step it is struck is seen taking the blow first.
  const gone = enemy.vanish > 0 && enemy.flash <= 0;
  const height = battle.groundY - (r.y + r.h) - move.dy;
  ctx.fillStyle = "rgba(8, 12, 24, 0.4)";
  const shadowW = Math.max(6, Math.round(r.w * (1 - Math.min(0.5, height / 80))));
  // The shadow stays on the ground under the enemy, which shows where it is coming in.
  const shadowX = Math.round(r.x + r.w / 2 - shadowW / 2 + (arriving?.dx ?? 0));
  // Lit up by a hit it casts none: the burst of the blow is the light behind it.
  if (!gone && !light && (!arriving || arriving.alpha > 0.4)) {
    ctx.fillRect(shadowX, battle.groundY - 1, shadowW, 1);
  }
  if (enemy.boss && !gone && !arriving) drawWeight(ctx, r.x + r.w / 2, battle.groundY, r.w, height);
  // A slime rises out of a puddle of water.
  if (enemy.kind === "slime" && arriving) {
    ctx.fillStyle = cssColor(THEME.hydro.main);
    ctx.fillRect(r.x - 2, battle.groundY - 1, r.w + 4, 1);
    ctx.fillStyle = cssColor(THEME.hydro.hi);
    ctx.fillRect(r.x + ((tick >> 2) % r.w), battle.groundY - 1, 2, 1);
  }
  // Winding up a burst: a red glow that pulses fast around it.
  if (battle.burstWarning(enemy) && !gone) {
    ctx.globalAlpha = 0.22 + ((tick >> 2) & 1) * 0.18;
    drawGlow(
      ctx,
      r.x + r.w / 2 + move.dx,
      r.y + r.h / 2 + move.dy,
      Math.min(GLOW_MAX, Math.round(Math.max(r.w, r.h) * 0.75)),
      THEME.rose,
    );
    ctx.globalAlpha = 1;
  }
  // Open after a combo: a gold glow that blinks, so the player knows to strike now.
  if (enemy.opening > 0 && !gone) {
    ctx.globalAlpha = 0.16 + ((tick >> 3) & 1) * 0.14;
    drawGlow(
      ctx,
      r.x + r.w / 2 + move.dx,
      r.y + r.h / 2 + move.dy,
      Math.min(GLOW_MAX, Math.round(Math.max(r.w, r.h) * 0.7)),
      THEME.ui.gold,
    );
    ctx.globalAlpha = 1;
  }
  // A boss stands in a glow that breathes slowly: dark red, or frost for the dragon.
  if (enemy.boss && !gone && !arriving) {
    ctx.globalAlpha = 0.14 + Math.sin(tick * 0.08) * 0.05;
    drawGlow(
      ctx,
      r.x + r.w / 2 + move.dx,
      r.y + r.h / 2 + move.dy,
      Math.min(GLOW_MAX, Math.round(r.w * 0.75)),
      enemy.kind === "dragon" ? 0xbfeeff : THEME.rose,
    );
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = gone ? 0.12 : (arriving?.alpha ?? 1);
  const { rank, zoom } = foeZoom(enemy);
  const flinch = iced || arriving || unaware ? null : flinchOf(enemy);
  const sprite = foeSprite(enemy.kind, rank, frame, glow, light, dark, flinch);
  // The light of the sky on a small foe, and a heavier line around it in front of a burst.
  if (stage && !enemy.boss && (!light || dark))
    sprite.canvas = standingOut(sprite.canvas, dark ? null : stage, -1, dark || glow === null);
  const body = foeBody(enemy);
  // The ice reaches down to the ground, unless the foe hangs too high above it.
  const flies = height > 12;
  const foot = flies ? body.y + body.h + move.dy : battle.groundY;
  const tomb: TombPlace = {
    x: body.x + body.w / 2 + move.dx,
    foot,
    w: Math.min(body.w, 66),
    h: foot - body.y - move.dy,
    seed: enemy.slot,
    flies,
  };
  if (iced) drawTomb(ctx, tomb, ice, enemy.frozen, "back");
  drawFoeSprite(
    ctx,
    sprite,
    enemy.rect.x + enemy.rect.w / 2 + move.dx + (arriving?.dx ?? 0),
    r.y + r.h + move.dy + (arriving?.dy ?? 0),
    zoom,
  );
  ctx.globalAlpha = 1;
  if (iced) drawTomb(ctx, tomb, ice, enemy.frozen, "front");
  // Its shield, in the color of the element that cracks it.
  const shield = shieldOf(enemy);
  // It blinks out for the moment of a heavy blow, so nothing lies between the eye and the enemy.
  if (shield && !gone && !arriving && !dark) {
    drawShield(ctx, shield, { x: r.x + move.dx, y: r.y + move.dy, w: r.w, h: r.h }, tick);
  }
  if (aura && !gone && !arriving && !dark) {
    drawAuraMark(
      ctx,
      aura,
      // An innate aura never runs out, so its mark never blinks.
      enemy.aura === enemy.innate ? AURA_STEPS - 6 : enemy.auraSteps,
      // Beside the shield's bar when there is one, so the two never lie on each other.
      shieldOf(enemy) ? r.x + r.w / 2 + Math.max(14, r.w) / 2 + 6 : r.x + r.w / 2 + move.dx,
      shieldOf(enemy) ? r.y - 12 : r.y - 7 + move.dy,
      tick,
    );
  }

  // Stunned (a parried rush, or a wall in the way): three stars circle over its head.
  if (enemy.stun > 0 && !gone) {
    const cx = r.x + r.w / 2 + move.dx;
    const cy = r.y - 4 + move.dy;
    for (let k = 0; k < 3; k++) {
      const a = tick * 0.15 + (k * Math.PI * 2) / 3;
      const sx = Math.round(cx + Math.cos(a) * (r.w / 2 + 2));
      const sy = Math.round(cy + Math.sin(a) * 2);
      ctx.fillStyle = k === 0 ? "#ffffff" : GOLD;
      ctx.fillRect(sx, sy - 1, 1, 3);
      ctx.fillRect(sx - 1, sy, 3, 1);
    }
  }
  // Rushing: speed lines streaming off its back.
  if (enemy.act?.kind === "charge" && enemy.act.phase === "go" && !gone) {
    ctx.globalAlpha = 0.7;
    for (let k = 0; k < 4; k++) {
      const ly = Math.round(r.y + 2 + ((k * r.h) / 4 + ((tick + k * 3) % 3)));
      const lx = Math.round(r.x + r.w + 2 + ((tick * 2 + k * 5) % 6));
      plotLine(ctx, lx, ly, lx + 5 + (k & 1) * 3, ly, k & 1 ? "#ffffff" : ROSE);
    }
    ctx.globalAlpha = 1;
  }

  // Electro-Charged: little sparks jump around the enemy while the shocks last.
  if (enemy.charged > 0 && !gone) {
    const electro = cssColor(THEME.electro.hi);
    for (let k = 0; k < 3; k++) {
      const seed = (tick >> 2) * 7 + k * 13;
      const sx = r.x + ((seed * 37) % r.w);
      const sy = r.y + ((seed * 53) % r.h);
      plotLine(ctx, sx, sy, sx + (seed & 1 ? 2 : -2), sy + 2, k === 0 ? "#ffffff" : electro);
    }
  }
}

/** Steps an aura lasts on the enemy, the same number battle.ts uses. */
const AURA_STEPS = Math.round(CONFIG.battle.auraSec * CONFIG.loop.simHz);

/**
 * The element now on the enemy, as a small mark over its head (see marks.ts). It swells a little as
 * the element lands (a scale about its middle), and blinks in its last second as a warning that the
 * aura is about to fade.
 */
function drawAuraMark(
  ctx: CanvasRenderingContext2D,
  aura: Aura,
  stepsLeft: number,
  x: number,
  y: number,
  tick: number,
): void {
  const age = Math.max(0, AURA_STEPS - stepsLeft);
  const s = age < 6 ? 1 - age / 36 : 5 / 6;
  if (stepsLeft < 60 && (tick >> 3) & 1) return;
  const bob = (tick >> 4) & 1;
  const cx = Math.round(x);
  // Under the boss's bar and the lines below it, however high the enemy flies.
  const cy = Math.max(cx > 58 && cx < 134 ? 29 : 9, Math.round(y)) - bob;
  drawElementMark(ctx, aura, cx, cy, s, tick);
}

/** A beaten enemy falls apart in its own way (see defeatPose) instead of blinking out. */
function drawFallingEnemy(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  enemy: Enemy,
  frame: number,
  unaware: boolean,
): void {
  const t = enemy.fallen / FALL_STEPS;
  const gap = Math.max(0, battle.groundY - (enemy.rect.y + enemy.rect.h));
  const pose = defeatPose(enemy.kind, t, gap);
  const { rank, zoom } = foeZoom(enemy);
  const light = t < 0.12 && !unaware ? (enemy.struckBy ?? "plain") : null;
  const dark = light !== null && light !== "plain" && enemy.struckHard;
  const sprite = foeSprite(enemy.kind, rank, frame, null, light, dark);
  const w = sprite.canvas.width * zoom;
  const h = sprite.canvas.height * zoom;
  const cx = enemy.rect.x + enemy.rect.w / 2 - sprite.centerX * zoom + pose.dx + w / 2;
  const cy = enemy.rect.y + enemy.rect.h - sprite.baseY * zoom + pose.dy + h / 2;
  ctx.globalAlpha = Math.max(0, Math.min(1, pose.alpha));
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  if (pose.rot !== 0) ctx.rotate(pose.rot);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite.canvas, -w / 2, -h / 2, w, h);
  ctx.restore();
  ctx.globalAlpha = 1;
}

/**
 * While the enemy charges an attack, its muzzle glows and the screen shows where the shape will go:
 * a dotted lane for bolts and triangles, a dotted arc for the cube, the rolling line for the wheel,
 * and a marked spot on the ground for shapes that fall from above.
 */
function drawWarning(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const e of battle.foes) if (battle.warningOf(e)) drawWarningOf(ctx, battle, e, tick);
}

function drawWarningOf(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  enemy: Enemy,
  tick: number,
): void {
  const m = battle.muzzleOf(enemy);
  const on = (tick >> 2) & 1;
  const kind = enemy.nextAttack;
  drawCharge(ctx, m.x, m.y, tick);

  // The path of the shot, in dots two pixels across at the sprites' pixel size.
  ctx.globalAlpha = on ? 0.75 : 0.35;
  const px = CONFIG.grid.renderScale;
  const dots = (points: readonly (readonly [number, number])[]) => {
    ctx.fillStyle = ROSE;
    for (const [x, y] of points) {
      ctx.fillRect(Math.round(x * px) / px, Math.round(y * px) / px, 2 / px, 2 / px);
    }
  };
  const lane = (x0: number, y0: number, x1: number, y1: number) => {
    const n = 28;
    const pts: [number, number][] = [];
    for (let i = 1; i < n; i += 2) pts.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
    dots(pts);
  };
  const tx = battle.shrine.x + battle.shrine.w / 2;
  const ty = battle.shrine.y + battle.shrine.h / 2;
  const floor = battle.groundY;
  const target = enemy.nextTargetX;

  switch (kind) {
    case "bolt":
    case "triangle":
      lane(m.x, m.y, tx, ty);
      break;
    case "wheel":
      lane(m.x, floor - 6, battle.shrine.x + battle.shrine.w, floor - 6);
      break;
    case "star":
      // It hops along the ground: a lane just above the floor.
      lane(m.x, floor - 4, battle.shrine.x + battle.shrine.w, floor - 4);
      break;
    case "nova": {
      const aim = Math.atan2(ty - m.y, tx - m.x);
      for (const k of [-4, 0, 4]) {
        const a = aim + k * 0.05;
        lane(m.x, m.y, m.x + Math.cos(a) * 150, m.y + Math.sin(a) * 150);
      }
      break;
    }
    case "beam": {
      // The two edges of the sweep, and an arc joining them where the shrine stands.
      const { from, to } = beamAngles(m, battle.shrine, floor);
      const reach = Math.hypot(tx - m.x, ty - m.y) + 6;
      const arc: [number, number][] = [];
      for (let k = 0; k <= 8; k++) {
        const a = from + ((to - from) * k) / 8;
        arc.push([m.x + Math.cos(a) * reach, m.y + Math.sin(a) * reach]);
      }
      lane(m.x, m.y, arc[0]![0], arc[0]![1]);
      lane(m.x, m.y, arc[8]![0], arc[8]![1]);
      ctx.globalAlpha = on ? 0.9 : 0.5;
      plotPolyline(ctx, arc, ROSE);
      break;
    }
    case "cube": {
      const steps = 78;
      const g = 0.022;
      const vx = (tx - m.x) / steps;
      const vy = (ty - m.y) / steps - 0.5 * g * steps;
      const pts: [number, number][] = [];
      for (let t = 6; t < steps; t += 6) pts.push([m.x + vx * t, m.y + vy * t + 0.5 * g * t * t]);
      dots(pts);
      break;
    }
    case "square": {
      // A column of dots from the sky and a square outline on the spot where it will land.
      const col: [number, number][] = [];
      for (let y = 0; y < floor - 12; y += 4) col.push([target, y]);
      dots(col);
      ctx.globalAlpha = on ? 0.9 : 0.5;
      plotPolyline(
        ctx,
        [
          [target - 4, floor - 9],
          [target + 4, floor - 9],
          [target + 4, floor - 1],
          [target - 4, floor - 1],
        ],
        ROSE,
        true,
      );
      break;
    }
    case "charge": {
      // An arrow along the ground from the enemy to the shrine: it is coming through.
      const y = floor - 3;
      const end = battle.shrine.x + battle.shrine.w + 2;
      lane(m.x, y, end, y);
      ctx.globalAlpha = on ? 0.9 : 0.5;
      plotPolyline(
        ctx,
        [
          [end + 5, y - 4],
          [end, y],
          [end + 5, y + 4],
        ],
        ROSE,
      );
      break;
    }
    case "swoop": {
      // The dive's own curve: a quadratic Bezier from the enemy down past the hero to the shrine.
      const r = enemy.rect;
      const from = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      const to = {
        x: battle.shrine.x + battle.shrine.w - 2 + r.w / 2,
        y: battle.shrine.y + battle.shrine.h * 0.4,
      };
      const ctrl = swoopControl(from, to, battle.hero.centerX, floor - r.h / 2);
      const pts: [number, number][] = [];
      for (let k = 1; k < 24; k++) {
        const p = bezier(from, ctrl, to, k / 24);
        pts.push([p.x, p.y]);
      }
      dots(pts);
      break;
    }
    case "slam": {
      // Ripples along the floor all the way to the shrine.
      for (let x = battle.shrine.x + battle.shrine.w; x < m.x; x += 6) {
        const h = 1 + ((x + (tick >> 1)) % 3);
        ctx.fillStyle = ROSE;
        ctx.fillRect(x, floor - h, 1, h);
      }
      break;
    }
    case "rune": {
      // The spot under the hero where the rune will open: a ring on the ground.
      const x = battle.hero.centerX;
      ctx.globalAlpha = on ? 0.9 : 0.5;
      plotPolyline(
        ctx,
        Array.from({ length: 17 }, (_, k) => {
          const a = (k / 16) * Math.PI * 2;
          return [x + Math.cos(a) * 6, floor - 2 + Math.sin(a) * 1.5] as const;
        }),
        HEX,
        true,
      );
      break;
    }
    case "slash": {
      // It will blink in front of the hero: a slash mark where the blade will fall.
      const x = battle.hero.x + 18;
      ctx.globalAlpha = on ? 0.9 : 0.5;
      plotLine(ctx, x + 4, floor - 20, x - 6, floor - 4, ROSE);
      plotLine(ctx, x + 5, floor - 20, x - 5, floor - 4, "#ffffff");
      break;
    }
    case "pyramid": {
      for (const offset of [-12, 0, 12]) {
        const x = target + offset + 6;
        ctx.globalAlpha = on ? 0.9 : 0.5;
        plotPolyline(
          ctx,
          [
            [x - 3, floor - 1],
            [x + 3, floor - 1],
            [x, floor - 7],
          ],
          ROSE,
          true,
        );
        const col: [number, number][] = [];
        for (let y = 0; y < floor - 10; y += 5) col.push([x, y]);
        ctx.globalAlpha = on ? 0.35 : 0.15;
        dots(col);
      }
      break;
    }
  }
  ctx.globalAlpha = 1;
}

/** The colors of an enemy's shots: (main, deep, highlight, tint for lit orbs). */
interface ShotLook {
  main: string;
  deep: string;
  hi: string;
  tint: string;
}

/**
 * Each enemy throws shots in its own colors, so a glance tells whose shot is coming. A shot
 * from a scene without an owner (or the Herald's) keeps the rose of the curse.
 */
const SHOT_LOOKS: Record<EnemyKind, ShotLook> = {
  herald: { main: ROSE, deep: ROSE_DEEP, hi: "#ffffff", tint: "#ffd0dc" },
  wisp: { main: "#b48cff", deep: "#5a3aa8", hi: "#e8fbff", tint: "#d6c4ff" },
  brute: { main: "#c98a4a", deep: "#6a4422", hi: "#ffe2b0", tint: "#e8c08a" },
  phantom: { main: "#7a5ab8", deep: "#241433", hi: "#d6c8ff", tint: "#a98ad8" },
  slime: { main: "#4fb4e8", deep: "#1c5a8a", hi: "#e6f8ff", tint: "#9ad8f6" },
  drake: { main: "#ff8a3a", deep: "#9a2e10", hi: "#fff0a0", tint: "#ffc070" },
  witch: { main: "#c86ae0", deep: "#4a1a5e", hi: "#b8ff8a", tint: "#e6a8f2" },
  dragon: { main: "#8fd8ee", deep: "#2a6a8e", hi: "#ffffff", tint: "#d0f4ff" },
  blot: { main: "#c0426e", deep: "#1a1638", hi: "#f2d8ff", tint: "#8a5a9e" },
  chime: { main: "#c9a66a", deep: "#4a3a78", hi: "#f6f0ff", tint: "#d6c4ff" },
  gatehand: { main: "#b08a5a", deep: "#3a3440", hi: "#ffd890", tint: "#d8b888" },
  hearth: { main: "#ff9a4a", deep: "#7a2a14", hi: "#fff0b0", tint: "#ffc88a" },
  veil: { main: "#b8a8e0", deep: "#4a3f70", hi: "#ffffff", tint: "#e0d8f6" },
  doll: { main: "#a860c8", deep: "#3a1a44", hi: "#ffe0f4", tint: "#d8a8e8" },
  crow: { main: "#a4d8f0", deep: "#1e3a5a", hi: "#ffffff", tint: "#d8f2ff" },
};

function shotLook(p: Projectile): ShotLook {
  return SHOT_LOOKS[p.look ?? "herald"];
}

/** Shots that fly through the air trail fire in their own colors (see comet.ts). */
const FLYING = new Set(["bolt", "triangle", "square", "cube", "nova", "star", "pyramid", "wheel"]);

/** A filled disk drawn by scanlines (alpha comes from the caller). */
function disk(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy));
    ctx.fillRect(Math.round(cx) - half, Math.round(cy) + dy, half * 2 + 1, 1);
  }
}

/** Canvas pixels to a cell. */
const FINE = CONFIG.grid.renderScale;

/**
 * Draws around the middle of a shot in canvas pixels instead of cells, so its shape has the grain
 * of the sprites. The primitives stay the same; they only get a finer grid.
 */
function fine(ctx: CanvasRenderingContext2D, p: Projectile, draw: () => void): void {
  ctx.save();
  ctx.translate(Math.round((p.x + 0.5) * FINE) / FINE, Math.round((p.y + 0.5) * FINE) / FINE);
  ctx.scale(1 / FINE, 1 / FINE);
  draw();
  ctx.restore();
}

const TURN = Math.PI * 2;

/** A shot whose shape turns, from the pictures kept of it; `reach` is its radius in canvas pixels. */
function turning(
  ctx: CanvasRenderingContext2D,
  p: Projectile,
  c: ShotLook,
  reach: number,
  angle: number,
  period: number,
  steps: number,
  paint: (to: CanvasRenderingContext2D, angle: number) => void,
): void {
  const key = `${p.kind}${p.size}${c.main}${c.hi}${c.deep}`;
  drawTurning(ctx, p.x, p.y, key, reach + 4, angle, period, steps, paint);
}

/** A filled polygon with an ink rim and a light edge two pixels wide. */
function solidShape(
  ctx: CanvasRenderingContext2D,
  pts: readonly (readonly [number, number])[],
  fill: string,
  edge: string,
): void {
  for (const [dx, dy] of [
    [-1, 0],
    [2, 0],
    [0, -1],
    [0, 2],
  ] as const) {
    plotPolyline(ctx, moved(pts, dx, dy), INK_RIM, true);
  }
  fillPolygon(ctx, pts, fill);
  plotPolyline(ctx, pts, edge, true);
  plotPolyline(ctx, moved(pts, 1, 0), edge, true);
  plotPolyline(ctx, moved(pts, 0, 1), edge, true);
}

const INK_RIM = "#0b0f1a";

function moved(
  pts: readonly (readonly [number, number])[],
  dx: number,
  dy: number,
): [number, number][] {
  return pts.map(([x, y]) => [x + dx, y + dy]);
}

/** A line three pixels wide: a cross of pixels at every step of a Bresenham line. */
function thickLine(
  ctx: CanvasRenderingContext2D,
  a: readonly [number, number],
  b: readonly [number, number],
  color: string,
): void {
  ctx.fillStyle = color;
  for (const [x, y] of linePixels(a[0], a[1], b[0], b[1])) {
    ctx.fillRect(x - 1, y, 3, 1);
    ctx.fillRect(x, y - 1, 1, 3);
  }
}

/** A line two pixels wide. */
function wideLine(
  ctx: CanvasRenderingContext2D,
  a: readonly [number, number],
  b: readonly [number, number],
  color: string,
): void {
  ctx.fillStyle = color;
  for (const [x, y] of linePixels(a[0], a[1], b[0], b[1])) ctx.fillRect(x, y, 2, 1);
}

/**
 * Where a falling square will land: the first solid surface (or the floor) under it, marked with
 * blinking brackets and a dotted drop line, so a roof can be painted in time.
 */
function landingMark(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  p: Projectile,
  c: ShotLook,
  tick: number,
): void {
  const cx = Math.round(p.x);
  const s = Math.round(p.size);
  let land = battle.groundY;
  for (
    let y = Math.max(0, Math.round(p.y) + s + 1);
    y < battle.groundY && land === battle.groundY;
    y++
  ) {
    for (let x = cx - s; x <= cx + s; x++) {
      const cell = battle.grid.get(x, y);
      if (isSolidCell(cell) || cell === Element.Water || cell === Element.Charged) {
        land = y;
        break;
      }
    }
  }
  const on = (tick >> 2) & 1;
  ctx.globalAlpha = on ? 0.95 : 0.55;
  ctx.fillStyle = c.hi;
  const w = s + 2;
  ctx.fillRect(cx - w, land - 1, 3, 1);
  ctx.fillRect(cx + w - 2, land - 1, 3, 1);
  ctx.fillRect(cx - w, land - 3, 1, 2);
  ctx.fillRect(cx + w, land - 3, 1, 2);
  ctx.fillStyle = c.main;
  ctx.fillRect(cx - 1, land - 2, 3, 1);
  ctx.globalAlpha = 0.35;
  for (let y = Math.round(p.y) + s + 3; y < land - 3; y += 3) ctx.fillRect(cx, y, 1, 1);
  ctx.globalAlpha = 1;
}

/** Each shape is drawn with the primitives from shapes.ts: lines, circles, polygons, 3D wireframes. */
function drawProjectiles(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const p of battle.projectiles) {
    const x = Math.round(p.x);
    const c = shotLook(p);
    if (FLYING.has(p.kind)) drawTail(ctx, p.x, p.y, p.vx, p.vy, Math.max(2, p.size), c, tick);
    if (p.kind === "square") landingMark(ctx, battle, p, c, tick);
    switch (p.kind) {
      case "slam": {
        // A shock wave rolling along the ground: a crest (a sine bump) with dust kicked up.
        const g = battle.groundY;
        for (let dx = -p.size - 3; dx <= p.size; dx++) {
          const h = Math.round(Math.max(0, Math.cos((dx / (p.size + 3)) * Math.PI * 0.5)) * 5);
          if (h <= 0) continue;
          ctx.fillStyle = dx === -p.size ? c.hi : dx & 1 ? c.main : c.deep;
          ctx.fillRect(x + dx, g - h, 1, h);
        }
        ctx.fillStyle = c.hi;
        ctx.fillRect(x - p.size - 1, g - 6 - ((tick >> 1) & 1), 1, 1);
        ctx.fillRect(x + 1, g - 4 - ((tick >> 2) & 1), 1, 1);
        break;
      }
      case "rune": {
        // A rune on the ground: a turning star in a ring that glows brighter, then a pillar.
        const total = Math.round(CONFIG.battle.body.runeSec * CONFIG.loop.simHz);
        const g = battle.groundY;
        if (p.life > 0) {
          const k = 1 - p.life / total;
          // Light rising out of the ground over the rune's width, taller as it charges.
          const rise = Math.round(4 + k * 26);
          for (let dx = -p.size; dx <= p.size; dx++) {
            const edge = 1 - Math.abs(dx) / (p.size + 1);
            ctx.globalAlpha = (0.12 + 0.3 * k) * edge;
            ctx.fillStyle = dx & 1 ? c.main : c.hi;
            ctx.fillRect(Math.round(p.x) + dx, g - rise, 1, rise);
          }
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = c.hi;
          for (let m = 0; m < 3; m++) {
            const my = g - ((tick * 0.6 + m * 9) % rise);
            ctx.fillRect(
              Math.round(p.x) + ((m * 5 + (tick >> 3)) % (p.size * 2)) - p.size,
              Math.round(my),
              1,
              1,
            );
          }
          const ring: [number, number][] = [];
          for (let a = 0; a <= 16; a++) {
            const t = (a / 16) * Math.PI * 2;
            ring.push([p.x + Math.cos(t) * p.size, g - 2 + Math.sin(t) * 1.6]);
          }
          ctx.globalAlpha = 0.4 + k * 0.6;
          plotPolyline(ctx, ring, c.main, true);
          const star = starPolygon(p.x, g - 2, p.size * 0.7, p.size * 0.3, 5, p.angle);
          plotPolyline(
            ctx,
            star.map(([sx, sy]) => [sx, g - 2 + (sy - (g - 2)) * 0.25] as const),
            (tick >> 2) & 1 ? c.hi : c.main,
            true,
          );
          ctx.globalAlpha = 1;
        } else {
          // The pillar: columns of light that thin out as it fades.
          const fade = 1 + p.life / 16;
          ctx.globalAlpha = fade;
          for (let dx = -p.size; dx <= p.size; dx++) {
            ctx.fillStyle = Math.abs(dx) < 2 ? "#ffffff" : dx & 1 ? c.hi : c.main;
            ctx.fillRect(Math.round(p.x) + dx, 0, 1, g);
          }
          ctx.globalAlpha = 1;
        }
        break;
      }
      case "triangle": {
        // A triangle rotated to point along its flight, filled by scanlines, then outlined.
        const s = p.size * FINE;
        turning(ctx, p, c, s * 1.45, p.angle, TURN, 64, (to, angle) => {
          const at = (x: number, y: number): [number, number] =>
            rotate2d([x * s, y * s], angle) as [number, number];
          solidShape(to, [at(1.3, 0), at(-1, -0.9), at(-1, 0.9)], c.main, c.hi);
          // The side away from the light.
          fillPolygon(to, [at(0.7, 0.1), at(-0.75, 0.1), at(-0.75, 0.6)], c.deep);
        });
        break;
      }
      case "square": {
        const s = p.size * FINE;
        const box = (k: number): [number, number][] => [
          [-s * k, -s * k],
          [s * k, -s * k],
          [s * k, s * k],
          [-s * k, s * k],
        ];
        fine(ctx, p, () => {
          solidShape(ctx, box(1), c.main, c.hi);
          // A bevel: the lower right lies in shadow, the face is set in.
          fillPolygon(
            ctx,
            [box(1)[2]!, [s, -s * 0.8], [s * 0.6, -s * 0.6], [s * 0.6, s * 0.6]],
            c.deep,
          );
          fillPolygon(
            ctx,
            [box(1)[2]!, [-s * 0.8, s], [-s * 0.6, s * 0.6], [s * 0.6, s * 0.6]],
            c.deep,
          );
          plotPolyline(ctx, box(0.6), c.deep, true);
          plotPolyline(ctx, box(0.35), c.hi, true);
        });
        break;
      }
      case "wheel": {
        // Rings around a hub (filled circles, the rim by the midpoint algorithm) with spokes rotated
        // by the rolling angle.
        const r = Math.round(p.size * FINE);
        turning(ctx, p, c, r, p.angle, TURN / 5, 16, (to, turn) => {
          for (const [k, color] of [
            [r + 1, INK_RIM],
            [r, c.main],
            [r - 5, INK_RIM],
            [r - 6, c.deep],
          ] as const) {
            to.fillStyle = color;
            disk(to, 0, 0, k);
          }
          plotCircle(to, 0, 0, r - 1, c.hi);
          for (let k = 0; k < 5; k++) {
            const a = turn + (k * Math.PI * 2) / 5;
            // Each spoke is bent back like a blade.
            const mid = rotate2d([r * 0.45, 0], a) as [number, number];
            const end = rotate2d([r - 4, 0], a - 0.45) as [number, number];
            thickLine(to, [0, 0], mid, c.main);
            thickLine(to, mid, end, c.main);
            plotLine(to, mid[0], mid[1], end[0], end[1], c.hi);
          }
          for (const [k, color] of [
            [5, INK_RIM],
            [4, c.main],
            [2, c.hi],
          ] as const) {
            to.fillStyle = color;
            disk(to, 0, 0, k);
          }
        });
        break;
      }
      case "cube": {
        const pts = projectShape(CUBE_VERTICES, p.size * FINE, p.rotX, p.rotY, 4);
        fine(ctx, p, () => {
          for (const [a, b] of CUBE_EDGES) thickLine(ctx, pts[a]!, pts[b]!, INK_RIM);
          for (const [a, b] of CUBE_EDGES) {
            const color = (a + b) & 1 ? c.main : c.hi;
            wideLine(ctx, pts[a]!, pts[b]!, color);
          }
        });
        drawBall(ctx, p.x, p.y, 1.25, c);
        break;
      }
      case "nova":
        // A small ball of light.
        drawBall(ctx, p.x, p.y, 1.5, c);
        break;
      case "star": {
        // A five-point star turning as it bounces, filled by scanlines and outlined.
        const r = (p.size + 1.4) * FINE;
        turning(ctx, p, c, r, p.angle, TURN / 5, 16, (to, turn) => {
          solidShape(to, starPolygon(0, 0, r, p.size * 0.5 * FINE, 5, turn), c.main, c.hi);
          fillPolygon(to, starPolygon(0, 0, r * 0.45, r * 0.2, 5, turn), c.hi);
        });
        break;
      }
      case "beam": {
        // A thick line from the muzzle to wherever it stopped, with a hot core and a flare.
        const flick = (tick >> 1) & 1;
        ctx.globalAlpha = 0.55;
        plotLine(ctx, p.x, p.y - 1, p.endX, p.endY - 1, c.deep);
        plotLine(ctx, p.x, p.y + 1, p.endX, p.endY + 1, c.deep);
        ctx.globalAlpha = 1;
        plotLine(ctx, p.x, p.y, p.endX, p.endY, c.main);
        if (flick) plotLine(ctx, p.x, p.y, p.endX, p.endY, c.hi);
        plotCircle(ctx, p.endX, p.endY, flick ? 3 : 2, c.hi);
        break;
      }
      case "pyramid": {
        const size = p.size * FINE;
        turning(ctx, p, c, size * 2.6, p.rotY, TURN, 48, (to, turn) => {
          const pts = projectShape(PYRAMID_VERTICES, size, 0.35, turn, 4);
          for (const [a, b] of PYRAMID_EDGES) thickLine(to, pts[a]!, pts[b]!, INK_RIM);
          for (const [a, b] of PYRAMID_EDGES) {
            wideLine(to, pts[a]!, pts[b]!, b === 4 ? c.hi : c.main);
          }
        });
        break;
      }
      default:
        // The shadow orb: a small sphere lit from the upper left (see comet.ts).
        drawBall(ctx, p.x, p.y, 2.25, c);
    }
  }
}
