import type { AudioEngine } from "./engine";
import { InstrumentBank, type Instrument } from "./instruments";
import { layerIsOn } from "./intensity";
import { stepSeconds, type Layer } from "./musicData";
import {
  BATTLE_SCORES,
  BOSS_SCORES,
  LAYERS,
  MENU_SCORE,
  voicesOf,
  type Region,
  type Score,
} from "./score";
import { TrackMusic, chooseTrack, type TrackName } from "./tracks";
import { SAMPLED, makeImpulse, makeNoise, playNote } from "./voices";

/** "off" is silence, used on the victory and defeat screens. "boss" is the boss wave's theme. */
export type Scene = "menu" | "battle" | "boss" | "off";

/** The recordings a score needs, worked out once per score. */
const needs = new Map<Score, Instrument[]>();
function instrumentsOf(score: Score): Instrument[] {
  let list = needs.get(score);
  if (!list) {
    const set = new Set<Instrument>();
    for (const voice of voicesOf(score)) {
      const how = SAMPLED[voice];
      if (!how) continue;
      set.add(how.inst);
      if (how.short) set.add(how.short.inst);
    }
    needs.set(score, (list = [...set]));
  }
  return list;
}

// Notes are handed to the audio thread this far ahead, so a stall of the page of up to about a
// quarter second (a phone busy drawing a boss's arrival) never makes the music stumble.
const LOOKAHEAD = 0.3;
/** The furthest ahead on a page that stumbles: further, and a new theme would come in late. */
const LOOKAHEAD_MAX = 0.7;

/**
 * How far ahead to hand over notes, in seconds: three times the longest recent gap between two looks at the
 * clock. A smooth page keeps the short reach, a slow phone gets a longer one before the big stall comes, and
 * it shrinks again within some seconds. The first look of a scene follows a silence, so every theme starts
 * with the long reach: the start of a fight is when a phone is busiest.
 */
export function reachAhead(gap: number, before: number): number {
  return Math.min(LOOKAHEAD_MAX, Math.max(LOOKAHEAD, gap * 3, before * 0.99));
}
const TICK_MS = 50;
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
  private lastLook = 0;
  private reach = LOOKAHEAD;
  private timer: number | null = null;
  private layerGains = new Map<Layer, GainNode>();
  private menuGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly bank = new InstrumentBank();
  private finalWave = false;
  private readonly tracks = new TrackMusic();
  private region: Region = "day";
  /** Steps scheduled, and how many of them too late to start on time (a stutter). For ?debug. */
  readonly stats = { steps: 0, late: 0 };

  constructor(private readonly engine: AudioEngine) {}

  /**
   * The place of the level, which picks its battle and boss themes. Call it as soon as the level
   * is chosen: the recordings for that place start loading then, during the story before the
   * fight, and the ones no theme of this place needs are let go.
   */
  setRegion(region: Region): void {
    if (region === this.region) return;
    this.region = region;
    this.loadRegion();
  }

  private loadRegion(): void {
    const ctx = this.engine.context;
    if (!ctx) return;
    const scores = [MENU_SCORE, BATTLE_SCORES[this.region], BOSS_SCORES[this.region]];
    const wanted = new Set(scores.flatMap(instrumentsOf));
    this.bank.keepOnly(wanted);
    // The title theme first, so the menu sounds whole as soon as possible, then the fight.
    void this.bank
      .load(ctx, undefined, instrumentsOf(MENU_SCORE))
      .then(() => this.bank.load(ctx, undefined, [...wanted]));
  }

  /** The score this scene plays now. */
  private get score(): Score {
    if (this.scene === "boss") return BOSS_SCORES[this.region];
    if (this.scene === "battle") return BATTLE_SCORES[this.region];
    return MENU_SCORE;
  }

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
    this.loadRegion();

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
    this.reach = reachAhead(ctx.currentTime - this.lastLook, this.reach);
    this.lastLook = ctx.currentTime;
    if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05; // after a pause

    const score = this.score;
    const stepLength = stepSeconds(score.bpm);
    const menu = this.scene === "menu";
    while (this.nextTime < ctx.currentTime + this.reach) {
      this.stats.steps++;
      if (this.nextTime < ctx.currentTime) this.stats.late++;
      for (const layer of LAYERS) {
        // The title theme plays every layer it has; a fight's layers follow its tension.
        const dest = menu ? this.menuGain : this.layerGains.get(layer);
        if (!dest || (!menu && !this.layerOn(layer))) continue;
        for (const note of score.notes(layer, this.step)) {
          playNote(ctx, dest, noise, note, this.nextTime, stepLength, this.bank);
        }
      }
      this.step = (this.step + 1) % score.loopSteps;
      this.nextTime += stepLength;
    }
  }
}
