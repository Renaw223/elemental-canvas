import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { countCorners, recognizeShape, type Pt } from "../src/game/drawing/gesture";

/**
 * Hand-drawn strokes, imitated: points along the shape, a little wobble, then rounded to whole
 * cells the way the pointer reports them on the grid.
 */
function wobble(points: Pt[], seed: number, amount = 0.6): Pt[] {
  const rng = new Rng(seed);
  return points.map((p) => ({
    x: Math.round(p.x + (rng.next() - 0.5) * 2 * amount),
    y: Math.round(p.y + (rng.next() - 0.5) * 2 * amount),
  }));
}

function circle(cx: number, cy: number, r: number, from = 0, turns = 1.02, n = 70): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = from + (i / (n - 1)) * turns * Math.PI * 2;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });
}

/** A closed polygon walked once, starting at the first corner. */
function polygon(corners: Pt[], perSide = 22): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    for (let k = 0; k < perSide; k++) {
      const t = k / perSide;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  out.push(corners[0]!);
  return out;
}

function rotated(corners: Pt[], angle: number, cx: number, cy: number): Pt[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return corners.map((p) => ({
    x: cx + (p.x - cx) * c - (p.y - cy) * s,
    y: cy + (p.x - cx) * s + (p.y - cy) * c,
  }));
}

const SQUARE: Pt[] = [
  { x: 60, y: 40 },
  { x: 76, y: 40 },
  { x: 76, y: 56 },
  { x: 60, y: 56 },
];
const TRIANGLE: Pt[] = [
  { x: 68, y: 38 },
  { x: 80, y: 58 },
  { x: 56, y: 58 },
];

/** A star of five crossing lines drawn by hand: uneven points, a shaky line, not quite closed. */
function handPentagram(seed: number, perSide: number, close: number): Pt[] {
  const rng = new Rng(seed);
  const turn = rng.next() * Math.PI * 2;
  const R = 11 + rng.next() * 8;
  const cx = 80;
  const cy = 50;
  const tips: Pt[] = [];
  for (let i = 0; i < 5; i++) {
    const a = turn + ((i * 2) / 5) * Math.PI * 2 + (rng.next() - 0.5) * 0.35;
    const r = R * (0.8 + rng.next() * 0.3);
    tips.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * (0.85 + rng.next() * 0.3) });
  }
  const out: Pt[] = [];
  for (let i = 0; i < 5; i++) {
    const a = tips[i]!;
    const b = tips[(i + 1) % 5]!;
    const n = i === 4 ? Math.round(perSide * close) : perSide;
    for (let k = 0; k < n; k++) {
      const t = k / perSide;
      out.push({
        x: Math.round(a.x + (b.x - a.x) * t + (rng.next() - 0.5) * 1.6),
        y: Math.round(a.y + (b.y - a.y) * t + (rng.next() - 0.5) * 1.6),
      });
    }
  }
  return out;
}

describe("Shape recognition", () => {
  it("knows a circle, whatever the wobble and wherever it starts", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const from = (seed / 12) * Math.PI * 2;
      const r = recognizeShape(wobble(circle(70, 50, 9, from), seed));
      expect(r?.shape, `seed ${seed}`).toBe("circle");
    }
  });

  it("knows a triangle in every turn of the page", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const turned = rotated(TRIANGLE, (seed / 12) * Math.PI * 2, 68, 50);
      const r = recognizeShape(wobble(polygon(turned), seed));
      expect(r?.shape, `seed ${seed}`).toBe("triangle");
    }
  });

  it("knows a square and a rectangle, upright or turned", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const turned = rotated(SQUARE, (seed / 12) * Math.PI, 68, 48);
      expect(recognizeShape(wobble(polygon(turned), seed))?.shape, `square ${seed}`).toBe("square");
    }
    const wide: Pt[] = [
      { x: 56, y: 42 },
      { x: 84, y: 42 },
      { x: 84, y: 56 },
      { x: 56, y: 56 },
    ];
    expect(recognizeShape(wobble(polygon(wide), 3))?.shape).toBe("square");
  });

  it("a smaller drawing still counts, down to a minimum size", () => {
    const small = polygon(
      SQUARE.map((p) => ({ x: 60 + (p.x - 60) * 0.7, y: 40 + (p.y - 40) * 0.7 })),
    );
    expect(recognizeShape(wobble(small, 2, 0.4))?.shape).toBe("square");
    expect(recognizeShape(wobble(circle(70, 50, 2), 2, 0.3))).toBeNull(); // a dot, not a shape
  });

  it("reports where the shape was drawn and how big", () => {
    const r = recognizeShape(polygon(SQUARE))!;
    expect(r.cx).toBeCloseTo(68.5, 0);
    expect(r.cy).toBeCloseTo(48.5, 0);
    expect(r.w).toBeGreaterThan(14);
    expect(r.h).toBeGreaterThan(14);
  });

  it("does not take an open curve or a zigzag for a shape", () => {
    const arc = circle(70, 50, 12, 0, 0.55); // half a circle
    expect(recognizeShape(wobble(arc, 4))).toBeNull();

    const zigzag: Pt[] = Array.from({ length: 40 }, (_, i) => ({
      x: 40 + i,
      y: 50 + (Math.floor(i / 5) % 2 ? 8 : 0),
    }));
    expect(recognizeShape(zigzag)).toBeNull();
  });

  it("knows a five-pointed star, as an outline or as five lines drawn in one go", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const turn = seed * 0.7;
      const outline: Pt[] = [];
      for (let i = 0; i < 10; i++) {
        const a = turn + (i / 10) * Math.PI * 2;
        const r = i % 2 ? 6 : 14;
        outline.push({ x: 70 + Math.cos(a) * r, y: 50 + Math.sin(a) * r });
      }
      const lines: Pt[] = [];
      for (let i = 0; i < 5; i++) {
        const a = turn + ((i * 2) / 5) * Math.PI * 2;
        lines.push({ x: 70 + Math.cos(a) * 15, y: 50 + Math.sin(a) * 15 });
      }
      expect(recognizeShape(wobble(polygon(outline, 8), seed, 0.4))?.shape, `outline ${seed}`).toBe(
        "star",
      );
      expect(recognizeShape(wobble(polygon(lines, 18), seed, 0.5))?.shape, `lines ${seed}`).toBe(
        "star",
      );
    }
  });

  it("knows a hand-drawn star of crossing lines, however uneven", () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const [perSide, close] of [
        [20, 1],
        [6, 0.9],
      ] as const) {
        const r = recognizeShape(handPentagram(seed, perSide, close));
        expect(r?.shape, `seed ${seed}, ${perSide} points a side`).toBe("star");
      }
    }
  });

  it("does not take a pentagon for a star", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const pent: Pt[] = [];
      for (let i = 0; i < 5; i++) {
        const a = seed * 0.7 + (i / 5) * Math.PI * 2;
        pent.push({ x: 70 + Math.cos(a) * 14, y: 50 + Math.sin(a) * 14 });
      }
      expect(recognizeShape(wobble(polygon(pent, 14), seed, 0.4))?.shape).not.toBe("star");
    }
  });

  it("knows a long thin blade as a sword, whichever way it lies", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const turn = seed * 0.4;
      const blade = circle(0, 0, 1, 0, 1, 41).map((p) => {
        const x = p.x * 18;
        const y = p.y * 3.5;
        return {
          x: 70 + x * Math.cos(turn) - y * Math.sin(turn),
          y: 50 + x * Math.sin(turn) + y * Math.cos(turn),
        };
      });
      const r = recognizeShape(wobble(blade, seed, 0.4));
      expect(r?.shape, `blade ${seed}`).toBe("sword");
      expect(r!.w).toBeGreaterThan(r!.h * 3);
      // It lies along the way it was drawn (either end).
      const off = Math.abs(Math.sin(r!.angle - turn));
      expect(off, `angle ${seed}`).toBeLessThan(0.2);
    }
    // A thin spike points to its sharp end.
    const spike = recognizeShape(
      polygon([
        { x: 70, y: 20 },
        { x: 74, y: 60 },
        { x: 66, y: 60 },
      ]),
    );
    expect(spike?.shape).toBe("sword");
    expect(Math.sin(spike!.angle)).toBeLessThan(-0.9); // up
  });

  it("never takes a wall painted up and down over itself for a blade", () => {
    const wall: Pt[] = [];
    for (let y = 90; y >= 60; y--) wall.push({ x: 60, y });
    for (let y = 60; y <= 90; y++) wall.push({ x: 61, y });
    expect(recognizeShape(wall)).toBeNull();
  });

  it("does not take a thin loop for a circle", () => {
    const thin = circle(70, 50, 12).map((p) => ({ x: p.x, y: 50 + (p.y - 50) * 0.2 }));
    expect(recognizeShape(wobble(thin, 6, 0.2))?.shape).not.toBe("circle");
  });

  it("counts corners: none for a circle, three, four", () => {
    expect(countCorners(wobble(circle(70, 50, 9), 1))).toBe(0);
    expect(countCorners(polygon(TRIANGLE))).toBe(3);
    expect(countCorners(polygon(SQUARE))).toBe(4);
  });

  it("an empty or tiny stroke is nothing", () => {
    expect(recognizeShape([])).toBeNull();
    expect(recognizeShape([{ x: 5, y: 5 }])).toBeNull();
  });

  it("a fast swipe with points several cells apart still counts", () => {
    // A phone browser without coalesced events reports about one point every four cells.
    const square = [
      { x: 95, y: 20 },
      { x: 118, y: 20 },
      { x: 118, y: 42 },
      { x: 95, y: 42 },
    ];
    expect(recognizeShape(wobble(polygon(square, 6), 21, 0.3))?.shape).toBe("square");
    expect(recognizeShape(wobble(polygon(TRIANGLE, 5), 22, 0.3))?.shape).toBe("triangle");
    expect(recognizeShape(wobble(circle(80, 50, 12, 0, 1.02, 16), 23, 0.3))?.shape).toBe("circle");
  });
});

describe("Which way a triangle points", () => {
  // A slim triangle: tip at the top, base 14 wide, 22 tall.
  const SLIM: Pt[] = [
    { x: 68, y: 38 },
    { x: 75, y: 60 },
    { x: 61, y: 60 },
  ];
  const centre = { x: 68, y: 52.7 };
  const near = (a: number, b: number, tol = 0.45): boolean => {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d) <= tol;
  };

  it("follows the sharp tip, whatever way the page is turned", () => {
    const turns = [0, 0.5, 1, 1.5, 2, 3, 4, 5].map((k) => (k * Math.PI) / 2.5);
    for (const [i, turn] of turns.entries()) {
      const corners = rotated(SLIM, turn, centre.x, centre.y);
      const r = recognizeShape(wobble(polygon(corners), i + 1, 0.3))!;
      expect(r.shape).toBe("triangle");
      expect(near(r.angle, -Math.PI / 2 + turn), `turn ${turn}`).toBe(true);
    }
  });

  it("finds the same tip when the drawing starts at a base corner", () => {
    const fromBase = [SLIM[1]!, SLIM[2]!, SLIM[0]!];
    const r = recognizeShape(wobble(polygon(fromBase), 2, 0.3))!;
    expect(r.shape).toBe("triangle");
    expect(near(r.angle, -Math.PI / 2)).toBe(true);
  });

  it("a nearly even triangle points to where the player started drawing", () => {
    const even = rotated(TRIANGLE, 0, 68, 50);
    const startTop = recognizeShape(polygon(even))!;
    const startBottom = recognizeShape(polygon([even[1]!, even[2]!, even[0]!]))!;
    expect(near(startTop.angle, -Math.PI / 2, 0.6)).toBe(true);
    expect(near(startBottom.angle, -Math.PI / 2, 0.6)).toBe(false);
  });

  it("circles and squares report no direction", () => {
    expect(recognizeShape(polygon(SQUARE))!.angle).toBe(0);
    expect(recognizeShape(wobble(circle(70, 50, 9), 1))!.angle).toBe(0);
  });
});

describe("Thin rectangles", () => {
  const rect = (w: number, h: number): Pt[] => [
    { x: 60, y: 40 },
    { x: 60 + w, y: 40 },
    { x: 60 + w, y: 40 + h },
    { x: 60, y: 40 + h },
  ];

  it("a tall pillar and a flat slab are still squares (rectangles)", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const tall = recognizeShape(wobble(polygon(rect(10, 36)), seed, 0.4));
      const flat = recognizeShape(wobble(polygon(rect(36, 10)), seed, 0.4));
      expect(tall?.shape, `tall ${seed}`).toBe("square");
      expect(flat?.shape, `flat ${seed}`).toBe("square");
      expect(tall!.h).toBeGreaterThan(tall!.w * 2);
      expect(flat!.w).toBeGreaterThan(flat!.h * 2);
    }
  });

  it("a thin sliver is too thin for a cube (it is a blade instead)", () => {
    expect(recognizeShape(polygon(rect(5, 40)))?.shape).not.toBe("square");
  });
});
