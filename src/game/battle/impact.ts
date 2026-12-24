/**
 * How hard a hit on the enemy feels. A hit is made "juicy" by five things that happen together
 * for a few frames: the enemy lights up, a sharp sound, sparks where it was struck, a short
 * knockback, and a tiny screen shake with a freeze (hit stop). Bigger hits get more of each, and
 * small repeated ticks (Electro-Charged, Hydro drops) get only the flash and a few sparks, so a
 * stream of small damage never makes the screen stutter.
 */

export type ImpactTier = "light" | "normal" | "heavy" | "huge";

export interface Impact {
  tier: ImpactTier;
  /** Steps the enemy is drawn lit up by the blow. */
  flash: number;
  /** Knockback in recoil units (about half a cell each), decays one per step. */
  knock: number;
  /** Screen shake in cells. */
  shake: number;
  /** Simulation steps the game freezes. */
  stop: number;
  /** Sparks sprayed from the point of impact. */
  sparks: number;
}

/** Damage at or above which a hit counts as normal, heavy, or huge. */
export const IMPACT_THRESHOLDS = { normal: 8, heavy: 20, huge: 45 } as const;

const TIERS: Record<ImpactTier, Omit<Impact, "tier">> = {
  light: { flash: 2, knock: 2, shake: 0, stop: 0, sparks: 3 },
  normal: { flash: 3, knock: 5, shake: 0.5, stop: 2, sparks: 6 },
  heavy: { flash: 4, knock: 8, shake: 1.2, stop: 3, sparks: 10 },
  huge: { flash: 6, knock: 12, shake: 2, stop: 5, sparks: 16 },
};

export function impactTier(amount: number, reaction = false): ImpactTier {
  // An elemental reaction always lands at least as a heavy hit.
  if (amount >= IMPACT_THRESHOLDS.huge) return "huge";
  if (amount >= IMPACT_THRESHOLDS.heavy || reaction) return "heavy";
  if (amount >= IMPACT_THRESHOLDS.normal) return "normal";
  return "light";
}

export function impactOf(amount: number, reaction = false): Impact {
  const tier = impactTier(amount, reaction);
  return { tier, ...TIERS[tier] };
}

/**
 * A hard blow: a heavy or huge hit, or one from a skill or burst (`heavy`) that is not just a tick. A
 * burst of its element opens behind the enemy, which stands dark against it.
 */
export function isHardBlow(tier: ImpactTier, heavy: boolean): boolean {
  return tier === "heavy" || tier === "huge" || (heavy && tier === "normal");
}

/** Steps after a freeze before the next hit may freeze the game again. */
export const HIT_STOP_COOLDOWN = 12;
