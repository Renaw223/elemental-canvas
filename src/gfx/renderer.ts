import { ELEMENTS, Element, type ElementId } from "../core/elements";
import type { Grid } from "../core/grid";
import type { Battle } from "../game/battle";
import { pack } from "./color";
import type { Effects } from "./effects";
import { drawBattle } from "./overlay";
import type { Scenery } from "./scenery";

const FIRE_HOT = 0xffd54f;
const FIRE_COOL = 0xc2412d;
const ELECTRO_FLASH = 0xfff59d;

/**
 * Draws the grid with one putImageData per frame: every cell becomes one pixel of a small canvas
 * that the browser scales up without smoothing. Empty cells show the painted backdrop, and
 * stone in the floor rows shows grass and dirt. Sprites and effects are drawn on top.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  private readonly baseColor = new Uint32Array(256);
  private readonly fireShades = new Uint32Array(3);
  private readonly flash = pack(ELECTRO_FLASH);
  private scenery: Scenery | null = null;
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

    for (const key of Object.keys(ELEMENTS)) {
      const id = Number(key) as ElementId;
      this.baseColor[id] = pack(ELEMENTS[id].color);
    }
    this.fireShades[0] = pack(FIRE_COOL);
    this.fireShades[1] = pack(ELEMENTS[Element.Fire].color);
    this.fireShades[2] = pack(FIRE_HOT);
  }

  setScenery(scenery: Scenery): void {
    this.scenery = scenery;
  }

  /** Moves the whole picture by a few cells (screen shake). The HUD stays still. */
  setShake(x: number, y: number): void {
    const scale = this.canvas.clientWidth / this.width;
    this.canvas.style.transform =
      x === 0 && y === 0
        ? ""
        : `translate(${(x * scale).toFixed(1)}px, ${(y * scale).toFixed(1)}px)`;
  }

  draw(grid: Grid, battle?: Battle, effects?: Effects): void {
    const { cells, life } = grid;
    const { pixels, baseColor, fireShades } = this;
    const bg = this.scenery?.background;
    const floor = this.scenery?.floor;
    const fireLife = ELEMENTS[Element.Fire].lifetime;
    this.frame++;

    let i = 0;
    for (let y = 0; y < this.height; y++) {
      const onFloor = y >= this.groundY;
      for (let x = 0; x < this.width; x++, i++) {
        const id = cells[i]!;
        if (id === Element.Empty) {
          pixels[i] = bg ? bg[i]! : 0xff000000;
        } else if (id === Element.Stone && onFloor && floor) {
          pixels[i] = floor[(y - this.groundY) * this.width + x]!;
        } else if (id === Element.Fire) {
          // Young flames are bright, old ones cool down to red.
          const shade = Math.min(2, Math.floor((life[i]! / fireLife) * 3));
          pixels[i] = fireShades[shade]!;
        } else if (id === Element.Electro) {
          pixels[i] = (i + this.frame) & 1 ? this.flash : baseColor[id]!;
        } else {
          pixels[i] = baseColor[id]!;
        }
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
    if (battle) drawBattle(this.ctx, battle, this.frame);
    effects?.draw(this.ctx);
  }
}
