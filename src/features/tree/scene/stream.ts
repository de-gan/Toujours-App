/**
 * The stream: it comes out of the far meadow on the left, passes the tree and
 * crosses the foreground, wider as it nears. Its bed never changes; what
 * grows beside it does. Positions are from the foot of the tree.
 */
import { idx, type ColorName } from "../pixel/palette";
import { bayer, noise2, rng, type Pix } from "../pixel/pix";
import { clamp, ripeness } from "./growth";

/** Its middle, and half its width up and down the picture. */
const BED: readonly (readonly [x: number, y: number, half: number])[] = [
  [-330, -57, 0.8], [-262, -52, 1.6], [-226, -44, 2.4], [-236, -34, 3.2], [-204, -22, 4.4], [-160, -8, 5.6], [-146, 8, 6.8],
  [-116, 28, 9.4], [-66, 44, 7.8], [-8, 56, 11.6], [62, 62, 8.8], [122, 60, 12.4], [250, 66, 11], [370, 74, 13.6], [560, 78, 14.4],
];
/** The ground lies flat: across the picture counts for less than up and down it. */
const FLAT = 0.4;

const SAMPLES: readonly (readonly [number, number, number])[] = (() => {
  const out: [number, number, number][] = [];
  for (let i = 0; i < BED.length - 1; i += 1) {
    const [p0, p1, p2, p3] = [BED[Math.max(0, i - 1)], BED[i], BED[i + 1], BED[Math.min(BED.length - 1, i + 2)]];
    const n = Math.ceil(Math.hypot((p2[0] - p1[0]) * FLAT, p2[1] - p1[1]) / 1.6);
    for (let k = 0; k < n; k += 1) {
      const t = k / n;
      const at = (j: 0 | 1 | 2) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t ** 3);
      out.push([at(0), at(1), Math.max(0.7, at(2))]);
    }
  }
  return out;
})();

/** 0 in the middle, 1 at the water's edge, more on land. */
export function fromStream(x: number, y: number): number {
  let best = Infinity;
  for (const [sx, sy, half] of SAMPLES) best = Math.min(best, Math.hypot((x - sx) * FLAT, y - sy) / half);
  return best;
}
/** The middle of the stream below or above x, in the foreground. */
export const streamAt = (x: number) => SAMPLES.reduce((a, b) => (b[1] > -5 && Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a), SAMPLES[SAMPLES.length - 1])[1];

export const WATER_FRAMES = 6;
const TONES = ["water0", "water1", "water2", "water3", "water4", "water5"].map(idx);

export type Water = { x: number; y: number; w: number; h: number; /** Per pixel, its colour in each frame (0: not water). */ frames: Uint8Array[] };

/** Paints the bed and the water, and returns how the water moves. */
export function drawStream(p: Pix, ox: number, oy: number, cycles: number): Water | null {
  const far = new Float32Array(p.w * p.h).fill(9);
  let [y0, y1] = [p.h, -1];
  for (const [sx, sy, half] of SAMPLES) {
    const reach = half * 1.5 + 1.5;
    const cx = ox + sx;
    const cy = oy + sy;
    const rx = reach / FLAT;
    if (cx + rx < 0 || cx - rx >= p.w) continue;
    for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(p.h - 1, cy + reach); y += 1) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(p.w - 1, cx + rx); x += 1) {
        const d = Math.hypot((x - cx) * FLAT, y - cy) / half;
        const o = y * p.w + x;
        if (d < far[o]) far[o] = d;
      }
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (y1 < y0) return null;
  const n = noise2(77);
  const h = y1 - y0 + 1;
  const frames = Array.from({ length: WATER_FRAMES }, () => new Uint8Array(p.w * h));
  const edge = (o: number, x: number, y: number) => far[o] + (n((x - ox) / 7 + 500, (y - oy) / 3 + 500) - 0.5) * 0.42;
  const green = clamp((cycles - 20) / 260);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = 0; x < p.w; x += 1) {
      const o = y * p.w + x;
      if (far[o] > 1.6) continue;
      const wx = x - ox;
      const wy = y - oy;
      const d = edge(o, x, y);
      if (d > 1) {
        // a low bank: damp earth, then grass that leans over it
        const over = n(wx / 4 + 60, wy / 2 + 9);
        if (d < 1.14) p.set(x, y, over < green * 0.72 ? (over < green * 0.3 ? "leaf1" : "grass0") : over > 0.66 ? "soil2" : "soil1");
        else if (d < 1.42 && over > 0.42) p.set(x, y, over < 0.42 + green * 0.5 ? "grass1" : "soil1");
        continue;
      }
      const above = y > 1 ? edge(o - p.w * 2, x, y - 2) : 0;
      // deep in the middle, clear over the stones at its sides, dark under the far bank
      const depth = 1 - d;
      const slow = n(wx / 15 + 30, wy / 2.2);
      for (let f = 0; f < WATER_FRAMES; f += 1) {
        const run = Math.sin((wx * 0.16 + wy * 1.9 + slow * 9) - (f / WATER_FRAMES) * Math.PI * 2);
        const fine = n(wx / 5 + 200, wy * 1.1);
        let tone = depth > 0.62 ? 1 : depth > 0.25 ? 2 : 3;
        if (slow + (bayer(x, y) - 0.5) * 0.3 > 0.68) tone += 1;
        if (above > 1) tone = 0;
        else if (run > 0.8 && fine > 0.57) tone = Math.min(5, tone + 2);
        else if (run < -0.86 && fine < 0.4) tone = Math.max(0, tone - 1);
        frames[f][(y - y0) * p.w + x] = TONES[tone];
      }
      p.set(x, y, frames[0][(y - y0) * p.w + x]);
    }
  }
  return { x: 0, y: y0, w: p.w, h, frames };
}

type Bankside = { x: number; y: number; kind: number; born: number; seed: number };
/** What grows by the water: reeds, flag irises, ferns and lily pads, and the stones that were always there. */
const BANKSIDE: readonly Bankside[] = (() => {
  const r = rng(4242);
  const out: Bankside[] = [];
  while (out.length < 130) {
    const [x, y, half] = SAMPLES[Math.floor(r() * SAMPLES.length)];
    const side = r() < 0.55 ? -1 : 1;
    const at = y + side * half * (1.02 + r() * 0.3);
    const kind = r();
    out.push({ x: x + (r() - 0.5) * 10, y: kind > 0.86 ? y + (r() - 0.5) * half * 0.9 : at, kind, born: 12 + r() * r() * 760, seed: 1 + Math.floor(r() * 1e8) });
  }
  return out;
})();

/** Bankside things as things to paint in their order of depth; `free` keeps a place clear. */
export function bankside(cycles: number, free: (x: number, y: number) => boolean) {
  return BANKSIDE.filter((b) => ((b.kind < 0.26 && b.seed % 2) || b.born < cycles) && !free(b.x, b.y)).map((b) => ({ y: b.y, paint: (p: Pix, ox: number, oy: number) => drawBankside(p, Math.round(ox + b.x), Math.round(oy + b.y), b, cycles) }));
}

function drawBankside(p: Pix, x: number, y: number, b: Bankside, cycles: number) {
  const r = rng(b.seed);
  const near = clamp((b.y + 60) / 120, 0.25, 1);
  const a = ripeness(cycles, b.born, 90);
  if (b.kind < 0.26) {
    // a stone, mossed over in time
    const w = Math.round((4 + r() * 7) * near);
    const h = Math.max(2, Math.round(w * 0.5));
    p.ellipse(x, y, w / 2 + 0.5, h / 2 + 0.5, (px, py, nx, ny) => {
      if (ny < -0.1 && cycles > 120 + r() * 600 && nx + ny * 0.4 < 0.5) return ny < -0.5 ? "leaf4" : "leaf3";
      return ny > 0.45 ? "stone0" : nx + ny < -0.5 ? "stone4" : nx + ny < 0.3 ? "stone3" : "stone1";
    });
  } else if (b.kind < 0.56) {
    // reeds, with a few brown heads
    const count = 3 + Math.floor(r() * 5);
    for (let i = 0; i < count; i += 1) {
      const dx = Math.round((i - count / 2) * 1.6 + r());
      const tall = Math.round((8 + r() * 10) * near * (0.3 + 0.7 * a));
      const lean = (r() - 0.5) * 4 * near;
      for (let k = 0; k < tall; k += 1) p.set(x + dx + lean * (k / tall) ** 2, y - k, k > tall * 0.7 ? "grass5" : k > tall * 0.35 ? "grass4" : "leaf2");
      if (r() < 0.35 && a > 0.6 && near > 0.6) for (let k = 0; k < 3; k += 1) p.set(x + dx + lean, y - tall - k, k === 2 ? "wood3" : "wood2");
    }
  } else if (b.kind < 0.7) {
    // yellow and blue flag irises
    const c: ColorName[] = r() < 0.5 ? ["blue2", "blue3", "blue4"] : ["butter1", "butter2", "butter3"];
    for (const [dx, t] of [[-2, 6], [0, 9], [3, 7]] as const) {
      const tall = Math.max(2, Math.round(t * near * (0.35 + 0.65 * a)));
      for (let k = 0; k < tall; k += 1) p.set(x + dx, y - k, k % 3 ? "leaf3" : "leaf4");
      if (a < 0.45) continue;
      p.set(x + dx, y - tall, c[1]);
      p.set(x + dx - 1, y - tall + 1, c[0]);
      p.set(x + dx + 1, y - tall + 1, c[0]);
      p.set(x + dx, y - tall - 1, c[2]);
    }
  } else if (b.kind < 0.86) drawFern(p, x, y, (6 + r() * 5) * near * (0.3 + 0.7 * a), b.seed);
  else {
    // lily pads, notched
    for (const [dx, dy, w] of [[0, 0, 3.6], [-6, 1.5, 2.8], [5, -1.6, 2.4]] as const) {
      if (dx && r() > a) continue;
      p.ellipse(x + dx, y + dy, w * near + 0.4, w * 0.45 * near + 0.4, (_x, _y, nx, ny) => (nx > 0 && Math.abs(ny) < 0.3 ? null : ny < 0 ? "leaf4" : "leaf2"));
    }
  }
}

/** A fern: fronds that arch out and down, each with its small leaves. */
export function drawFern(p: Pix, x: number, y: number, size: number, seed: number) {
  const r = rng(seed);
  for (const side of [-1, 1, -0.45, 0.5, 0.05]) {
    const long = size * (0.85 + r() * 0.3);
    for (let i = 0; i < long; i += 1) {
      const t = i / long;
      const px = Math.round(x + side * long * t);
      const py = Math.round(y - Math.sin(t * 2.3) * long * (0.95 - Math.abs(side) * 0.45));
      p.set(px, py, t > 0.6 ? "leaf4" : "leaf3");
      if (i % 2) {
        p.set(px, py + 1, "leaf2");
        p.set(px, py - 1, t < 0.75 ? "leaf4" : "leaf3");
      }
    }
  }
}
