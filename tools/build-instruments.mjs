// Turns orchestral samples from VSCO 2 Community Edition (CC0, github.com/sgossner/VSCO-2-CE) into
// the small instrument files the soundtrack plays: mono, 32 kHz, trimmed, faded, and MP3 encoded.
//
//   node tools/build-instruments.mjs <folder with the downloaded .wav files> [--add]
//
// With --add the instruments already built stay, and only families that are not in
// instruments.json yet are added from the folder.
//
// Every pitched sample is measured (YIN pitch detection), so the game knows its exact note and can
// retune it to any other note with playbackRate. The result goes to public/audio/inst/.

import { Mp3Encoder } from "@breezystack/lamejs";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const SRC = resolve(process.argv[2] ?? "");
const ADD = process.argv.includes("--add");
const OUT = resolve("public/audio/inst");
const RATE = 32000;
const KBPS = 64;

/** Which game voice each file family becomes, and how long its notes may last (seconds). */
const FAMILIES = [
  { voice: "harp", match: /^KSHarp_/, seconds: 2.6 },
  { voice: "flute", match: /^LDFlute_susvib_/, seconds: 3.0, held: true },
  { voice: "violin", match: /^VlnEns_susVib_/, seconds: 3.2, held: true },
  { voice: "pizz", match: /^VlnEns_Pizz_/, seconds: 0.8 },
  { voice: "cello", match: /^susvib_/, seconds: 3.5, held: true },
  { voice: "timpani", match: /^Timpani\d_Hit/, seconds: 2.0, unpitched: true },
  { voice: "spic", match: /^VlnEns_Spic_/, seconds: 0.6 },
  { voice: "flutestac", match: /^LDFlute_stac_/, seconds: 0.6 },
  { voice: "snare", match: /^Snare2-HitSN_/, seconds: 0.8, unpitched: true },
  // The full orchestra, added for the region and boss themes.
  { voice: "horn", match: /^MOHorn_sus_/, seconds: 4.0, held: true },
  { voice: "trombone", match: /^tenortbn_sus_/, seconds: 4.0, held: true },
  { voice: "trumpet", match: /^Sum_SHTrumpet_sus_/, seconds: 3.5, held: true },
  { voice: "viola", match: /^ViolaEns_susvib_/, seconds: 3.5, held: true },
  { voice: "vlntrem", match: /^VlnEns_Trem_/, seconds: 3.0, held: true },
  { voice: "cellotrem", match: /^trem_[A-G]/, seconds: 3.0, held: true },
  { voice: "oboe", match: /^Oboe_Vib_/, seconds: 3.0, held: true },
  { voice: "clarinet", match: /^DCClar_susLong_/, seconds: 3.5, held: true },
  { voice: "piano", match: /^UR1_/, seconds: 3.5 },
  { voice: "glock", match: /^glock_medium_/, seconds: 2.0 },
  { voice: "bassdrum", match: /^bdrum_/, seconds: 1.6, unpitched: true },
  { voice: "crash", match: /^cymbal-crash1_/, seconds: 3.0, unpitched: true },
  { voice: "gong", match: /^gongHit_/, seconds: 5.0, unpitched: true },
  { voice: "timproll", match: /^Timpani2_Roll/, seconds: 3.5, unpitched: true },
  { voice: "chimes", match: /^windchimes_/, seconds: 3.5, unpitched: true },
];

function readWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("not a WAV file");
  }
  let pos = 12;
  let fmt = null;
  let data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString("ascii", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === "fmt ") {
      let format = buf.readUInt16LE(body);
      if (format === 0xfffe) format = buf.readUInt16LE(body + 24);
      fmt = {
        format,
        channels: buf.readUInt16LE(body + 2),
        rate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14),
      };
    } else if (id === "data") {
      data = buf.subarray(body, Math.min(buf.length, body + size));
    }
    pos = body + size + (size % 2);
  }
  if (!fmt || !data) throw new Error("WAV without fmt or data");
  const bytes = fmt.bits / 8;
  const frames = Math.floor(data.length / (bytes * fmt.channels));
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const at = (i * fmt.channels + c) * bytes;
      let v;
      if (fmt.format === 3 && fmt.bits === 32) v = data.readFloatLE(at);
      else if (fmt.bits === 16) v = data.readInt16LE(at) / 32768;
      else if (fmt.bits === 24) v = data.readIntLE(at, 3) / 8388608;
      else if (fmt.bits === 32) v = data.readInt32LE(at) / 2147483648;
      else throw new Error(`unsupported ${fmt.bits}-bit WAV`);
      sum += v;
    }
    mono[i] = sum / fmt.channels;
  }
  return { rate: fmt.rate, samples: mono };
}

/** Resamples with a windowed sinc low-pass, so nothing above the new Nyquist folds back. */
function resample(input, from, to) {
  if (from === to) return input;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  const cutoff = Math.min(1, to / from) * 0.95;
  const half = 16;
  for (let i = 0; i < out.length; i++) {
    const center = i * ratio;
    const c = Math.floor(center);
    let acc = 0;
    let norm = 0;
    for (let k = c - half; k <= c + half; k++) {
      if (k < 0 || k >= input.length) continue;
      const x = k - center;
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * cutoff * x) / (Math.PI * cutoff * x);
      const w = 0.5 + 0.5 * Math.cos((Math.PI * x) / (half + 1));
      acc += input[k] * sinc * w;
      norm += sinc * w;
    }
    out[i] = acc / norm;
  }
  return out;
}

/** YIN pitch detection on a steady part of the note. Returns a MIDI number with cents, or null. */
function detectMidi(s, rate) {
  const W = 2048;
  const maxLag = Math.floor(rate / 40);
  const minLag = Math.floor(rate / 2200);
  const start = Math.min(Math.floor(rate * 0.35), Math.max(0, s.length - W - maxLag - 1));
  const d = new Float64Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < W; i++) {
      const diff = s[start + i] - s[start + i + lag];
      sum += diff * diff;
    }
    d[lag] = sum;
  }
  // Cumulative mean normalized difference.
  let running = 0;
  const cmnd = new Float64Array(maxLag + 1);
  cmnd[0] = 1;
  for (let lag = 1; lag <= maxLag; lag++) {
    running += d[lag];
    cmnd[lag] = (d[lag] * lag) / (running || 1);
  }
  let best = -1;
  for (let lag = minLag; lag < maxLag; lag++) {
    if (cmnd[lag] < 0.15) {
      while (lag + 1 < maxLag && cmnd[lag + 1] < cmnd[lag]) lag++;
      best = lag;
      break;
    }
  }
  if (best < 0) {
    let min = Infinity;
    for (let lag = minLag; lag < maxLag; lag++) {
      if (cmnd[lag] < min) {
        min = cmnd[lag];
        best = lag;
      }
    }
    if (min > 0.4) return null;
  }
  // Parabolic interpolation around the dip.
  const a = cmnd[best - 1];
  const b = cmnd[best];
  const c = cmnd[best + 1];
  const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
  const hz = rate / (best + shift);
  return 69 + 12 * Math.log2(hz / 440);
}

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function nameMidi(file) {
  const m = /_([A-G])(#?)(\d)(?:_|\.)/.exec(file);
  if (!m) return null;
  return (Number(m[3]) + 1) * 12 + NOTE[m[1]] + (m[2] ? 1 : 0);
}

function encodeMp3(samples) {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(samples[i] * 32767)));
  }
  const enc = new Mp3Encoder(1, RATE, KBPS);
  const parts = [];
  for (let i = 0; i < pcm.length; i += 1152) {
    const chunk = enc.encodeBuffer(pcm.subarray(i, i + 1152));
    if (chunk.length) parts.push(Buffer.from(chunk));
  }
  const end = enc.flush();
  if (end.length) parts.push(Buffer.from(end));
  return Buffer.concat(parts);
}

const LIST = join(OUT, "instruments.json");
const manifest = ADD && existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {};
const kept = new Set(Object.keys(manifest));
if (!ADD) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
let total = 0;

for (const file of readdirSync(SRC)
  .filter((f) => f.toLowerCase().endsWith(".wav"))
  .sort()) {
  const family = FAMILIES.find((f) => f.match.test(file));
  if (!family || kept.has(family.voice)) continue;
  const wav = readWav(readFileSync(join(SRC, file)));
  let s = resample(wav.samples, wav.rate, RATE);

  let peak = 0;
  for (const v of s) peak = Math.max(peak, Math.abs(v));
  // Drop the silence before the note, keeping 4 ms so the attack is not clipped.
  let first = 0;
  while (first < s.length && Math.abs(s[first]) < peak * 0.02) first++;
  first = Math.max(0, first - Math.floor(RATE * 0.004));
  s = s.slice(first, first + Math.floor(RATE * family.seconds));

  // A soft fade over the last 0.3 seconds.
  const fade = Math.min(s.length, Math.floor(RATE * 0.3));
  for (let i = 0; i < fade; i++) s[s.length - fade + i] *= (1 - i / fade) ** 2;
  // Level: struck notes by their peak. Held notes by their loudness over the first second, which
  // is what a short note in the score really plays, so every recorded note sounds equally loud.
  let scale = 0.9 / peak;
  if (family.held) {
    const n = Math.min(s.length, RATE);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += s[i] * s[i];
    scale = Math.min(0.2 / Math.sqrt(sum / n), 0.98 / peak);
  }
  for (let i = 0; i < s.length; i++) s[i] *= scale;

  let midi = 0;
  if (!family.unpitched) {
    const named = nameMidi(file);
    const found = detectMidi(s, RATE);
    if (named === null) throw new Error(`no note in ${file}`);
    // Sample libraries number octaves differently: take the octave of the name nearest to the
    // measured pitch, and keep the measured fine tuning when it is close.
    let base = named;
    if (found !== null) {
      // Libraries name octaves differently, so the measured pitch picks the octave.
      base = [named - 24, named - 12, named, named + 12, named + 24].reduce((p, q) =>
        Math.abs(q - found) < Math.abs(p - found) ? q : p,
      );
    }
    const fine = found !== null && Math.abs(found - base) < 0.5 ? found - base : 0;
    midi = Math.round((base + fine) * 100) / 100;
    console.log(
      `${family.voice.padEnd(7)} ${file.padEnd(34)} name ${named} measured ${found?.toFixed(2) ?? "?"} -> ${midi}`,
    );
  }

  const index = (manifest[family.voice] ??= []).length + 1;
  const out = `${family.voice}_${index}.mp3`;
  const mp3 = encodeMp3(s);
  writeFileSync(join(OUT, out), mp3);
  total += mp3.length;
  manifest[family.voice].push({ file: out, midi });
}

for (const list of Object.values(manifest)) list.sort((a, b) => a.midi - b.midi);
writeFileSync(LIST, JSON.stringify(manifest, null, 2) + "\n");
console.log(
  `wrote ${Object.values(manifest).flat().length} files, ${(total / 1024).toFixed(0)} KB`,
);
