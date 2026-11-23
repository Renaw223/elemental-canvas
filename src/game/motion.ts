/**
 * Small motion that keeps the enemy alive on screen: it floats, leans into its attacks, and
 * shudders when hit. This is only how it is drawn, relative to its hitbox. Where the enemy really
 * is (flying, marching, blinking) is decided in battle.ts. Pure math, so it is easy to test.
 */

/** Where the enemy is drawn, relative to its hitbox, in cells. */
export interface Offset {
  dx: number;
  dy: number;
}

/**
 * A floating enemy bobs up and down and drifts a little from side to side; one that walks stomps
 * instead (`hover` false). Either pulls back while it charges an attack (and trembles), lunges
 * forward when it fires, and shudders when it is hit.
 */
export function enemyOffset(
  tick: number,
  warning: boolean,
  recoil: number,
  hurt: number,
  hover = true,
): Offset {
  let dx = hover ? Math.sin(tick * 0.025) * 2 : 0;
  const dy = hover ? -3 + Math.sin(tick * 0.06) * 1.6 : -(Math.sin(tick * 0.18) > 0.7 ? 1 : 0);
  if (warning) dx += 3 + (tick & 2 ? 0.6 : -0.6); // wind-up: pulls back and trembles
  // The lunge as it fires (positive), or thrown back by an Overloaded blast (negative).
  if (recoil !== 0) dx -= recoil * 0.55;
  if (hurt > 0) dx += hurt & 1 ? 1 : -1; // a shudder
  return { dx: Math.round(dx), dy: Math.round(dy) };
}
