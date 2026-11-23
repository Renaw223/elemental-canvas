import { CONFIG } from "../config";

/**
 * Movement that keeps the scene alive: the boss hovers and leans into its attacks, and the active
 * party member runs to wherever the player paints. Pure data and math, so it is easy to test.
 */

/** Where the boss is drawn, relative to its hitbox, in cells. */
export interface Offset {
  dx: number;
  dy: number;
}

/**
 * The boss floats up and down, drifts a little from side to side, pulls back while it charges an
 * attack (and trembles), lunges forward when it fires, and shudders when it is hit.
 */
export function enemyOffset(tick: number, warning: boolean, recoil: number, hurt: number): Offset {
  let dx = Math.sin(tick * 0.025) * 2;
  const dy = -3 + Math.sin(tick * 0.06) * 1.6;
  if (warning) dx += 3 + (tick & 2 ? 0.6 : -0.6); // wind-up: pulls back and trembles
  if (recoil > 0) dx -= recoil * 0.55; // the lunge as it fires, easing back
  if (hurt > 0) dx += hurt & 1 ? 1 : -1; // a shudder
  return { dx: Math.round(dx), dy: Math.round(dy) };
}

const HERO_SPEED = 1.3; // cells per simulation step
const HOP_STEPS = 16;

/** The party member on the field. They follow the brush and hop when they swap in. */
export class HeroMotion {
  x: number;
  /** True while moving, for the walking animation. */
  walking = false;
  private hopLeft = 0;
  private walkClock = 0;

  constructor(readonly home: number) {
    this.x = home;
  }

  /** A little jump, used when this character is swapped in. */
  hop(): void {
    this.hopLeft = HOP_STEPS;
  }

  /** Moves toward `target` (clamped to [min, max]) for `steps` simulation steps. */
  update(steps: number, target: number, min: number, max: number): void {
    const goal = Math.min(max, Math.max(min, target));
    const gap = goal - this.x;
    const move = Math.max(-HERO_SPEED * steps, Math.min(HERO_SPEED * steps, gap));
    this.x += move;
    this.walking = Math.abs(gap) > 0.5;
    if (this.walking) this.walkClock += steps;
    if (this.hopLeft > 0) this.hopLeft = Math.max(0, this.hopLeft - steps);
  }

  /** Height of the hop in cells (0 when standing on the ground). */
  get lift(): number {
    return this.hopLeft > 0 ? Math.sin(Math.PI * (1 - this.hopLeft / HOP_STEPS)) * 5 : 0;
  }

  /** 0 standing, 1 and 2 alternate which leg is raised. */
  get walkFrame(): 0 | 1 | 2 {
    if (!this.walking) return 0;
    return (this.walkClock >> 3) & 1 ? 1 : 2;
  }

  /** Where the hero should stand to reach a point the player is painting at. */
  static followTarget(paintX: number, home: number, enemyX: number): number {
    return Math.min(enemyX - CONFIG.battle.heroReach, Math.max(home, paintX - 10));
  }
}
