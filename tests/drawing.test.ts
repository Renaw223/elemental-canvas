import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import { Element } from "../src/core/elements";
import { Rng } from "../src/core/rng";
import { paintStroke } from "../src/game/drawing/brush";
import { PARTY } from "../src/game/party/characters";
import { Ink } from "../src/game/drawing/ink";
import { Battle, type BattleEvent, type Projectile } from "../src/game/battle/battle";
import { recognizeShape, type Pt } from "../src/game/drawing/gesture";
import { DEFAULT_LEVEL, type LevelDef } from "../src/game/campaign/levels";
import {
  SOLIDS,
  SOLID_LIFE,
  boomerangDamage,
  boomerangDistance,
  mirrorDamage,
  slashDamage,
  solidInk,
  drawnSolid,
} from "../src/game/drawing/solids";
import {
  IDENTITY,
  applyPoint,
  applyVector,
  clipSegment,
  compose,
  distanceToSegment,
  outcode,
  reflectionAcross,
  rotation,
  segmentsCross,
  translation,
  turnAbout,
} from "../src/game/drawing/transform";

const WINDOW = { left: 10, top: 10, right: 50, bottom: 40 };

describe("Clipping (Cohen-Sutherland)", () => {
  it("gives each point a code for the sides of the window it lies beyond", () => {
    expect(outcode({ x: 20, y: 20 }, WINDOW)).toBe(0);
    expect(outcode({ x: 0, y: 20 }, WINDOW)).toBe(1);
    expect(outcode({ x: 60, y: 20 }, WINDOW)).toBe(2);
    expect(outcode({ x: 20, y: 0 }, WINDOW)).toBe(4);
    expect(outcode({ x: 20, y: 50 }, WINDOW)).toBe(8);
    expect(outcode({ x: 0, y: 0 }, WINDOW)).toBe(5);
    expect(outcode({ x: 60, y: 50 }, WINDOW)).toBe(10);
  });

  it("keeps a segment that is entirely inside, and drops one entirely outside", () => {
    const inside = clipSegment({ x: 15, y: 15 }, { x: 45, y: 35 }, WINDOW);
    expect(inside).toEqual({ a: { x: 15, y: 15 }, b: { x: 45, y: 35 } });
    expect(clipSegment({ x: 0, y: 0 }, { x: 5, y: 60 }, WINDOW)).toBeNull();
    expect(clipSegment({ x: 0, y: 0 }, { x: 60, y: 5 }, WINDOW)).toBeNull();
  });

  it("cuts a segment that crosses the window down to the part inside", () => {
    const cut = clipSegment({ x: 0, y: 25 }, { x: 60, y: 25 }, WINDOW)!;
    expect(cut.a).toEqual({ x: 10, y: 25 });
    expect(cut.b).toEqual({ x: 50, y: 25 });
    const diagonal = clipSegment({ x: 0, y: 0 }, { x: 60, y: 60 }, WINDOW)!;
    expect(diagonal.a.x).toBeCloseTo(10);
    expect(diagonal.a.y).toBeCloseTo(10);
    expect(diagonal.b.x).toBeCloseTo(40);
    expect(diagonal.b.y).toBeCloseTo(40);
  });

  it("returns null for a segment that passes by a corner without touching it", () => {
    expect(clipSegment({ x: 0, y: 15 }, { x: 15, y: 0 }, WINDOW)).toBeNull();
  });

  it("works the same whichever end the segment starts from", () => {
    const one = clipSegment({ x: 0, y: 5 }, { x: 60, y: 45 }, WINDOW)!;
    const two = clipSegment({ x: 60, y: 45 }, { x: 0, y: 5 }, WINDOW)!;
    expect(one.a.x).toBeCloseTo(two.b.x);
    expect(one.a.y).toBeCloseTo(two.b.y);
    expect(one.b.x).toBeCloseTo(two.a.x);
    expect(one.b.y).toBeCloseTo(two.a.y);
  });
});

describe("Transformations (matrices)", () => {
  it("translates, rotates, and composes in the order given", () => {
    expect(applyPoint(translation(5, -2), { x: 1, y: 1 })).toEqual({ x: 6, y: -1 });
    const turned = applyPoint(rotation(Math.PI / 2), { x: 1, y: 0 });
    expect(turned.x).toBeCloseTo(0);
    expect(turned.y).toBeCloseTo(1);
    // Rotate first, then move: the point ends up at the shifted spot.
    const both = applyPoint(compose(rotation(Math.PI / 2), translation(10, 0)), { x: 1, y: 0 });
    expect(both.x).toBeCloseTo(10);
    expect(both.y).toBeCloseTo(1);
    expect(applyPoint(IDENTITY, { x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
  });

  it("turns about a point and lands it where asked", () => {
    const m = turnAbout({ x: 4, y: 4 }, Math.PI, { x: 100, y: 50 });
    const p = applyPoint(m, { x: 4, y: 4 });
    expect(p.x).toBeCloseTo(100);
    expect(p.y).toBeCloseTo(50);
    const q = applyPoint(m, { x: 6, y: 4 });
    expect(q.x).toBeCloseTo(98);
  });

  it("reflects across a horizontal and a diagonal line", () => {
    const flat = reflectionAcross({ x: 0, y: 10 }, 0);
    const a = applyPoint(flat, { x: 3, y: 4 });
    expect(a.x).toBeCloseTo(3);
    expect(a.y).toBeCloseTo(16);
    const diagonal = reflectionAcross({ x: 0, y: 0 }, Math.PI / 4);
    const b = applyPoint(diagonal, { x: 1, y: 0 });
    expect(b.x).toBeCloseTo(0);
    expect(b.y).toBeCloseTo(1);
  });

  it("leaves points on the mirror line where they are, and undoes itself when applied twice", () => {
    const m = reflectionAcross({ x: 20, y: 30 }, 0.6);
    const onLine = { x: 20 + Math.cos(0.6) * 7, y: 30 + Math.sin(0.6) * 7 };
    const same = applyPoint(m, onLine);
    expect(same.x).toBeCloseTo(onLine.x);
    expect(same.y).toBeCloseTo(onLine.y);
    const back = applyPoint(m, applyPoint(m, { x: 3, y: 9 }));
    expect(back.x).toBeCloseTo(3);
    expect(back.y).toBeCloseTo(9);
  });

  it("a shot hitting a vertical mirror from the right comes back to the right", () => {
    const wall = reflectionAcross({ x: 50, y: 0 }, Math.PI / 2);
    const v = applyVector(wall, { x: -2, y: 1 });
    expect(v.x).toBeCloseTo(2);
    expect(v.y).toBeCloseTo(1);
  });
});

describe("Segments", () => {
  it("knows when two segments cross", () => {
    expect(segmentsCross({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(
      true,
    );
    expect(segmentsCross({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 6, y: -3 }, { x: 6, y: 3 })).toBe(
      false,
    );
  });

  it("measures the distance from a point to a segment, past its ends too", () => {
    expect(distanceToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3);
    expect(distanceToSegment({ x: 14, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
  });
});

/** A straight stroke from a to b, one point per step. */
function stroke(a: Pt, b: Pt, steps = 30): Pt[] {
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: Math.round(a.x + ((b.x - a.x) * i) / steps),
    y: Math.round(a.y + ((b.y - a.y) * i) / steps),
  }));
}

/** A V: two straight arms that meet at `tip`. */
function vee(a: Pt, tip: Pt, b: Pt): Pt[] {
  return [...stroke(a, tip, 16), ...stroke(tip, b, 16).slice(1)];
}

describe("Recognizing lines and V strokes", () => {
  it("knows a straight line, flat, upright, or slanted, and reports its two ends", () => {
    for (const [a, b] of [
      [
        { x: 40, y: 50 },
        { x: 80, y: 50 },
      ],
      [
        { x: 60, y: 20 },
        { x: 60, y: 60 },
      ],
      [
        { x: 40, y: 30 },
        { x: 80, y: 62 },
      ],
    ] as const) {
      const found = recognizeShape(stroke(a, b))!;
      expect(found.shape).toBe("line");
      expect(found.ends![0]).toEqual(a);
      expect(found.ends![1]).toEqual(b);
      expect(found.angle).toBeCloseTo(Math.atan2(b.y - a.y, b.x - a.x));
    }
  });

  it("a line too short, or a curve, is not a line", () => {
    expect(recognizeShape(stroke({ x: 40, y: 50 }, { x: 50, y: 50 }))).toBeNull();
    const arc = Array.from({ length: 40 }, (_, i) => {
      const a = (i / 39) * Math.PI * 0.8;
      return { x: Math.round(60 + Math.cos(a) * 20), y: Math.round(50 + Math.sin(a) * 20) };
    });
    expect(recognizeShape(arc)).toBeNull();
  });

  it("knows a V and which way its point faces", () => {
    const right = recognizeShape(vee({ x: 40, y: 30 }, { x: 62, y: 46 }, { x: 40, y: 62 }))!;
    expect(right.shape).toBe("chevron");
    expect(right.angle).toBeCloseTo(0, 1);
    const up = recognizeShape(vee({ x: 40, y: 62 }, { x: 56, y: 40 }, { x: 72, y: 62 }))!;
    expect(up.shape).toBe("chevron");
    expect(up.angle).toBeCloseTo(-Math.PI / 2, 1);
    expect(Math.abs(up.vertex!.x - 56)).toBeLessThan(2);
    expect(Math.abs(up.vertex!.y - 40)).toBeLessThan(3);
  });

  it("a bend that is too gentle, or a zigzag, is not a V", () => {
    expect(recognizeShape(vee({ x: 30, y: 40 }, { x: 55, y: 50 }, { x: 80, y: 40 }))).toBeNull();
    const zig = [
      ...stroke({ x: 30, y: 30 }, { x: 45, y: 55 }, 14),
      ...stroke({ x: 45, y: 55 }, { x: 60, y: 30 }, 14).slice(1),
      ...stroke({ x: 60, y: 30 }, { x: 75, y: 55 }, 14).slice(1),
    ];
    expect(recognizeShape(zig)).toBeNull();
  });
});

function arena(): Battle {
  const level: LevelDef = { ...DEFAULT_LEVEL, roster: ["herald"], attacks: ["bolt"] };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 9, level);
  battle.start();
  battle.skipEntrance();
  battle.enemy.attackSteps = 1_000_000;
  return battle;
}

function run(battle: Battle, steps: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let i = 0; i < steps; i++) {
    battle.update([]);
    events.push(...battle.drainEvents());
  }
  return events;
}

function centre(battle: Battle): { x: number; y: number } {
  const r = battle.enemy.rect;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

describe("Slash: a line through the enemy, clipped to its window", () => {
  it("cuts the enemy at once, and only the part inside the window counts", () => {
    const battle = arena();
    const c = centre(battle);
    const start = battle.enemy.hp;
    const solid = battle.conjure("line", "fire", c.x, c.y, 80, 2, 0, [
      { x: c.x - 40, y: c.y + 6 },
      { x: c.x + 40, y: c.y + 6 },
    ])!;
    expect(solid.kind).toBe("slash");
    const cut = solid.line!.cut!;
    // The window is the enemy's body with a little room: far narrower than the stroke.
    expect(cut.b.x - cut.a.x).toBeLessThan(25);
    expect(cut.b.x - cut.a.x).toBeGreaterThan(10);
    expect(start - battle.enemy.hp).toBeGreaterThan(0);
  });

  it("a cut through the middle is critical and hits harder than a graze", () => {
    const middle = arena();
    const c = centre(middle);
    const before = middle.enemy.hp;
    const a = middle.conjure("line", "fire", c.x, c.y, 60, 2, 0, [
      { x: c.x - 30, y: c.y },
      { x: c.x + 30, y: c.y },
    ])!;
    const middleDamage = before - middle.enemy.hp;
    expect(a.line!.crit).toBe(true);

    const edge = arena();
    const e = edge.enemy.rect;
    const before2 = edge.enemy.hp;
    const b = edge.conjure("line", "fire", c.x, e.y, 60, 2, 0, [
      { x: c.x - 30, y: e.y + 1 },
      { x: c.x + 30, y: e.y + 1 },
    ])!;
    expect(b.line!.crit).toBe(false);
    expect(middleDamage).toBeGreaterThan(before2 - edge.enemy.hp);
  });

  it("a slash is over in a moment and takes no room from the other solids", () => {
    const battle = arena();
    const c = centre(battle);
    battle.conjure("line", "fire", c.x, c.y, 60, 2, 0, [
      { x: c.x - 30, y: c.y },
      { x: c.x + 30, y: c.y },
    ]);
    expect(battle.solids).toHaveLength(1);
    run(battle, SOLID_LIFE.slash + 2);
    expect(battle.solids).toHaveLength(0);
  });

  it("damage grows with the length of the cut and doubles as a critical", () => {
    expect(slashDamage(20, false)).toBeGreaterThan(slashDamage(8, false));
    expect(slashDamage(20, true)).toBeGreaterThan(slashDamage(20, false));
  });
});

describe("Mirror: a line elsewhere reflects shots", () => {
  it("a line that misses the enemy is a mirror, kept inside the field", () => {
    const battle = arena();
    const solid = battle.conjure("line", "water", 70, 60, 2, 40, 0, [
      { x: 70, y: 40 },
      { x: 70, y: 80 },
    ])!;
    expect(solid.kind).toBe("mirror");
    expect(solid.line!.cut).toBeUndefined();
    const wide = arena().conjure("line", "water", 70, 60, 2, 40, 0, [
      { x: -30, y: 40 },
      { x: 300, y: 90 },
    ])!;
    expect(wide.line!.a.x).toBeGreaterThan(0);
    expect(wide.line!.b.x).toBeLessThan(CONFIG.grid.width);
    expect(
      Math.hypot(wide.line!.b.x - wide.line!.a.x, wide.line!.b.y - wide.line!.a.y),
    ).toBeLessThanOrEqual(70.01);
  });

  function bolt(x: number, y: number, vx: number, vy: number): Projectile {
    return {
      kind: "bolt",
      x,
      y,
      vx,
      vy,
      size: 2,
      angle: 0,
      rotX: 0,
      rotY: 0,
      damage: 9,
      power: 0,
      gravity: 0,
      spin: 0,
      life: 0,
      endX: 0,
      endY: 0,
      hitHero: false,
    };
  }

  it("turns a shot around and makes it the hero's own", () => {
    const battle = arena();
    battle.conjure("line", "water", 110, 60, 2, 40, 0, [
      { x: 110, y: 40 },
      { x: 110, y: 80 },
    ]);
    battle.projectiles.push(bolt(122, 60, -0.8, 0));
    const events = run(battle, 30);
    expect(battle.projectiles).toHaveLength(0);
    expect(events.some((e) => e.kind === "solidHit" && e.solid === "mirror")).toBe(true);
    const sent = battle.shots.find((s) => s.style === "spike");
    expect(sent).toBeDefined();
    expect(sent!.vx).toBeGreaterThan(0);
    expect(sent!.damage).toBe(mirrorDamage(9));
  });

  it("a tilted mirror sends the shot up or down the way the reflection says", () => {
    const battle = arena();
    // A mirror sloping like "/" turns a shot flying left into one flying down.
    battle.conjure("line", "water", 110, 60, 30, 30, 0, [
      { x: 95, y: 75 },
      { x: 125, y: 45 },
    ]);
    battle.projectiles.push(bolt(130, 60, -0.8, 0));
    run(battle, 40);
    const sent = battle.shots.find((s) => s.style === "spike");
    expect(sent).toBeDefined();
    expect(sent!.vy).toBeGreaterThan(0);
  });

  it("a reflected shot that goes toward the enemy hurts it", () => {
    const battle = arena();
    const c = centre(battle);
    const start = battle.enemy.hp;
    // A mirror in front of the enemy, a shot flying at it from the left of the mirror.
    battle.conjure("line", "water", c.x - 16, c.y, 2, 40, 0, [
      { x: c.x - 16, y: c.y - 20 },
      { x: c.x - 16, y: c.y + 20 },
    ]);
    battle.projectiles.push(bolt(c.x - 30, c.y, 0.8, 0));
    run(battle, 80);
    // The shot arrived from the left, so the reflection flies back left: no damage this way.
    expect(start - battle.enemy.hp).toBe(0);

    const other = arena();
    other.conjure("line", "water", c.x - 16, c.y, 2, 40, 0, [
      { x: c.x - 16, y: c.y - 20 },
      { x: c.x - 16, y: c.y + 20 },
    ]);
    // A shot from the enemy's side, flying left: the mirror sends it back right, into the enemy.
    other.projectiles.push(bolt(c.x - 6, c.y, -0.8, 0));
    run(other, 40);
    expect(start - other.enemy.hp).toBeGreaterThan(0);
  });
});

describe("Boomerang: a V that spins out and comes back", () => {
  it("goes out and returns to where it started in a parabola of distance", () => {
    expect(boomerangDistance(60, 0)).toBe(0);
    expect(boomerangDistance(60, SOLID_LIFE.boomerang / 2)).toBeCloseTo(60);
    expect(boomerangDistance(60, SOLID_LIFE.boomerang)).toBeCloseTo(0);
    expect(boomerangDistance(60, 25)).toBeCloseTo(boomerangDistance(60, 75));
  });

  it("flies toward the enemy when its point faces it, and hits it twice", () => {
    const battle = arena();
    const c = centre(battle);
    const x = 70;
    const y = c.y;
    const solid = battle.conjure("chevron", "fire", x, y, 12, 14, 0.1)!;
    expect(solid.kind).toBe("boomerang");
    // Aim assist turned the nearly right pointing V to face the enemy exactly.
    expect(Math.abs(solid.aim - Math.atan2(c.y - y, c.x - x))).toBeLessThan(0.01);
    const start = battle.enemy.hp;
    const events = run(battle, SOLID_LIFE.boomerang - 2);
    const hits = events.filter((e) => e.kind === "solidHit" && e.solid === "boomerang");
    expect(hits).toHaveLength(2);
    expect(start - battle.enemy.hp).toBeGreaterThanOrEqual(boomerangDamage(solid.hw) * 2);
    // It is home again by the end.
    expect(Math.hypot(solid.x - solid.ox, solid.y - solid.oy)).toBeLessThan(9);
    run(battle, 4);
    expect(battle.solids).toHaveLength(0);
  });

  it("a V pointing away from the enemy misses it", () => {
    const battle = arena();
    const c = centre(battle);
    battle.conjure("chevron", "fire", 70, c.y, 12, 14, Math.PI);
    const start = battle.enemy.hp;
    run(battle, SOLID_LIFE.boomerang + 4);
    expect(battle.enemy.hp).toBe(start);
  });
});

describe("The new drawings in the rules", () => {
  it("each has a name, a technique, a gesture, and a price the ink can pay", () => {
    for (const kind of ["slash", "mirror", "boomerang"] as const) {
      const info = SOLIDS[kind];
      expect(info.name.length).toBeGreaterThan(0);
      expect(info.technique.length).toBeGreaterThan(0);
      expect(info.gesture.length).toBeGreaterThan(0);
      expect(info.text).not.toContain("—");
      expect(solidInk(kind, 30, 10)).toBeGreaterThan(0);
      expect(solidInk(kind, 400, 400)).toBeLessThanOrEqual(CONFIG.ink.max);
    }
    expect(solidInk("mirror", 60, 10)).toBeGreaterThan(solidInk("mirror", 20, 4));
  });
});

describe("what a drawing becomes", () => {
  it("a line cuts as a slash for every hero", () => {
    expect(drawnSolid("line", true, false)).toBe("slash");
    expect(drawnSolid("line", true, true)).toBe("slash");
  });

  it("a line away from the enemy is a mirror, but Terra keeps her stone wall", () => {
    expect(drawnSolid("line", false, false)).toBe("mirror");
    expect(drawnSolid("line", false, true)).toBeNull();
  });

  it("closed shapes and the V do not depend on the brush", () => {
    expect(drawnSolid("square", false, true)).toBe("cube");
    expect(drawnSolid("triangle", false, false)).toBe("pyramid");
    expect(drawnSolid("circle", false, true)).toBe("sphere");
    expect(drawnSolid("chevron", false, true)).toBe("boomerang");
  });
});

describe("a straight stroke played the way main.ts plays it", () => {
  /** Paints a stroke cell by cell, then decides what it becomes, like finishStroke in main.ts. */
  function drawStroke(heroId: string, x0: number, y0: number, x1: number, y1: number) {
    const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
    const battle = new Battle(grid, 1, DEFAULT_LEVEL);
    battle.start();
    const hero = PARTY.find((c) => c.id === heroId)!;
    const ink = new Ink();
    const rng = new Rng(3);
    const points: Pt[] = [];
    const n = 28;
    for (let i = 0; i <= n; i++) {
      points.push({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n });
    }
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      paintStroke(grid, rng, hero.element, a.x, a.y, b.x, b.y, ink, hero.perk);
    }
    const shape = recognizeShape(points)!;
    const cuts = shape.ends !== undefined && battle.clipToEnemy(...shape.ends) !== null;
    const kind = drawnSolid(shape.shape, cuts, hero.element === Element.Stone);
    let painted = 0;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) if (grid.get(x, y) === Element.Stone) painted++;
    }
    return { shape: shape.shape, kind, painted, battle };
  }

  it("Terra's vertical line in front of the shrine stays a painted stone wall", () => {
    const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
    const probe = new Battle(grid, 1, DEFAULT_LEVEL);
    const x = probe.shrine.x + probe.shrine.w + 20;
    const r = drawStroke("geo", x, probe.groundY - 2, x, probe.groundY - 30);
    expect(r.shape).toBe("line");
    expect(r.kind).toBeNull();
    expect(r.painted).toBeGreaterThan(20);
  });

  it("Ember's same line becomes a mirror, and a second drawing at once is too soon", () => {
    const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
    const probe = new Battle(grid, 1, DEFAULT_LEVEL);
    const x = probe.shrine.x + probe.shrine.w + 20;
    const r = drawStroke("pyro", x, probe.groundY - 2, x, probe.groundY - 30);
    expect(r.kind).toBe("mirror");
    const first = r.battle.conjure("line", "fire", x, probe.groundY - 16, 1, 28, Math.PI / 2, [
      { x, y: probe.groundY - 2 },
      { x, y: probe.groundY - 30 },
    ]);
    expect(first?.kind).toBe("mirror");
    expect(r.battle.conjure("square", "fire", 60, 40, 14, 14)).toBeNull();
  });

  it("Terra's line through the enemy still cuts as a slash", () => {
    const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
    const probe = new Battle(grid, 1, DEFAULT_LEVEL);
    probe.start();
    const e = probe.enemy.rect;
    const r = drawStroke("geo", e.x - 10, e.y + e.h / 2, e.x + e.w + 10, e.y + e.h / 2);
    expect(r.shape).toBe("line");
    expect(r.kind).toBe("slash");
  });
});
