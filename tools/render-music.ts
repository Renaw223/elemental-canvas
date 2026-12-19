// Renders the soundtrack offline (OfflineAudioContext) in the browser, the same way the game plays
// it: score notes, recorded instruments, hall reverb. tools/render-music.mjs loads this module from
// the dev server to measure the level of each voice and to write preview files.

import { InstrumentBank } from "../src/audio/instruments";
import { stepSeconds, type Layer, type Voice } from "../src/audio/musicData";
import {
  BATTLE_SCORES,
  BOSS_SCORES,
  MENU_SCORE,
  type Region,
  type Score,
} from "../src/audio/score";
import { makeImpulse, makeNoise, playNote } from "../src/audio/voices";

/** "menu", "battle:dusk", "boss:frost"... */
export function scoreNamed(name: string): Score {
  const [scene, region = "day"] = name.split(":") as [string, Region | undefined];
  if (scene === "menu") return MENU_SCORE;
  return (scene === "boss" ? BOSS_SCORES : BATTLE_SCORES)[region];
}

const RATE = 44100;

export interface RenderOptions {
  /** A score name for scoreNamed. */
  scene: string;
  seconds: number;
  /** Battle layers to play. */
  layers?: Layer[];
  /** Only these voices (to measure one at a time). */
  only?: Voice[];
  /** false plays the synthesized voices. */
  sampled?: boolean;
  wet?: number;
}

let bank: InstrumentBank | null = null;

export async function render(o: RenderOptions): Promise<Float32Array[]> {
  const ctx = new OfflineAudioContext(2, Math.floor(RATE * o.seconds), RATE);
  if (o.sampled !== false && !bank) {
    bank = new InstrumentBank();
    await bank.load(ctx, "/");
  }
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const bus = ctx.createGain();
  bus.connect(out);
  const reverb = ctx.createConvolver();
  reverb.buffer = makeImpulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = o.wet ?? 0.3;
  bus.connect(reverb).connect(wet).connect(out);

  const noise = makeNoise(ctx);
  const levels: Record<Layer, number> = { calm: 0.85, mid: 1, intense: 1.25 };
  const score = scoreNamed(o.scene);
  const step = stepSeconds(score.bpm);
  const gains = new Map<Layer, GainNode>();
  for (const l of o.layers ?? ["calm", "mid", "intense"]) {
    const g = ctx.createGain();
    g.gain.value = levels[l];
    g.connect(bus);
    gains.set(l, g);
  }
  const use = o.sampled === false ? null : bank;
  for (let s = 0, t = 0.05; t < o.seconds - 0.5; s++, t += step) {
    for (const [layer, dest] of gains) {
      for (const n of score.notes(layer, s)) {
        if (!o.only || o.only.includes(n.voice)) playNote(ctx, dest, noise, n, t, step, use);
      }
    }
  }
  const buf = await ctx.startRendering();
  return [buf.getChannelData(0), buf.getChannelData(1)];
}

/** Loudness in dBFS (RMS of both channels) and the peak. */
export function measure(ch: Float32Array[]): { rmsDb: number; peak: number } {
  let sum = 0;
  let peak = 0;
  let n = 0;
  for (const c of ch) {
    for (const v of c) {
      sum += v * v;
      peak = Math.max(peak, Math.abs(v));
      n++;
    }
  }
  return { rmsDb: 10 * Math.log10(sum / n + 1e-12), peak };
}

/** 16-bit stereo WAV, base64, for a preview file. */
export function wavBase64(ch: Float32Array[]): string {
  const frames = ch[0]!.length;
  const bytes = new DataView(new ArrayBuffer(44 + frames * 4));
  const text = (at: number, s: string) =>
    [...s].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  bytes.setUint32(4, 36 + frames * 4, true);
  text(8, "WAVEfmt ");
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, 2, true);
  bytes.setUint32(24, RATE, true);
  bytes.setUint32(28, RATE * 4, true);
  bytes.setUint16(32, 4, true);
  bytes.setUint16(34, 16, true);
  text(36, "data");
  bytes.setUint32(40, frames * 4, true);
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < 2; c++) {
      const v = Math.max(-1, Math.min(1, ch[c]![i]!));
      bytes.setInt16(44 + i * 4 + c * 2, Math.round(v * 32767), true);
    }
  }
  let bin = "";
  const u8 = new Uint8Array(bytes.buffer);
  for (let i = 0; i < u8.length; i += 0x8000) {
    bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
