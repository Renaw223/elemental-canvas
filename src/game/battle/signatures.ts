// The signature attacks: one for each boss, out of its own story. Each one is announced by name,
// shows on the field where and when it will land, and has an answer that fits it: jump it, walk
// out of it, parry it, wall it off, or meet it with the right element.
//
// Pure rules: nothing is drawn here (see gfx/hazards.ts), and the battle hands in what a hazard
// may touch, so the tests and the balance bots run the same code as the game.

import { Element, isSolidCell, type ElementId } from "../../core/elements";
import type { Grid } from "../../core/grid";
import { ATTACKS, type SignatureAttack } from "./attacks";
import { HERO_HEIGHT, HERO_WIDTH, type Hero } from "./hero";
import type { BattleEvent, Enemy, Rect } from "./types";
import type { WeaponElement } from "./weapons";

/** One signature attack while it lasts. */
export interface Hazard {
  kind: SignatureAttack;
  owner: Enemy;
  /** Steps since it began. */
  t: number;
  /** The moving front: the brush stroke, the crack, the wave. */
  x: number;
  /** Places it will land, with the step each one was marked on. */
  marks: Mark[];
  /** Strength left (1 is full): what the player does wears it down. */
  power: number;
  hitHero: boolean;
  /** Where its owner stood before it moved. */
  homeX: number;
  homeY: number;
}

export interface Mark {
  x: number;
  /** Half its width in cells. */
  half: number;
  /** Step it appeared, and step it lands. */
  from: number;
  at: number;
  landed: boolean;
  /** Put out, melted, or blocked. */
  out: boolean;
  /** It lands on the shrine instead of the hero. */
  shrine: boolean;
}

/** The numbers, in steps (60 a second) and cells. */
export const SIGNATURE = {
  /** How long each one keeps the turn, so nothing else is announced on top of it. */
  turn: {
    erase: 110,
    thunder: 140,
    quake: 110,
    scorch: 100,
    flash: 170,
    tide: 170,
    thread: 110,
    snap: 120,
  } satisfies Record<SignatureAttack, number>,
  erase: { windup: 18, speed: 1.15, height: 11, width: 5, thirst: 90 },
  thunder: { every: 30, warn: 46, half: 5, roof: 8 },
  quake: { speed: 2.6, wait: 46, half: 9, gap: 11, height: 11, wall: 8 },
  scorch: { warn: 46, last: 300, half: 8, burnEvery: 60, douse: 4 },
  flash: { cuts: 3, every: 50, arrive: 18, strike: 36, reach: 17, wall: 10 },
  tide: { pull: 56, speed: 1.45, height: 13, width: 8, power: 70 },
  thread: { hold: 100, slack: 18, bindSteps: 54, sealSteps: 180 },
  snap: { every: 34, warn: 50, half: 10, steps: 84, shield: 8 },
} as const;

/** What a hazard may see and touch. Battle hands this in. */
export interface HazardWorld {
  readonly grid: Grid;
  readonly hero: Hero;
  readonly shrine: Rect;
  readonly groundY: number;
  /** The element of the member on the field. */
  element(): WeaponElement;
  /** If the parry window is open, uses it and returns true. */
  parry(x: number, y: number): boolean;
  /** True while the parry window is open. */
  parrying(): boolean;
  /** A parried cut: its owner reels. */
  guardBreak(e: Enemy): void;
  hurtHero(): void;
  freezeHero(steps: number): void;
  hitShrine(amount: number): void;
  emit(e: BattleEvent): void;
}

const edgeOf = (w: HazardWorld): number => w.shrine.x + w.shrine.w;

function mark(x: number, half: number, from: number, at: number, shrine = false): Mark {
  return { x: Math.round(x), half, from, at, landed: false, out: false, shrine };
}

/** Starts a boss's signature attack. */
export function startHazard(kind: SignatureAttack, owner: Enemy, w: HazardWorld): Hazard {
  const r = owner.rect;
  const h: Hazard = {
    kind,
    owner,
    t: 0,
    x: r.x,
    marks: [],
    power: 1,
    hitHero: false,
    homeX: r.x,
    homeY: r.y,
  };
  const edge = edgeOf(w);
  const hero = w.hero.centerX;
  switch (kind) {
    case "thunder": {
      // Two bolts look for the hero, the last one for the shrine.
      const T = SIGNATURE.thunder;
      h.marks.push(mark(hero, T.half, 0, T.warn));
      break;
    }
    case "quake": {
      // Fissures with solid ground between them: one under the hero, one at the shrine's door.
      const Q = SIGNATURE.quake;
      const step = Q.half * 2 + Q.gap;
      const lo = edge + Q.half - 4;
      for (let x = lo, k = 0; x + Q.half < r.x && k < 5; x += step, k++) {
        h.marks.push(mark(x, Q.half, 0, 0, k === 0));
      }
      // The row slides so that one of them opens under the hero, the door's stays.
      const near = h.marks.slice(1).sort((a, b) => Math.abs(a.x - hero) - Math.abs(b.x - hero))[0];
      if (near && Math.abs(hero - h.marks[0]!.x) > step * 0.6) {
        const slide = Math.round(hero - near.x);
        for (const m of h.marks.slice(1)) m.x += slide;
      }
      break;
    }
    case "scorch": {
      const S = SIGNATURE.scorch;
      const far = hero < edge + 34 ? hero + 30 : hero - 30;
      h.marks.push(mark(edge + S.half - 2, S.half, 0, S.warn, true));
      h.marks.push(mark(Math.max(hero, edge + S.half * 3), S.half, 0, S.warn));
      h.marks.push(mark(Math.max(far, edge + S.half * 5), S.half, 0, S.warn));
      break;
    }
    case "tide":
      h.x = w.grid.width + 4;
      break;
    case "thread":
      h.x = hero;
      break;
    case "snap":
      h.marks.push(mark(hero, SIGNATURE.snap.half, 0, SIGNATURE.snap.warn));
      break;
    default:
      break;
  }
  return h;
}

/** The hero's body against a span of the ground, and not jumping over it. */
function standsIn(w: HazardWorld, x0: number, x1: number, height: number): boolean {
  const h = w.hero;
  return h.x + HERO_WIDTH >= x0 && h.x <= x1 && h.lift < height;
}

/** How many cells of a kind lie in a box above the ground. */
function countCells(
  w: HazardWorld,
  x0: number,
  x1: number,
  height: number,
  want: (c: ElementId) => boolean,
): number {
  let n = 0;
  for (let y = Math.max(0, w.groundY - height); y < w.groundY; y++) {
    for (let x = Math.round(x0); x <= x1; x++) {
      if (w.grid.inBounds(x, y) && want(w.grid.get(x, y))) n++;
    }
  }
  return n;
}

/** Clears a column of paint and returns how many cells went. */
function wash(w: HazardWorld, x: number, height: number, weight: (c: ElementId) => number): number {
  let n = 0;
  for (let y = Math.max(0, w.groundY - height); y < w.groundY; y++) {
    if (!w.grid.inBounds(x, y)) continue;
    const here = w.grid.get(x, y);
    if (here === Element.Empty) continue;
    n += weight(here);
    w.grid.set(x, y, Element.Empty);
  }
  return n;
}

/** Ends a hazard because the player undid it. */
function undo(h: Hazard, w: HazardWorld, x: number, y: number): true {
  w.emit({ kind: "signatureBroken", attack: h.kind, x: Math.round(x), y: Math.round(y) });
  return true;
}

const isWater = (c: ElementId): boolean => c === Element.Water || c === Element.Charged;

/**
 * One step of a signature attack. Returns true when it is over. While its owner is frozen or
 * reeling, an attack made with its own body waits; when its owner is beaten it ends.
 */
export function stepHazard(h: Hazard, w: HazardWorld): boolean {
  if (h.owner.dead) return true;
  const held = h.owner.frozen > 0 || h.owner.stun > 0;
  if (held && (h.kind === "flash" || h.kind === "thunder" || h.kind === "thread")) {
    goHome(h);
    return undo(h, w, h.owner.rect.x, h.owner.rect.y);
  }
  h.t++;
  switch (h.kind) {
    case "erase":
      return stepErase(h, w);
    case "thunder":
      return stepThunder(h, w);
    case "quake":
      return stepQuake(h, w);
    case "scorch":
      return stepScorch(h, w);
    case "flash":
      return stepFlash(h, w);
    case "tide":
      return stepTide(h, w);
    case "thread":
      return stepThread(h, w);
    case "snap":
      return stepSnap(h, w);
  }
}

/** Puts a boss that moved back where it stood. */
function goHome(h: Hazard): void {
  if (h.kind !== "flash" && h.kind !== "thunder") return;
  const e = h.owner;
  e.rect.x = h.homeX;
  e.rect.y = h.homeY;
  e.px = h.homeX;
  e.act = null;
}

/** Moves a boss in the blink of an eye, with a streak from where it was. */
function flashTo(h: Hazard, w: HazardWorld, x: number, y: number): void {
  const r = h.owner.rect;
  const x0 = r.x + r.w / 2;
  const y0 = r.y + r.h / 2;
  r.x = Math.round(x);
  r.y = Math.round(y);
  w.emit({
    kind: "flashStep",
    enemy: h.owner.kind,
    x0,
    y0,
    x1: r.x + r.w / 2,
    y1: r.y + r.h / 2,
  });
}

/**
 * Painted Out (the Herald): one long stroke of a dry brush wipes the field from right to left, and
 * every painted thing in its way. He takes colors back, so colors are what he drinks: the more
 * paint the stroke goes through, the less is left of it at the shrine. Jump it, or parry it.
 */
function stepErase(h: Hazard, w: HazardWorld): boolean {
  const E = SIGNATURE.erase;
  if (h.t <= E.windup) return false;
  const before = Math.round(h.x);
  h.x -= E.speed;
  for (let x = Math.round(h.x); x < before; x++) {
    h.power -= wash(w, x, E.height, () => 1) / E.thirst;
  }
  if (h.power <= 0.1) return undo(h, w, h.x, w.groundY - 6);
  if (!h.hitHero && standsIn(w, h.x, h.x + E.width, E.height - 2)) {
    h.hitHero = true;
    if (w.parry(h.x, w.groundY - 8)) return undo(h, w, h.x, w.groundY - 8);
    w.hurtHero();
  }
  if (h.x <= edgeOf(w)) {
    w.hitShrine(Math.round(ATTACKS.erase.damage * h.power));
    w.emit({ kind: "signature", attack: "erase", x: h.x, y: w.groundY - 6, w: E.width });
    return true;
  }
  return false;
}

/**
 * Thunder Song (the Wisp): she crosses the sky faster than her own thunder and calls one bolt
 * after another down where she passes. The first two look for the hero, the last for the shrine. A
 * stone roof takes a bolt.
 */
function stepThunder(h: Hazard, w: HazardWorld): boolean {
  const T = SIGNATURE.thunder;
  const n = h.marks.length;
  if (n < 3 && h.t === n * T.every) {
    const shrine = n === 2;
    const x = shrine ? w.shrine.x + w.shrine.w / 2 : w.hero.centerX;
    h.marks.push(mark(x, T.half, h.t, h.t + T.warn, shrine));
  }
  for (const m of h.marks) {
    // She is over the mark a moment before the bolt.
    if (h.t === m.at - 12) flashTo(h, w, m.x - h.owner.rect.w / 2, h.homeY - 10);
    if (m.landed || h.t < m.at) continue;
    m.landed = true;
    const roof = roofOver(w, m.x - m.half, m.x + m.half);
    if (roof.cells >= T.roof) {
      m.out = true;
      for (let x = Math.round(m.x - 2); x <= m.x + 2; x++) {
        for (let y = roof.y; y < roof.y + 3; y++) {
          if (w.grid.inBounds(x, y) && isSolidCell(w.grid.get(x, y))) {
            w.grid.set(x, y, Element.Empty);
          }
        }
      }
      w.emit({ kind: "signature", attack: "thunder", x: m.x, y: roof.y, w: m.half });
      w.emit({ kind: "projectileBlocked", x: m.x, y: roof.y, on: "stone" });
      continue;
    }
    w.emit({
      kind: "signature",
      attack: "thunder",
      x: m.x,
      y: m.shrine ? w.shrine.y : w.groundY,
      w: m.half,
    });
    if (m.shrine) w.hitShrine(ATTACKS.thunder.damage);
    else if (standsIn(w, m.x - m.half, m.x + m.half, 999) && !w.parry(m.x, w.groundY - 12)) {
      w.hurtHero();
    }
  }
  if (h.t < T.every * 2 + T.warn + 14) return false;
  flashTo(h, w, h.homeX, h.homeY);
  goHome(h);
  return true;
}

/** The highest stone or ice over a span, and how many columns of it are covered. */
function roofOver(w: HazardWorld, x0: number, x1: number): { cells: number; y: number } {
  let cells = 0;
  let top = w.groundY;
  for (let x = Math.round(x0); x <= x1; x++) {
    for (let y = 0; y < w.groundY - HERO_HEIGHT; y++) {
      if (w.grid.inBounds(x, y) && isSolidCell(w.grid.get(x, y))) {
        cells++;
        top = Math.min(top, y);
        break;
      }
    }
  }
  return { cells, y: top };
}

/**
 * Breaking Ground (the Brute): the crack he held shut for a hundred years runs to the shrine, then
 * the ground bursts along it. Between the fissures the ground holds: stand there, or jump. Terra
 * stands firm, and stone laid over the fissure at the door spares the shrine.
 */
function stepQuake(h: Hazard, w: HazardWorld): boolean {
  const Q = SIGNATURE.quake;
  const goal = edgeOf(w) + 2;
  if (h.x > goal) {
    h.x = Math.max(goal, h.x - Q.speed);
    if (h.x === goal) for (const m of h.marks) m.at = h.t + Q.wait;
    return false;
  }
  const first = h.marks[0];
  if (!first || h.t < first.at) return false;
  if (!first.landed) {
    for (const m of h.marks) {
      m.landed = true;
      w.emit({ kind: "signature", attack: "quake", x: m.x, y: w.groundY, w: m.half });
      if (!h.hitHero && standsIn(w, m.x - m.half + 2, m.x + m.half - 2, 5)) {
        h.hitHero = true;
        if (w.element() !== "geo" && !w.parry(m.x, w.groundY - 8)) w.hurtHero();
      }
      if (!m.shrine) continue;
      const stone = countCells(w, m.x - m.half, m.x + m.half, Q.height, isSolidCell);
      for (let x = m.x - m.half; x <= m.x + m.half; x++) wash(w, x, Q.height, () => 0);
      if (stone >= Q.wall) {
        m.out = true;
        w.emit({ kind: "projectileBlocked", x: m.x, y: w.groundY - 4, on: "stone" });
      } else w.hitShrine(ATTACKS.quake.damage);
    }
  }
  return h.t > first.at + 40;
}

/**
 * Burning Field (the Drake): its breath sets patches of ground alight, one of them at the shrine's
 * door. Water puts them out: paint it, or let Marin walk through. Ember does not mind the heat.
 */
function stepScorch(h: Hazard, w: HazardWorld): boolean {
  const S = SIGNATURE.scorch;
  let burning = false;
  for (const m of h.marks) {
    if (m.out) continue;
    const inside = standsIn(w, m.x - m.half + 2, m.x + m.half - 2, 6);
    const water = countCells(w, m.x - m.half, m.x + m.half, 14, isWater);
    if (water >= S.douse || (m.landed && inside && w.element() === "water")) {
      m.out = true;
      w.emit({ kind: "signatureBroken", attack: "scorch", x: m.x, y: w.groundY - 4 });
      continue;
    }
    if (h.t < m.at) {
      burning = true;
      continue;
    }
    if (!m.landed) {
      m.landed = true;
      w.emit({ kind: "signature", attack: "scorch", x: m.x, y: w.groundY, w: m.half });
    }
    if (h.t >= m.at + S.last) continue;
    burning = true;
    if (inside && w.element() !== "fire") w.hurtHero();
    if (m.shrine && (h.t - m.at) % S.burnEvery === S.burnEvery - 1) {
      w.hitShrine(ATTACKS.scorch.damage);
    }
  }
  return !burning;
}

/**
 * Flash Step (the Phantom): she has walked this road in her head for so long that she no longer
 * crosses it. A glint shows where she will be, then she is there, and cuts. Three times, from one
 * side and the other. Step out of reach, jump, or parry one to end it. With nobody at the door
 * the cut is for the shrine, unless a wall stands there.
 */
function stepFlash(h: Hazard, w: HazardWorld): boolean {
  const F = SIGNATURE.flash;
  const r = h.owner.rect;
  const k = Math.floor((h.t - 1) / F.every);
  const at = (h.t - 1) % F.every;
  const edge = edgeOf(w);
  if (k >= F.cuts) {
    flashTo(h, w, h.homeX, h.homeY);
    goHome(h);
    return true;
  }
  if (at === 0) {
    const hero = w.hero;
    // The last cut is for the shrine when the hero has wandered off.
    const shrine = k === F.cuts - 1 && hero.x > edge + 30;
    const behind = k % 2 === 1 && hero.x - r.w - 4 > edge;
    const x = shrine ? edge + 4 : behind ? hero.x - r.w - 3 : hero.x + HERO_WIDTH + 3;
    h.marks.push(mark(x + r.w / 2, r.w / 2, h.t, h.t + F.strike, shrine));
  }
  const m = h.marks[k]!;
  if (at === F.arrive) flashTo(h, w, m.x - r.w / 2, w.groundY - r.h);
  if (at !== F.strike) return false;
  m.landed = true;
  w.emit({ kind: "signature", attack: "flash", x: m.x, y: w.groundY - 12, w: F.reach });
  if (standsIn(w, r.x - F.reach, r.x + r.w + F.reach, 14)) {
    if (w.parrying()) {
      goHome(h);
      w.guardBreak(h.owner);
      return undo(h, w, m.x, w.groundY - 12);
    }
    w.hurtHero();
  } else if (m.shrine) {
    const wall = countCells(w, edge + 1, r.x + r.w, 24, isSolidCell);
    if (wall >= F.wall) {
      for (let x = edge + 1; x <= r.x + r.w; x++) wash(w, x, 14, () => 0);
      w.emit({ kind: "projectileBlocked", x: edge + 4, y: w.groundY - 8, on: "stone" });
    } else w.hitShrine(ATTACKS.flash.damage);
  }
  return false;
}

/**
 * Rising Tide (the Tide King): the water draws back, then all of it comes. Stone wears the wave
 * down, ice twice as much, and Cryo skills freeze it where it stands. Jump the crest, or parry it
 * at the last moment and it parts.
 */
function stepTide(h: Hazard, w: HazardWorld): boolean {
  const T = SIGNATURE.tide;
  if (h.t <= T.pull) return false;
  const before = Math.round(h.x);
  h.x -= T.speed;
  let worn = 0;
  for (let x = Math.round(h.x); x < before; x++) {
    worn += wash(w, x, T.height, (c) => (c === Element.Ice ? 2 : isSolidCell(c) ? 1 : 0));
  }
  h.power -= worn / T.power;
  if (worn > 0 && (before & 3) === 0) {
    w.emit({ kind: "projectileBlocked", x: before, y: w.groundY - 6, on: "stone" });
  }
  if (h.power <= 0.15) return undo(h, w, h.x, w.groundY - 6);
  if (!h.hitHero && standsIn(w, h.x, h.x + T.width, T.height * h.power)) {
    h.hitHero = true;
    if (w.parry(h.x, w.groundY - 8)) return undo(h, w, h.x, w.groundY - 8);
    w.hurtHero();
  }
  if (h.x <= edgeOf(w)) {
    w.hitShrine(Math.round(ATTACKS.tide.damage * h.power));
    w.emit({ kind: "signature", attack: "tide", x: edgeOf(w), y: w.groundY - 8, w: T.width });
    return true;
  }
  return false;
}

/**
 * Binding Thread (the Witch): the same thread she tied on every child, now tied on the hero. Walk
 * away from where it was tied until it snaps, or let Ember burn it. If it holds, it pulls tight:
 * the hero is bound, their skills are sealed for a moment, and it cuts at the shrine.
 */
function stepThread(h: Hazard, w: HazardWorld): boolean {
  const T = SIGNATURE.thread;
  const hero = w.hero;
  const away = Math.abs(hero.centerX - h.x);
  h.power = 1 - Math.min(1, away / T.slack);
  if (away >= T.slack || w.element() === "fire") {
    return undo(h, w, hero.centerX, w.groundY - 12);
  }
  if (h.t < T.hold) return false;
  w.emit({ kind: "signature", attack: "thread", x: hero.centerX, y: w.groundY - 12, w: 8 });
  if (w.parry(hero.centerX, w.groundY - 12)) return undo(h, w, hero.centerX, w.groundY - 12);
  w.hurtHero();
  hero.stagger = Math.max(hero.stagger, T.bindSteps);
  hero.grace = Math.max(hero.grace, T.bindSteps + 60);
  w.emit({ kind: "hex", steps: T.sealSteps, x: hero.centerX, y: w.groundY - 12 });
  w.hitShrine(ATTACKS.thread.damage);
  return true;
}

/**
 * Cold Snap (the Dragon): a ring of frost closes on the ground, and what is inside it when it
 * closes is frozen. Twice for the hero, once for the shrine. Walk out of it or parry; Ember hardly
 * feels it, and stone or fire painted at the door keeps the cold off the shrine.
 */
function stepSnap(h: Hazard, w: HazardWorld): boolean {
  const S = SIGNATURE.snap;
  const n = h.marks.length;
  if (n < 3 && h.t === n * S.every) {
    const shrine = n === 2;
    const x = shrine ? edgeOf(w) + 4 : w.hero.centerX;
    h.marks.push(mark(x, S.half, h.t, h.t + S.warn, shrine));
  }
  for (const m of h.marks) {
    if (m.landed || h.t < m.at) continue;
    m.landed = true;
    w.emit({ kind: "signature", attack: "snap", x: m.x, y: w.groundY, w: m.half });
    if (m.shrine) {
      const guard = countCells(
        w,
        m.x - m.half,
        m.x + m.half,
        20,
        (c) => isSolidCell(c) || c === Element.Fire,
      );
      if (guard >= S.shield) {
        m.out = true;
        w.emit({ kind: "projectileBlocked", x: m.x, y: w.groundY - 6, on: "stone" });
      } else w.hitShrine(ATTACKS.snap.damage);
    } else if (standsIn(w, m.x - m.half + 3, m.x + m.half - 3, 999)) {
      if (!w.parry(m.x, w.groundY - 12)) w.freezeHero(S.steps);
    }
  }
  return h.t > S.every * 2 + S.warn + 24;
}

/** Cryo stops the sea: a wave within `radius` cells of x freezes into a wall of ice. */
export function freezeTide(h: Hazard, w: HazardWorld, x: number, radius: number): boolean {
  if (h.kind !== "tide" || h.t <= SIGNATURE.tide.pull || Math.abs(h.x - x) > radius) return false;
  const at = Math.round(h.x) + 2;
  for (let dx = 0; dx < 5; dx++) {
    for (let row = 0; row < SIGNATURE.tide.height - dx * 2; row++) {
      const y = w.groundY - 1 - row;
      const cx = at + dx;
      if (cx >= w.hero.x - 1 && cx <= w.hero.x + HERO_WIDTH + 1) continue;
      if (w.grid.inBounds(cx, y) && w.grid.get(cx, y) === Element.Empty) {
        w.grid.set(cx, y, Element.Ice);
      }
    }
  }
  return undo(h, w, h.x, w.groundY - 8);
}
