/**
 * The party member on the field, moved by the player (WASD or the joystick). Pure data and math,
 * one call to update() per simulation step, so bots and tests drive it exactly like a player.
 */

export const HERO_WIDTH = 13;
export const HERO_HEIGHT = 22;

const SPEED = 0.6; // cells per step on the ground
// A full jump reaches about 20 cells: nearly the height of the hero itself, enough to clear a
// rolling wheel with room to spare and to reach a flying enemy with a sword.
const JUMP_SPEED = 1.85;
const HOP_SPEED = 0.62; // the small hop when a party member is swapped in
const GRAVITY = 0.085;
const STAGGER_STEPS = 34;
const KNOCKBACK = 7;
/** Steps after a stun ends during which nothing can stun again, so blows never chain into a lock. */
const GRACE_STEPS = 60;
/** Ice broken off by each key press while frozen, in steps: pushing against it frees the hero. */
const STRUGGLE_STEPS = 9;
/** Cells per step the hero steps back when something takes the ground in front of it. */
const STEP_BACK = 1.4;

export class Hero {
  /** Left edge of the body, in cells. */
  x: number;
  /** Height above the ground in cells (0 when standing). */
  lift = 0;
  /** Steps left of being stunned after a hit. The hero cannot move or attack meanwhile. */
  stagger = 0;
  /** Steps left locked in ice (the Ice Dragon). Like a stun, only longer. */
  frozen = 0;
  /** Steps left in which nothing can stun or freeze the hero again. */
  grace = 0;
  /** True while moving on the ground, for the walking animation. */
  walking = false;
  /** Player input: -1 left, 0 none, 1 right; and whether a jump is wanted. */
  dir: -1 | 0 | 1 = 0;
  wantJump = false;
  private rise = 0;
  private walkClock = 0;
  private lastDir: -1 | 0 | 1 = 0;

  constructor(readonly home: number) {
    this.x = home;
  }

  get grounded(): boolean {
    return this.lift <= 0 && this.rise <= 0;
  }

  /** The center of the body, for aiming and hit tests. */
  get centerX(): number {
    return this.x + HERO_WIDTH / 2;
  }

  jump(speed = JUMP_SPEED): void {
    if (!this.grounded || this.stagger > 0 || this.frozen > 0) return;
    this.rise = speed;
  }

  /** A little hop, used when this character is swapped in. */
  hop(): void {
    this.jump(HOP_SPEED);
  }

  /** The hero was hit: knocked back toward the shrine and stunned for a moment. */
  hurt(min: number): void {
    if (this.stagger > 0 || this.grace > 0) return;
    this.stagger = STAGGER_STEPS;
    this.grace = STAGGER_STEPS + GRACE_STEPS;
    this.x = Math.max(min, this.x - KNOCKBACK);
    this.rise = Math.max(this.rise, 0.45);
  }

  /** Locked in ice for this long, with the same grace afterwards as a stun. */
  freeze(steps: number): void {
    this.frozen = steps;
    this.grace = Math.max(this.grace, steps + GRACE_STEPS);
  }

  /**
   * One simulation step. The hero stays inside [min, max]; `pace` below 1 slows walking. When max
   * moves in behind the hero (an enemy came closer, or a member who fights from afar stepped in)
   * the hero steps back to it instead of jumping there, and can always walk away from it.
   */
  update(min: number, max: number, pace = 1): void {
    if (this.stagger > 0) this.stagger--;
    if (this.grace > 0) this.grace--;
    if (this.frozen > 0) {
      this.frozen--;
      if (this.wantJump || (this.dir !== 0 && this.dir !== this.lastDir)) {
        this.frozen = Math.max(0, this.frozen - STRUGGLE_STEPS);
      }
    }
    this.lastDir = this.dir;
    const free = this.stagger === 0 && this.frozen === 0;
    if (free && this.wantJump) this.jump();
    this.wantJump = false;

    const move = free ? this.dir * SPEED * pace : 0;
    const limit = Math.max(max, min);
    const next = Math.max(min, this.x + move);
    this.x = next > limit ? Math.max(limit, Math.min(this.x, next) - STEP_BACK) : next;
    this.walking = free && this.dir !== 0 && this.grounded;
    if (this.walking) this.walkClock++;

    if (this.rise !== 0 || this.lift > 0) {
      this.lift += this.rise;
      this.rise -= GRAVITY;
      if (this.lift <= 0) {
        this.lift = 0;
        this.rise = 0;
      }
    }
  }

  /** 0 standing, 1 and 2 alternate which leg is raised. */
  get walkFrame(): 0 | 1 | 2 {
    if (!this.walking) return 0;
    return (this.walkClock >> 3) & 1 ? 1 : 2;
  }

  reset(): void {
    this.x = this.home;
    this.lift = 0;
    this.rise = 0;
    this.stagger = 0;
    this.frozen = 0;
    this.grace = 0;
    this.lastDir = 0;
    this.walking = false;
    this.dir = 0;
    this.wantJump = false;
  }
}
