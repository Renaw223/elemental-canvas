import { CONFIG } from "../../config";

/**
 * Slow motion while the player draws, the way drawing games such as Okami give the brush a calm
 * moment. Time eases down to `slowScale` while a stroke is being drawn and eases back when the
 * finger lifts. A single stroke only gets `slowMaxMs` of slow motion, so holding the finger down
 * cannot slow the whole fight.
 */
export class DrawTime {
  /** How fast game time runs now: 1 is normal, slowScale is the slowest. */
  scale = 1;
  private heldMs = 0;

  /** Call once per frame with the real time since the last frame. Returns the time scale. */
  update(drawing: boolean, realMs: number): number {
    const { slowScale, slowMaxMs, easeMs } = CONFIG.draw;
    this.heldMs = drawing ? this.heldMs + realMs : 0;
    const want = drawing && this.heldMs < slowMaxMs ? slowScale : 1;
    // Exponential easing: the same feel at any frame rate.
    const k = 1 - Math.exp(-Math.max(0, realMs) / easeMs);
    this.scale += (want - this.scale) * k;
    if (Math.abs(this.scale - want) < 0.01) this.scale = want;
    return this.scale;
  }

  /** 0 at normal speed, 1 in full slow motion. Drives the focus frame around the drawing. */
  get focus(): number {
    return (1 - this.scale) / (1 - CONFIG.draw.slowScale);
  }

  reset(): void {
    this.scale = 1;
    this.heldMs = 0;
  }
}
