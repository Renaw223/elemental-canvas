import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import { Battle } from "../src/game/battle/battle";
import { impactOf } from "../src/game/battle/impact";
import { PARTY } from "../src/game/party/characters";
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
  heldBehind,
  shoveOf,
  stepFlinch,
  type BlowStep,
} from "../src/gfx/blowpose";
import { Effects } from "../src/gfx/effects";
import { ARM, HERO_ART_HEIGHT } from "../src/gfx/heroes";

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
    const [wind, cut, through] = STEPS.map((step) => blowArm({ who: "pyro", step, aim: AIM }));
    expect(wind!).toBeLessThan(-Math.PI / 2);
    expect(Math.abs(cut! - AIM)).toBeLessThan(0.11);
    expect(through!).toBeGreaterThan(0.3);
  });

  it("moves her hand forward with the blow, an arm's length from her shoulder", () => {
    const at = STEPS.map((step) => blowHand({ who: "pyro", step, aim: AIM }));
    expect(at[1]![0]).toBeGreaterThan(at[0]![0] + 25);
    const [x, y] = cutShoulder();
    expect(Math.hypot(at[1]![0] - x, at[1]![1] - y)).toBeCloseTo(ARM, 5);
  });

  it("keeps both feet on the same spots in every key", () => {
    const soles = STEPS.map((step) => {
      const grid = blowGrid({ who: "pyro", step, aim: AIM });
      return grid.at(-1)!.map((c) => c !== null);
    });
    for (const sole of soles) expect(sole).toEqual(soles[0]);
    expect(soles[0]!.filter(Boolean).length).toBeGreaterThan(10);
  });
});

describe("The other heroes in their skills", () => {
  const others = ["hydro", "geo", "electro", "cryo"] as const;
  const key = (who: (typeof others)[number], step: BlowStep) => ({ who, step, aim: AIM });

  it("moves each of them through four pictures, with the feet on the same spots", () => {
    for (const who of others) {
      const grids = STEPS.map((step) => blowGrid(key(who, step)));
      expect(new Set(grids.map((g) => JSON.stringify(g))).size).toBe(4);
      const soles = grids.map((g) => g.at(-1)!.map((c) => c !== null));
      // The hem of a long coat may touch the ground between the feet.
      for (const sole of soles) {
        const feet = sole.flatMap((on, x) => (on ? [x] : []));
        expect([feet[0], feet.at(-1)]).toEqual([
          soles[0]!.indexOf(true),
          soles[0]!.lastIndexOf(true),
        ]);
      }
    }
  });

  it("lets each weapon do its own work", () => {
    const angles = (who: (typeof others)[number]) =>
      STEPS.map((step) => blowArm(key(who, step))) as [number, number, number, number];
    // Marin aims down and fires up into the sky.
    expect(angles("hydro")[0]).toBeGreaterThan(0.5);
    expect(angles("hydro")[1]).toBeLessThan(-1);
    // Terra's maul and Volt's staff come down from above the head.
    for (const who of ["geo", "electro"] as const) {
      expect(angles(who)[0]).toBeLessThan(-1.2);
      expect(angles(who)[2]).toBeGreaterThan(0);
    }
    // Rime's lance moves forward along itself.
    const [back, , driven] = STEPS.map((step) => blowHand(key("cryo", step))[0]);
    expect(driven! - back!).toBeGreaterThan(30);
    expect(heldBehind(key("cryo", "wind"))).toBe(true);
    expect(heldBehind(key("cryo", "cut"))).toBe(false);
  });

  it("keeps the maul above the ground", () => {
    for (const step of ["cut", "through", "rise"] as const) {
      const a = blowArm(key("geo", step));
      const [, y] = blowHand(key("geo", step));
      // Its head reaches 56 pixels from the hand and 15 to each side (see weaponfx.ts).
      const lowest = y + 56 * Math.sin(a) + 15 * Math.cos(a);
      expect(lowest).toBeLessThan(HERO_ART_HEIGHT + 3);
    }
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
  it("holds for every hero, and the keys follow from the step of the blow", () => {
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height));
    const effects = new Effects();
    effects.drawBack("electro", battle);
    expect(effects.swing).toMatchObject({ who: "electro", step: "wind" });
    const character = PARTY.find((c) => c.id === "electro")!;
    effects.handleAbility({ kind: "skill", character, x: 150, y: 60 }, battle);
    const seen: string[] = [];
    for (let k = 0; k < 40; k++) {
      if (effects.waitForBlow()) continue;
      effects.step(battle);
      seen.push(effects.swing?.step ?? "none");
    }
    expect([...new Set(seen)]).toEqual(["cut", "through", "rise", "none"]);
  });

  it("shows the blow three steps after it has struck, and all of it then", () => {
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height));
    const effects = new Effects();
    effects.drawBack("pyro", battle);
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
