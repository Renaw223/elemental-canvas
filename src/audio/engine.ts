import { CONFIG } from "../config";
import { SampleBank } from "./samples";

export type Sfx =
  | "tap"
  | "paintFire"
  | "paintWater"
  | "paintElectro"
  | "paintStone"
  | "outOfInk"
  | "steamBurst"
  | "chainShock"
  | "overblast"
  | "enemyHit"
  | "enemyDefeated"
  | "shrineHit"
  | "projectileFired"
  | "projectileBlocked"
  | "waveStart"
  | "victory"
  | "defeat"
  | "skill"
  | "burst"
  | "switch"
  | "energyFull"
  | "hint"
  | "warning"
  | "thunder"
  | "levelClear"
  | "swing"
  | "shoot"
  | "finisher"
  | "crystal"
  | "conjure"
  | "solidBreak"
  | "heavyHit"
  | "paintIce"
  | "melt"
  | "freeze"
  | "shatter"
  | "parry"
  | "guardBreak"
  | "slam";

type Wave = OscillatorType;

interface ToneOptions {
  freq: number;
  endFreq?: number;
  duration: number;
  type?: Wave;
  volume?: number;
  delay?: number;
}

interface NoiseOptions {
  duration: number;
  filter: BiquadFilterType;
  freq: number;
  endFreq?: number;
  volume?: number;
  delay?: number;
}

/**
 * Owns the AudioContext and the volume buses. Browsers only allow sound after a tap or key press,
 * so the context is created in unlock(), which main.ts calls on the first user input.
 * Every sound effect has a synthesized version here; a recorded take from the manifest
 * (samples.ts) plays instead when one is loaded.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  /** Effects (not voices) enter here, so they can dip while a hero speaks. */
  private fxIn: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastPlayed = new Map<Sfx, number>();
  private readonly samples = new SampleBank();
  private _muted = false;
  /** Player volume for music and effects, 0..1, on top of the mix in CONFIG. */
  private levels = { music: 1, sfx: 1 };

  constructor() {
    try {
      this._muted = localStorage.getItem("ec-muted") === "1";
      for (const key of ["music", "sfx"] as const) {
        const saved = Number(localStorage.getItem(`ec-vol-${key}`));
        if (localStorage.getItem(`ec-vol-${key}`) !== null && Number.isFinite(saved)) {
          this.levels[key] = Math.max(0, Math.min(1, saved));
        }
      }
    } catch {
      // Storage can be blocked (private window). Sound just starts on.
    }
  }

  /** The player's volume for "music" or "sfx", 0..1. */
  volume(kind: "music" | "sfx"): number {
    return this.levels[kind];
  }

  /** Sets the player's volume for "music" or "sfx" (0..1) and remembers it. */
  setVolume(kind: "music" | "sfx", value: number): void {
    this.levels[kind] = Math.max(0, Math.min(1, value));
    try {
      localStorage.setItem(`ec-vol-${kind}`, String(this.levels[kind]));
    } catch {
      // Not saving is fine.
    }
    const bus = kind === "music" ? this.musicBus : this.sfxBus;
    if (this.ctx && bus) {
      bus.gain.setTargetAtTime(CONFIG.audio[kind] * this.levels[kind], this.ctx.currentTime, 0.03);
    }
  }

  get muted(): boolean {
    return this._muted;
  }

  /** The context, or null until the first user input. */
  get context(): AudioContext | null {
    return this.ctx;
  }

  /** Where music should connect. */
  get musicOutput(): AudioNode | null {
    return this.musicBus;
  }

  /** Call from a pointer or key event. Safe to call many times. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this._muted ? 0 : CONFIG.audio.master;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = CONFIG.audio.sfx * this.levels.sfx;
      // A gentle compressor keeps stacked hits from getting loud and harsh.
      const glue = this.ctx.createDynamicsCompressor();
      glue.threshold.value = -18;
      glue.knee.value = 12;
      glue.ratio.value = 3;
      glue.attack.value = 0.004;
      glue.release.value = 0.18;
      this.sfxBus.connect(glue).connect(this.master);
      this.fxIn = this.ctx.createGain();
      this.fxIn.connect(this.sfxBus);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = CONFIG.audio.music * this.levels.music;
      this.musicBus.connect(this.master);
      this.noiseBuffer = this.makeNoise(this.ctx);
      void this.samples.load(this.ctx); // optional generated sounds replace the synth ones
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  /** Silences everything (music and effects) while the game is paused. */
  suspend(): void {
    if (this.ctx?.state === "running") void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this._muted = muted;
    try {
      localStorage.setItem("ec-muted", muted ? "1" : "0");
    } catch {
      // Not saving is fine.
    }
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : CONFIG.audio.master, this.ctx.currentTime, 0.03);
    }
  }

  /** Plays a sound effect. Quiet no-op before unlock or while the same sound is spamming. */
  play(name: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || this._muted || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const minGap = MIN_GAP[name] ?? 0;
    if (now - (this.lastPlayed.get(name) ?? -1) < minGap) return;
    this.lastPlayed.set(name, now);
    const sample = this.samples.pick(name);
    if (sample) this.playSample(sample.buffer, sample.gain);
    else SOUNDS[name](this);
  }

  // Building blocks, used by the sound table below ---------------------------------------------

  /**
   * Plays a character voice line, for example `voice_pyro_burst`. Voices have no synthesized
   * fallback: with no file, nothing plays. They keep their natural pitch.
   */
  playVoice(name: string): void {
    const ctx = this.ctx;
    if (!ctx || this._muted || ctx.state !== "running") return;
    const sample = this.samples.pick(name);
    if (!sample || !this.sfxBus || !this.fxIn) return;
    this.playSample(sample.buffer, sample.gain, false, this.sfxBus);
    // Effects step back while the line plays, then return.
    const t = ctx.currentTime;
    const end = t + sample.buffer.duration;
    const g = this.fxIn.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(VOICE_DUCK, t, 0.04);
    g.setTargetAtTime(1, Math.max(t + 0.1, end - 0.1), 0.15);
  }

  /** Plays a decoded file on the effects bus with a little random detune for variety. */
  private playSample(buffer: AudioBuffer, gain: number, detune = true, out = this.fxIn): void {
    const ctx = this.ctx;
    if (!ctx || !out) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = detune ? 0.96 + Math.random() * 0.08 : 1;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(out);
    src.start();
  }

  tone(o: ToneOptions): void {
    const ctx = this.ctx;
    if (!ctx || !this.fxIn) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type ?? "square";
    osc.frequency.setValueAtTime(o.freq, t);
    if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(o.endFreq, t + o.duration);
    const v = o.volume ?? 0.2;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(v, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + o.duration);
    osc.connect(gain).connect(this.fxIn);
    osc.start(t);
    osc.stop(t + o.duration + 0.02);
  }

  noise(o: NoiseOptions): void {
    const ctx = this.ctx;
    if (!ctx || !this.fxIn || !this.noiseBuffer) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = o.filter;
    filter.frequency.setValueAtTime(o.freq, t);
    if (o.endFreq) filter.frequency.exponentialRampToValueAtTime(o.endFreq, t + o.duration);
    const gain = ctx.createGain();
    const v = o.volume ?? 0.2;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(v, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + o.duration);
    src.connect(filter).connect(gain).connect(this.fxIn);
    src.start(t, Math.random());
    src.stop(t + o.duration + 0.02);
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }
}

/** Minimum seconds between two plays of the same sound, so painting does not buzz. */
/** How far effects dip (0..1) while a hero voice line plays. */
const VOICE_DUCK = 0.6;

const MIN_GAP: Partial<Record<Sfx, number>> = {
  paintFire: 0.07,
  paintWater: 0.06,
  paintElectro: 0.05,
  paintStone: 0.07,
  outOfInk: 0.35,
  enemyHit: 0.09,
  heavyHit: 0.12,
  projectileBlocked: 0.05,
  swing: 0.08,
  shoot: 0.08,
};

const r = (a: number, b: number): number => a + Math.random() * (b - a);

/** Sound descriptions. They follow the table in docs/audio.md. */
const SOUNDS: Record<Sfx, (e: AudioEngine) => void> = {
  tap: (e) => e.tone({ freq: 880, endFreq: 660, duration: 0.05, type: "square", volume: 0.08 }),

  paintFire: (e) => {
    e.noise({ duration: 0.09, filter: "bandpass", freq: 1400, endFreq: 600, volume: 0.1 });
    if (Math.random() < 0.3)
      e.tone({ freq: r(900, 1600), duration: 0.02, type: "square", volume: 0.05 });
  },
  paintWater: (e) =>
    e.tone({ freq: r(380, 620), endFreq: r(700, 900), duration: 0.07, type: "sine", volume: 0.1 }),
  paintElectro: (e) =>
    e.tone({ freq: r(1200, 2000), endFreq: 300, duration: 0.05, type: "square", volume: 0.05 }),
  paintStone: (e) => {
    e.noise({ duration: 0.05, filter: "lowpass", freq: 500, volume: 0.14 });
    e.tone({ freq: 130, endFreq: 90, duration: 0.05, type: "triangle", volume: 0.1 });
  },
  outOfInk: (e) => {
    e.tone({ freq: 300, endFreq: 220, duration: 0.08, type: "triangle", volume: 0.12 });
    e.tone({ freq: 220, endFreq: 150, duration: 0.09, type: "triangle", volume: 0.1, delay: 0.09 });
  },

  steamBurst: (e) => {
    e.noise({ duration: 0.4, filter: "highpass", freq: 3000, endFreq: 800, volume: 0.22 });
    e.tone({ freq: 1568, duration: 0.3, type: "sine", volume: 0.07, delay: 0.02 });
    e.tone({ freq: 2093, duration: 0.25, type: "sine", volume: 0.05, delay: 0.06 });
  },
  chainShock: (e) => {
    e.tone({ freq: 1800, endFreq: 200, duration: 0.35, type: "sawtooth", volume: 0.12 });
    e.noise({ duration: 0.2, filter: "bandpass", freq: 3000, volume: 0.1 });
    e.tone({ freq: 2637, duration: 0.3, type: "sine", volume: 0.05, delay: 0.05 });
  },
  overblast: (e) => {
    e.tone({ freq: 110, endFreq: 38, duration: 0.5, type: "sine", volume: 0.5 });
    e.noise({ duration: 0.5, filter: "lowpass", freq: 900, endFreq: 100, volume: 0.3 });
    e.tone({ freq: 800, endFreq: 2400, duration: 0.4, type: "sine", volume: 0.07, delay: 0.05 });
  },

  enemyHit: (e) => {
    // A sharp whack: a bright click of noise on top of a quick falling knock.
    e.noise({ duration: 0.03, filter: "highpass", freq: 2600, volume: 0.16 });
    e.tone({ freq: 320, endFreq: 120, duration: 0.07, type: "square", volume: 0.09 });
  },
  enemyDefeated: (e) => {
    [523, 659, 784, 1047, 1319].forEach((f, i) =>
      e.tone({ freq: f, duration: 0.14, type: "sine", volume: 0.14, delay: i * 0.07 }),
    );
    e.noise({ duration: 0.2, filter: "highpass", freq: 4000, volume: 0.08, delay: 0.35 });
  },
  shrineHit: (e) => {
    e.tone({ freq: 95, endFreq: 50, duration: 0.3, type: "sawtooth", volume: 0.3 });
    e.noise({ duration: 0.25, filter: "lowpass", freq: 300, volume: 0.25 });
  },
  projectileFired: (e) =>
    e.tone({ freq: 520, endFreq: 240, duration: 0.15, type: "sawtooth", volume: 0.08 }),
  projectileBlocked: (e) => {
    e.noise({ duration: 0.12, filter: "bandpass", freq: 800, volume: 0.2 });
    e.tone({ freq: 160, endFreq: 100, duration: 0.08, type: "square", volume: 0.08 });
  },
  waveStart: (e) =>
    e.tone({ freq: 392, endFreq: 587, duration: 0.25, type: "triangle", volume: 0.14 }),

  victory: (e) => {
    [587, 740, 880, 1175].forEach((f, i) => {
      e.tone({
        freq: f,
        duration: i === 3 ? 0.7 : 0.16,
        type: "triangle",
        volume: 0.16,
        delay: i * 0.16,
      });
      e.tone({
        freq: f,
        duration: i === 3 ? 0.7 : 0.16,
        type: "square",
        volume: 0.04,
        delay: i * 0.16,
      });
    });
  },
  defeat: (e) => {
    [440, 392, 349, 294].forEach((f, i) =>
      e.tone({ freq: f, duration: 0.3, type: "triangle", volume: 0.15, delay: i * 0.25 }),
    );
  },

  skill: (e) => {
    e.tone({ freq: 440, endFreq: 1320, duration: 0.22, type: "triangle", volume: 0.16 });
    e.noise({ duration: 0.25, filter: "bandpass", freq: 1800, endFreq: 5000, volume: 0.1 });
    e.tone({ freq: 1760, duration: 0.2, type: "sine", volume: 0.06, delay: 0.1 });
  },
  burst: (e) => {
    e.tone({ freq: 90, endFreq: 45, duration: 0.6, type: "sine", volume: 0.45 });
    [392, 523, 659, 784, 1047].forEach((f, i) =>
      e.tone({ freq: f, duration: 0.35, type: "triangle", volume: 0.12, delay: i * 0.06 }),
    );
    e.noise({ duration: 0.6, filter: "highpass", freq: 2000, endFreq: 7000, volume: 0.12 });
  },
  switch: (e) => e.tone({ freq: 600, endFreq: 900, duration: 0.08, type: "triangle", volume: 0.1 }),
  energyFull: (e) => {
    e.tone({ freq: 988, duration: 0.1, type: "sine", volume: 0.12 });
    e.tone({ freq: 1319, duration: 0.18, type: "sine", volume: 0.12, delay: 0.09 });
  },
  hint: (e) => e.tone({ freq: 1047, endFreq: 1319, duration: 0.12, type: "sine", volume: 0.09 }),
  warning: (e) => {
    e.tone({ freq: 880, duration: 0.09, type: "square", volume: 0.07 });
    e.tone({ freq: 880, duration: 0.09, type: "square", volume: 0.07, delay: 0.14 });
  },
  thunder: (e) => {
    e.noise({ duration: 0.12, filter: "highpass", freq: 2500, volume: 0.25 });
    e.noise({
      duration: 0.9,
      filter: "lowpass",
      freq: 700,
      endFreq: 120,
      volume: 0.35,
      delay: 0.03,
    });
    e.tone({ freq: 70, endFreq: 38, duration: 0.6, type: "sine", volume: 0.3, delay: 0.02 });
  },
  // Weapons: a short airy whoosh for a swing, a plucked twang for a shot, and a heavier hit with a
  // bright tail for a finisher. Kept quiet, since they play all the time.
  swing: (e) =>
    e.noise({
      duration: 0.09,
      filter: "bandpass",
      freq: r(1800, 2400),
      endFreq: 700,
      volume: 0.07,
    }),
  shoot: (e) => {
    e.tone({ freq: r(620, 700), endFreq: 300, duration: 0.07, type: "triangle", volume: 0.06 });
    e.noise({ duration: 0.05, filter: "highpass", freq: 3500, volume: 0.03 });
  },
  finisher: (e) => {
    e.noise({ duration: 0.18, filter: "bandpass", freq: 1500, endFreq: 400, volume: 0.12 });
    e.tone({ freq: 196, endFreq: 98, duration: 0.18, type: "triangle", volume: 0.14 });
    e.tone({ freq: 1175, duration: 0.14, type: "sine", volume: 0.05, delay: 0.05 });
  },
  crystal: (e) => {
    [1568, 2093, 2637].forEach((f, i) =>
      e.tone({ freq: f, duration: 0.18, type: "sine", volume: 0.06, delay: i * 0.04 }),
    );
    e.noise({ duration: 0.08, filter: "lowpass", freq: 500, volume: 0.1 });
  },
  conjure: (e) => {
    // A rising shimmer that ends on a soft thud: a shape snaps into a solid.
    e.tone({ freq: 330, endFreq: 880, duration: 0.2, type: "triangle", volume: 0.1 });
    e.tone({ freq: 1320, duration: 0.12, type: "sine", volume: 0.05, delay: 0.14 });
    e.noise({ duration: 0.08, filter: "lowpass", freq: 600, volume: 0.1, delay: 0.16 });
  },
  heavyHit: (e) => {
    // Played under the normal hit for big blows: a crack and a low thump the body can feel.
    e.noise({ duration: 0.06, filter: "bandpass", freq: 1800, endFreq: 700, volume: 0.2 });
    e.tone({ freq: 150, endFreq: 45, duration: 0.18, type: "sine", volume: 0.4 });
  },
  solidBreak: (e) => {
    e.noise({ duration: 0.2, filter: "lowpass", freq: 900, endFreq: 200, volume: 0.14 });
    e.tone({ freq: 220, endFreq: 90, duration: 0.18, type: "square", volume: 0.06 });
  },
  paintIce: (e) =>
    e.tone({ freq: r(2400, 2800), endFreq: 3200, duration: 0.05, type: "sine", volume: 0.035 }),
  melt: (e) => {
    // Ice giving way to fire: a hiss that falls, over a soft drip.
    e.noise({ duration: 0.3, filter: "bandpass", freq: 2600, endFreq: 700, volume: 0.12 });
    e.tone({ freq: 700, endFreq: 260, duration: 0.16, type: "sine", volume: 0.07, delay: 0.08 });
  },
  freeze: (e) => {
    // A glassy chime that rises and a crackle of ice setting.
    [1760, 2349, 3136].forEach((f, i) =>
      e.tone({ freq: f, duration: 0.22, type: "sine", volume: 0.05, delay: i * 0.03 }),
    );
    e.noise({ duration: 0.12, filter: "highpass", freq: 5000, volume: 0.06 });
  },
  shatter: (e) => {
    e.noise({ duration: 0.22, filter: "highpass", freq: 3000, endFreq: 1200, volume: 0.16 });
    e.tone({ freq: 2093, endFreq: 1046, duration: 0.12, type: "triangle", volume: 0.07 });
    e.tone({ freq: 180, endFreq: 70, duration: 0.14, type: "sine", volume: 0.2 });
  },
  parry: (e) => {
    // A bright metal ring: two high partials and a short click.
    e.noise({ duration: 0.03, filter: "highpass", freq: 4000, volume: 0.14 });
    e.tone({ freq: 1568, duration: 0.3, type: "triangle", volume: 0.12 });
    e.tone({ freq: 2349, duration: 0.24, type: "sine", volume: 0.07, delay: 0.01 });
  },
  guardBreak: (e) => {
    e.noise({ duration: 0.05, filter: "highpass", freq: 3500, volume: 0.16 });
    e.tone({ freq: 1175, duration: 0.35, type: "triangle", volume: 0.12 });
    e.tone({ freq: 130, endFreq: 40, duration: 0.3, type: "sine", volume: 0.45, delay: 0.02 });
  },
  slam: (e) => {
    e.tone({ freq: 90, endFreq: 35, duration: 0.3, type: "sine", volume: 0.45 });
    e.noise({ duration: 0.25, filter: "lowpass", freq: 500, endFreq: 120, volume: 0.18 });
  },
  levelClear: (e) => {
    [587, 740, 880, 1175, 1480].forEach((f, i) =>
      e.tone({
        freq: f,
        duration: i === 4 ? 0.9 : 0.18,
        type: "triangle",
        volume: 0.15,
        delay: i * 0.12,
      }),
    );
    e.noise({ duration: 0.8, filter: "highpass", freq: 6000, volume: 0.06, delay: 0.5 });
  },
};
