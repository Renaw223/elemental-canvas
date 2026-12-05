import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PARTY } from "../src/game/party/characters";

interface VoiceConfig {
  model: string;
  voices: Record<string, { voiceId: string; name: string }>;
  lines: { id: string; voice: string; takes: number; text: string }[];
}

const config = JSON.parse(readFileSync("tools/voice-lines.json", "utf8")) as VoiceConfig;

describe("Voice lines", () => {
  it("gives every character a voice and a switch, skill, and burst line", () => {
    for (const c of PARTY) {
      expect(config.voices[c.id], c.id).toBeDefined();
      for (const kind of ["switch", "skill", "burst"]) {
        const line = config.lines.find((l) => l.id === `voice_${c.id}_${kind}`);
        expect(line, `${c.id} ${kind}`).toBeDefined();
        expect(line?.voice).toBe(c.id);
      }
    }
  });

  it("has unique ids, known voices, and short lines", () => {
    const ids = config.lines.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of config.lines) {
      expect(config.voices[l.voice]).toBeDefined();
      expect(l.takes).toBeGreaterThanOrEqual(1);
      expect(l.text.replace(/\[[^\]]*\]/g, "").trim().length).toBeLessThanOrEqual(60);
    }
  });

  it("never names a game or a character from another game", () => {
    expect(JSON.stringify(config)).not.toMatch(/genshin|undertale|hoyo|mihoyo/i);
  });

  it("only lists files that exist in the manifest when generated", () => {
    const manifest = JSON.parse(readFileSync("public/audio/manifest.json", "utf8")) as {
      sfx: Record<string, { files: string[] }>;
    };
    for (const l of config.lines) {
      const entry = manifest.sfx[l.id];
      if (!entry) continue; // not generated yet: that is allowed
      expect(entry.files.length).toBeGreaterThan(0);
    }
  });
});
