/**
 * Optional recorded or generated sound effects. When public/audio/manifest.json lists files for a
 * sound, the game plays one of them (chosen at random, slightly detuned) instead of the built-in
 * synthesized version. Missing manifest or missing files are fine: the synth sounds are the fallback.
 */

export interface SampleEntry {
  files: string[];
  /** Volume trim for the whole sound. 1 is unchanged. */
  gain?: number;
  /** Volume trim for each file (same order as files), used to even out takes. */
  gains?: number[];
}

/** A long music track that loops. Streamed, so it does not sit decoded in memory. */
export interface MusicEntry {
  file: string;
  /** Volume trim. 1 is unchanged. */
  gain: number;
}

export interface SampleManifest {
  sfx: Record<string, SampleEntry>;
  music: Record<string, MusicEntry>;
}

const SAFE_FILE = /^[\w.-]+\.(mp3|ogg|wav)$/i;

function positive(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 1;
}

/** Reads a manifest defensively. Anything unexpected is dropped instead of throwing. */
export function parseManifest(json: unknown): SampleManifest {
  const out: SampleManifest = { sfx: {}, music: {} };
  if (typeof json !== "object" || json === null) return out;

  const music = (json as { music?: unknown }).music;
  if (typeof music === "object" && music !== null) {
    for (const [name, raw] of Object.entries(music)) {
      if (typeof raw !== "object" || raw === null) continue;
      const { file, gain } = raw as { file?: unknown; gain?: unknown };
      if (typeof file === "string" && SAFE_FILE.test(file)) {
        out.music[name] = { file, gain: positive(gain) };
      }
    }
  }

  const sfx = (json as { sfx?: unknown }).sfx;
  if (typeof sfx !== "object" || sfx === null) return out;
  for (const [name, raw] of Object.entries(sfx)) {
    if (typeof raw !== "object" || raw === null) continue;
    const { files, gain, gains } = raw as { files?: unknown; gain?: unknown; gains?: unknown };
    if (!Array.isArray(files)) continue;

    const keptFiles: string[] = [];
    const keptGains: number[] = [];
    files.forEach((f, i) => {
      if (typeof f !== "string" || !SAFE_FILE.test(f)) return;
      keptFiles.push(f);
      keptGains.push(Array.isArray(gains) ? positive(gains[i]) : 1);
    });
    if (keptFiles.length === 0) continue;
    out.sfx[name] = { files: keptFiles, gain: positive(gain), gains: keptGains };
  }
  return out;
}

/** Picks one file for a sound. `r` is a number in [0, 1). Returns null when there is none. */
export function pickFile(
  manifest: SampleManifest,
  name: string,
  r: number,
): { file: string; gain: number } | null {
  const entry = manifest.sfx[name];
  if (!entry || entry.files.length === 0) return null;
  const i = Math.min(entry.files.length - 1, Math.floor(r * entry.files.length));
  return { file: entry.files[i]!, gain: (entry.gain ?? 1) * (entry.gains?.[i] ?? 1) };
}

interface Take {
  buffer: AudioBuffer;
  gain: number;
}

export class SampleBank {
  private readonly loaded = new Map<string, Take[]>();

  /** Fetches the manifest and decodes every listed file. Never throws. */
  async load(ctx: AudioContext): Promise<void> {
    try {
      const base = import.meta.env.BASE_URL;
      const response = await fetch(`${base}audio/manifest.json`);
      if (!response.ok) return;
      const manifest = parseManifest(await response.json());
      await Promise.all(
        Object.entries(manifest.sfx).map(async ([name, entry]) => {
          const takes: Take[] = [];
          for (const [i, file] of entry.files.entries()) {
            try {
              const res = await fetch(`${base}audio/sfx/${file}`);
              if (!res.ok) continue;
              const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
              takes.push({ buffer, gain: (entry.gain ?? 1) * (entry.gains?.[i] ?? 1) });
            } catch {
              // A broken file is skipped; the others still play.
            }
          }
          if (takes.length > 0) this.loaded.set(name, takes);
        }),
      );
    } catch {
      // No manifest or no network: stay on the synthesized sounds.
    }
  }

  has(name: string): boolean {
    return this.loaded.has(name);
  }

  pick(name: string): Take | null {
    const takes = this.loaded.get(name);
    if (!takes) return null;
    return takes[Math.floor(Math.random() * takes.length)]!;
  }
}
