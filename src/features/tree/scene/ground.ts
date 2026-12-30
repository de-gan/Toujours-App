/**
 * The place around the tree: a sky, hills, a wood that arrives over the
 * years, and a floor of bare soil that slowly greens outwards from the roots.
 * Like the tree, everything here has a fixed place and a cycle it is born on.
 *
 * Positions are art pixels from the foot of the tree, so a wide screen shows
 * more of the same place than a phone, never a different one.
 */
import { shadow, stone, GRASS_SHADE } from "../pixel/kit";
import { idx, type ColorName } from "../pixel/palette";
import { bayer, noise2, rng, type Pix } from "../pixel/pix";
import type { Light } from "../pixel/scene";
import { clamp, ripeness } from "./growth";

/** Where the floor meets the hills, above the foot of the tree. */
export const HORIZON = -58;
/** Places are scattered this far either side; wider screens show the same emptiness beyond. */
const SPAN = 480;

export function drawBackdrop(p: Pix, ox: number, oy: number, cycles: number) {
  const horizon = oy + HORIZON;
  // the sky, in dithered bands
  const step = Math.max(1, horizon - 6) / 6;
  for (let y = 0; y < horizon; y += 1) {
    const f = y / step;
    const i = Math.floor(f);
    const into = f - i;
    for (let x = 0; x < p.w; x += 1) p.set(x, y, SKY[Math.min(5, into > 0.72 && bayer(x, y) < (into - 0.72) / 0.28 ? i + 1 : i)]);
  }
  for (const [layer, lift] of [[0, 30], [1, 20], [2, 10]] as const) {
    for (let x = 0; x < p.w; x += 1) {
      const wx = x - ox;
      const top = Math.round(horizon - lift - Math.sin(wx / 61 + layer * 2.1) * 6 - Math.sin(wx / 23 + layer * 4) * 2 - Math.sin(wx / 107 + layer) * 6);
      for (let y = top; y < horizon; y += 1) p.set(x, y, FAR[layer]);
    }
  }
  // a wood arrives behind it, tree by tree, over the first few years
  const r = rng(907);
  const wood = Array.from({ length: 44 }, (_, i) => ({ x: (r() - 0.5) * SPAN * 2, born: 50 + i * 17 + r() * 40, tall: 34 + r() * 46, wide: 9 + r() * 9, near: r() < 0.45, seed: Math.floor(r() * 1e6) }));
  for (const near of [false, true]) {
    for (const t of wood) {
      // the middle stays open: the tree stands against the sky
      if (t.near !== near || Math.abs(t.x) < 40) continue;
      const a = ripeness(cycles, t.born, 150);
      if (a < 0.06) continue;
      const dark: ColorName = near ? "fey0" : "far2";
      const light: ColorName = near ? "fey1" : "far1";
      const x = Math.round(ox + t.x);
      const tall = t.tall * a * (near ? 1.15 : 0.85);
      p.rect(x, Math.round(horizon - tall * 0.3), near ? 2 : 1, Math.round(tall * 0.3) + 1, dark);
      // a fir: tiers that widen downwards, each with a ragged, slightly lit edge
      const q = rng(t.seed);
      const tiers = 5 + Math.floor(q() * 3);
      const top = horizon - tall;
      for (let row = 0; row < tall * 0.86; row += 1) {
        const down = row / (tall * 0.86);
        const tier = (down * tiers) % 1;
        const half = t.wide * a * (0.16 + down * 0.84) * (0.5 + tier * 0.5);
        for (let k = Math.round(-half - q()); k <= half + q(); k += 1) p.set(x + k, top + row, k < -half * 0.2 && tier > 0.62 && bayer(x + k, row) < 0.55 ? light : dark);
      }
    }
  }
}

const SKY = ["sky0", "sky1", "sky2", "sky3", "sky4", "sky5"].map(idx);
const FAR = ["far0", "far1", "far2"].map(idx);

export function drawFloor(p: Pix, ox: number, oy: number, cycles: number, height: number, damp: boolean) {
  const horizon = oy + HORIZON;
  const n = noise2(41);
  const C = Object.fromEntries(["soil0", "soil1", "soil2", "soil3", "grass0", "grass1", "grass2", "grass3", "grass4", "leaf1"].map((c) => [c, idx(c)]));
  for (let y = Math.max(0, horizon); y < p.h; y += 1) {
    const wy = y - oy;
    // patches flatten towards the horizon
    const near = clamp((wy - HORIZON) / 120, 0.18, 1.1);
    for (let x = 0; x < p.w; x += 1) {
      const wx = x - ox;
      const broad = n(300 + wx / (24 * near + 6), 60 + wy / (11 * near + 2));
      const fine = n(900 + wx / (7 * near + 2), 200 + wy / (3.4 * near + 1));
      const dither = (bayer(x, y) - 0.5) * 0.1;
      // green spreads from the roots, and a little from the far meadow
      const far = Math.hypot(wx / 1.7, wy * 1.6);
      const reach = -30 + cycles * 0.52 + broad * 78 + fine * 16;
      let c: number;
      if (far < reach || wy < HORIZON + 3 + broad * 7) {
        const v = broad * 0.75 + fine * 0.25 + dither;
        c = v > 0.64 ? C.grass3 : v > 0.36 ? C.grass2 : C.grass1;
        if (cycles > 260 && fine < 0.16) c = C.leaf1;
        if (far > reach - 5 && c === C.grass3) c = C.grass2;
      } else {
        const v = broad * 0.6 + fine * 0.4 + dither;
        c = v > 0.7 ? C.soil3 : v > 0.4 ? C.soil2 : C.soil1;
      }
      p.set(x, y, c);
    }
  }
  // turned earth where it was planted, until the grass takes it
  const bed = 1 - clamp((cycles - 20) / 90);
  if (bed > 0) {
    p.ellipse(ox, oy + 1, 15 * bed + 3, 4.4 * bed + 1, (x, y, nx, ny) => {
      const edge = Math.hypot(nx, ny);
      if (edge > 0.75 && bayer(x, y) > (1 - edge) * 4) return null;
      return ny < -0.35 ? "soil3" : ny > 0.45 ? "soil1" : "soil2";
    });
  }
  shadow(p, ox + height * 0.06 + 1, oy + 2, Math.max(5, height * 0.36), Math.max(2, height * 0.052), { ...GRASS_SHADE, leaf1: "grass0" });
  // watered today: the earth stays dark until the day turns
  if (damp) {
    shadow(p, ox, oy + 2, 13 + height * 0.16, 4 + height * 0.03, { soil3: "soil1", soil2: "soil0", soil1: "soil0", grass1: "grass0", grass2: "grass1", grass3: "grass2", leaf1: "grass0" });
    const r = rng(5);
    for (let i = 0; i < 6; i += 1) p.set(ox + (r() - 0.5) * (18 + height * 0.2), oy + 1 + r() * (3 + height * 0.02), "water4");
  }
}

type Growing = { x: number; y: number; kind: number; born: number; tint: number };

/** What comes up around it: grass, small flowers, low bushes, and in time a few mushrooms that glow. */
export function growingThings(cycles: number): Growing[] {
  const r = rng(77);
  const all = Array.from({ length: 900 }, () => {
    const x = (r() - 0.5) * SPAN * 2;
    const y = HORIZON + 6 + r() * 170;
    return { x, y, kind: r(), tint: r(), born: 8 + Math.abs(x) * 0.6 + Math.abs(y) * 0.4 + r() * r() * 900 };
  });
  return all.filter((t) => t.born < cycles && !(Math.abs(t.x) < 7 && Math.abs(t.y) < 4)).sort((a, b) => a.y - b.y);
}

export function drawGrowing(p: Pix, ox: number, oy: number, t: Growing, cycles: number): Light | null {
  const x = Math.round(ox + t.x);
  const y = Math.round(oy + t.y);
  const a = ripeness(cycles, t.born, 60);
  if (t.kind < 0.62) {
    const tall = Math.round(1 + 3 * a);
    for (let i = 0; i <= tall; i += 1) {
      p.set(x, y - i, i === tall ? "grass5" : "grass4");
      if (i < tall) p.set(x + 2, y - i, i > 1 ? "grass4" : "grass2");
      if (i < tall - 1) p.set(x - 2, y - i, "grass1");
    }
    return null;
  }
  if (t.kind < 0.88) {
    const c = t.tint < 0.36 ? "white" : t.tint < 0.66 ? "blue" : t.tint < 0.86 ? "lilac" : "butter";
    const top = y - Math.round(1 + 3 * a);
    p.vline(x, top, y, "leaf3");
    p.set(x + 1, y, "leaf4");
    p.set(x - 1, y - 1, "leaf4");
    if (a < 0.3) p.set(x, top, `${c}2`);
    else {
      p.set(x, top - 1, `${c}3`);
      p.set(x - 1, top, `${c}3`);
      p.set(x + 1, top, `${c}2`);
      p.set(x, top + 1, `${c}1`);
      p.set(x, top, c === "butter" ? "white3" : "butter2");
    }
    return null;
  }
  if (t.kind < 0.92 && cycles > 170) {
    p.vline(x, y - 2, y, "cream0");
    p.hline(x - 1, x + 1, y - 2, "wisp0");
    p.set(x, y - 3, "wisp1");
    return { x, y: y - 2, radius: 9, strength: 0.6, kind: "fey" };
  }
  if (cycles > 30) {
    const rx = 2 + 5 * a;
    shadow(p, x + 1, y, rx + 1, 1.6, GRASS_SHADE);
    p.clump(x, y - rx * 0.45, rx, rx * 0.62, ["leaf0", "leaf1", "leaf2", "leaf3", "leaf4"], 1 + Math.floor(t.tint * 1e5));
  }
  return null;
}

/** A few stones that were always there. */
export function drawStones(p: Pix, ox: number, oy: number) {
  for (const [x, y, w, h] of [[-34, 13, 8, 4], [-27, 16, 4, 3], [41, -7, 6, 3], [66, 24, 9, 5], [-78, -14, 6, 3], [-150, 20, 10, 5], [128, -10, 7, 4], [210, 26, 9, 5]]) {
    shadow(p, ox + x + w / 2 + 1, oy + y + h, w / 2 + 1, 1.4, GRASS_SHADE);
    stone(p, ox + x, oy + y, w, h, ["stone0", "stone2", "stone3", "stone4"]);
  }
}
