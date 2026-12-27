import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { BOSS_SCALE } from "../src/game/battle/battle";
import { ENEMIES, type BossKind, type EnemyKind } from "../src/game/battle/enemies";
import { ENEMY_PIXELS } from "../src/gfx/enemypixels";
import {
  BOSS_EYES,
  FOE_FRAMES,
  FOE_MARGIN,
  FOE_PX,
  decodePixels,
  foeShape,
  foeShift,
  strayOf,
  litTones,
  shadowed,
} from "../src/gfx/foes";
import { pack } from "../src/gfx/color";
import { THEME } from "../src/gfx/palette";

const KINDS = Object.keys(ENEMIES) as EnemyKind[];
const RANKS = ["lesser", "boss"] as const;
const BOSSES = Object.keys(BOSS_EYES) as BossKind[];
/** Every picture there is: a boss has the boss rank, a servant the lesser, the slime both. */
const PICTURES = KINDS.flatMap((kind) =>
  RANKS.flatMap((rank) => {
    const art = ENEMY_PIXELS[kind][rank];
    return art ? [{ kind, rank, art }] : [];
  }),
);
const phases = Array.from({ length: FOE_FRAMES }, (_, k) => (k / FOE_FRAMES) * Math.PI * 2);

describe("Enemy art", () => {
  it("is drawn at the same pixel size as the field and the heroes", () => {
    expect(FOE_PX).toBe(CONFIG.grid.renderScale);
  });

  it("every row of every picture unpacks to the full width", () => {
    for (const { art } of PICTURES) {
      expect(art.palette.length % 6).toBe(0);
      for (const row of art.rows.split("/")) {
        let width = 0;
        for (const [, n] of row.matchAll(/(\d*)([a-zA-Z.])/g)) width += n ? Number(n) : 1;
        expect(width).toBe(art.width);
      }
      const still = decodePixels(art);
      const solid = still.px.filter((p) => p !== 0).length;
      expect(solid / still.px.length).toBeGreaterThan(0.2);
    }
  });

  it("every boss has a boss picture, and every servant one of its own", () => {
    for (const kind of KINDS) {
      if (BOSSES.includes(kind as BossKind)) expect(ENEMY_PIXELS[kind].boss, kind).toBeDefined();
      else expect(ENEMY_PIXELS[kind].lesser, kind).toBeDefined();
    }
  });

  it("is about as tall as the box it is hit in", () => {
    for (const { kind, rank, art } of PICTURES) {
      const tall = decodePixels(art).height / FOE_PX;
      const box = ENEMIES[kind].h * (rank === "boss" ? BOSS_SCALE : 1);
      expect(tall / box, `${kind} ${rank}`).toBeGreaterThan(0.7);
      expect(tall / box, `${kind} ${rank}`).toBeLessThan(1.5);
    }
  });
});

describe("An enemy lit up by a hit", () => {
  const brightness = (p: number): number =>
    Math.round((p & 255) * 0.299 + ((p >> 8) & 255) * 0.587 + ((p >> 16) & 255) * 0.114);

  it("shows every tone of the element on every creature, dark or pale", () => {
    for (const { kind, rank, art } of PICTURES) {
      const { px } = decodePixels(art);
      const tones = litTones(px, "fire");
      const count = new Map<number, number>();
      let solid = 0;
      for (const p of px) {
        if (!p) continue;
        solid++;
        const tone = tones[brightness(p)]!;
        count.set(tone, (count.get(tone) ?? 0) + 1);
      }
      expect(count.size, `${kind} ${rank}`).toBeGreaterThanOrEqual(4);
      // White on a good part of it, so the blow is felt, and never on most of it: the drawing of
      // the creature stays readable.
      const white = (count.get(pack(THEME.white)) ?? 0) / solid;
      expect(white, `${kind} ${rank}`).toBeGreaterThan(0.25);
      expect(white, `${kind} ${rank}`).toBeLessThan(0.55);
    }
  });

  it("stands dark against the burst of a heavy blow, lit on the side that faces it", () => {
    for (const { kind, rank, art } of PICTURES) {
      const picture = decodePixels(art);
      const out = shadowed(picture, "ice");
      expect(out.every((p, i) => (p === 0) === (picture.px[i] === 0))).toBe(true);
      const seen = [...out].filter((p) => p !== 0).map(brightness);
      // Past the middle it only sinks into the shadow (its lit edges aside).
      const back = [...out.keys()].filter(
        (i) => out[i] !== 0 && i % picture.width > picture.width * 0.62,
      );
      const darker = back.filter((i) => brightness(out[i]!) <= brightness(picture.px[i]!)).length;
      if (back.length > 0) expect(darker / back.length, `${kind} ${rank}`).toBeGreaterThan(0.6);
      const share = (from: number, to: number): number =>
        seen.filter((b) => b >= from && b < to).length / seen.length;
      expect(share(0, 90), `${kind} ${rank}`).toBeGreaterThan(0.45);
      expect(share(150, 256), `${kind} ${rank}`).toBeGreaterThan(0.03);
      expect(share(150, 256), `${kind} ${rank}`).toBeLessThan(0.35);
    }
  });

  it("never turns a lighter pixel into a darker tone than a darker pixel", () => {
    const { px } = decodePixels(PICTURES[0]!.art);
    for (const light of ["fire", "water", "electro", "ice", "geo", "plain"] as const) {
      const tones = litTones(px, light);
      for (let b = 1; b < 256; b++) {
        expect(brightness(tones[b]!)).toBeGreaterThanOrEqual(brightness(tones[b - 1]!));
      }
    }
  });

  it("knows where every creature's body lies over the point it stands on", () => {
    for (const { kind, rank } of PICTURES) {
      const s = foeShape(kind, rank);
      expect(s.left, kind).toBeLessThan(0);
      expect(s.right, kind).toBeGreaterThan(0);
      expect(s.midX, kind).toBeGreaterThan(s.left);
      expect(s.midX, kind).toBeLessThan(s.right);
      expect(s.midY, kind).toBeGreaterThan(s.top);
      expect(s.midY, kind).toBeLessThan(0);
    }
  });
});

describe("Enemy motion", () => {
  const steps = Array.from({ length: 11 }, (_, i) => i / 10);

  it("loops, and never pushes the art past its margin", () => {
    for (const kind of KINDS) {
      for (const u of steps) {
        for (const v of steps) {
          const a = foeShift(kind, u, v, 0);
          const b = foeShift(kind, u, v, Math.PI * 2);
          expect(a.dx).toBeCloseTo(b.dx, 9);
          expect(a.dy).toBeCloseTo(b.dy, 9);
          for (const phase of phases) {
            const s = foeShift(kind, u, v, phase);
            if (u === 0 || u === 1) expect(Math.abs(s.dx)).toBeLessThanOrEqual(FOE_MARGIN);
            // The tips of the dragon's wings reach a little further than the margin, but the
            // corners of its picture are empty.
            if (v === 0 || v === 1)
              expect(Math.abs(s.dy)).toBeLessThanOrEqual(FOE_MARGIN + (kind === "dragon" ? 4 : 0));
          }
        }
      }
    }
  });

  it("never moves further than the room that a row of a picture is searched in", () => {
    for (const kind of Object.keys(ENEMY_PIXELS) as (keyof typeof ENEMY_PIXELS)[])
      for (let u = 0; u <= 1; u += 0.05)
        for (let v = 0; v <= 1; v += 0.05)
          for (let k = 0; k < FOE_FRAMES; k++) {
            const { dx, dy } = foeShift(kind, u, v, (k / FOE_FRAMES) * Math.PI * 2);
            // A giant sways by a quarter more.
            expect(Math.max(Math.abs(dx), Math.abs(dy)) * 1.25, kind).toBeLessThan(strayOf(kind));
          }
  });

  it("keeps the feet of walkers on the ground", () => {
    for (const kind of ["brute", "drake", "gatehand", "hearth"] as const)
      for (const phase of phases) {
        const s = foeShift(kind, 0.4, 1, phase);
        expect(Math.abs(s.dx) + Math.abs(s.dy)).toBeLessThan(0.01);
      }
  });

  it("every boss has its eyes marked inside its picture", () => {
    for (const kind of BOSSES) {
      expect(BOSS_EYES[kind].x).toBeGreaterThan(0);
      expect(BOSS_EYES[kind].x).toBeLessThan(1);
      expect(BOSS_EYES[kind].y).toBeGreaterThan(0);
      expect(BOSS_EYES[kind].y).toBeLessThan(1);
    }
  });
});
