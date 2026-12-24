import { CONFIG } from "../../config";

/** What the player did in one run, shown on the victory and defeat screens. */
export class RunStats {
  reactions = 0;
  skills = 0;
  bursts = 0;
  damage = 0;
  /** Simulation steps spent fighting (pauses and menus do not count). */
  steps = 0;

  reset(): void {
    this.reactions = 0;
    this.skills = 0;
    this.bursts = 0;
    this.damage = 0;
    this.steps = 0;
  }

  get seconds(): number {
    return this.steps / CONFIG.loop.simHz;
  }

  /** The time spent fighting as minutes and seconds, for example "4:12". */
  get clock(): string {
    const total = Math.round(this.seconds);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  }

  /** One short line, for example "4:12 · 23 reactions · 4 bursts · 5,230 damage". */
  summary(): string {
    const n = (value: number, one: string, many: string) =>
      `${value.toLocaleString("en-US")} ${value === 1 ? one : many}`;
    return [
      this.clock,
      n(this.reactions, "reaction", "reactions"),
      n(this.bursts, "burst", "bursts"),
      n(Math.round(this.damage), "damage", "damage"),
    ].join(" · ");
  }
}
