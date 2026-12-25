import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { buildScenery } from "../src/gfx/scenery";

const { width, height } = CONFIG.grid;
const groundY = height - CONFIG.battle.groundHeight;
const STAGES = ["day", "dusk", "night", "frost"] as const;

/** Mean light of a box of cells, and how much it changes from one cell to the next. */
function look(bg: Uint32Array, x0: number, y0: number, x1: number, y1: number) {
  const at = (x: number, y: number): number => {
    const v = bg[y * width + x]!;
    return ((v & 255) + ((v >>> 8) & 255) + ((v >>> 16) & 255)) / 3;
  };
  let sum = 0;
  let steps = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      sum += at(x, y);
      steps += Math.abs(at(x, y) - at(x + 1, y));
      n++;
    }
  }
  return { light: sum / n, busy: steps / n };
}

describe("The frame around the fight", () => {
  it("is dark in both upper corners and light inside the gate", () => {
    for (const stage of STAGES) {
      const bg = buildScenery(stage, width, height, groundY).background;
      const inside = look(bg, 98, 26, 118, 46).light;
      expect(look(bg, 0, 0, 16, 10).light, `${stage} left`).toBeLessThan(inside * 0.6);
      expect(look(bg, 180, 0, 191, 10).light, `${stage} right`).toBeLessThan(inside * 0.6);
    }
  });

  it("leaves the air behind the foes calmer than the stone of the gate", () => {
    for (const stage of STAGES) {
      const bg = buildScenery(stage, width, height, groundY).background;
      const air = look(bg, 122, 46, 160, 74).busy;
      expect(air, stage).toBeLessThan(look(bg, 40, 4, 150, 14).busy * 0.6);
    }
  });
});
