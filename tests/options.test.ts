import { describe, expect, it } from "vitest";
import { AudioEngine } from "../src/audio/engine";

describe("player volume", () => {
  it("starts at full and stays between 0 and 1", () => {
    const audio = new AudioEngine();
    expect(audio.volume("music")).toBe(1);
    audio.setVolume("music", 0.4);
    expect(audio.volume("music")).toBe(0.4);
    audio.setVolume("music", 7);
    expect(audio.volume("music")).toBe(1);
    audio.setVolume("sfx", -3);
    expect(audio.volume("sfx")).toBe(0);
  });

  it("keeps music and effects apart", () => {
    const audio = new AudioEngine();
    audio.setVolume("sfx", 0.25);
    expect(audio.volume("music")).toBe(1);
    expect(audio.volume("sfx")).toBe(0.25);
  });
});
