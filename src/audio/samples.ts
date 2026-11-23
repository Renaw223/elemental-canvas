/**
 * Optional recorded or generated sound effects. When public/audio/manifest.json lists files for a
 * sound, the game plays one of them (chosen at random, slightly detuned) instead of the built-in
 * synthesized version. Missing manifest or missing files are fine: the synth sounds are the fallback.
 */

export interface SampleEntry {
  files: string[];
  /** Volume trim for this sound. 1 is unchanged. */
  gain?: number;
}

export interface SampleManifest {
  sfx: Record<string, SampleEntry>;
}

/** Reads a manifest defensively. Anything unexpected is dropped instead of throwing. */
export function parseManifest(json: unknown): SampleManifest {
  const out: SampleManifest = { sfx: {} };
  if (typeof json !== "object" || json === null) return out;
  const sfx = (json as { sfx?: unknown }).sfx;
  if (typeof sfx !== "object" || sfx === null) return out;
  for (const [name, raw] of Object.entries(sfx)) {
    if (typeof raw !== "object" || raw === null) continue;
    const files = (raw as { files?: unknown }).files;
    if (!Array.isArray(files)) continue;
    const clean = files.filter(
      (f): f is string => typeof f === "string" && /^[\w.-]+\.(mp3|ogg|wav)$/i.test(f),
    );
    if (clean.length === 0) continue;
    const gain = (raw as { gain?: unknown }).gain;
    out.sfx[name] = { files: clean, gain: typeof gain === "number" && gain > 0 ? gain : 1 };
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
  const file = entry.files[Math.min(entry.files.length - 1, Math.floor(r * entry.files.length))]!;
  return { file, gain: entry.gain ?? 1 };
}

interface Loaded {
  buffers: AudioBuffer[];
  gain: number;
}

export class SampleBank {
  private readonly loaded = new Map<string, Loaded>();

  /** Fetches the manifest and decodes every listed file. Never throws. */
  async load(ctx: AudioContext): Promise<void> {
    try {
      const base = import.meta.env.BASE_URL;
      const response = await fetch(`${base}audio/manifest.json`);
      if (!response.ok) return;
      const manifest = parseManifest(await response.json());
      await Promise.all(
        Object.entries(manifest.sfx).map(async ([name, entry]) => {
          const buffers: AudioBuffer[] = [];
          for (const file of entry.files) {
            try {
              const res = await fetch(`${base}audio/sfx/${file}`);
              if (!res.ok) continue;
              buffers.push(await ctx.decodeAudioData(await res.arrayBuffer()));
            } catch {
              // A broken file is skipped; the others still play.
            }
          }
          if (buffers.length > 0) this.loaded.set(name, { buffers, gain: entry.gain ?? 1 });
        }),
      );
    } catch {
      // No manifest or no network: stay on the synthesized sounds.
    }
  }

  has(name: string): boolean {
    return this.loaded.has(name);
  }

  pick(name: string): { buffer: AudioBuffer; gain: number } | null {
    const entry = this.loaded.get(name);
    if (!entry) return null;
    const buffer = entry.buffers[Math.floor(Math.random() * entry.buffers.length)]!;
    return { buffer, gain: entry.gain };
  }
}
