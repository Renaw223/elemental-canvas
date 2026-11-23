import { ELEMENTS, Element, type ElementId } from "../core/elements";
import type { Grid } from "../core/grid";
import type { Battle } from "../game/battle";
import { drawBattle } from "./overlay";

/** 0xRRGGBB to the byte order of a Uint32Array over ImageData (little-endian RGBA). */
function pack(rgb: number): number {
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = rgb & 0xff;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

function mix(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 0xff) * (1 - t) + ((b >> 16) & 0xff) * t);
  const g = Math.round(((a >> 8) & 0xff) * (1 - t) + ((b >> 8) & 0xff) * t);
  const bl = Math.round((a & 0xff) * (1 - t) + (b & 0xff) * t);
  return (r << 16) | (g << 8) | bl;
}

const SKY_TOP = 0x1b2a5a;
const SKY_BOTTOM = 0x6a4c93;
const FIRE_HOT = 0xffd54f;
const FIRE_COOL = 0xc2412d;
const ELECTRO_FLASH = 0xfff59d;

/**
 * Draws the grid with one putImageData per frame: every cell becomes one pixel of a small canvas
 * that the browser scales up without smoothing.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  private readonly baseColor = new Uint32Array(256);
  private readonly skyRows: Uint32Array;
  private readonly fireShades = new Uint32Array(3);
  private frame = 0;

  constructor(
    canvas: HTMLCanvasElement,
    readonly width: number,
    readonly height: number,
  ) {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas is not supported");
    this.ctx = ctx;
    this.image = ctx.createImageData(width, height);
    this.pixels = new Uint32Array(this.image.data.buffer);

    for (const key of Object.keys(ELEMENTS)) {
      const id = Number(key) as ElementId;
      this.baseColor[id] = pack(ELEMENTS[id].color);
    }
    this.skyRows = new Uint32Array(height);
    for (let y = 0; y < height; y++) {
      this.skyRows[y] = pack(mix(SKY_TOP, SKY_BOTTOM, y / (height - 1)));
    }
    this.fireShades[0] = pack(FIRE_COOL);
    this.fireShades[1] = pack(ELEMENTS[Element.Fire].color);
    this.fireShades[2] = pack(FIRE_HOT);
  }

  draw(grid: Grid, battle?: Battle): void {
    const { cells, life } = grid;
    const { pixels, baseColor, skyRows, fireShades } = this;
    const fireLife = ELEMENTS[Element.Fire].lifetime;
    const flash = pack(ELECTRO_FLASH);
    this.frame++;

    let i = 0;
    for (let y = 0; y < this.height; y++) {
      const sky = skyRows[y]!;
      for (let x = 0; x < this.width; x++, i++) {
        const id = cells[i]!;
        if (id === Element.Empty) {
          pixels[i] = sky;
        } else if (id === Element.Fire) {
          // Young flames are bright, old ones cool down to red.
          const shade = Math.min(2, Math.floor((life[i]! / fireLife) * 3));
          pixels[i] = fireShades[shade]!;
        } else if (id === Element.Electro) {
          pixels[i] = (i + this.frame) & 1 ? flash : baseColor[id]!;
        } else {
          pixels[i] = baseColor[id]!;
        }
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
    if (battle) drawBattle(this.ctx, battle);
  }
}
