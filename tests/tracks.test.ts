import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseManifest } from "../src/audio/samples";
import { chooseTrack, groupOf, type TrackName } from "../src/audio/tracks";

const all = new Set<TrackName>(["menu", "battleCalm", "battleIntense", "battleFinal"]);

describe("chooseTrack", () => {
  it("plays the menu track in the menu, or nothing recorded when it is missing", () => {
    expect(chooseTrack("menu", 0, false, all)).toBe("menu");
    expect(chooseTrack("menu", 0, false, new Set())).toBeNull();
  });

  it("goes from calm to intense with tension", () => {
    expect(chooseTrack("battle", 0, false, all)).toBe("battleCalm");
    expect(chooseTrack("battle", 1, false, all)).toBe("battleIntense");
    expect(chooseTrack("battle", 2, false, all)).toBe("battleIntense");
  });

  it("uses the final track on the last wave, then falls back", () => {
    expect(chooseTrack("battle", 0, true, all)).toBe("battleFinal");
    const noFinal = new Set<TrackName>(["battleCalm", "battleIntense"]);
    expect(chooseTrack("battle", 0, true, noFinal)).toBe("battleIntense");
    const calmOnly = new Set<TrackName>(["battleCalm"]);
    expect(chooseTrack("battle", 2, true, calmOnly)).toBe("battleCalm");
  });

  it("leaves battle to the built-in music when there is no calm track", () => {
    expect(chooseTrack("battle", 2, true, new Set<TrackName>(["battleIntense"]))).toBeNull();
  });

  it("is silent on the victory and defeat screens", () => {
    expect(chooseTrack("off", 2, true, all)).toBeNull();
    expect(groupOf("off")).toEqual([]);
  });
});

describe("Music manifest", () => {
  it("reads music entries and ignores unsafe ones", () => {
    const m = parseManifest({
      music: {
        menu: { file: "menu.mp3", gain: 0.8 },
        bad: { file: "../menu.mp3" },
        worse: { nope: 1 },
      },
    });
    expect(m.music).toEqual({ menu: { file: "menu.mp3", gain: 0.8 } });
    expect(parseManifest({}).music).toEqual({});
  });
});

describe("Music prompts", () => {
  const config = JSON.parse(readFileSync("tools/music-prompts.json", "utf8")) as {
    style: string;
    tracks: { name: string; seconds: number; prompt: string }[];
  };

  it("names every track the game can play, with lengths in the API range", () => {
    expect(config.tracks.map((t) => t.name).sort()).toEqual([...all].sort());
    for (const t of config.tracks) {
      expect(t.seconds).toBeGreaterThanOrEqual(3);
      expect(t.seconds).toBeLessThanOrEqual(600);
    }
  });

  it("never names a game, a composer, or a character", () => {
    const text = JSON.stringify(config);
    expect(text).not.toMatch(/genshin|undertale|hoyo|mihoyo|yu-peng|chen|zelda|nintendo/i);
  });
});
