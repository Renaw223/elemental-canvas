import type { Layer } from "./musicData";

export interface FightState {
  /** 0..1 */
  enemyFraction: number;
  /** 0..1 */
  shrineFraction: number;
  /** A reaction happened in the last few seconds. */
  recentReaction: boolean;
}

/** Which music layers should be audible: 0 calm only, 1 adds drums, 2 adds the lead. */
export function musicIntensity(s: FightState): 0 | 1 | 2 {
  if (s.enemyFraction < 0.3 || s.shrineFraction < 0.3) return 2;
  if (s.recentReaction || s.enemyFraction < 0.65 || s.shrineFraction < 0.65) return 1;
  return 0;
}

export function layerIsOn(layer: Layer, intensity: 0 | 1 | 2): boolean {
  if (layer === "calm") return true;
  if (layer === "mid") return intensity >= 1;
  return intensity >= 2;
}
