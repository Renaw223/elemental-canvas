import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { DrawTime } from "../src/game/drawing/drawtime";

/** Runs frames of 16 ms and returns the last time scale. */
function frames(t: DrawTime, drawing: boolean, ms: number): number {
  let scale = t.scale;
  for (let left = ms; left > 0; left -= 16) scale = t.update(drawing, 16);
  return scale;
}

describe("Slow motion while drawing", () => {
  it("eases down while a stroke is drawn and back up when the finger lifts", () => {
    const t = new DrawTime();
    expect(t.scale).toBe(1);
    expect(frames(t, true, 600)).toBe(CONFIG.draw.slowScale);
    expect(t.focus).toBe(1);
    expect(frames(t, false, 600)).toBe(1);
    expect(t.focus).toBe(0);
  });

  it("eases instead of jumping, so the change feels smooth", () => {
    const t = new DrawTime();
    const first = t.update(true, 16);
    expect(first).toBeLessThan(1);
    expect(first).toBeGreaterThan(CONFIG.draw.slowScale);
  });

  it("a stroke held down too long gets normal speed back", () => {
    const t = new DrawTime();
    frames(t, true, CONFIG.draw.slowMaxMs + 600);
    expect(t.scale).toBe(1);
    // The next stroke gets slow motion again.
    frames(t, false, 32);
    expect(frames(t, true, 600)).toBe(CONFIG.draw.slowScale);
  });
});
