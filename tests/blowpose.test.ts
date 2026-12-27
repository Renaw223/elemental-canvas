import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import { Battle } from "../src/game/battle/battle";
import { impactOf } from "../src/game/battle/impact";
import {
  WIND_UP,
  auraBefore,
  blowArm,
  blowGrid,
  blowHand,
  blowStep,
  cutShoulder,
  flinchBend,
  flinchOf,
  flinchRoom,
  shoveOf,
  stepFlinch,
  type BlowStep,
} from "../src/gfx/blowpose";
import { Effects } from "../src/gfx/effects";
import { ARM } from "../src/gfx/heroes";

const STEPS: readonly BlowStep[] = ["wind", "cut", "through", "rise"];
const AIM = -0.6;

describe("The swing of Ember's whole body", () => {
  it("goes from drawn back over the cut and through it, and up again", () => {
    expect([0, 4, 5, 9, 10, 20].map(blowStep)).toEqual([
      "cut",
      "cut",
      "through",
      "through",
      "rise",
      "rise",
    ]);
    const [wind, cut, through] = STEPS.map((step) => blowArm({ step, aim: AIM }));
    expect(wind!).toBeLessThan(-Math.PI / 2);
    expect(Math.abs(cut! - AIM)).toBeLessThan(0.11);
    expect(through!).toBeGreaterThan(0.3);
  });

  it("moves her hand forward with the blow, an arm's length from her shoulder", () => {
    const at = STEPS.map((step) => blowHand({ step, aim: AIM }));
    expect(at[1]![0]).toBeGreaterThan(at[0]![0] + 25);
    const [x, y] = cutShoulder();
    expect(Math.hypot(at[1]![0] - x, at[1]![1] - y)).toBeCloseTo(ARM, 5);
  });

  it("keeps both feet on the same spots in every key", () => {
    const soles = STEPS.map((step) => {
      const grid = blowGrid({ step, aim: AIM });
      return grid.at(-1)!.map((c) => c !== null);
    });
    for (const sole of soles) expect(sole).toEqual(soles[0]);
    expect(soles[0]!.filter(Boolean).length).toBeGreaterThan(10);
  });
});

describe("A foe that gives way", () => {
  const foe = { aura: null as "fire" | null, knock: 0, struckHard: false };

  it("is driven in, thrown back and up again after a hard blow, and stands still else", () => {
    stepFlinch(foe);
    expect(flinchOf(foe)).toBeNull();
    expect(shoveOf(foe)).toBe(0);
    foe.knock = 12;
    foe.struckHard = true;
    foe.aura = "fire";
    // Seen at once, and what it carried before is still known.
    expect(flinchOf(foe)).toBe("struck");
    expect(auraBefore(foe)).toBeNull();
    const poses: (string | null)[] = [];
    const shoves: number[] = [];
    for (let k = 0; k < 30; k++) {
      stepFlinch(foe);
      foe.knock = Math.max(0, foe.knock - 1);
      poses.push(flinchOf(foe));
      shoves.push(shoveOf(foe));
    }
    expect([...new Set(poses)]).toEqual(["struck", "thrown", "rising", null]);
    expect(auraBefore(foe)).toBe("fire");
    // Out as it is thrown back, and home again without a jump.
    const out = shoves.indexOf(Math.max(...shoves));
    expect(poses[out]).toBe("thrown");
    for (let k = out + 1; k < shoves.length; k++)
      expect(shoves[k - 1]! - shoves[k]!).toBeLessThan(1);
    expect(shoves.at(-1)).toBe(0);
  });

  it("bends no farther than the room around its picture, and not at its feet", () => {
    for (const [w, h] of [
      [220, 90],
      [100, 150],
    ] as const) {
      for (const pose of ["struck", "thrown", "rising"] as const) {
        const bend = flinchBend(pose, Float64Array.of(0, 0.25, 0.5, 0.75, 1), w, h);
        for (let v = 0; v <= 1; v += 0.1) {
          bend.row(v);
          for (const by of [...bend.dx, ...bend.dy])
            expect(Math.abs(by)).toBeLessThanOrEqual(flinchRoom(w, h));
        }
        bend.row(1);
        if (h > w) for (const by of bend.dx) expect(by).toBeCloseTo(0, 5);
      }
    }
  });
});

describe("Drawing back", () => {
  it("shows the blow three steps after it has struck, and all of it then", () => {
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height));
    const effects = new Effects();
    effects.drawBack(battle);
    expect(effects.swing?.step).toBe("wind");
    effects.handleBattle(
      {
        kind: "damage",
        amount: 30,
        x: 100,
        y: 50,
        aura: "fire",
        impact: impactOf(30),
        rect: { x: 92, y: 50, w: 16, h: 24 },
      },
      battle,
    );
    let heard = 0;
    effects.withBlow(() => heard++);
    for (let k = 1; k <= WIND_UP; k++) {
      expect(heard).toBe(0);
      expect(effects.drawnBack).toBe(true);
      expect(effects.numbers.list).toHaveLength(0);
      expect(effects.hitStop).toBe(0);
      expect(effects.waitForBlow()).toBe(k < WIND_UP);
    }
    expect(effects.drawnBack).toBe(false);
    expect(heard).toBe(1);
    effects.withBlow(() => heard++);
    expect(heard).toBe(2);
    expect(effects.numbers.list).toHaveLength(1);
    expect(effects.hitStop).toBeGreaterThan(0);
    expect(effects.waitForBlow()).toBe(false);
  });
});
