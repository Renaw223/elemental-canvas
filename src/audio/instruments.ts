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
] as const;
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
}

export class InstrumentBank {
  private readonly zones = new Map<Instrument, LoadedZone[]>();
  private turn = 0;

  /** Fetches and decodes every instrument file. Never throws; missing files are skipped. */
  async load(ctx: BaseAudioContext, base = import.meta.env.BASE_URL): Promise<void> {
    try {
      const res = await fetch(`${base}audio/inst/instruments.json`);
      if (!res.ok) return;
      const list = parseInstruments(await res.json());
      await Promise.all(
        Object.entries(list).map(async ([name, zones]) => {
          const loaded: LoadedZone[] = [];
          for (const z of zones) {
            try {
              const r = await fetch(`${base}audio/inst/${z.file}`);
              if (!r.ok) continue;
              const buffer = await ctx.decodeAudioData(await r.arrayBuffer());
              loaded.push({
                midi: z.midi,
                buffer,
                offset: findOnset(buffer.getChannelData(0), buffer.sampleRate),
              });
            } catch {
              // A broken file is skipped; the other notes still play.
            }
          }
          if (loaded.length > 0) this.zones.set(name as Instrument, loaded);
        }),
      );
    } catch {
      // No list or no network: the synthesized instruments play instead.
    }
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
