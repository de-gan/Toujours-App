/**
 * Our Little World in pixel art: the indexed pixel buffer every scene and
 * sprite is painted into (docs/PIXEL_ART_STYLE_GUIDE.md §16).
 *
 * Scenes are painted at their native resolution in palette indices, with a
 * second buffer for light (how near each pixel is to a lamp, and which
 * kind). `render` turns the indices into colours for one phase; light is
 * quantised into two bands with an ordered (Bayer) dither at their edges,
 * so lamplight reads as pixel art rather than a soft blur.
 *
 * A buffer is painted once (when a scene's view model changes) and rendered
 * once per phase; the browser never paints a scene per frame.
 */
import { transformPoint, transformedSize, type Transform } from "./core";
import { idx, tables, type ColorName, type LightKind, type Phase } from "./palette";

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x: number, y: number) => BAYER4[(y & 3) * 4 + (x & 3)];

/** A seeded random source, so every drawing is the same on every load. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise, for broad ground patches (never per-pixel speckle). */
export function noise2(seed: number) {
  const r = rng(seed);
  const perm = Array.from({ length: 256 }, () => r());
  const at = (x: number, y: number) => perm[(((x * 73856093) ^ (y * 19349663)) >>> 0) & 255];
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = s(x - x0);
    const fy = s(y - y0);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** A hand-drawn sprite: rows of characters, each mapped to a palette colour ('.' is clear). */
export type Sprite = { rows: readonly string[]; key: Readonly<Record<string, ColorName>> };

export const spriteSize = (s: Sprite) => ({ w: Math.max(...s.rows.map((r) => r.length)), h: s.rows.length });

/** Replace a sprite's colours (a material swatch, a flower's colour): a palette swap. */
export const recolour = (s: Sprite, swap: Readonly<Record<string, ColorName>>): Sprite => ({ rows: s.rows, key: { ...s.key, ...swap } });

/** The same by palette name (blue2 → white2), for imported sprites whose key letters are generated. */
export const recolourNames = (s: Sprite, swap: Readonly<Record<ColorName, ColorName>>): Sprite => ({
  rows: s.rows,
  key: Object.fromEntries(Object.entries(s.key).map(([k, n]) => [k, swap[n] ?? n])),
});

export class Pix {
  readonly w: number;
  readonly h: number;
  readonly c: Uint8Array;
  readonly light: Float32Array;
  readonly kind: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.c = new Uint8Array(w * h);
    this.light = new Float32Array(w * h);
    this.kind = new Uint8Array(w * h);
  }

  set(x: number, y: number, name: ColorName | number) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.c[y * this.w + x] = typeof name === "number" ? name : idx(name);
  }

  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.c[y * this.w + x];
  }

  rect(x: number, y: number, w: number, h: number, name: ColorName) {
    const i = idx(name);
    for (let j = 0; j < h; j += 1) for (let k = 0; k < w; k += 1) this.set(x + k, y + j, i);
  }

  hline(x0: number, x1: number, y: number, name: ColorName) {
    const i = idx(name);
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) this.set(x, y, i);
  }

  vline(x: number, y0: number, y1: number, name: ColorName) {
    const i = idx(name);
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) this.set(x, y, i);
  }

  /** A one-pixel line (Bresenham): no doubled corners. */
  line(x0: number, y0: number, x1: number, y1: number, name: ColorName) {
    const i = idx(name);
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, i);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** A filled ellipse, centred on (cx, cy), pixel-exact. */
  ellipse(cx: number, cy: number, rx: number, ry: number, name: ColorName | ((x: number, y: number, nx: number, ny: number) => ColorName | null)) {
    const fixed = typeof name === "string" ? idx(name) : 0;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        if (fixed) this.set(x, y, fixed);
        else {
          const n = (name as (x: number, y: number, nx: number, ny: number) => ColorName | null)(x, y, nx, ny);
          if (n) this.set(x, y, n);
        }
      }
    }
  }

  disc(cx: number, cy: number, r: number, name: ColorName) {
    this.ellipse(cx, cy, r, r, name);
  }

  /** A shaded round mass (a bush, a canopy clump) lit from the upper left. */
  clump(cx: number, cy: number, rx: number, ry: number, ramp: readonly ColorName[], seed = 1) {
    const r = rng(seed);
    const jag = Array.from({ length: 16 }, () => 0.86 + r() * 0.16);
    this.ellipse(cx, cy, rx, ry, (x, y, nx, ny) => {
      const a = Math.atan2(ny, nx);
      const k = jag[Math.floor(((a + Math.PI) / (2 * Math.PI)) * 16) % 16];
      const d = Math.hypot(nx, ny);
      if (d > k) return null;
      // light from the upper left, a darker rim at the lower right
      const l = (-nx * 0.6 - ny * 0.8) * 0.5 + 0.5 - d * 0.25;
      const t = l + (bayer(x, y) - 0.5) * 0.09;
      const n = ramp.length;
      const i = Math.max(0, Math.min(n - 1, Math.floor(t * n)));
      return ramp[i];
    });
  }

  sprite(s: Sprite, x: number, y: number, flip = false) {
    const { w } = spriteSize(s);
    s.rows.forEach((row, j) => {
      for (let k = 0; k < row.length; k += 1) {
        const ch = row[k];
        if (ch === "." || ch === " ") continue;
        const name = s.key[ch];
        if (!name) continue;
        this.set(x + (flip ? w - 1 - k : k), y + j, name);
      }
    });
  }

  /** Draw another buffer on top (its transparent pixels left alone). */
  blit(src: Pix, x: number, y: number) {
    for (let j = 0; j < src.h; j += 1) {
      for (let k = 0; k < src.w; k += 1) {
        const v = src.c[j * src.w + k];
        if (v) this.set(x + k, y + j, v);
      }
    }
  }

  /** Another picture laid in whole, colours and light (an overlay's frames onto its strip). */
  paste(src: Pix, x: number, y: number) {
    for (let j = 0; j < src.h; j += 1) {
      for (let k = 0; k < src.w; k += 1) {
        const tx = x + k;
        const ty = y + j;
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        const o = ty * this.w + tx;
        const q = j * src.w + k;
        this.c[o] = src.c[q];
        this.light[o] = src.light[q];
        this.kind[o] = src.kind[q];
      }
    }
  }

  /** A copy of a region (colours and light), for an overlay's frames. */
  crop(x: number, y: number, w: number, h: number): Pix {
    const out = new Pix(w, h);
    for (let j = 0; j < h; j += 1) {
      for (let k = 0; k < w; k += 1) {
        if (x + k < 0 || y + j < 0 || x + k >= this.w || y + j >= this.h) continue;
        const o = (y + j) * this.w + x + k;
        const q = j * w + k;
        out.c[q] = this.c[o];
        out.light[q] = this.light[o];
        out.kind[q] = this.kind[o];
      }
    }
    return out;
  }

  /** Replace every pixel of one colour inside a box (an outline pass, a re-tint). */
  swap(x: number, y: number, w: number, h: number, from: ColorName, to: ColorName) {
    const a = idx(from);
    const b = idx(to);
    for (let j = y; j < y + h; j += 1) for (let k = x; k < x + w; k += 1) if (this.get(k, j) === a) this.set(k, j, b);
  }

  /** A copy turned or mirrored by whole pixels (core.ts TRANSFORMS); colours and light move together. */
  transform(t: Transform): Pix {
    if (t === "none") return this;
    const size = transformedSize(t, this.w, this.h);
    const out = new Pix(size.w, size.h);
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        const p = transformPoint(t, x, y, this.w, this.h);
        const o = y * this.w + x;
        const q = p.y * out.w + p.x;
        out.c[q] = this.c[o];
        out.light[q] = this.light[o];
        out.kind[q] = this.kind[o];
      }
    }
    return out;
  }

  /** Take the light (not the colours) of a region of another buffer: an overlay frame lit like the scene. */
  lightFrom(src: Pix, x: number, y: number) {
    for (let j = 0; j < this.h; j += 1) {
      for (let k = 0; k < this.w; k += 1) {
        const sx = x + k;
        const sy = y + j;
        if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
        this.light[j * this.w + k] = src.light[sy * src.w + sx];
        this.kind[j * this.w + k] = src.kind[sy * src.w + sx];
      }
    }
  }

  /** A light: brightens what is near it, in two dithered bands. */
  glow(cx: number, cy: number, radius: number, strength = 1, kind: LightKind = "warm", squash = 1) {
    const k = kind === "warm" ? 0 : 1;
    for (let y = Math.floor(cy - radius * squash); y <= Math.ceil(cy + radius * squash); y += 1) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x += 1) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
        const d = Math.hypot((x - cx) / radius, (y - cy) / (radius * squash));
        if (d >= 1) continue;
        const v = (1 - d) * (0.6 + 0.4 * (1 - d)) * strength * 2.3;
        const o = y * this.w + x;
        if (v > this.light[o]) {
          this.light[o] = v;
          this.kind[o] = k;
        }
      }
    }
  }

  /** A low light everywhere (an interior after dark is lamplit, not moonlit). */
  fill(level: number, kind: LightKind = "warm") {
    const k = kind === "warm" ? 0 : 1;
    for (let i = 0; i < this.light.length; i += 1) if (this.light[i] < level) { this.light[i] = level; this.kind[i] = k; }
  }

  /** The picture in one phase's colours. */
  render(phase: Phase): ImageData {
    const t = tables()[phase];
    const out = new ImageData(this.w, this.h);
    const d = out.data;
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        const o = y * this.w + x;
        const v = this.c[o];
        if (!v) continue;
        const level = Math.max(0, Math.min(2, Math.floor(this.light[o] + (bayer(x, y) - 0.5) * 0.85)));
        const tab = t[this.kind[o] ? "fey" : "warm"][level];
        d[o * 4] = tab[v * 4];
        d[o * 4 + 1] = tab[v * 4 + 1];
        d[o * 4 + 2] = tab[v * 4 + 2];
        d[o * 4 + 3] = 255;
      }
    }
    return out;
  }
}

/** Ramp shorthand: ramp("leaf", 1, 4) → ["leaf1", "leaf2", "leaf3", "leaf4"]. */
export const ramp = (name: string, from: number, to: number): ColorName[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `${name}${from + i}`);

/**
 * An animated overlay: a few frames of a small region, shown as a CSS
 * sprite sheet stepped through with `steps()`. Only what moves is here;
 * everything else is one still picture.
 */
export type Overlay = {
  id: string;
  x: number;
  y: number;
  frames: Pix[];
  /** Seconds per loop. */
  duration: number;
  /** Phases it shows in (all if unset). */
  phases?: Phase[];
  /** Ping-pong (1 2 3 2 1) rather than loop. */
  alternate?: boolean;
  /** Seconds to wait before the first loop. */
  delay?: number;
};

/** A drifting point of light (a firefly, a wisp): CSS motion snapped to the pixel grid. */
export type Mote = { x: number; y: number; path: [number, number][]; duration: number; delay: number; colour: ColorName; halo?: ColorName; /** Phases it shows in (default: evening and night). */ phases?: Phase[] };
