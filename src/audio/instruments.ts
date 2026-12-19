/**
 * Recorded orchestral instruments for the soundtrack (VSCO 2 Community Edition, CC0). Each
 * instrument is a handful of real notes; any other note is played by retuning the nearest one
 * with playbackRate, the way a hardware sampler does. public/audio/inst/instruments.json lists the
 * files and the measured pitch of each one (made by tools/build-instruments.mjs).
 */

/** The recorded instruments. Score voices map onto these in voices.ts. */
export const INSTRUMENTS = [
  "harp",
  "flute",
  "flutestac",
  "violin",
  "spic",
  "pizz",
  "cello",
  "timpani",
  "snare",
  "horn",
  "trombone",
  "trumpet",
  "viola",
  "vlntrem",
  "cellotrem",
  "oboe",
  "clarinet",
  "piano",
  "glock",
  "bassdrum",
  "crash",
  "gong",
  "timproll",
  "chimes",
] as const;

/** Drums and other recordings with no pitch: played as they are, one take after another. */
export const UNPITCHED_INSTRUMENTS: ReadonlySet<Instrument> = new Set([
  "timpani",
  "snare",
  "bassdrum",
  "crash",
  "gong",
  "timproll",
  "chimes",
]);
export type Instrument = (typeof INSTRUMENTS)[number];

export interface Zone {
  file: string;
  /** Measured pitch of the recording, with cents (0 for drums). */
  midi: number;
}

export type InstrumentList = Partial<Record<Instrument, Zone[]>>;

const SAFE_FILE = /^[\w.-]+\.(mp3|ogg|wav)$/i;

/** Reads instruments.json defensively: unknown names and bad entries are dropped. */
export function parseInstruments(json: unknown): InstrumentList {
  const out: InstrumentList = {};
  if (typeof json !== "object" || json === null) return out;
  for (const name of INSTRUMENTS) {
    const raw = (json as Record<string, unknown>)[name];
    if (!Array.isArray(raw)) continue;
    const zones: Zone[] = [];
    for (const z of raw) {
      if (typeof z !== "object" || z === null) continue;
      const { file, midi } = z as { file?: unknown; midi?: unknown };
      if (typeof file !== "string" || !SAFE_FILE.test(file)) continue;
      if (typeof midi !== "number" || !Number.isFinite(midi)) continue;
      zones.push({ file, midi });
    }
    if (zones.length > 0) out[name] = zones.sort((a, b) => a.midi - b.midi);
  }
  return out;
}

/**
 * The recording to play for a note and how fast to play it. The nearest pitch wins, and on a tie
 * the lower recording is stretched up (a sample sounds more natural sped up a little than slowed).
 */
export function pickZone<T extends { midi: number }>(
  zones: readonly T[],
  midi: number,
): { zone: T; rate: number } | null {
  let best: T | null = null;
  for (const z of zones) {
    if (!best || Math.abs(z.midi - midi) < Math.abs(best.midi - midi)) best = z;
  }
  if (!best) return null;
  return { zone: best, rate: 2 ** ((midi - best.midi) / 12) };
}

/** Where the sound really starts: the first sample above 2% of the peak, less 3 ms. */
export function findOnset(data: Float32Array, sampleRate: number): number {
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  if (peak === 0) return 0;
  const limit = Math.min(data.length, Math.floor(sampleRate * 0.25));
  for (let i = 0; i < limit; i++) {
    if (Math.abs(data[i]!) >= peak * 0.02) return Math.max(0, i / sampleRate - 0.003);
  }
  return 0;
}

export interface LoadedZone {
  midi: number;
  buffer: AudioBuffer;
  /** Seconds to skip at the start (encoder padding and silence). */
  offset: number;
  /** Where a held note loops (seconds), both on a rising zero crossing so the seam does not click. */
  loopStart: number;
  loopEnd: number;
}

/**
 * How much of each held recording to keep, in seconds after its start. A note held longer loops
 * the steady part, so the rest of the file would only take memory: about 190 KB a second once
 * decoded, which adds up to tens of megabytes across the orchestra on a phone.
 */
const KEEP_SECONDS: { readonly [I in Instrument]?: number } = {
  flute: 1.9,
  violin: 1.9,
  cello: 1.9,
  horn: 1.9,
  trombone: 1.9,
  trumpet: 1.9,
  viola: 1.9,
  vlntrem: 1.8,
  cellotrem: 1.8,
  oboe: 1.8,
  clarinet: 1.9,
  timproll: 2.6,
  // Rung notes fade by themselves; past this they are quiet enough to fade out.
  harp: 1.9,
  piano: 2.3,
  glock: 1.6,
  timpani: 1.8,
  crash: 2.4,
  gong: 3.6,
  chimes: 2.8,
};
const FADE_SECONDS = 0.15;

/** The first rising zero crossing at or after `from` (a sample index), or `from` if none. */
export function risingZero(data: Float32Array, from: number, to = data.length - 1): number {
  for (let i = Math.max(1, from); i < to; i++) {
    if (data[i - 1]! < 0 && data[i]! >= 0) return i;
  }
  return from;
}

/**
 * Keeps the first `keep` seconds after the onset, with a short fade at the cut, and finds the
 * loop points of the steady part (after the attack, before the fade).
 */
export function trimZone(
  ctx: BaseAudioContext,
  buffer: AudioBuffer,
  offset: number,
  keep: number | undefined,
): Pick<LoadedZone, "buffer" | "loopStart" | "loopEnd"> {
  const rate = buffer.sampleRate;
  let out = buffer;
  const frames = keep === undefined ? buffer.length : Math.ceil((offset + keep) * rate);
  if (frames < buffer.length) {
    out = ctx.createBuffer(buffer.numberOfChannels, frames, rate);
    const fade = Math.min(frames, Math.floor(FADE_SECONDS * rate));
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c).slice(0, frames);
      for (let i = 0; i < fade; i++) data[frames - 1 - i]! *= i / fade;
      out.copyToChannel(data, c);
    }
  }
  const data = out.getChannelData(0);
  const body = out.duration - offset;
  const start = risingZero(data, Math.floor((offset + Math.min(0.8, body * 0.3)) * rate));
  const endFrom = Math.floor((out.duration - FADE_SECONDS - 0.2) * rate);
  const end = risingZero(data, endFrom, out.length - Math.floor(FADE_SECONDS * rate));
  return { buffer: out, loopStart: start / rate, loopEnd: Math.max(start + 1, end) / rate };
}

/**
 * The decoded recordings. A phone has little memory for decoded audio (a second of it is about
 * 200 KB), so the music asks only for the instruments the themes of the current region use, and
 * lets go of the rest (keepOnly).
 */
export class InstrumentBank {
  private readonly zones = new Map<Instrument, LoadedZone[]>();
  private readonly loading = new Map<Instrument, Promise<void>>();
  private list: Promise<InstrumentList> | null = null;
  /** What keepOnly asked for last; a decode that finishes after it was dropped is not kept. */
  private wanted: ReadonlySet<Instrument> | null = null;
  private turn = 0;

  /**
   * Fetches and decodes the instruments named in `only` (all of them when it is left out), skipping
   * those already loaded or on their way. Never throws; missing files are skipped.
   */
  async load(
    ctx: BaseAudioContext,
    base = import.meta.env.BASE_URL,
    only: readonly Instrument[] = INSTRUMENTS,
  ): Promise<void> {
    this.list ??= fetch(`${base}audio/inst/instruments.json`)
      .then(async (res) => (res.ok ? parseInstruments(await res.json()) : {}))
      .catch(() => ({}));
    const list = await this.list;
    await Promise.all(
      only.map((name) => {
        const zones = list[name];
        if (!zones || this.zones.has(name)) return Promise.resolve();
        let pending = this.loading.get(name);
        if (!pending) {
          pending = this.decode(ctx, base, name, zones).finally(() => this.loading.delete(name));
          this.loading.set(name, pending);
        }
        return pending;
      }),
    );
  }

  private async decode(
    ctx: BaseAudioContext,
    base: string,
    name: Instrument,
    zones: Zone[],
  ): Promise<void> {
    const loaded: LoadedZone[] = [];
    for (const z of zones) {
      try {
        const r = await fetch(`${base}audio/inst/${z.file}`);
        if (!r.ok) continue;
        const decoded = await ctx.decodeAudioData(await r.arrayBuffer());
        const offset = findOnset(decoded.getChannelData(0), decoded.sampleRate);
        loaded.push({
          midi: z.midi,
          offset,
          ...trimZone(ctx, decoded, offset, KEEP_SECONDS[name]),
        });
      } catch {
        // A broken file is skipped; the other notes still play.
      }
    }
    if (loaded.length > 0 && (this.wanted === null || this.wanted.has(name))) {
      this.zones.set(name, loaded);
    }
  }

  /** Lets go of every instrument not named, so its memory can be freed. */
  keepOnly(names: ReadonlySet<Instrument>): void {
    this.wanted = names;
    for (const name of [...this.zones.keys()]) if (!names.has(name)) this.zones.delete(name);
  }

  has(name: Instrument): boolean {
    return this.zones.has(name);
  }

  /** The recording for a pitched note, retuned. */
  note(name: Instrument, midi: number): { zone: LoadedZone; rate: number } | null {
    const zones = this.zones.get(name);
    return zones ? pickZone(zones, midi) : null;
  }

  /** For drums: the takes in turn, so repeated hits are never the exact same sound. */
  hit(name: Instrument): LoadedZone | null {
    const zones = this.zones.get(name);
    if (!zones) return null;
    this.turn++;
    return zones[this.turn % zones.length]!;
  }
}
