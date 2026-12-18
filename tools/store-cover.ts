// The itch.io cover image (630 x 500): the valley of the title screen, the name written the way the
// game writes it, the Herald in the mist, and the five heroes in front, drawn with the game's own
// graphics code. tools/store-shots.mjs loads this module from the dev server.

import valleyUrl from "../src/assets/title-valley.png";
import { PARTY } from "../src/game/party/characters";
import { foeSprite } from "../src/gfx/foes";
import { heroSprite } from "../src/gfx/heroes";
import { THEME, cssColor } from "../src/gfx/palette";

const W = 630;
const H = 500;
const SERIF = `"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif`;

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = fail;
    img.src = url;
  });
}

/** Text with even space between the letters, from its left edge. Returns where it ends. */
function spaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  space: number,
): number {
  for (const letter of text) {
    ctx.fillText(letter, x, y);
    x += ctx.measureText(letter).width + space;
  }
  return x - space;
}

/** The shape of a picture in one color. */
function silhouette(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, out.width, out.height);
  return out;
}

export async function drawCover(): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // The right part of the valley: the moon, the shrine on its cliff, the mist.
  const valley = await load(valleyUrl);
  const scale = H / valley.height;
  ctx.drawImage(valley, W - valley.width * scale, 0, valley.width * scale, H);

  // The Herald stands in the mist, behind everyone.
  const herald = silhouette(foeSprite("herald", "boss", 0).canvas, "#1c1238");
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 0.62;
  ctx.drawImage(herald, 188, 172, herald.width * 1.25, herald.height * 1.25);
  ctx.globalAlpha = 1;

  // Shade behind the name, and a floor of shadow the heroes stand on.
  const sky = ctx.createLinearGradient(0, 0, 0, 250);
  sky.addColorStop(0, "rgba(8, 10, 30, 0.72)");
  sky.addColorStop(1, "rgba(8, 10, 30, 0)");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 250);
  const ground = ctx.createLinearGradient(0, 270, 0, H);
  ground.addColorStop(0, "rgba(8, 10, 24, 0)");
  ground.addColorStop(0.75, "rgba(8, 10, 24, 0.82)");
  ground.addColorStop(1, "rgba(8, 10, 24, 0.95)");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 270, W, H - 270);

  // The name, as on the title screen.
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "rgba(4, 6, 18, 0.9)";
  ctx.shadowBlur = 14;
  ctx.fillStyle = cssColor(THEME.ui.cream);
  ctx.font = `400 30px ${SERIF}`;
  spaced(ctx, "ELEMENTAL", 33, 56, 11);
  ctx.font = `400 84px ${SERIF}`;
  const end = spaced(ctx, "CANVAS", 28, 132, 3);
  ctx.shadowBlur = 0;

  // One brush stroke through the five elements: rows of bristles that run dry at the end.
  const left = 32;
  const paint = ctx.createLinearGradient(left, 0, end, 0);
  PARTY.forEach((c, i) => paint.addColorStop(i / (PARTY.length - 1), cssColor(c.tone.main)));
  ctx.fillStyle = paint;
  for (let x = left; x < end; x += 2) {
    const u = (x - left) / (end - left);
    for (let row = 0; row < 7; row++) {
      const s = Math.sin(row * 91.7 + Math.floor(x / 14) * 37.3) * 43758.5453;
      const dry = s - Math.floor(s);
      const edge = Math.abs(row - 3) / 3;
      if (dry < (u - 0.45) * 1.1 || u < edge * 0.03 || u > 1 - edge * 0.12) continue;
      ctx.fillRect(x, 146 + row * 2, 2, 2);
    }
  }

  // The five heroes, side by side, each in the light of their element.
  const size = 2;
  const step = (W - 24) / PARTY.length;
  PARTY.forEach((c, i) => {
    const cx = 12 + step * (i + 0.5);
    const sprite = heroSprite(c.id, false, 0);
    const floor = H - 14;
    const glow = ctx.createRadialGradient(cx, floor - 92, 6, cx, floor - 92, 100);
    glow.addColorStop(0, `${cssColor(c.tone.main)}66`);
    glow.addColorStop(1, `${cssColor(c.tone.main)}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 100, floor - 192, 200, 200);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = cssColor(THEME.ui.navy);
    ctx.beginPath();
    ctx.ellipse(cx, floor, 40, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.drawImage(
      sprite,
      Math.round(cx - (sprite.width * size) / 2),
      Math.round(floor - sprite.height * size),
      sprite.width * size,
      sprite.height * size,
    );
  });
  return canvas;
}
