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
import { drawFern, fromStream } from "./stream";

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
  // bright air low behind the tree, a little more of it every year
  const haze = clamp((cycles - 200) / 1300) ** 0.6;
  if (haze) {
    const rx = 70 + 110 * haze;
    const ry = 36 + 66 * haze;
    const cy = horizon - 14;
    for (let y = Math.max(0, Math.floor(cy - ry)); y < horizon; y += 1) {
      for (let x = Math.max(0, Math.floor(ox - rx)); x < Math.min(p.w, ox + rx); x += 1) {
        const v = (1 - Math.hypot((x - ox) / rx, (y - cy) / ry)) * 3.1 * haze + (bayer(x, y) - 0.5) * 0.36;
        if (v > 0.5) p.set(x, y, MIST[Math.min(2, Math.floor(v - 0.5))]);
      }
    }
  }
  // old broad trees far off, soft in that air, then the undergrowth at the meadow's end
  const q0 = rng(313);
  for (let i = 0; i < 26; i += 1) {
    const [wx, tall, born, seed] = [(q0() - 0.5) * SPAN * 2, 26 + q0() * 30, 90 + q0() * 700, Math.floor(q0() * 1e6)];
    const a = ripeness(cycles, born, 220);
    if (a < 0.08 || Math.abs(wx) < 52) continue;
    const r1 = rng(seed);
    const x = Math.round(ox + wx);
    const hgt = tall * a;
    p.rect(x - 1, Math.round(horizon - hgt * 0.5), Math.max(1, Math.round(3 * a)), Math.round(hgt * 0.5) + 1, "far2");
    for (let k = 0; k < 7; k += 1) {
      const [cx, cy, rr] = [x + (r1() - 0.5) * hgt * 0.9, horizon - hgt * (0.55 + r1() * 0.45), hgt * (0.16 + r1() * 0.13)];
      p.ellipse(cx, cy, rr * 1.35, rr, (px, py, nx, ny) => (nx * nx + ny * ny > 0.75 && bayer(px, py) > 0.5 ? null : ny < -0.45 && nx < 0.3 ? "far1" : "far2"));
    }
  }
  const brush = noise2(19);
  const thick = clamp((cycles - 30) / 700);
  for (let x = 0; x < p.w && thick; x += 1) {
    const wx = x - ox;
    const tall = Math.round((brush(wx / 13 + 700, 3) * 13 + brush(wx / 4 + 90, 8) * 5) * thick * clamp((Math.abs(wx) - 18) / 70));
    for (let k = 0; k < tall; k += 1) p.set(x, horizon - 1 - k, k > tall - 3 && bayer(x, k) > 0.45 ? "fey2" : k > tall * 0.5 ? "fey1" : "fey0");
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
const MIST = ["mist0", "mist1", "mist2"].map(idx);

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
  }).filter((t) => fromStream(t.x, t.y) > 1.3);
  // drifts of small flowers at the roots and along the banks, once the ground is kind
  const drift = rng(515);
  for (let i = 0; i < 26; i += 1) {
    const [cx, cy, born, tint] = [(drift() - 0.5) * (i < 12 ? 150 : 460), -30 + drift() * 72, 110 + i * 34, drift()];
    for (let k = 0; k < 10; k += 1) {
      const [x, y] = [cx + (drift() + drift() - 1) * 21, cy + (drift() + drift() - 1) * 7];
      const own = { x, y, kind: 0.7, tint: clamp(tint * 0.72 + (drift() - 0.5) * 0.16, 0, 0.99), born: born + drift() * 240 };
      if (fromStream(x, y) > 1.25 && Math.abs(x) > 20) all.push(own);
    }
  }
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
  if (t.kind > 0.955) {
    drawFern(p, x, y, 3 + 7 * a, 1 + Math.floor(t.tint * 1e6));
    return null;
  }
  if (cycles > 30) {
    const rx = 2 + 5 * a;
    shadow(p, x + 1, y, rx + 1, 1.6, GRASS_SHADE);
    p.clump(x, y - rx * 0.45, rx, rx * 0.62, ["leaf0", "leaf1", "leaf2", "leaf3", "leaf4"], 1 + Math.floor(t.tint * 1e5));
  }
  return null;
}

/** Dark leaves close to the eye, low at the sides, that frame the place in time. */
export function drawForeground(p: Pix, ox: number, oy: number, cycles: number) {
  const r = rng(616);
  for (const [wx, wy, size] of [[-124, 118, 24], [128, 122, 26], [-172, 108, 26], [186, 112, 28], [-236, 116, 34], [252, 118, 34], [-318, 120, 40], [336, 122, 40], [-420, 120, 44], [430, 122, 44]] as const) {
    const seed = 1 + Math.floor(r() * 1e6);
    const a = ripeness(cycles, 70 + r() * 160, 240);
    if (a < 0.1) continue;
    const s = size * a;
    // a heap of low masses, highest in the middle
    for (const [k, [at, up, wide]] of ([[-1.15, -0.02, 0.34], [1.1, -0.04, 0.36], [-0.62, 0.12, 0.5], [0.6, 0.1, 0.52], [0, 0.2, 0.6]] as const).entries()) {
      p.clump(ox + wx + at * s, oy + wy - up * s, wide * s * 1.25, wide * s * 0.9, ["leaf0", "leaf0", "leaf0", "leaf1", "leaf2"], seed + k);
    }
    for (let i = 0; i < 4; i += 1) drawFern(p, Math.round(ox + wx + (r() - 0.5) * s * 1.7), Math.round(oy + wy - s * 0.3), s * 0.42, seed + i);
    for (let i = 0; i < 6; i += 1) {
      const x = Math.round(ox + wx + (r() - 0.5) * s * 2);
      const y = Math.round(oy + wy - s * (0.3 + r() * 0.35));
      const c = r() < 0.65 ? "white" : "blue";
      if (r() > a) continue;
      // a full round head of small petals
      p.ellipse(x, y, 3.4, 2.6, (px, py, nx, ny) => (nx + ny < -0.35 ? `${c}3` : bayer(px, py) > 0.5 ? `${c}2` : `${c}1`));
    }
  }
}

/** A few stones that were always there. */
export function drawStones(p: Pix, ox: number, oy: number) {
  for (const [x, y, w, h] of [[41, -9, 6, 3], [-84, -16, 6, 3], [-190, 20, 10, 5], [148, -10, 7, 4], [210, 26, 9, 5]]) {
    shadow(p, ox + x + w / 2 + 1, oy + y + h, w / 2 + 1, 1.4, GRASS_SHADE);
    stone(p, ox + x, oy + y, w, h, ["stone0", "stone2", "stone3", "stone4"]);
  }
}
