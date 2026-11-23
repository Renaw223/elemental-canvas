/** 0xRRGGBB to the byte order of a Uint32Array over ImageData (little-endian RGBA, opaque). */
export function pack(rgb: number): number {
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = rgb & 0xff;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

/** Linear blend of two 0xRRGGBB colors. t is 0..1. */
export function mix(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 0xff) * (1 - t) + ((b >> 16) & 0xff) * t);
  const g = Math.round(((a >> 8) & 0xff) * (1 - t) + ((b >> 8) & 0xff) * t);
  const bl = Math.round((a & 0xff) * (1 - t) + (b & 0xff) * t);
  return (r << 16) | (g << 8) | bl;
}

export function css(rgb: number): string {
  return `#${rgb.toString(16).padStart(6, "0")}`;
}
