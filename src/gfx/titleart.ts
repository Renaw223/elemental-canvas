import ridgeUrl from "../assets/title-ridge.png";
import valleyUrl from "../assets/title-valley.png";
import { eyesCanvas, mistAt, mistCanvas } from "./bossstage";
import { css } from "./color";
import { BOSS_EYES, FOE_MARGIN, foeSprite } from "./foes";
import { THEME } from "./palette";

/**
 * The picture behind the title screen: the valley the game is about, with its colors taken.
 *
 * The whole scene is drawn twice, once in color and once drained to a cold gray, and a mask decides
 * which one shows. The mask is a coarse field of numbers from 0 (gray) to 1 (color):
 *  - around the shrine the colors hold, and every level won pushes them further out;
 *  - the pointer is a brush: where it passes, color comes back, and slowly seeps away again.
 * The mask is cut with ordered dithering, so color arrives in pixels and not as a blur.
 *
 * Far off in the mist stands the Herald. He comes closer with every level, and he is gone once the
 * journey is won.
 */

/** The size of the picture. */
export const VIEW_W = 768;
export const VIEW_H = 432;
/** The mask has one value for every 2 x 2 pixels, the size of a dot in the art. */
export const MASK_W = VIEW_W / 2;
export const MASK_H = VIEW_H / 2;

/** The lamp in the shrine's window, in picture pixels: the colors start here. */
const LAMP = { x: 641, y: 112 };
const LANTERNS = [LAMP, { x: 654, y: 191 }, { x: 704, y: 245 }, { x: 618, y: 310 }];
/** The five flowers on the ridge, one for each element. */
const FLOWERS = [
  { x: 33, y: 387, color: THEME.pyro.main },
  { x: 134, y: 388, color: THEME.hydro.main },
  { x: 234, y: 394, color: THEME.geo.main },
  { x: 424, y: 406, color: THEME.electro.main },
  { x: 697, y: 381, color: THEME.cryo.main },
];
const STARS = [
  [122, 11],
  [177, 19],
  [247, 23],
  [335, 38],
  [408, 33],
  [446, 62],
] as const;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/**
 * How much color a point of the mask holds by itself, 0 to 1. `progress` runs from 0 (nothing won
 * yet: only the shrine and the five flowers) to 1 (the whole valley). The edge is torn by noise,
 * like a wash of paint on rough paper.
 */
export function heldColor(x: number, y: number, progress: number): number {
  if (progress >= 1) return 1;
  for (const f of FLOWERS) {
    const d = Math.hypot(x - f.x / 2, y - f.y / 2 - 2);
    if (d < 9) return smooth((9 - d) / 4);
  }
  const reach = 62 + progress * 290 + (mistAt(x / 26, y / 26, 64) - 0.5) * 70;
  return smooth((reach - Math.hypot(x - LAMP.x / 2, (y - LAMP.y / 2) * 1.1)) / 46);
}

/**
 * The value a dot of the mask needs before it shows as color, 0 to 1. A 4 x 4 ordered dither breaks
 * the edges into dots, and broad noise decides which patches dry first, the way a wash of paint
 * dries in pools.
 */
export function dryPoint(x: number, y: number): number {
  const dots = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
  const pools = smooth((mistAt(x / 17 + 40, y / 17, 64) - 0.22) / 0.56);
  return 0.04 + 0.92 * (0.6 * dots + 0.4 * pools);
}

/** One pixel of the drained world: nearly gray, darker, and a little cold. */
export function drain(r: number, g: number, b: number): [number, number, number] {
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  const mixed = (c: number, tint: number): number => Math.round((l * 0.9 + c * 0.1) * 0.6 * tint);
  return [mixed(r, 0.96), mixed(g, 0.99), mixed(b, 1.1)];
}

/**
 * A dry brush stroke, 0 to 1 across (u) and down (v): every bristle starts and lifts off at its
 * own point, and the stroke breaks up where the paint runs out.
 */
export function brushStroke(u: number, v: number): number {
  const bristle = Math.floor(v * 14);
  const n = mistAt(bristle * 0.73 + 0.2, 3.1, 64);
  const edge = Math.abs(v - 0.5) * 2;
  const start = 0.015 + 0.05 * n + 0.05 * edge ** 3;
  const end = 0.99 - 0.3 * mistAt(bristle * 0.61 + 9.4, 7.7, 64) - 0.1 * edge ** 3;
  if (u < start || u > end) return 0;
  const dry = mistAt(u * 22, bristle * 0.9 + 20, 64);
  return dry > 0.3 + 0.28 * (1 - u) ? Math.max(0, 1 - 0.55 * u) : u < 0.55 ? 0.8 : 0.25;
}

/** The brush stroke as a picture, for CSS masks. */
export function brushUrl(w = 150, h = 14): string {
  const { canvas, ctx } = make(w, h);
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      image.data[(y * w + x) * 4 + 3] = brushStroke((x + 0.5) / w, (y + 0.5) / h) * 255;
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

function make(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: false });
  if (!ctx) throw new Error("Canvas is not supported");
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

/** A copy of a picture with every pixel drained. */
function drained(source: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = make(w, h);
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4)
    [d[i], d[i + 1], d[i + 2]] = drain(d[i]!, d[i + 1]!, d[i + 2]!);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function load(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

/** The Herald as a shape in the mist: one flat color that dissolves toward the ground. */
function shadow(): HTMLCanvasElement {
  const sprite = foeSprite("herald", "boss", 0).canvas;
  const { canvas, ctx } = make(sprite.width, sprite.height);
  ctx.drawImage(sprite, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  const fade = ctx.createLinearGradient(0, 0, 0, sprite.height);
  fade.addColorStop(0, "rgba(22, 19, 42, 0.8)");
  fade.addColorStop(0.5, "rgba(26, 23, 50, 0.66)");
  fade.addColorStop(0.95, "rgba(40, 36, 76, 0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, sprite.width, sprite.height);
  return canvas;
}

/** How open the Herald's eyes are at a time in seconds, 0 to 1: long shut, then a slow look. */
export function gaze(t: number): number {
  const k = t % 13;
  if (k < 5) return 0;
  if (k < 6.2) return smooth((k - 5) / 1.2);
  if (k > 9.1 && k < 9.3) return 0.15;
  return k < 11.4 ? 1 : 1 - smooth((k - 11.4) / 1.4);
}

interface Layers {
  valley: CanvasImageSource;
  ridge: CanvasImageSource;
  mist: HTMLCanvasElement;
}

export interface TitleState {
  /** 0 to 1: how much of the valley has its color back. */
  progress: number;
  /** The journey is won: every color is back, and nobody stands in the mist. */
  saved: boolean;
}

export class TitleArt {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly colored = make(VIEW_W, VIEW_H);
  private readonly mask = make(MASK_W, MASK_H);
  private readonly maskImage = this.mask.ctx.createImageData(MASK_W, MASK_H);
  private readonly held = new Float32Array(MASK_W * MASK_H);
  /** Color painted by the brush, on top of what the valley holds by itself. */
  private readonly wet = new Float32Array(MASK_W * MASK_H);
  private readonly dry = new Float32Array(MASK_W * MASK_H);
  private color: Layers | null = null;
  private gray: Layers | null = null;
  private herald: { body: HTMLCanvasElement; eyes: HTMLCanvasElement } | null = null;
  private readonly glow = softGlow();
  private state: TitleState = { progress: 0, saved: false };
  private brush: { x: number; y: number } | null = null;
  /** Where the view leans, -1 to 1, following the pointer with a delay. */
  private lean = { x: 0, y: 0, toX: 0, toY: 0 };
  private touchedAt = -Infinity;
  /** When a wave of color last left the shrine, in seconds. */
  private waveAt = -Infinity;
  private last = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly reduced: boolean,
  ) {
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas is not supported");
    this.ctx = ctx;
    void Promise.all([load(valleyUrl), load(ridgeUrl)]).then(([valley, ridge]) => {
      this.gray = {
        valley: drained(valley, VIEW_W, VIEW_H),
        ridge: drained(ridge, VIEW_W, VIEW_H),
        mist: mistCanvas(0x6d6f80),
      };
      this.color = { valley, ridge, mist: mistCanvas(0x9aa2e0) };
      const body = shadow();
      const eyes = eyesCanvas(
        foeSprite("herald", "boss", 0).canvas,
        FOE_MARGIN + BOSS_EYES.herald.x * (body.width - FOE_MARGIN * 2),
        FOE_MARGIN + BOSS_EYES.herald.y * (body.height - FOE_MARGIN * 2),
        0xff4a5e,
      );
      this.herald = { body, eyes };
      canvas.classList.add("ready");
      this.draw(performance.now());
    });
    for (let y = 0; y < MASK_H; y++)
      for (let x = 0; x < MASK_W; x++) this.dry[y * MASK_W + x] = dryPoint(x, y);
    this.setState(this.state);
  }

  setState(state: TitleState): void {
    this.state = state;
    const progress = state.saved ? 1 : Math.min(0.92, state.progress);
    for (let y = 0; y < MASK_H; y++)
      for (let x = 0; x < MASK_W; x++)
        this.held[y * MASK_W + x] = heldColor(
          x,
          y,
          this.reduced ? Math.max(0.35, progress) : progress,
        );
  }

  /** The pointer at a point of the picture (in picture pixels): paint from the last point to it. */
  paint(x: number, y: number): void {
    this.lean.toX = (x / VIEW_W) * 2 - 1;
    this.lean.toY = (y / VIEW_H) * 2 - 1;
    this.touchedAt = performance.now();
    this.stroke(x / 2, y / 2, 17);
  }

  /** The pointer left: the next stroke starts fresh. */
  lift(): void {
    this.brush = null;
  }

  /** A wave of color runs out from the shrine over the whole valley, and then seeps away. */
  wave(): void {
    if (!this.reduced) this.waveAt = performance.now() / 1000;
  }

  private stroke(x: number, y: number, radius: number): void {
    const from = this.brush ?? { x, y };
    this.brush = { x, y };
    const length = Math.hypot(x - from.x, y - from.y);
    const steps = Math.max(1, Math.ceil(length / 4));
    for (let i = 1; i <= steps; i++) {
      const cx = from.x + ((x - from.x) * i) / steps;
      const cy = from.y + ((y - from.y) * i) / steps;
      for (
        let my = Math.max(0, Math.floor(cy - radius));
        my < Math.min(MASK_H, cy + radius);
        my++
      ) {
        for (
          let mx = Math.max(0, Math.floor(cx - radius));
          mx < Math.min(MASK_W, cx + radius);
          mx++
        ) {
          // The rim of the brush is uneven, so a stroke never looks like a tube.
          const rough = (mistAt(mx / 7, my / 7, 64) - 0.5) * 0.7;
          const v = smooth((1 - Math.hypot(mx - cx, my - cy) / radius + rough * 0.6) * 1.6);
          const k = my * MASK_W + mx;
          if (v > this.wet[k]!) this.wet[k] = v;
        }
      }
    }
  }

  /** Moves the paint on by `dt` seconds and cuts the new mask. */
  private updateMask(t: number, dt: number): void {
    const keep = Math.exp(-dt / 5.5);
    // After a wave the color draws back to the shrine: far away it dries first.
    const ebbing = t - this.waveAt < 14;
    const front = (t - this.waveAt) * 210;
    const waving = front < 620;
    const d = this.maskImage.data;
    for (let y = 0; y < MASK_H; y++) {
      for (let x = 0; x < MASK_W; x++) {
        const k = y * MASK_W + x;
        let wet = this.wet[k]!;
        if (!ebbing) wet *= keep;
        else {
          const away = Math.hypot(x - LAMP.x / 2, y - LAMP.y / 2);
          wet *= 1 - dt / (1.5 + 6 * Math.max(0, 1 - away / 330));
          // Only the front of the wave paints; behind it the color is already drying.
          if (waving && away < front && away > front - 60)
            wet = Math.max(wet, smooth((front - away) / 46) * 1.15);
        }
        this.wet[k] = wet;
        const held = this.held[k]!;
        d[k * 4 + 3] = (wet > held ? wet : held) > this.dry[k]! ? 255 : 0;
      }
    }
    this.mask.ctx.putImageData(this.maskImage, 0, 0);
  }

  /** One version of the whole scene: sky and mountains, the Herald, the mist, and the ridge. */
  private compose(ctx: CanvasRenderingContext2D, layers: Layers, t: number): void {
    const { x: lx, y: ly } = this.lean;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(layers.valley, 0, 0);
    const mist = (y: number, h: number, speed: number, alpha: number): void => {
      const w = VIEW_W * 1.5;
      const at = -((t * speed - lx * 6) % w);
      ctx.globalAlpha = alpha;
      for (let x = at > 0 ? at - w : at; x < VIEW_W; x += w)
        ctx.drawImage(layers.mist, Math.round(x), y, w, h);
      ctx.globalAlpha = 1;
    };
    mist(196, 100, 5, 0.4);
    if (this.herald && !this.state.saved) {
      const { body, eyes } = this.herald;
      const scale = 1.15 + this.state.progress * 0.75;
      const w = Math.round(body.width * scale);
      const h = Math.round(body.height * scale);
      const x = Math.round(452 - w * 0.42 - lx * 3);
      const y = Math.round(330 + this.state.progress * 26 - h - ly);
      ctx.globalAlpha = 0.74;
      ctx.drawImage(body, x, y, w, h);
      const open = this.reduced ? 1 : gaze(t);
      if (open > 0) {
        ctx.globalAlpha = open;
        ctx.drawImage(eyes, x, y, w, h);
        ctx.globalAlpha = 1;
        const ex = x + (FOE_MARGIN + BOSS_EYES.herald.x * (body.width - FOE_MARGIN * 2)) * scale;
        const ey = y + (FOE_MARGIN + BOSS_EYES.herald.y * (body.height - FOE_MARGIN * 2)) * scale;
        this.light(ctx, ex, ey, 22, 0xd8384f, open * 0.5);
      }
      ctx.globalAlpha = 1;
    }
    mist(262, 120, 11, 0.5);
    // The ridge is nearer, so it moves further. It is drawn a little larger to hide its edges.
    ctx.drawImage(
      layers.ridge,
      Math.round(-12 - lx * 9),
      Math.round(-2 - ly * 3),
      VIEW_W + 24,
      VIEW_H + 8,
    );
  }

  private light(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: number,
    alpha: number,
  ): void {
    const glow = this.glow(color);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(glow, x - radius, y - radius, radius * 2, radius * 2);
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  draw(now: number): void {
    if (!this.color || !this.gray) return;
    const t = now / 1000;
    const dt = Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    const { lean, ctx } = this;
    if (!this.reduced) {
      const ease = 1 - Math.exp(-dt * 2.2);
      lean.x += (lean.toX - lean.x) * ease;
      lean.y += (lean.toY - lean.y) * ease;
      // With nobody at the brush, it wanders over the valley by itself.
      if (now - this.touchedAt > 3500) {
        const s = t * 0.42;
        this.stroke(
          MASK_W * (0.5 + 0.4 * Math.sin(s)),
          MASK_H * (0.5 + 0.26 * Math.sin(s * 1.7 + 1)),
          13,
        );
        lean.toX = Math.sin(t * 0.1) * 0.5;
        lean.toY = 0;
      }
    }
    this.updateMask(t, dt);

    ctx.imageSmoothingEnabled = false;
    this.compose(ctx, this.gray, t);
    const c = this.colored.ctx;
    this.compose(c, this.color, t);
    c.globalCompositeOperation = "destination-in";
    c.drawImage(this.mask.canvas, 0, 0, VIEW_W, VIEW_H);
    ctx.drawImage(this.colored.canvas, 0, 0);

    // What gives light of its own: stars, lanterns, and the sparks the flowers let go.
    STARS.forEach(([x, y], i) => {
      const a = 0.5 + 0.5 * Math.sin(t * (0.7 + (i % 4) * 0.35) + i * 2.1);
      ctx.fillStyle = `rgba(235, 240, 255, ${(a * 0.8).toFixed(2)})`;
      ctx.fillRect(x - 2, y, 6, 2);
      ctx.fillRect(x, y - 2, 2, 6);
    });
    LANTERNS.forEach((l, i) => {
      const flicker = 0.82 + 0.12 * Math.sin(t * 5.3 + i * 2) + 0.06 * Math.sin(t * 13.7 + i);
      this.light(ctx, l.x, l.y, i === 0 ? 62 : 30, 0xffb860, 0.42 * flicker);
    });
    if (this.reduced) return;
    for (let i = 0; i < 25; i++) {
      const f = FLOWERS[i % 5]!;
      const life = 7 + (i % 4) * 1.6;
      const k = ((t + i * 2.73) % life) / life;
      const x = f.x + Math.sin(i * 12.9) * 18 + Math.sin(t * 0.6 + i) * 9 + k * 16;
      const y = f.y - k * (110 + (i % 3) * 46);
      ctx.globalAlpha = Math.sin(Math.PI * k) * 0.85;
      ctx.fillStyle = css(f.color);
      ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}

/** Round, soft lights, one small canvas for each color. */
function softGlow(): (color: number) => HTMLCanvasElement {
  const made = new Map<number, HTMLCanvasElement>();
  return (color) => {
    let canvas = made.get(color);
    if (!canvas) {
      const next = make(32, 32);
      const g = next.ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      const rgb = [(color >> 16) & 255, (color >> 8) & 255, color & 255].join(", ");
      g.addColorStop(0, `rgba(${rgb}, 1)`);
      g.addColorStop(0.35, `rgba(${rgb}, 0.36)`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      next.ctx.fillStyle = g;
      next.ctx.fillRect(0, 0, 32, 32);
      canvas = next.canvas;
      made.set(color, canvas);
    }
    return canvas;
  };
}
