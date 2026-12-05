import { LEVELS } from "./levels";

/** What the player has achieved, kept between visits. */
export interface Progress {
  /** Highest level id that can be played. */
  unlocked: number;
  /** Best stars (1 to 3) per level id. */
  stars: Record<number, number>;
}

export const NEW_PROGRESS: Progress = { unlocked: 1, stars: {} };

/** 1 star for a win, 2 if the shrine kept half its health, 3 if it kept most of it. */
/** Shrine health left (as a share) needed for two and for three stars. One star is a win. */
export const STAR_SHRINE = { two: 0.5, three: 0.8 } as const;

export function starsFor(shrineHp: number, maxHp: number): 1 | 2 | 3 {
  const f = shrineHp / maxHp;
  if (f >= STAR_SHRINE.three) return 3;
  if (f >= STAR_SHRINE.two) return 2;
  return 1;
}

/** Records a win: keeps the best stars and unlocks the next level. Returns a new object. */
export function recordWin(p: Progress, levelId: number, stars: number): Progress {
  const lastId = LEVELS[LEVELS.length - 1]!.id;
  return {
    unlocked: Math.min(lastId, Math.max(p.unlocked, levelId + 1)),
    stars: { ...p.stars, [levelId]: Math.max(p.stars[levelId] ?? 0, stars) },
  };
}

/** Reads saved progress, falling back to a fresh start on anything unexpected. */
export function parseProgress(json: unknown): Progress {
  if (typeof json !== "object" || json === null) return { ...NEW_PROGRESS, stars: {} };
  const raw = json as { unlocked?: unknown; stars?: unknown };
  const lastId = LEVELS[LEVELS.length - 1]!.id;
  const unlocked =
    typeof raw.unlocked === "number" && Number.isInteger(raw.unlocked)
      ? Math.min(lastId, Math.max(1, raw.unlocked))
      : 1;
  const stars: Record<number, number> = {};
  if (typeof raw.stars === "object" && raw.stars !== null) {
    for (const [k, v] of Object.entries(raw.stars)) {
      const id = Number(k);
      if (LEVELS.some((l) => l.id === id) && typeof v === "number" && v >= 1 && v <= 3) {
        stars[id] = Math.floor(v);
      }
    }
  }
  return { unlocked, stars };
}

const KEY = "ec-progress";

export function loadProgress(): Progress {
  try {
    const text = localStorage.getItem(KEY);
    return parseProgress(text ? JSON.parse(text) : null);
  } catch {
    return { ...NEW_PROGRESS, stars: {} };
  }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage can be blocked (private window). Progress then lasts for this visit only.
  }
}
