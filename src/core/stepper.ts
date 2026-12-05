/**
 * Turns uneven frame times into a fixed number of simulation steps, so the game runs at the
 * same speed on a 60 Hz phone, a 144 Hz monitor, and a slow device.
 */
export class FixedStepper {
  private accumulatorMs = 0;
  private readonly stepMs: number;

  constructor(
    simHz: number,
    private readonly maxStepsPerFrame: number,
  ) {
    this.stepMs = 1000 / simHz;
  }

  /** Adds the time since the last frame and returns how many steps to run now. */
  advance(frameMs: number): number {
    this.accumulatorMs += Math.max(0, frameMs);
    const due = Math.floor(this.accumulatorMs / this.stepMs + 1e-9);
    if (due > this.maxStepsPerFrame) {
      // Too far behind (slow device or tab was hidden): drop the backlog instead of spiralling.
      this.accumulatorMs = 0;
      return this.maxStepsPerFrame;
    }
    this.accumulatorMs -= due * this.stepMs;
    return due;
  }
}
