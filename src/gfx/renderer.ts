import { CONFIG } from "../config";
import { ELEMENTS, Element } from "../core/elements";
import type { Grid } from "../core/grid";
import type { Battle } from "../game/battle/battle";
import { mix, pack } from "./color";
import type { Effects } from "./effects";
import { drawBattle, drawPools, drawShrine, type HeroView } from "./overlay";
import { THEME } from "./palette";
import type { Scenery } from "./scenery";
import { plotPolyline } from "./shapes";

/**
 * Draws the grid with one putImageData per frame: every cell becomes one pixel of a small canvas,
 * which is drawn onto the screen canvas at CONFIG.grid.renderScale pixels per cell without
 * smoothing. Under it lies the painted backdrop, a picture at the sprites' pixel size: empty cells
 * and the floor's own stone are see-through, so the picture shows there, and steam lets it show
 * through as it thins. Everything after the cells is drawn in cell units through a scale transform,
 * so sprites baked at more pixels per cell keep their detail.
 *
 * Cells are shaded by their surroundings so shapes read as lit forms instead of flat blocks:
 * a bright edge where a cell is open to the air above and a deeper shade where it is open below.
 */
/** Frames in which the light of a place changes. */
const FADE_FRAMES = 36;
/** The alpha of cells that only trail behind a painted bolt. */
const FAINT = 0x38000000;

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  /** The grid at one pixel per cell, before it is scaled onto the screen canvas. */
  private readonly cellCtx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  private readonly c = {
    hydro: pack(THEME.hydro.main),
    hydroHi: pack(THEME.hydro.hi),
    hydroSpark: pack(mix(THEME.hydro.main, THEME.hydro.hi, 0.4)),
    charged: pack(THEME.charged),
    chargedHi: pack(THEME.white),
    geo: pack(THEME.geo.main),
    geoHi: pack(THEME.geo.hi),
    geoFacet: pack(mix(THEME.geo.main, THEME.geo.hi, 0.3)),
    geoDeep: pack(THEME.geo.deep),
    electro: pack(THEME.electro.main),
    electroHi: pack(THEME.electro.hi),
    pyroHi: pack(THEME.pyro.hi),
    pyro: pack(THEME.pyro.main),
    pyroDeep: pack(THEME.pyro.deep),
    steam: pack(THEME.steam),
    ice: pack(THEME.cryo.main),
    iceHi: pack(THEME.cryo.hi),
    iceDeep: pack(THEME.cryo.deep),
    iceGlint: pack(mix(THEME.cryo.main, THEME.white, 0.55)),
  };
  private scenery: Scenery | null = null;
  /** The scenery's picture, ready to draw. */
  private picture: HTMLCanvasElement | null = null;
  private cursor: { x: number; y: number; radius: number; color: string } | null = null;
  private trail: { points: readonly { x: number; y: number }[]; color: string } | null = null;
  /** 0 to 1: how far the focus frame (dim, letterbox, viewfinder) is in while drawing. */
  private focus = 0;
  private frame = 0;
  /** 0 to 1: how much the sky turns dark and red (a boss fight, a burst, an ultimate). */
  private mood = 0;

  /** The picture that was up before an eclipse came or went, and the frames it still shows. */
  private before: HTMLCanvasElement | null = null;
  private fade = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    readonly width: number,
    readonly height: number,
    private readonly groundY: number,
  ) {
    const scale = CONFIG.grid.renderScale;
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d", { alpha: false });
    const cells = document.createElement("canvas");
    cells.width = width;
    cells.height = height;
    // See-through where a cell is empty, so the painted picture under it shows.
    const cellCtx = cells.getContext("2d");
    if (!ctx || !cellCtx) throw new Error("2D canvas is not supported");
    this.ctx = ctx;
    this.cellCtx = cellCtx;
    this.image = cellCtx.createImageData(width, height);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  setScenery(scenery: Scenery): void {
    // The eclipse of a boss fight falls over the same place, and lifts again: the old picture fades
    // out over the new one. A new place simply appears.
    const same = this.scenery?.stage === scenery.stage && this.scenery.arena !== scenery.arena;
    this.scenery = scenery;
    const w = this.width * scenery.scale;
    const h = this.height * scenery.scale;
    let picture = this.picture;
    if (same && picture) {
      [this.before, picture] = [picture, this.before];
      this.picture = picture;
      this.fade = FADE_FRAMES;
    } else this.fade = 0;
    if (!picture || picture.width !== w || picture.height !== h) {
      picture = document.createElement("canvas");
      picture.width = w;
      picture.height = h;
      this.picture = picture;
    }
    // Opaque, so drawing it each frame is a plain copy rather than a blend.
    const ctx = picture.getContext("2d", { alpha: false });
    if (!ctx) return;
    const image = ctx.createImageData(w, h);
    new Uint32Array(image.data.buffer).set(scenery.picture);
    ctx.putImageData(image, 0, 0);
  }

  /** A ring showing where and how big the brush paints (mouse only), or null to hide it. */
  setCursor(cursor: { x: number; y: number; radius: number; color: string } | null): void {
    this.cursor = cursor;
  }

  /** The stroke being drawn (grid cells in order), or null when no finger is down. */
  setTrail(points: readonly { x: number; y: number }[] | null, color: string): void {
    this.trail = points ? { points, color } : null;
  }

  setMood(mood: number): void {
    this.mood = Math.max(0, Math.min(1, mood));
  }

  /**
   * The world reacts to a boss: the sky is multiplied toward the stage's mood color (dark crimson,
   * or ice blue on the frozen peak). A multiply blend keeps the backdrop readable. The edges sink
   * into shadow, and at full strength the color pulses like a heartbeat.
   */
  private drawMood(): void {
    const m = this.mood;
    if (m < 0.01) return;
    const ctx = this.ctx;
    const { width: w } = this;
    const pulse = m > 0.8 ? 0.85 + Math.sin(this.frame * 0.25) * 0.15 : 1;
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = Math.min(1, m * 0.75 * pulse);
    ctx.fillStyle = this.scenery?.moodColor ?? "#7a2440";
    ctx.fillRect(0, 0, w, this.groundY);
    ctx.globalCompositeOperation = "source-over";
    // Shadow creeping in from the edges, one column and one row at a time.
    ctx.fillStyle = "#0a0410";
    for (let i = 0; i < 16; i++) {
      ctx.globalAlpha = m * 0.06 * (1 - i / 16);
      ctx.fillRect(i, 0, 1, this.height);
      ctx.fillRect(w - 1 - i, 0, 1, this.height);
      ctx.fillRect(0, i, w, 1);
    }
    ctx.globalAlpha = 1;
  }

  setFocus(focus: number): void {
    this.focus = Math.max(0, Math.min(1, focus));
  }

  /**
   * The focus frame while drawing: the scene dims, letterbox bars slide in from the top and the
   * bottom like a film frame, and viewfinder corners close in around the stroke being drawn.
   */
  private drawFocus(): void {
    const f = this.focus;
    if (f < 0.02) return;
    const ctx = this.ctx;
    const { width: w, height: h } = this;
    ctx.globalAlpha = 0.3 * f;
    ctx.fillStyle = "#070a14";
    ctx.fillRect(0, 0, w, h);
    // A vignette: rows and columns near the edges get darker, one cell at a time.
    for (let i = 0; i < 12; i++) {
      ctx.globalAlpha = 0.05 * f * (1 - i / 12);
      ctx.fillRect(i, 0, 1, h);
      ctx.fillRect(w - 1 - i, 0, 1, h);
    }
    const bar = Math.round(8 * f);
    ctx.globalAlpha = 0.9;
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
    ctx.globalAlpha = 0.8 * f;
    ctx.fillStyle = "#e8c77a";
    ctx.fillRect(0, bar, w, 1);
    ctx.fillRect(0, h - bar - 1, w, 1);

    const t = this.trail;
    if (t && t.points.length > 1) {
      // Viewfinder corners around the stroke: they start wide and close in as focus grows.
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const p of t.points) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
      const pad = Math.round(4 + (1 - f) * 10);
      const l = x0 - pad;
      const r = x1 + pad;
      const top = y0 - pad;
      const bottom = y1 + pad;
      const arm = Math.max(3, Math.min(8, Math.round(Math.min(r - l, bottom - top) / 4)));
      ctx.globalAlpha = f * ((this.frame >> 3) & 1 ? 1 : 0.7);
      ctx.fillStyle = t.color;
      for (const [cx, cy, sx, sy] of [
        [l, top, 1, 1],
        [r, top, -1, 1],
        [l, bottom, 1, -1],
        [r, bottom, -1, -1],
      ] as const) {
        ctx.fillRect(sx > 0 ? cx : cx - arm + 1, cy, arm, 1);
        ctx.fillRect(cx, sy > 0 ? cy : cy - arm + 1, 1, arm);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** The stroke as ink: a dark outline under a bright Bresenham polyline through its points. */
  private drawTrail(): void {
    const t = this.trail;
    if (!t) return;
    const ctx = this.ctx;
    const pts = t.points.map((p) => [p.x, p.y] as [number, number]);
    ctx.globalAlpha = 0.55;
    plotPolyline(
      ctx,
      pts.map(([x, y]) => [x + 1, y + 1] as [number, number]),
      "#0b0f1a",
      false,
    );
    ctx.globalAlpha = 0.95;
    plotPolyline(ctx, pts, t.color, false);
    ctx.globalAlpha = 1;
  }

  private drawCursor(): void {
    const c = this.cursor;
    if (!c) return;
    const ctx = this.ctx;
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = c.color;
    const r = c.radius + 0.5;
    const n = Math.max(12, Math.round(r * 8));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      ctx.fillRect(Math.round(c.x + Math.cos(a) * r), Math.round(c.y + Math.sin(a) * r), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Moves the scene by a few cells (screen shake), in whole pixels of the canvas. The HUD, the
   * stroke being drawn and the damage numbers stay still.
   */
  setShake(x: number, y: number): void {
    this.shakeX = Math.round(x * CONFIG.grid.renderScale);
    this.shakeY = Math.round(y * CONFIG.grid.renderScale);
  }
  private shakeX = 0;
  private shakeY = 0;

  /**
   * The shake: the finished scene copied over itself a few pixels away. The strip it leaves free
   * along the edges keeps the scene as it was, so the field never shows a gap there.
   */
  private drawShake(): void {
    if (this.shakeX === 0 && this.shakeY === 0) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.canvas, this.shakeX, this.shakeY);
    ctx.restore();
  }

  /** Brings the grid to the small canvas, where every cell is one pixel. */
  private paintCells({ cells, life }: Grid, effects?: Effects): void {
    const { pixels, c, width, height } = this;
    // With a picture, empty cells and the floor's stone are left clear for it to show through.
    const painted = this.scenery !== null;
    const fireLife = ELEMENTS[Element.Fire].lifetime;
    const steamLife = ELEMENTS[Element.Steam].lifetime;

    let i = 0;
    for (let y = 0; y < height; y++) {
      const onFloor = y >= this.groundY;
      for (let x = 0; x < width; x++, i++) {
        const id = cells[i]!;
        if (id === Element.Empty) {
          pixels[i] = painted ? 0 : 0xff000000;
          continue;
        }
        const above = y > 0 ? cells[i - width]! : Element.Stone;
        const below = y < height - 1 ? cells[i + width]! : Element.Stone;
        const openAbove = above === Element.Empty || above === Element.Steam;
        const openBelow = below === Element.Empty || below === Element.Steam;

        switch (id) {
          case Element.Stone:
            if (onFloor && painted) pixels[i] = 0;
            else if (openAbove) pixels[i] = c.geoHi;
            else if (openBelow) pixels[i] = c.geoDeep;
            else pixels[i] = (x + y * 2) % 7 < 2 ? c.geoFacet : c.geo;
            break;
          case Element.Water:
            if (openAbove) pixels[i] = c.hydroHi;
            else pixels[i] = (x * 3 + y * 5) % 13 === 0 ? c.hydroSpark : c.hydro;
            break;
          case Element.Charged:
            pixels[i] = (x + y + this.frame) & 2 ? c.chargedHi : c.charged;
            break;
          case Element.Fire: {
            if (painted && effects?.kindle.hides(x, y)) {
              pixels[i] = 0;
              break;
            }
            // Young flames are bright, old ones cool down to a deep ember.
            const age = life[i]! / fireLife;
            pixels[i] = age > 0.66 ? c.pyroHi : age > 0.33 ? c.pyro : c.pyroDeep;
            break;
          }
          case Element.Electro:
            if (effects?.isBoltColumn(x)) pixels[i] = (FAINT | (c.electro & 0xffffff)) >>> 0;
            else pixels[i] = (i + this.frame) & 1 ? c.electroHi : c.electro;
            break;
          case Element.Ice:
            // Ice is lit like stone, with diagonal glints; just before it melts it flickers to water.
            if (life[i]! < 16 && (this.frame >> 2) & 1) pixels[i] = c.hydro;
            else if (openAbove) pixels[i] = c.iceHi;
            else if (openBelow) pixels[i] = c.iceDeep;
            else pixels[i] = (x - y + 64) % 6 === 0 ? c.iceGlint : c.ice;
            break;
          case Element.Steam: {
            // Steam is see-through and gets thinner as it fades.
            const t = (60 + (140 * life[i]!) / steamLife) | 0;
            pixels[i] = ((t << 24) | (c.steam & 0xffffff)) >>> 0;
            break;
          }
          default:
            pixels[i] = 0xffff00ff;
        }
      }
    }
    this.cellCtx.putImageData(this.image, 0, 0);
  }

  draw(grid: Grid, battle?: Battle, effects?: Effects, hero?: HeroView): void {
    // While a hero draws back, what the blow does to the field is not seen yet: the cells stay.
    this.frame++;
    if (!hero?.drawnBack) this.paintCells(grid, effects);
    const scale = CONFIG.grid.renderScale;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (this.picture) {
      ctx.drawImage(this.picture, 0, 0);
      if (this.fade > 0 && this.before) {
        ctx.globalAlpha = this.fade / FADE_FRAMES;
        ctx.drawImage(this.before, 0, 0);
        ctx.globalAlpha = 1;
        this.fade--;
      }
    } else {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.drawImage(this.cellCtx.canvas, 0, 0);
    this.drawMood();
    // The eclipse of a boss lights the fighters in its own way.
    const stage = this.scenery && !this.scenery.arena ? this.scenery.stage : null;
    if (battle && stage) drawPools(this.ctx, battle, stage, hero);
    if (battle) drawShrine(this.ctx, battle, this.frame);
    effects?.light.draw(this.ctx, this.groundY);
    effects?.drawBehind(this.ctx);
    if (battle) effects?.drawMaul(this.ctx, battle);
    if (battle) drawBattle(this.ctx, battle, this.frame, hero, stage);
    if (battle) effects?.drawMark(this.ctx, battle);
    effects?.draw(this.ctx);
    this.drawShake();
    this.drawFocus();
    this.drawTrail();
    this.drawCursor();
    effects?.drawNumbers(this.ctx);
  }
}
