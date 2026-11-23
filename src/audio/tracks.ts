import { parseManifest } from "./samples";

/** Long loops that replace the built-in synthesized music when their files exist. */
export type TrackName = "menu" | "battleCalm" | "battleIntense" | "battleFinal";

export type TrackScene = "menu" | "battle" | "off";

const MENU_GROUP: TrackName[] = ["menu"];
const BATTLE_GROUP: TrackName[] = ["battleCalm", "battleIntense", "battleFinal"];

export function groupOf(scene: TrackScene): TrackName[] {
  return scene === "menu" ? MENU_GROUP : scene === "battle" ? BATTLE_GROUP : [];
}

/**
 * Which track should be audible, or null to use the built-in music (or silence for "off").
 * Battle needs at least the calm track. The final wave prefers the final track, then falls back to
 * the intense one; tension picks calm or intense.
 */
export function chooseTrack(
  scene: TrackScene,
  intensity: 0 | 1 | 2,
  finalWave: boolean,
  available: ReadonlySet<TrackName>,
): TrackName | null {
  if (scene === "menu") return available.has("menu") ? "menu" : null;
  if (scene !== "battle" || !available.has("battleCalm")) return null;
  if (finalWave && available.has("battleFinal")) return "battleFinal";
  if ((finalWave || intensity >= 1) && available.has("battleIntense")) return "battleIntense";
  return "battleCalm";
}

interface Track {
  el: HTMLAudioElement;
  gain: GainNode;
  trim: number;
}

const FADE_SECONDS = 1.4;

/**
 * Streams the music files and crossfades between them. Tracks of one scene all start together
 * and keep playing silently, so a crossfade stays in the same place of the music. Streaming with
 * an audio element keeps memory low on phones (a decoded minute of stereo audio is about 20 MB).
 */
export class TrackMusic {
  private readonly tracks = new Map<TrackName, Track>();
  private ctx: AudioContext | null = null;
  private current: TrackScene = "off";
  private pauseTimer: number | null = null;

  /** Names of the tracks that were found. */
  get available(): ReadonlySet<TrackName> {
    return new Set(this.tracks.keys());
  }

  /** Looks for the music files listed in the manifest. Never throws. */
  async load(ctx: AudioContext, out: AudioNode): Promise<void> {
    this.ctx = ctx;
    try {
      const base = import.meta.env.BASE_URL;
      const response = await fetch(`${base}audio/manifest.json`);
      if (!response.ok) return;
      const manifest = parseManifest(await response.json());
      for (const name of [...MENU_GROUP, ...BATTLE_GROUP]) {
        const entry = manifest.music[name];
        if (!entry) continue;
        const url = `${base}audio/music/${entry.file}`;
        const probe = await fetch(url, { method: "HEAD" });
        if (!probe.ok) continue;
        const el = new Audio(url);
        el.loop = true;
        el.preload = "auto";
        const gain = ctx.createGain();
        gain.gain.value = 0;
        ctx.createMediaElementSource(el).connect(gain).connect(out);
        this.tracks.set(name, { el, gain, trim: entry.gain });
      }
    } catch {
      // No manifest or no network: the synthesized music stays in charge.
    }
  }

  /**
   * Makes `active` audible and fades the rest out. A scene change restarts its tracks from the
   * beginning together. Pass null to fade everything out.
   */
  show(scene: TrackScene, active: TrackName | null): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const group = groupOf(scene);

    if (scene !== this.current) {
      this.current = scene;
      for (const name of group) {
        const t = this.tracks.get(name);
        if (!t) continue;
        t.el.currentTime = 0;
        void t.el.play().catch(() => {
          // Blocked until the player taps. The next scene change tries again.
        });
      }
    }

    const now = ctx.currentTime;
    for (const [name, t] of this.tracks) {
      t.gain.gain.setTargetAtTime(name === active ? t.trim : 0, now, FADE_SECONDS / 3);
    }

    // Tracks that are no longer in the scene stop once they have faded out.
    if (this.pauseTimer !== null) window.clearTimeout(this.pauseTimer);
    this.pauseTimer = window.setTimeout(
      () => {
        for (const [name, t] of this.tracks) {
          if (!group.includes(name)) t.el.pause();
        }
      },
      FADE_SECONDS * 1000 + 200,
    );
  }
}
