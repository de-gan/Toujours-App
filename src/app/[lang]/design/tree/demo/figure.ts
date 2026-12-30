/** Small figures that stand in the picture: sketched as rows, ringed once in ink (guide §8), then laid in. */
import { GRASS_SHADE, outline, shadow } from "@/features/tree/pixel/kit";
import { Pix, spriteSize, type Sprite } from "@/features/tree/pixel/pix";

export const SHADE = { ...GRASS_SHADE, leaf1: "grass0" };

/** Several drawings laid over one another, outlined together. The first pixel of each is at (x, y) of `to`. */
export function figure(to: Pix, parts: readonly { s: Sprite; x: number; y: number; flip?: boolean }[]) {
  const x0 = Math.min(...parts.map((q) => q.x)) - 1;
  const y0 = Math.min(...parts.map((q) => q.y)) - 1;
  const x1 = Math.max(...parts.map((q) => q.x + spriteSize(q.s).w)) + 1;
  const y1 = Math.max(...parts.map((q) => q.y + spriteSize(q.s).h)) + 1;
  const p = new Pix(x1 - x0, y1 - y0);
  for (const q of parts) p.sprite(q.s, q.x - x0, q.y - y0, q.flip);
  outline(p);
  to.blit(p, x0, y0);
}

/** Something leafy, set off from the grass it stands in by a dark green ring; `draw` has its foot at (x, y). */
export function leafy(to: Pix, x: number, y: number, draw: (p: Pix, x: number, y: number) => void) {
  const p = new Pix(56, 44);
  draw(p, 28, 34);
  outline(p, "leaf0");
  to.blit(p, x - 28, y - 34);
}

export const standsOn = (p: Pix, x: number, y: number, half: number) => shadow(p, x + 1, y + 1, half, 1.8, SHADE);
