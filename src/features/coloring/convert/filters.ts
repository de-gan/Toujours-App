/** Steps that work on the photo's pixels, before it is cut into regions. */
import { HUE, LIGHT, rgbToLab } from "./color.ts";

/** Pixels as Lab triples. `channels` is 4 for canvas data, 3 for plain RGB. */
export function toLabPixels(data: ArrayLike<number>, w: number, h: number, channels: 3 | 4): Float32Array {
  const out = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++) {
    const j = i * channels;
    out.set(rgbToLab(data[j], data[j + 1], data[j + 2]), 3 * i);
  }
  return out;
}

/** Bilateral filter: averages texture and noise away but stops at real edges. */
export function smoothTexture(source: Float32Array, w: number, h: number, radius: number, colorRange: number): Float32Array {
  const out = new Float32Array(source.length);
  const falloff = 1 / (2 * colorRange * colorRange);
  const near: [number, number, number][] = [];
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      const d = x * x + y * y;
      if (d <= radius * radius) near.push([x, y, Math.exp(-d / (radius * radius))]);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = 3 * (y * w + x);
      let l = 0;
      let a = 0;
      let b = 0;
      let total = 0;
      for (const [dx, dy, closeness] of near) {
        const X = x + dx;
        const Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = 3 * (Y * w + X);
        const dl = source[j] - source[i];
        const da = source[j + 1] - source[i + 1];
        const db = source[j + 2] - source[i + 2];
        const weight = closeness * Math.exp(-(dl * dl + 2 * (da * da + db * db)) * falloff);
        l += weight * source[j];
        a += weight * source[j + 1];
        b += weight * source[j + 2];
        total += weight;
      }
      out[i] = l / total;
      out[i + 1] = a / total;
      out[i + 2] = b / total;
    }
  }
  return out;
}

/** How strong an edge runs through each pixel. */
export function edges(pixels: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let sum = 0;
      for (let c = 0; c < 3; c++) {
        const i = 3 * (y * w + x) + c;
        const weight = c === 0 ? LIGHT : HUE;
        sum += (weight * (pixels[i + 3] - pixels[i - 3])) ** 2 + (weight * (pixels[i + 3 * w] - pixels[i - 3 * w])) ** 2;
      }
      out[y * w + x] = Math.sqrt(sum);
    }
  }
  return out;
}

/**
 * How much each place matters, 0 to 1: what is in focus and near the middle
 * keeps its detail, and a blurred background is simplified first.
 */
export function importance(pixels: Float32Array, w: number, h: number): Float32Array {
  const W = w + 1;
  const sums = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = 3 * (y * w + x);
      const inside = x > 0 && y > 0 && x < w - 1 && y < h - 1;
      const sharp = inside ? Math.abs(4 * pixels[i] - pixels[i - 3] - pixels[i + 3] - pixels[i - 3 * w] - pixels[i + 3 * w]) : 0;
      sums[(y + 1) * W + x + 1] = sharp + sums[y * W + x + 1] + sums[(y + 1) * W + x] - sums[y * W + x];
    }
  }
  const reach = Math.max(1, Math.round(Math.min(w, h) * 0.06));
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - reach);
      const x1 = Math.min(w, x + reach + 1);
      const y0 = Math.max(0, y - reach);
      const y1 = Math.min(h, y + reach + 1);
      out[y * w + x] = (sums[y1 * W + x1] - sums[y0 * W + x1] - sums[y1 * W + x0] + sums[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
    }
  }
  const sharpest = out.slice().sort()[Math.floor(w * h * 0.9)] || 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const centre = Math.exp(-(((x / w - 0.5) / 0.42) ** 2 + ((y / h - 0.5) / 0.46) ** 2));
      out[y * w + x] = Math.min(1, out[y * w + x] / sharpest) * (0.35 + 0.65 * centre);
    }
  }
  return out;
}
