import { ELEMENTS, Element } from "../core/elements";
import type { Grid } from "../core/grid";
import type { Battle } from "../game/battle";
import { mix, pack } from "./color";
import type { Effects } from "./effects";
import { drawBattle, type HeroView } from "./overlay";
import { THEME } from "./palette";
import type { Scenery } from "./scenery";
import { plotPolyline } from "./shapes";

/**
 * Draws the grid with one putImageData per frame: every cell becomes one pixel of a small canvas
 * that the browser scales up without smoothing. Empty cells show the painted backdrop, geo in the
 * floor rows shows grass and dirt, and sprites and effects are drawn on top.
 *
 * Cells are shaded by their surroundings so shapes read as lit forms instead of flat blocks:
 * a bright edge where a cell is open to the air above and a deeper shade where it is open below.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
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
  };
  private scenery: Scenery | null = null;
  private cursor: { x: number; y: number; radius: number; color: string } | null = null;
  private trail: { points: readonly { x: number; y: number }[]; color: string } | null = null;
  private frame = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    readonly width: number,
    readonly height: number,
    private readonly groundY: number,
  ) {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas is not supported");
    this.ctx = ctx;
    this.image = ctx.createImageData(width, height);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  setScenery(scenery: Scenery): void {
    this.scenery = scenery;
  }

  /** A ring showing where and how big the brush paints (mouse only), or null to hide it. */
  setCursor(cursor: { x: number; y: number; radius: number; color: string } | null): void {
    this.cursor = cursor;
  }

  /** The stroke being drawn (grid cells in order), or null when no finger is down. */
  setTrail(points: readonly { x: number; y: number }[] | null, color: string): void {
    this.trail = points ? { points, color } : null;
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

  /** Moves the whole picture by a few cells (screen shake). The HUD stays still. */
  setShake(x: number, y: number): void {
    const scale = this.canvas.clientWidth / this.width;
    this.canvas.style.transform =
      x === 0 && y === 0
        ? ""
        : `translate(${(x * scale).toFixed(1)}px, ${(y * scale).toFixed(1)}px)`;
  }

  draw(grid: Grid, battle?: Battle, effects?: Effects, hero?: HeroView): void {
    const { cells, life } = grid;
    const { pixels, c, width, height } = this;
    const bg = this.scenery?.background;
    const floor = this.scenery?.floor;
    const fireLife = ELEMENTS[Element.Fire].lifetime;
    const steamLife = ELEMENTS[Element.Steam].lifetime;
    this.frame++;

    let i = 0;
    for (let y = 0; y < height; y++) {
      const onFloor = y >= this.groundY;
      for (let x = 0; x < width; x++, i++) {
        const id = cells[i]!;
        if (id === Element.Empty) {
          pixels[i] = bg ? bg[i]! : 0xff000000;
          continue;
        }
        const above = y > 0 ? cells[i - width]! : Element.Stone;
        const below = y < height - 1 ? cells[i + width]! : Element.Stone;
        const openAbove = above === Element.Empty || above === Element.Steam;
        const openBelow = below === Element.Empty || below === Element.Steam;

        switch (id) {
          case Element.Stone:
            if (onFloor && floor) pixels[i] = floor[(y - this.groundY) * width + x]!;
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
            // Young flames are bright, old ones cool down to a deep ember.
            const age = life[i]! / fireLife;
            pixels[i] = age > 0.66 ? c.pyroHi : age > 0.33 ? c.pyro : c.pyroDeep;
            break;
          }
          case Element.Electro:
            pixels[i] = (i + this.frame) & 1 ? c.electroHi : c.electro;
            break;
          case Element.Steam: {
            // Steam is see-through and gets thinner as it fades.
            const t = (60 + (140 * life[i]!) / steamLife) | 0;
            const back = bg ? bg[i]! : 0;
            const s = c.steam;
            const r = (((back & 255) * (256 - t) + (s & 255) * t) >> 8) & 255;
            const g = ((((back >> 8) & 255) * (256 - t) + ((s >> 8) & 255) * t) >> 8) & 255;
            const b = ((((back >> 16) & 255) * (256 - t) + ((s >> 16) & 255) * t) >> 8) & 255;
            pixels[i] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
            break;
          }
          default:
            pixels[i] = 0xffff00ff;
        }
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
    if (battle) drawBattle(this.ctx, battle, this.frame, hero);
    effects?.draw(this.ctx);
    this.drawTrail();
    this.drawCursor();
  }
}
