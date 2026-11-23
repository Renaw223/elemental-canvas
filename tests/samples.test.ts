import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseManifest, pickFile } from "../src/audio/samples";

describe("Sample manifest", () => {
  it("reads a valid manifest", () => {
    const m = parseManifest({
      sfx: { steamBurst: { files: ["steamBurst_1.mp3", "steamBurst_2.mp3"], gain: 0.8 } },
    });
    expect(m.sfx.steamBurst).toEqual({
      files: ["steamBurst_1.mp3", "steamBurst_2.mp3"],
      gain: 0.8,
      gains: [1, 1],
    });
  });

  it("combines the sound trim with each file's own trim", () => {
    const m = parseManifest({
      sfx: { hit: { files: ["hit_1.mp3", "hit_2.mp3"], gain: 0.5, gains: [2, 4] } },
    });
    expect(pickFile(m, "hit", 0)?.gain).toBeCloseTo(1);
    expect(pickFile(m, "hit", 0.9)?.gain).toBeCloseTo(2);
  });

  it("keeps file trims lined up when a bad file name is dropped", () => {
    const m = parseManifest({
      sfx: { a: { files: ["../bad.mp3", "good.mp3"], gains: [9, 3] } },
    });
    expect(m.sfx.a).toEqual({ files: ["good.mp3"], gain: 1, gains: [3] });
  });

  it("drops anything unexpected instead of throwing", () => {
    expect(parseManifest(null).sfx).toEqual({});
    expect(parseManifest({ sfx: 5 }).sfx).toEqual({});
    const m = parseManifest({
      sfx: {
        bad1: { files: "nope" },
        bad2: { files: ["../secret.mp3", "a b.mp3", "x.exe"] },
        ok: { files: ["ok_1.mp3", 3, "../x.mp3"], gain: -2 },
      },
    });
    expect(Object.keys(m.sfx)).toEqual(["ok"]);
    expect(m.sfx.ok).toEqual({ files: ["ok_1.mp3"], gain: 1, gains: [1] });
  });

  it("picks a file by a number in [0, 1)", () => {
    const m = parseManifest({ sfx: { hit: { files: ["hit_1.mp3", "hit_2.mp3", "hit_3.mp3"] } } });
    expect(pickFile(m, "hit", 0)?.file).toBe("hit_1.mp3");
    expect(pickFile(m, "hit", 0.5)?.file).toBe("hit_2.mp3");
    expect(pickFile(m, "hit", 0.999)?.file).toBe("hit_3.mp3");
    expect(pickFile(m, "missing", 0.2)).toBeNull();
  });
});

describe("Audio prompts", () => {
  const config = JSON.parse(readFileSync("tools/audio-prompts.json", "utf8")) as {
    sfx: { name: string; seconds: number; variants: number; prompt: string }[];
  };

  it("covers every built-in sound effect exactly once", () => {
    const engine = readFileSync("src/audio/engine.ts", "utf8");
    const union = engine.slice(engine.indexOf("export type Sfx"), engine.indexOf("type Wave"));
    const names = [...union.matchAll(/"(\w+)"/g)].map((m) => m[1]!).sort();
    expect(config.sfx.map((s) => s.name).sort()).toEqual(names);
  });

  it("keeps durations in the API range and never names a game or composer", () => {
    for (const s of config.sfx) {
      expect(s.seconds).toBeGreaterThanOrEqual(0.5);
      expect(s.seconds).toBeLessThanOrEqual(30);
      expect(s.variants).toBeGreaterThanOrEqual(1);
      expect(s.prompt).not.toMatch(/genshin|undertale|hoyo|mihoyo|zelda|nintendo/i);
    }
  });
});
