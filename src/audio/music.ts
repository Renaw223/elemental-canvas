import type { AudioEngine } from "./engine";
import { layerIsOn } from "./intensity";
import { TrackMusic, chooseTrack, type TrackName } from "./tracks";
import {
  BATTLE_BPM,
  MENU_BPM,
  battleNotes,
  menuNotes,
  midiToHz,
  stepSeconds,
  type Layer,
  type NoteEvent,
} from "./musicData";

/** "off" is silence, used on the victory and defeat screens. */
export type Scene = "menu" | "battle" | "off";

const LAYERS: Layer[] = ["calm", "mid", "intense"];
const LOOKAHEAD = 0.18; // seconds scheduled ahead
const TICK_MS = 40;

/**
 * Plays the generated soundtrack. A small scheduler looks a fraction of a second ahead and
 * starts the notes of each 16th step at exact audio times, so the beat never wobbles.
 * The three battle layers always play together; intensity only changes their volume.
 */
export class MusicPlayer {
  private scene: Scene | null = null;
  private intensity: 0 | 1 | 2 = 0;
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;
  private layerGains = new Map<Layer, GainNode>();
  private menuGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private finalWave = false;
  private readonly tracks = new TrackMusic();

  constructor(private readonly engine: AudioEngine) {}

  setScene(scene: Scene): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.step = 0;
    this.applyGains(true);
    const ctx = this.engine.context;
    if (ctx) this.nextTime = ctx.currentTime + 0.08;
  }

  setIntensity(intensity: 0 | 1 | 2): void {
    if (intensity === this.intensity) return;
    this.intensity = intensity;
    this.applyGains(false);
  }

  /** The last wave uses the final track when it exists. */
  setFinalWave(finalWave: boolean): void {
    if (finalWave === this.finalWave) return;
    this.finalWave = finalWave;
    this.applyGains(false);
  }

  /** The recorded track in charge right now, or null when the synthesized music plays. */
  private chosenTrack(): TrackName | null {
    if (!this.scene) return null;
    return chooseTrack(this.scene, this.intensity, this.finalWave, this.tracks.available);
  }

  /** Call after AudioEngine.unlock(). Starts the scheduler once. */
  start(): void {
    const ctx = this.engine.context;
    const out = this.engine.musicOutput;
    if (!ctx || !out || this.timer !== null) return;

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    for (const layer of LAYERS) {
      const g = ctx.createGain();
      g.connect(out);
      this.layerGains.set(layer, g);
    }
    this.menuGain = ctx.createGain();
    this.menuGain.connect(out);
    this.applyGains(true);

    this.nextTime = ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.tick(), TICK_MS);

    // Recorded music files, if any. When they arrive they take over from the synthesized music.
    void this.tracks.load(ctx, out).then(() => this.applyGains(true));
  }

  private applyGains(instant: boolean): void {
    const ctx = this.engine.context;
    if (!ctx) return;
    const t = ctx.currentTime;
    const ramp = instant ? 0.02 : 0.5;

    // A recorded track replaces the synthesized music for this scene.
    const track = this.chosenTrack();
    const recorded = track !== null;
    if (this.scene) this.tracks.show(this.scene, track);

    for (const layer of LAYERS) {
      const on = !recorded && this.scene === "battle" && layerIsOn(layer, this.intensity);
      this.layerGains.get(layer)?.gain.setTargetAtTime(on ? 1 : 0, t, ramp);
    }
    this.menuGain?.gain.setTargetAtTime(!recorded && this.scene === "menu" ? 1 : 0, t, ramp);
  }

  private tick(): void {
    const ctx = this.engine.context;
    if (!ctx || ctx.state !== "running" || !this.scene || this.scene === "off") return;
    if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05; // after a pause

    const bpm = this.scene === "battle" ? BATTLE_BPM : MENU_BPM;
    const stepLength = stepSeconds(bpm);
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      if (this.scene === "battle") {
        for (const layer of LAYERS) {
          const dest = this.layerGains.get(layer);
          if (!dest) continue;
          for (const note of battleNotes(layer, this.step))
            this.play(note, this.nextTime, stepLength, dest);
        }
      } else if (this.menuGain) {
        for (const note of menuNotes(this.step))
          this.play(note, this.nextTime, stepLength, this.menuGain);
      }
      this.step++;
      this.nextTime += stepLength;
    }
  }

  // Voices -------------------------------------------------------------------------------------

  private play(note: NoteEvent, t: number, stepLength: number, dest: AudioNode): void {
    const ctx = this.engine.context;
    if (!ctx) return;
    const length = note.steps * stepLength;
    const v = note.velocity;

    switch (note.voice) {
      case "pluck":
        this.osc(
          ctx,
          dest,
          "triangle",
          midiToHz(note.midi),
          t,
          0.01,
          Math.min(length, 0.4),
          0.22 * v,
          true,
        );
        break;
      case "bass":
        this.osc(
          ctx,
          dest,
          "triangle",
          midiToHz(note.midi),
          t,
          0.015,
          length * 0.95,
          0.4 * v,
          false,
        );
        break;
      case "pulse":
        this.osc(ctx, dest, "square", midiToHz(note.midi), t, 0.01, length, 0.08 * v, true);
        break;
      case "lead":
        this.osc(ctx, dest, "square", midiToHz(note.midi), t, 0.02, length * 0.95, 0.1 * v, false);
        this.osc(
          ctx,
          dest,
          "triangle",
          midiToHz(note.midi) * 2,
          t,
          0.02,
          length * 0.9,
          0.06 * v,
          false,
        );
        break;
      case "pad":
        this.osc(ctx, dest, "sine", midiToHz(note.midi), t, length * 0.3, length, 0.12 * v, false);
        break;
      case "kick": {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
        g.gain.setValueAtTime(0.7 * v, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g).connect(dest);
        o.start(t);
        o.stop(t + 0.2);
        break;
      }
      case "snare":
        this.hit(ctx, dest, "bandpass", 1800, t, 0.12, 0.35 * v);
        break;
      case "hat":
        this.hit(ctx, dest, "highpass", 7000, t, 0.04, 0.18 * v);
        break;
    }
  }

  /** One oscillator with a quick attack and an exponential fade. */
  private osc(
    ctx: AudioContext,
    dest: AudioNode,
    type: OscillatorType,
    freq: number,
    t: number,
    attack: number,
    length: number,
    volume: number,
    decays: boolean,
  ): void {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0002), t + attack);
    if (decays) {
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    } else {
      g.gain.setValueAtTime(Math.max(volume, 0.0002), t + Math.max(attack, length - 0.05));
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    }
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + length + 0.03);
  }

  private hit(
    ctx: AudioContext,
    dest: AudioNode,
    filter: BiquadFilterType,
    freq: number,
    t: number,
    length: number,
    volume: number,
  ): void {
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + length + 0.02);
  }
}
