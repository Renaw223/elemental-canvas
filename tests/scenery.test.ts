import { describe, expect, it, vi } from "vitest";
import { CONFIG } from "../src/config";
import { buildScenery } from "../src/gfx/scenery";

const { width, height, renderScale: k } = CONFIG.grid;
const groundY = height - CONFIG.battle.groundHeight;
const STAGES = ["day", "dusk", "night", "frost"] as const;

describe("Scenery picture", () => {
  it("paints every pixel at the sprites' pixel size", () => {
    for (const stage of STAGES) {
      const s = buildScenery(stage, width, height, groundY);
      expect(s.scale).toBe(k);
      expect(s.picture).toHaveLength(width * k * height * k);
      let clear = 0;
      for (const px of s.picture) if (px >>> 24 !== 0xff) clear++;
      expect(clear, stage).toBe(0);
    }
  });

  it("paints an arena ahead in small pieces, and it is the same picture", async () => {
    vi.resetModules();
    const { buildScenery: atOnce } = await import("../src/gfx/scenery");
    vi.resetModules();
    const ahead = await import("../src/gfx/scenery");
    for (const stage of STAGES) {
      const whole = atOnce(stage, width, height, groundY, k, true);
      let pieces = 1;
      while (!ahead.paintArenaAhead(stage, width, height, groundY)) pieces++;
      expect(pieces, stage).toBeGreaterThan(20);
      const joined = ahead.buildScenery(stage, width, height, groundY, k, true);
      expect(
        Buffer.compare(Buffer.from(joined.picture.buffer), Buffer.from(whole.picture.buffer)),
      ).toBe(0);
      expect(joined.arena).toBe(true);
    }
  });

  it("finishes an arena that was only begun when the boss is already there", async () => {
    vi.resetModules();
    const ahead = await import("../src/gfx/scenery");
    for (let i = 0; i < 9; i++) ahead.paintArenaAhead("dusk", width, height, groundY);
    const late = ahead.buildScenery("dusk", width, height, groundY, k, true);
    const whole = buildScenery("dusk", width, height, groundY, k, true);
    expect(
      Buffer.compare(Buffer.from(late.picture.buffer), Buffer.from(whole.picture.buffer)),
    ).toBe(0);
    expect(ahead.paintArenaAhead("dusk", width, height, groundY)).toBe(true);
  });

  it("has detail inside a cell, not one flat color per cell", () => {
    for (const stage of STAGES) {
      const s = buildScenery(stage, width, height, groundY);
      const w = width * k;
      let mixed = 0;
      for (let cy = 0; cy < height; cy++) {
        for (let cx = 0; cx < width; cx++) {
          const first = s.picture[cy * k * w + cx * k];
          let flat = true;
          for (let y = 0; y < k && flat; y++) {
            for (let x = 0; x < k && flat; x++)
              flat = s.picture[(cy * k + y) * w + cx * k + x] === first;
          }
          if (!flat) mixed++;
        }
      }
      expect(mixed, stage).toBeGreaterThan(width * height * 0.15);
    }
  });

  it("keeps small copies that match the picture", () => {
    const s = buildScenery("dusk", width, height, groundY);
    expect(s.background).toHaveLength(width * height);
    expect(s.floor).toHaveLength(width * (height - groundY));
    const w = width * k;
    for (const [cx, cy] of [
      [0, 0],
      [40, 30],
      [150, 95],
    ] as const) {
      let r = 0;
      for (let y = 0; y < k; y++)
        for (let x = 0; x < k; x++) r += s.picture[(cy * k + y) * w + cx * k + x]! & 255;
      expect(s.background[cy * width + cx]! & 255).toBe(Math.round(r / (k * k)));
    }
    // The floor's copy starts at the ground row.
    expect(s.floor[3]).toBe(s.background[groundY * width + 3]);
  });

  it("sinks into the dark of an eclipse for a boss fight, over the same land", () => {
    const light = (s: { background: Uint32Array }): number => {
      let sum = 0;
      for (const v of s.background) sum += (v & 255) + ((v >>> 8) & 255) + ((v >>> 16) & 255);
      return sum / s.background.length / 3;
    };
    for (const stage of STAGES) {
      const plain = buildScenery(stage, width, height, groundY);
      const arena = buildScenery(stage, width, height, groundY, k, true);
      expect(arena.arena).toBe(true);
      expect(plain.arena).toBe(false);
      expect(light(arena), stage).toBeLessThan(Math.min(100, light(plain) * 1.1));
      // The disc in the sky is darker than the sky beside it.
      const at = (x: number, y: number): number => arena.background[y * width + x]! & 0xffffff;
      const sum = (v: number): number => (v & 255) + ((v >>> 8) & 255) + ((v >>> 16) & 255);
      expect(sum(at(137, 36)), stage).toBeLessThan(sum(at(137, 20)));
      let clear = 0;
      for (const px of arena.picture) if (px >>> 24 !== 0xff) clear++;
      expect(clear, stage).toBe(0);
    }
  });

  it("paints each stage once", () => {
    expect(buildScenery("night", width, height, groundY)).toBe(
      buildScenery("night", width, height, groundY),
    );
  });
});
