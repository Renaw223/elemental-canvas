import type { AudioEngine } from "./engine";
import { InstrumentBank } from "./instruments";
import { layerIsOn } from "./intensity";
import {
  BATTLE_BPM,
  BOSS_BPM,
  MENU_BPM,
  battleNotes,
  bossNotes,
  menuNotes,
  stepSeconds,
  type Layer,
} from "./musicData";
import { TrackMusic, chooseTrack, type TrackName } from "./tracks";
import { makeImpulse, makeNoise, playNote } from "./voices";

/** "off" is silence, used on the victory and defeat screens. "boss" is the boss wave's theme. */
export type Scene = "menu" | "battle" | "boss" | "off";

const LAYERS: Layer[] = ["calm", "mid", "intense"];
const LOOKAHEAD = 0.18; // seconds scheduled ahead
const TICK_MS = 40;
/**
 * Level of each battle layer. Measured offline: the layers alone were within 1.7 dB of each other,
 * so the calm layer is pulled down and the intense one pushed up to make tension audible.
 */
const LAYER_LEVEL: Record<Layer, number> = { calm: 0.85, mid: 1, intense: 1.25 };
/** How much of the score goes through the hall reverb. */
const REVERB_WET = 0.3;

/**
 * Plays the built-in soundtrack. A small scheduler looks a fraction of a second ahead and
 * starts the notes of each 16th step at exact audio times, so the beat never wobbles.
 * The three battle layers always play together; intensity only changes their volume.
 * The notes are played by recorded orchestral instruments (InstrumentBank), with the
 * synthesized voices as the fallback while they load. Everything goes through one shared hall
 * reverb, which is what makes the instruments sound like they play in the same space.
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
  private readonly bank = new InstrumentBank();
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
    // A recorded final track can stand in for the boss theme.
    const scene = this.scene === "boss" ? "battle" : this.scene;
    return chooseTrack(
      scene,
      this.intensity,
      this.finalWave || this.scene === "boss",
      this.tracks.available,
    );
  }

  /** The layers that play: a boss fight always has at least its theme (the mid layer). */
  private layerOn(layer: Layer): boolean {
    if (this.scene === "boss") return layerIsOn(layer, Math.max(1, this.intensity) as 1 | 2);
    return this.scene === "battle" && layerIsOn(layer, this.intensity);
  }

  /** Call after AudioEngine.unlock(). Starts the scheduler once. */
  start(): void {
    const ctx = this.engine.context;
    const out = this.engine.musicOutput;
    if (!ctx || !out || this.timer !== null) return;

    this.noise = makeNoise(ctx);

    // One bus for the whole score: dry to the output, and a copy through the reverb.
    const bus = ctx.createGain();
    bus.connect(out);
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = REVERB_WET;
    bus.connect(reverb).connect(wet).connect(out);

    for (const layer of LAYERS) {
      const g = ctx.createGain();
      g.connect(bus);
      this.layerGains.set(layer, g);
    }
    this.menuGain = ctx.createGain();
    this.menuGain.connect(bus);
    this.applyGains(true);

    this.nextTime = ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.tick(), TICK_MS);

    // The orchestra's recordings. Until they arrive, the synthesized voices play.
    void this.bank.load(ctx);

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
    if (this.scene) this.tracks.show(this.scene === "boss" ? "battle" : this.scene, track);

    for (const layer of LAYERS) {
      const on = !recorded && this.layerOn(layer);
      this.layerGains.get(layer)?.gain.setTargetAtTime(on ? LAYER_LEVEL[layer] : 0, t, ramp);
    }
    this.menuGain?.gain.setTargetAtTime(!recorded && this.scene === "menu" ? 1 : 0, t, ramp);
  }

  private tick(): void {
    const ctx = this.engine.context;
    const noise = this.noise;
    if (!ctx || !noise || ctx.state !== "running" || !this.scene || this.scene === "off") return;
    if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05; // after a pause

    const boss = this.scene === "boss";
    const bpm = boss ? BOSS_BPM : this.scene === "battle" ? BATTLE_BPM : MENU_BPM;
    const stepLength = stepSeconds(bpm);
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      if (this.scene === "battle" || boss) {
        for (const layer of LAYERS) {
          const dest = this.layerGains.get(layer);
          if (!dest) continue;
          for (const note of (boss ? bossNotes : battleNotes)(layer, this.step)) {
            playNote(ctx, dest, noise, note, this.nextTime, stepLength, this.bank);
          }
        }
      } else if (this.menuGain) {
        for (const note of menuNotes(this.step)) {
          playNote(ctx, this.menuGain, noise, note, this.nextTime, stepLength, this.bank);
        }
      }
      this.step++;
      this.nextTime += stepLength;
    }
  }
}
