import { UNPITCHED_INSTRUMENTS, type Instrument, type InstrumentBank } from "./instruments";
import { midiToHz, type NoteEvent, type Voice } from "./musicData";

/**
 * The instruments of the built-in score, built from oscillators and filtered noise. They only need
 * a BaseAudioContext, so the same code runs live and in an OfflineAudioContext (used to check levels).
 * Values are tuned by ear-less measurement: each voice sits near the same loudness before the mix.
 */

interface Partial {
  type: OscillatorType;
  /** Frequency multiple of the note. */
  mult: number;
  /** Relative volume of this partial. */
  vol: number;
  /** Detune in cents. */
  detune?: number;
}

interface Vibrato {
  rate: number;
  cents: number;
  /** Seconds before the vibrato fades in. */
  delay: number;
}

interface Sustained {
  freq: number;
  partials: Partial[];
  t: number;
  attack: number;
  length: number;
  release: number;
  volume: number;
  lowpass?: number;
  vibrato?: Vibrato;
}

/** A note that holds its level for `length` seconds, with a slow attack and a soft release. */
function sustained(ctx: BaseAudioContext, dest: AudioNode, o: Sustained): void {
  const end = o.t + o.length;
  const gain = ctx.createGain();
  const attackEnd = o.t + Math.min(o.attack, o.length);
  gain.gain.setValueAtTime(0.0001, o.t);
  gain.gain.exponentialRampToValueAtTime(o.volume, attackEnd);
  gain.gain.setValueAtTime(o.volume, Math.max(attackEnd, end));
  gain.gain.exponentialRampToValueAtTime(0.0001, end + o.release);

  let tail: AudioNode = gain;
  if (o.lowpass) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = o.lowpass;
    filter.Q.value = 0.6;
    gain.connect(filter);
    tail = filter;
  }
  tail.connect(dest);

  const stop = end + o.release + 0.05;
  let lfoGain: GainNode | null = null;
  if (o.vibrato) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = o.vibrato.rate;
    lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0, o.t);
    lfoGain.gain.linearRampToValueAtTime(o.vibrato.cents, o.t + o.vibrato.delay + 0.3);
    lfo.connect(lfoGain);
    lfo.start(o.t);
    lfo.stop(stop);
  }

  for (const p of o.partials) {
    const osc = ctx.createOscillator();
    osc.type = p.type;
    osc.frequency.value = o.freq * p.mult;
    osc.detune.value = p.detune ?? 0;
    lfoGain?.connect(osc.detune);
    const level = ctx.createGain();
    level.gain.value = p.vol;
    osc.connect(level).connect(gain);
    osc.start(o.t);
    osc.stop(stop);
  }
}

interface Plucked {
  freq: number;
  partials: Partial[];
  t: number;
  decay: number;
  volume: number;
  lowpass: number;
}

/** A struck or plucked note: instant attack, then a smooth decay. */
function plucked(ctx: BaseAudioContext, dest: AudioNode, o: Plucked): void {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, o.t);
  gain.gain.exponentialRampToValueAtTime(o.volume, o.t + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, o.t + o.decay);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = o.lowpass;
  gain.connect(filter).connect(dest);
  for (const p of o.partials) {
    const osc = ctx.createOscillator();
    osc.type = p.type;
    osc.frequency.value = o.freq * p.mult;
    osc.detune.value = p.detune ?? 0;
    const level = ctx.createGain();
    level.gain.value = p.vol;
    osc.connect(level).connect(gain);
    osc.start(o.t);
    osc.stop(o.t + o.decay + 0.05);
  }
}

function noiseHit(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  filterType: BiquadFilterType,
  freq: number,
  t: number,
  length: number,
  volume: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(filter).connect(gain).connect(dest);
  src.start(t, (t * 7.3) % 0.8);
  src.stop(t + length + 0.02);
}

/** A drum hit: a pitched body that drops in pitch, with a little filtered noise on top. */
function drumBody(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  from: number,
  to: number,
  decay: number,
  volume: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + decay * 0.6);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  osc.connect(gain).connect(dest);
  osc.start(t);
  osc.stop(t + decay + 0.02);
}

/** How a score voice plays from a recorded instrument. */
interface Sampled {
  inst: Instrument;
  /** Volume at full velocity. The recordings are all brought to the same peak. */
  gain: number;
  /** "ring" lets the recording decay by itself; "hold" keeps it for the note and then releases. */
  kind: "ring" | "hold";
  attack: number;
  release: number;
  /** Seat in the orchestra, -1 left to 1 right. */
  pan: number;
  /**
   * A short articulation (spiccato bow, tongued staccato) for notes of two steps or less, the way
   * real players bounce quick notes instead of holding each one.
   */
  short?: { inst: Instrument; gain: number };
}

/**
 * Score voices played by real recordings, seated like a small orchestra: violins on the left,
 * cellos on the right, harp and flute near the middle. "strings" is the violin section played
 * softly with a slow bow, used as a pad.
 */
export const SAMPLED: { readonly [V in Voice]?: Sampled } = {
  harp: { inst: "harp", gain: 0.25, kind: "ring", attack: 0, release: 0, pan: -0.2 },
  flute: {
    inst: "flute",
    gain: 0.82,
    kind: "hold",
    attack: 0.03,
    release: 0.22,
    pan: 0.15,
    short: { inst: "flutestac", gain: 0.4 },
  },
  violin: {
    inst: "violin",
    gain: 0.98,
    kind: "hold",
    attack: 0.05,
    release: 0.3,
    pan: -0.35,
    short: { inst: "spic", gain: 0.5 },
  },
  strings: { inst: "violin", gain: 0.22, kind: "hold", attack: 0.45, release: 0.7, pan: 0.05 },
  pizz: { inst: "pizz", gain: 0.28, kind: "ring", attack: 0, release: 0, pan: 0.3 },
  cello: { inst: "cello", gain: 0.75, kind: "hold", attack: 0.08, release: 0.45, pan: 0.4 },
  snare: { inst: "snare", gain: 1, kind: "ring", attack: 0, release: 0, pan: -0.1 },
  timpani: { inst: "timpani", gain: 0.54, kind: "ring", attack: 0, release: 0, pan: 0.15 },
  // The rest of the orchestra: brass at the back right, woodwinds in the middle, the viola and
  // tremolo strings with their sections, piano and bells on the left.
  horn: { inst: "horn", gain: 0.62, kind: "hold", attack: 0.06, release: 0.4, pan: 0.25 },
  // The day boss theme's brass line sits from G3 to A flat 4: the trumpets' middle register.
  brass: { inst: "trumpet", gain: 0.46, kind: "hold", attack: 0.04, release: 0.3, pan: 0.1 },
  // The day boss theme's held chord: a soft viola section, far lighter to play than the
  // synthesized choir it replaces (several detuned oscillators per note).
  choir: { inst: "viola", gain: 0.32, kind: "hold", attack: 0.35, release: 0.5, pan: -0.2 },
  trombone: { inst: "trombone", gain: 0.55, kind: "hold", attack: 0.04, release: 0.3, pan: 0.35 },
  trumpet: { inst: "trumpet", gain: 0.5, kind: "hold", attack: 0.03, release: 0.25, pan: 0.1 },
  viola: { inst: "viola", gain: 0.62, kind: "hold", attack: 0.12, release: 0.45, pan: 0.15 },
  vlntrem: { inst: "vlntrem", gain: 0.5, kind: "hold", attack: 0.15, release: 0.4, pan: -0.3 },
  cellotrem: { inst: "cellotrem", gain: 0.62, kind: "hold", attack: 0.1, release: 0.4, pan: 0.4 },
  oboe: { inst: "oboe", gain: 0.72, kind: "hold", attack: 0.04, release: 0.25, pan: 0.05 },
  clarinet: { inst: "clarinet", gain: 0.68, kind: "hold", attack: 0.06, release: 0.3, pan: -0.1 },
  piano: { inst: "piano", gain: 0.32, kind: "ring", attack: 0, release: 0, pan: -0.15 },
  glock: { inst: "glock", gain: 0.2, kind: "ring", attack: 0, release: 0, pan: -0.25 },
  celesta: { inst: "glock", gain: 0.16, kind: "ring", attack: 0, release: 0, pan: -0.25 },
  bassdrum: { inst: "bassdrum", gain: 0.55, kind: "ring", attack: 0, release: 0, pan: 0 },
  taiko: { inst: "bassdrum", gain: 0.36, kind: "ring", attack: 0, release: 0, pan: 0 },
  crash: { inst: "crash", gain: 0.34, kind: "ring", attack: 0, release: 0, pan: -0.2 },
  gong: { inst: "gong", gain: 0.5, kind: "ring", attack: 0, release: 0, pan: 0.2 },
  // A roll that swells for as long as the note, then stops.
  timproll: { inst: "timproll", gain: 0.5, kind: "hold", attack: 0.5, release: 0.08, pan: 0.15 },
  chimes: { inst: "chimes", gain: 0.3, kind: "ring", attack: 0, release: 0, pan: 0.3 },
};

/**
 * The synthesized voice that stands in for a recorded one while it loads (or when its files are
 * missing), so the tune and the beat are never lost.
 */
const STAND_IN: { readonly [V in Voice]?: Voice } = {
  horn: "brass",
  trombone: "brass",
  trumpet: "brass",
  viola: "strings",
  vlntrem: "strings",
  cellotrem: "cello",
  oboe: "flute",
  clarinet: "flute",
  piano: "harp",
  glock: "celesta",
  bassdrum: "taiko",
  crash: "shaker",
  gong: "timpani",
  timproll: "timpani",
  chimes: "celesta",
};

/**
 * One panner per seat and output, shared by every note played there: a note then costs a source
 * and a gain, not a panner as well, which matters when a full orchestra plays on a phone.
 */
const seats = new WeakMap<AudioNode, Map<number, AudioNode>>();
function seat(ctx: BaseAudioContext, dest: AudioNode, pan: number): AudioNode {
  if (pan === 0 || typeof ctx.createStereoPanner !== "function") return dest;
  let row = seats.get(dest);
  if (!row) seats.set(dest, (row = new Map()));
  let node = row.get(pan);
  if (!node) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(dest);
    row.set(pan, (node = panner));
  }
  return node;
}

/** Plays a note from a recording. Returns false when that instrument has not loaded. */
function playSampled(
  ctx: BaseAudioContext,
  dest: AudioNode,
  bank: InstrumentBank,
  note: NoteEvent,
  t: number,
  length: number,
): boolean {
  const how = SAMPLED[note.voice];
  if (!how || !bank.has(how.inst)) return false;
  const short = how.short && note.steps <= 2 && bank.has(how.short.inst) ? how.short : null;
  const inst = short?.inst ?? how.inst;
  const drum = UNPITCHED_INSTRUMENTS.has(inst);
  const picked = drum ? { zone: bank.hit(inst), rate: 1 } : bank.note(inst, note.midi);
  if (!picked?.zone) return false;
  const { zone, rate } = picked;

  const src = ctx.createBufferSource();
  src.buffer = zone.buffer;
  src.playbackRate.value = rate;
  const gain = ctx.createGain();
  const volume = (short?.gain ?? how.gain) * note.velocity;
  if (how.attack > 0 && !short) {
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + how.attack);
  } else {
    gain.gain.setValueAtTime(volume, t);
  }

  // How long the recording lasts at this speed.
  let stop = t + (zone.buffer.duration - zone.offset) / rate;
  if (how.kind === "hold" && !short) {
    const end = t + Math.max(length, how.attack);
    // A note held past the end of its recording loops the steady middle of it (after the attack,
    // before the fade the build tool put at the end), so a long pad never drops out.
    if (end + how.release > stop && zone.loopEnd - zone.loopStart > 0.3) {
      src.loop = true;
      src.loopStart = zone.loopStart;
      src.loopEnd = zone.loopEnd;
      stop = Infinity;
    }
    gain.gain.setValueAtTime(volume, end);
    gain.gain.setTargetAtTime(0, end, how.release / 3);
    stop = Math.min(stop, end + how.release * 1.5);
  }

  gain.connect(seat(ctx, dest, how.pan));
  src.connect(gain);
  src.start(t, zone.offset);
  src.stop(stop + 0.02);
  return true;
}

/**
 * Starts one note of the score at audio time `t`. With a loaded instrument bank the note comes
 * from a real recording; otherwise (still loading, or files missing) the synthesized voice plays.
 */
export function playNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  note: NoteEvent,
  t: number,
  stepLength: number,
  bank: InstrumentBank | null = null,
): void {
  const length = note.steps * stepLength;
  if (bank && playSampled(ctx, dest, bank, note, t, length)) return;
  const standIn = STAND_IN[note.voice];
  if (standIn) {
    playNote(ctx, dest, noise, { ...note, voice: standIn }, t, stepLength, null);
    return;
  }
  const v = note.velocity;
  const freq = midiToHz(note.midi);

  switch (note.voice) {
    case "harp":
      plucked(ctx, dest, {
        freq,
        t,
        decay: Math.min(1.7, 0.8 + length * 0.4),
        volume: 0.2 * v,
        lowpass: 5200,
        partials: [
          { type: "triangle", mult: 1, vol: 1 },
          { type: "sine", mult: 2, vol: 0.3 },
          { type: "sine", mult: 3, vol: 0.1 },
        ],
      });
      break;

    case "celesta":
      plucked(ctx, dest, {
        freq,
        t,
        decay: 1.2,
        volume: 0.12 * v,
        lowpass: 9000,
        partials: [
          { type: "sine", mult: 1, vol: 1 },
          { type: "sine", mult: 2.76, vol: 0.32 },
          { type: "sine", mult: 5.4, vol: 0.12 },
        ],
      });
      break;

    case "flute":
      sustained(ctx, dest, {
        freq,
        t,
        attack: 0.07,
        length,
        release: 0.1,
        volume: 0.15 * v,
        vibrato: { rate: 5.2, cents: 14, delay: 0.25 },
        partials: [
          { type: "sine", mult: 1, vol: 1 },
          { type: "sine", mult: 2, vol: 0.2 },
          { type: "sine", mult: 3, vol: 0.07 },
        ],
      });
      noiseHit(
        ctx,
        dest,
        noise,
        "bandpass",
        Math.min(7000, freq * 4),
        t,
        Math.min(length, 0.35),
        0.012 * v,
      );
      break;

    case "violin":
      sustained(ctx, dest, {
        freq,
        t,
        attack: 0.07,
        length,
        release: 0.14,
        volume: 0.075 * v,
        lowpass: 3600,
        vibrato: { rate: 5.8, cents: 18, delay: 0.15 },
        partials: [
          { type: "sawtooth", mult: 1, vol: 1, detune: -7 },
          { type: "sawtooth", mult: 1, vol: 1, detune: 7 },
        ],
      });
      break;

    case "strings":
      sustained(ctx, dest, {
        freq,
        t,
        attack: Math.min(0.6, length * 0.4),
        length,
        release: 0.5,
        volume: 0.03 * v,
        lowpass: 1300,
        partials: [
          { type: "sawtooth", mult: 1, vol: 1, detune: -9 },
          { type: "sawtooth", mult: 1, vol: 1, detune: 0 },
          { type: "sawtooth", mult: 1, vol: 1, detune: 9 },
        ],
      });
      break;

    case "pizz":
      plucked(ctx, dest, {
        freq,
        t,
        decay: 0.2,
        volume: 0.22 * v,
        lowpass: 2600,
        partials: [
          { type: "triangle", mult: 1, vol: 1 },
          { type: "sawtooth", mult: 1, vol: 0.3 },
        ],
      });
      break;

    case "cello":
      sustained(ctx, dest, {
        freq,
        t,
        attack: 0.05,
        length,
        release: 0.2,
        volume: 0.16 * v,
        lowpass: 900,
        vibrato: { rate: 5, cents: 8, delay: 0.3 },
        partials: [
          { type: "sawtooth", mult: 1, vol: 1 },
          { type: "sine", mult: 0.5, vol: 0.8 },
        ],
      });
      break;

    case "brass":
      sustained(ctx, dest, {
        freq,
        t,
        attack: 0.03,
        length,
        release: 0.12,
        volume: 0.08 * v,
        lowpass: 2200,
        partials: [
          { type: "sawtooth", mult: 1, vol: 1, detune: -5 },
          { type: "sawtooth", mult: 1, vol: 1, detune: 5 },
        ],
      });
      break;

    case "choir":
      choir(ctx, dest, freq, t, length, 0.11 * v);
      break;

    case "taiko":
      drumBody(ctx, dest, t, 130, 48, 0.28, 0.55 * v);
      noiseHit(ctx, dest, noise, "lowpass", 500, t, 0.1, 0.22 * v);
      break;

    case "timpani":
      drumBody(ctx, dest, t, 88, 70, 0.7, 0.42 * v);
      noiseHit(ctx, dest, noise, "lowpass", 260, t, 0.08, 0.14 * v);
      break;

    case "hand":
      noiseHit(ctx, dest, noise, "bandpass", 1500, t, 0.1, 0.22 * v);
      drumBody(ctx, dest, t, 260, 190, 0.08, 0.1 * v);
      break;

    case "shaker":
      noiseHit(ctx, dest, noise, "highpass", 6500, t, 0.05, 0.1 * v);
      break;

    case "snare":
      noiseHit(ctx, dest, noise, "highpass", 1800, t, 0.12, 0.2 * v);
      drumBody(ctx, dest, t, 220, 170, 0.07, 0.12 * v);
      break;
  }
}

/** A wordless "ah" choir: a sawtooth pushed through three vowel formants. */
function choir(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  t: number,
  length: number,
  volume: number,
): void {
  const end = t + length;
  const attack = Math.min(0.6, length * 0.4);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.setValueAtTime(volume, Math.max(t + attack, end));
  gain.gain.exponentialRampToValueAtTime(0.0001, end + 0.6);
  gain.connect(dest);

  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 10;
  lfo.connect(lfoGain);
  lfo.start(t);
  lfo.stop(end + 0.7);

  for (const [formant, q, level] of [
    [800, 6, 1],
    [1150, 8, 0.5],
    [2900, 10, 0.25],
  ] as const) {
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = formant;
    filter.Q.value = q;
    const post = ctx.createGain();
    post.gain.value = level;
    filter.connect(post).connect(gain);
    for (const detune of [-8, 8]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = freq;
      osc.detune.value = detune;
      lfoGain.connect(osc.detune);
      osc.connect(filter);
      osc.start(t);
      osc.stop(end + 0.7);
    }
  }
}

/**
 * The impulse response of a concert hall, made from noise: a short gap before the first echo
 * (pre-delay), a few early reflections, then a tail that decays exponentially. A one-pole low-pass
 * that closes over time makes the high frequencies die first, as walls and air absorb them, which
 * is what keeps the reverb warm instead of hissing. Left and right use different noise.
 */
export function makeImpulse(ctx: BaseAudioContext, seconds = 2.6, rt60 = 2.1): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(2, length, rate);
  const preDelay = Math.floor(rate * 0.018);
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let low = 0;
    for (let i = preDelay; i < length; i++) {
      const time = (i - preDelay) / rate;
      // -60 dB after rt60 seconds.
      const level = 10 ** ((-3 * time) / rt60);
      // Cutoff falls from about 9 kHz to 1.5 kHz across the tail.
      const cutoff = 1500 + 7500 * Math.exp(-time * 2.2);
      const k = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
      low += k * (rand() * 2 - 1 - low);
      // Fade in over 25 ms so the onset is soft.
      const fadeIn = Math.min(1, time / 0.025);
      data[i] = low * level * fadeIn * 1.6;
    }
    for (const [ms, gain] of [
      [11, 0.5],
      [23, 0.35],
      [37, 0.28],
      [53, 0.2],
    ] as const) {
      const at = preDelay + Math.floor((rate * (ms + c * 3)) / 1000);
      if (at < length) data[at] = (data[at] ?? 0) + (c ? -gain : gain);
    }
  }
  return buffer;
}

/** White noise, one second, shared by the percussion. */
export function makeNoise(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 987654321;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 4294967296) * 2 - 1;
  }
  return buffer;
}
