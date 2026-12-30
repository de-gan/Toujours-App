/**
 * The tree, drawn from its seed and its growth cycles.
 *
 * There is one skeleton for the tree's whole life. Every bough, branch, root,
 * vine and leaf has a fixed place in it and a cycle on which it is born;
 * growing only makes what exists longer, thicker and fuller, and lets the
 * next things be born. No picture is ever swapped for another, so one day
 * differs from the next by a few pixels, and the same seed and cycles always
 * draw the same tree.
 *
 * It is painted from the back to the front, which is where its depth comes
 * from: the far leaves in shade, the far boughs, the trunk and its roots, the
 * near boughs with their moss and vines, then the near leaves in the light.
 *
 * Coordinates are art pixels from the foot of the trunk (x right, y up is
 * negative). Light comes from the upper left (docs/PIXEL_ART_STYLE_GUIDE.md).
 */
import type { ColorName } from "../pixel/palette";
import { bayer, noise2, rng, type Pix } from "../pixel/pix";
import type { Light } from "../pixel/scene";
import { clamp, girthAt, heightAt, innerLight, ripeness, spreadAt, type GrowthConfig } from "./growth";

type Branch = { born: number; at: number; turn: number; reach: number; seed: number };
type Bough = {
  born: number;
  /** Where it leaves the trunk, 0 (foot) … 1 (top). */
  up: number;
  /** Where its tip is going: across in crown half-widths, up in heights. */
  to: readonly [across: number, up: number];
  /** Its thickness, as a share of the trunk's. */
  weight: number;
  /** Behind the trunk, or in front of it. */
  near: boolean;
  sag: number;
  wave: number;
  seed: number;
  branches: Branch[];
};
type Root = { born: number; side: 1 | -1; from: number; reach: number; fall: number; wave: number; weight: number };
type Tuft = { born: number; across: number; up: number; near: boolean; seed: number };
type Vine = { born: number; bough: number; at: number; length: number; seed: number };
type Loop = { born: number; a: number; at: number; b: number; bt: number; sag: number; seed: number };
export type Skeleton = { sway: number; flip: 1 | -1; seed: number; boughs: Bough[]; roots: Root[]; tufts: Tuft[]; vines: Vine[]; loops: Loop[]; knots: { up: number; at: number; born: number }[] };

/** The boughs a tree of this kind has, before its seed bends them: [up, across, height, weight, near, born]. */
const FORM: readonly (readonly [number, number, number, number, 0 | 1, number])[] = [
  [0.66, -0.5, 0.8, 0.3, 1, 3],
  [0.6, 0.56, 0.77, 0.34, 1, 9],
  [0.47, -0.82, 0.55, 0.46, 1, 17],
  [0.43, 0.78, 0.5, 0.5, 1, 28],
  [0.78, 0.24, 0.92, 0.24, 1, 40],
  [0.76, -0.2, 0.94, 0.22, 0, 55],
  [0.62, 0.9, 0.66, 0.3, 0, 76],
  [0.6, -0.9, 0.68, 0.3, 0, 100],
  [0.38, 0.58, 0.41, 0.36, 1, 130],
  [0.55, -0.62, 0.42, 0.28, 1, 170],
  [0.7, 0.42, 0.68, 0.2, 0, 220],
  [0.7, -0.4, 0.66, 0.2, 0, 280],
  [0.5, 0.97, 0.44, 0.24, 0, 350],
  [0.5, -0.98, 0.45, 0.24, 0, 430],
];
/** The low bare bough things can hang from. */
export const LOW_BOUGH = 8;

/** Everything the tree will ever be, decided once by its seed. */
export function skeletonOf(seed: number): Skeleton {
  const r = rng(seed);
  const flip = r() < 0.5 ? 1 : -1;
  const boughs = FORM.map(([up, across, high, weight, near, born], i): Bough => ({
    born: born + Math.round(r() * (2 + born * 0.12)),
    up: up + (r() - 0.5) * 0.06,
    to: [across * flip * (0.93 + r() * 0.12), high + (r() - 0.5) * 0.06],
    weight: weight * (0.9 + r() * 0.25),
    near: near === 1,
    sag: 0.03 + r() * 0.07,
    wave: r() * 6,
    seed: 1 + Math.floor(r() * 1e9),
    branches: Array.from({ length: 6 }, (_, j) => ({
      born: born + 10 + j * 26 + Math.round(r() * 18),
      // the low bough stays bare until near its end, so there is something to see and to hang from
      at: (i === LOW_BOUGH ? 0.72 : 0.36) + (i === LOW_BOUGH ? 0.24 : 0.6) * ((j + 0.3 + r() * 0.5) / 6),
      turn: (j % 2 ? 1 : -1) * (0.55 + r() * 0.6),
      reach: 0.2 + r() * 0.16,
      seed: 1 + Math.floor(r() * 1e9),
    })),
  }));
  const roots = Array.from({ length: 13 }, (_, i): Root => {
    const side = ((i % 2 ? 1 : -1) * flip) as 1 | -1;
    return { born: Math.round(16 + i * i * 4 + r() * 8), side, from: [0.82, 0.85, 0.34, 0.42, 0.6, 0.62, 0.08, 0.2, 0.9, 0.9, 0.5, 0.5, 0.26][i] + (r() - 0.5) * 0.12, reach: 0.5 + r() * 0.75, fall: 0.05 + r() * 0.95, wave: r() * 6, weight: 0.6 + r() * 0.5 };
  });
  // the crown's own top, over the ends of the boughs
  const tufts = ([
    [0, 0, 0.93, 1], [55, 0.05, 1, 1], [90, -0.28, 0.9, 1], [120, 0.3, 0.88, 0], [150, -0.06, 0.82, 0], [210, 0.44, 0.84, 1], [260, -0.5, 0.86, 0],
    [330, 0.14, 0.76, 1], [400, -0.24, 0.74, 0], [480, 0.66, 0.74, 1], [560, -0.7, 0.76, 1], [660, 0.02, 0.9, 1], [760, 0.84, 0.6, 1], [860, -0.86, 0.6, 1],
  ] as const).map(([born, across, up, near]): Tuft => ({ born, across: across * flip + (r() - 0.5) * 0.06 * (born ? 1 : 0), up, near: near === 1, seed: 1 + Math.floor(r() * 1e9) }));
  const vines = Array.from({ length: 22 }, (_, i): Vine => ({ born: 130 + i * 38 + Math.round(r() * 30), bough: [2, 3, 8, 9, 6, 7, 0, 1, 12, 13][i % 10], at: 0.3 + r() * 0.62, length: 0.1 + r() * 0.2, seed: 1 + Math.floor(r() * 1e9) }));
  const loops = ([[2, 0.32, 2, 0.8], [3, 0.3, 8, 0.62], [9, 0.25, 2, 0.6], [1, 0.4, 3, 0.75], [8, 0.4, 3, 0.95], [0, 0.35, 2, 0.45], [9, 0.55, 13, 0.85]] as const).map(
    ([a, at, b, bt], i): Loop => ({ born: 210 + i * 105 + Math.round(r() * 40), a, at, b, bt, sag: 0.12 + r() * 0.12, seed: 1 + Math.floor(r() * 1e9) }),
  );
  const knots = [0.24, 0.4, 0.13].map((up, i) => ({ up: up + (r() - 0.5) * 0.04, at: 0.32 + r() * 0.3, born: 150 + i * 170 }));
  return { sway: (r() - 0.5) * 1.4, flip, seed, boughs, roots, tufts, vines, loops, knots };
}

/* -------------------------------------------------------------- the bark */

/** Bark, darkest first: warm young wood, then the old tree's cooler bark. */
const YOUNG: readonly ColorName[] = ["wood0", "wood1", "wood2", "wood3", "wood4", "wood5"];
const GROWN: readonly ColorName[] = ["bark0", "bark1", "wood1", "wood2", "wood3", "wood4"];
const OLD: readonly ColorName[] = ["bark0", "bark1", "bark2", "bark3", "bark4", "wood4"];
/** Each patch of bark turns on its own day, so the trunk ages without a jump. */
const barkAt = (cycles: number, x: number, y: number) => {
  const own = bayer(Math.floor(x / 3), Math.floor(y / 5));
  return cycles < 60 + own * 60 ? YOUNG : cycles < 320 + own * 420 ? GROWN : OLD;
};

type Point = readonly [x: number, y: number, nx: number, ny: number];
type Brush = {
  p: Pix; ox: number; oy: number; cycles: number;
  /** 0 … 1: how much of the inner light falls here. */
  lit: (x: number, y: number) => number;
  grain: (x: number, y: number) => number;
  /** 0 … 1: how mossy the tree is. */
  moss: number;
};

/** A tapering bough along its points: round, furrowed, mossy above and faintly lit below. */
function stroke({ p, ox, oy, cycles, lit, grain, moss }: Brush, points: readonly Point[], w0: number, w1: number, opts: { dark?: number; moss?: number; collar?: number } = {}) {
  const last = points.length - 1 || 1;
  points.forEach(([x, y, nx, ny], i) => {
    const t = i / last;
    const collar = opts.collar && t < 0.16 ? w0 * opts.collar * (1 - t / 0.16) ** 2 : 0;
    const half = Math.max(0.5, (w1 + (w0 - w1) * Math.pow(1 - t, 0.7) + collar) / 2);
    for (let k = -half; k <= half; k += 0.5) {
      const facing = (nx * -0.6 + ny * -0.8) * (k / half);
      let tone = half < 0.9 ? 2 : facing > 0.62 ? 5 : facing > 0.24 ? 4 : facing > -0.22 ? 3 : facing > -0.62 ? 2 : 1;
      const px = Math.round(x + nx * k);
      const py = Math.round(y + ny * k);
      if (half > 2.2) {
        // furrows run with the grain, and wander
        const s = Math.sin(k * 1.55 + Math.sin(i / 17) * 1.4 + grain(px / 9, py / 9) * 5);
        if (s > 0.78 && tone > 1) tone -= 1;
        else if (s < -0.9 && tone > 2 && tone < 5) tone += 1;
      }
      tone = Math.max(0, tone - (opts.dark ?? 0));
      let colour = barkAt(cycles, px, py)[tone];
      const light = lit(px, py);
      if (light > 0.08 && facing < -0.18 && half > 1.2 && bayer(px, py) < light * 1.1) colour = light > 0.6 && facing < -0.6 ? "amber2" : facing < -0.45 ? "amber1" : "amber0";
      else if (half > 1.4 && facing > 0.3) {
        const m = grain(px / 5 + 40, py / 5) * 0.8 + bayer(px, py) * 0.25;
        if (m < moss * (opts.moss ?? 0.62)) colour = facing > 0.66 ? "leaf4" : facing > 0.45 ? "leaf3" : "leaf2";
      }
      p.set(ox + px, oy + py, colour);
    }
  });
}

/** Points along a cubic, with a little wander across it that dies away at both ends. */
function bend(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], d: readonly [number, number], wander: number, wave: number): Point[] {
  const n = Math.max(2, Math.ceil(Math.hypot(d[0] - a[0], d[1] - a[1]) * 1.9));
  const at = (t: number) => {
    const u = 1 - t;
    return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
  };
  const line = Array.from({ length: n + 1 }, (_, i) => at(i / n));
  return line.map(([x, y], i) => {
    const [x0, y0] = line[Math.max(0, i - 1)];
    const [x1, y1] = line[Math.min(n, i + 1)];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    const t = i / n;
    const off = Math.sin(t * 7.5 + wave) * wander * Math.sin(t * Math.PI);
    return [x + nx * off, y + ny * off, nx, ny];
  });
}

/* ------------------------------------------------------------ the leaves */

type Cluster = { x: number; y: number; full: number; seed: number; near: boolean; scale: number };

/** A leaf's colour: fresh green, then deeper, then the old tree's silvered teal, each leaf on its own day. */
function leafTone(level: number, cycles: number, own: number): ColorName {
  const age = cycles - own * 420;
  if (age > 330) return `fey${clamp(level, 0, 5)}`;
  if (age > -60 && cycles > 90 && level < 4) return `leaf${clamp(level - 1, 0, 5)}`;
  return `leaf${clamp(level, 0, 5)}`;
}

function leaves({ p, ox, oy, cycles, lit }: Brush, clusters: Cluster[], height: number, spread: number) {
  const size = 2.6 + height * 0.079;
  const middle = -height * 0.68;
  // from the top down: each mass stands in its own light over the shade of the one above
  clusters.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const c of clusters) {
    const r0 = rng(c.seed);
    const radius = size * (0.4 + 0.6 * c.full) * (0.82 + r0() * 0.36) * c.scale;
    const rx = radius * 1.42;
    const ry = radius * 0.74;
    const count = Math.round((cycles < 20 ? 3 : 5) + rx * ry * 0.62);
    // always the same draws in the same order, so a leaf keeps its place for life
    const leaf = Array.from({ length: count }, () => [r0() * Math.PI * 2, Math.sqrt(r0()), r0(), r0(), r0()] as const).filter((l) => l[4] <= 0.35 + 0.65 * c.full);
    const overall = ((middle - c.y) / height) * 1.1 - (c.x / spread) * 0.34;
    const back = c.near ? 0 : -1.35;
    if (cycles >= 14) {
      for (const [angle, out, own] of leaf) {
        const x = Math.round(ox + c.x + Math.cos(angle) * out * rx);
        const y = Math.round(oy + c.y + Math.sin(angle) * out * ry);
        const dark = leafTone(0, cycles, own);
        p.set(x + 1, y + 2, dark);
        p.set(x + 2, y + 2, leafTone(c.near ? 1 : 0, cycles, own));
        p.set(x + 1, y + 3, dark);
        if (own > 0.6) p.set(x, y + 4, dark);
      }
    }
    for (const [angle, out, own, kind] of leaf) {
      const nx = Math.cos(angle) * out;
      const ny = Math.sin(angle) * out;
      const x = Math.round(ox + c.x + nx * rx);
      const y = Math.round(oy + c.y + ny * ry);
      const light = lit(x - ox, y - oy);
      // the light inside: on the undersides of the near leaves, and all through the far ones
      if (light > 0.05 && (!c.near || ny > 0.12) && kind < light * (c.near ? 0.95 : 1.15)) {
        const tone = clamp(Math.floor(light * 3.1 + own * 1.1 - 0.35), 0, 3);
        p.set(x, y, `amber${tone}`);
        p.set(x + 1, y, `amber${Math.max(0, tone - 1)}`);
        if (own > 0.5) p.set(x, y + 1, `amber${Math.max(0, tone - 1)}`);
        continue;
      }
      const facing = -nx * 0.5 - ny * 1.0;
      if (facing < -0.5 && cycles > 30) continue; // the underside stays in the mass's own shade
      const level = Math.round(2.3 + facing * 2.35 + overall + back + (kind - 0.5) * 0.7);
      const tone = leafTone(cycles < 30 ? Math.max(3, level + 1) : level, cycles, own);
      p.set(x, y, tone);
      p.set(x + 1, y, tone);
      if (kind > 0.35 && cycles > 8) p.set(x, y + 1, leafTone(Math.max(0, level - 1), cycles, own));
      if (kind > 0.8) p.set(x + 1, y - 1, leafTone(level + 1, cycles, own));
      if (!c.near) continue;
      // blossoms from the first spring on, and in time leaves with a light of their own
      if (own < 0.02 && facing > -0.1 && cycles > 150 + kind * 900) {
        p.set(x, y, "white3");
        p.set(x + 1, y, "white2");
        p.set(x, y + 1, "blue4");
        p.set(x + 1, y + 1, "blue3");
      } else if (own > 0.986 && cycles > 380 + kind * 1500) {
        p.set(x, y, "wisp1");
        p.set(x + 1, y, "wisp0");
      }
    }
  }
}

/** The planted sprout's own two leaves, until the young crown takes over. */
function sprout(p: Pix, x: number, y: number, cycles: number) {
  if (cycles > 26) return;
  p.set(x - 1, y, "leaf4");
  p.set(x - 2, y - 1, "leaf5");
  p.set(x - 3, y - 1, "leaf5");
  p.set(x - 3, y - 2, "leaf4");
  p.set(x - 2, y, "leaf3");
  p.set(x + 1, y - 1, "leaf4");
  p.set(x + 2, y - 2, "leaf4");
  p.set(x + 3, y - 2, "leaf5");
  p.set(x + 2, y - 1, "leaf3");
  p.set(x, y - 1, "grass5");
  p.set(x, y - 2, "grass5");
}

/* -------------------------------------------------------- vines and moss */

/** A vine's leaves along a line of points: a pair every few pixels, flowers near its end in time. */
function leafy({ p, ox, oy, cycles }: Brush, points: readonly (readonly [number, number])[], seed: number, age: number, flowers: boolean) {
  const r = rng(seed);
  points.forEach(([x, y], i) => {
    const px = Math.round(ox + x);
    const py = Math.round(oy + y);
    p.set(px, py, i % 5 === 0 ? "leaf2" : "leaf1");
    // an old vine is as thick as a wrist where it leaves the wood
    if (age > 0.55 && i < points.length * (age - 0.35)) p.set(px + 1, py, "leaf0");
    const [k, side] = [r(), r() < 0.5 ? -1 : 1];
    if (i < 3 || k > 0.62) return;
    p.set(px + side, py, k < 0.2 ? "leaf4" : "leaf3");
    if (k < 0.3) p.set(px + side, py + 1, "leaf2");
    if (k < 0.34) p.set(px + side * 2, py, k < 0.16 ? "leaf5" : "leaf3");
    if (k < 0.16) p.set(px + side * 2, py + 1, "leaf3");
    if (flowers && k < 0.06 && age > 0.5) {
      const c = seed % 3 ? "white" : "lilac";
      p.set(px + side, py, `${c}3`);
      p.set(px + side, py + 1, `${c}2`);
      p.set(px, py, `${c}2`);
    }
  });
  const end = points[points.length - 1];
  if (cycles > 700 && age > 0.75 && flowers && end) p.set(ox + end[0], oy + end[1] + 1, "wisp1");
}

/* -------------------------------------------------------------- the tree */

/** A young tree's first limbs come out in leaf at once; later ones start as buds. */
const youth = (born: number) => 0.1 + 0.28 * clamp(1 - born / 60);

/** What can be hung or perched on, in picture pixels. */
export type TreeShape = {
  height: number;
  spread: number;
  girth: number;
  /** A point along a bough (its top edge), or null before it is there. */
  bough: (index: number, at: number) => { x: number; y: number; thick: number } | null;
  /** The low bare bough. */
  low: number;
};

/** Paints the tree with its foot at (ox, oy); returns the light it gives, and what can be hung from. */
export function drawTree(p: Pix, ox: number, oy: number, bones: Skeleton, growth: GrowthConfig, cycles: number): { lights: Light[]; shape: TreeShape } {
  const height = heightAt(growth, cycles);
  const girth = girthAt(growth, cycles);
  const spread = spreadAt(growth, cycles);
  const stem = height * 0.86;
  const inner = innerLight(cycles);
  const lean = (u: number) => (Math.sin(u * 3.3 + bones.sway) - Math.sin(bones.sway)) * stem * 0.03;
  const trunk = (up: number): [number, number] => [lean(up), -stem * up];
  const taper = (up: number) => {
    const s = clamp((up - 0.04) / 0.92);
    return 1 - 0.88 * (s * s * (3 - 2 * s)) ** 0.85;
  };
  const brush: Brush = {
    p, ox, oy, cycles,
    grain: noise2(1 + (bones.seed % 9973)),
    moss: clamp((cycles - 110) / 900) * 0.72,
    lit: inner ? (x, y) => inner * clamp(1.12 - Math.hypot(x / (spread * 0.86), (y + height * 0.55) / (height * 0.3))) : () => 0,
  };

  const boughs = bones.boughs.map((l) => {
    if (l.born > cycles) return null;
    const a = ripeness(cycles, l.born, growth.ripen.limb);
    const from = trunk(l.up);
    const out = Math.pow(a, 0.58);
    const to = [from[0] + (l.to[0] * spread * 0.86 - from[0]) * out, from[1] + (-l.to[1] * height * 0.95 - from[1]) * out] as const;
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    // out from the trunk, a dip under its own weight, then up to the light
    const low = clamp((0.62 - l.to[1]) / 0.2);
    const points = bend(from, [from[0] + dx * 0.3, from[1] + dy * (0.55 - low * 0.35) - height * 0.02], [from[0] + dx * 0.7, from[1] + dy * 0.72 + height * l.sag * (0.4 + low)], to, Math.abs(dx) * 0.035, l.wave);
    return { l, a, points, length: Math.hypot(dx, dy), thick: Math.max(1, girth * 1.12 * l.weight * Math.pow(a, 0.75)) };
  });
  type Drawn = NonNullable<(typeof boughs)[number]>;
  const alive = boughs.filter((b): b is Drawn => b !== null);

  // first where everything is, then the painting, from the back to the front
  const clusters: Cluster[] = [];
  const branches = new Map<Drawn, { line: Point[]; w: number }[]>();
  for (const bough of alive) {
    const { l, a, points, length, thick } = bough;
    branches.set(bough, l.branches.flatMap((b) => {
      const t = ripeness(cycles, b.born, growth.ripen.twig);
      if (!t) return [];
      const [x, y, nx, ny] = points[Math.floor(clamp(b.at) * (points.length - 1))];
      const along = Math.atan2(-nx, ny); // the bough's own heading, from upright
      const heading = along * 0.55 + b.turn * (l.to[0] > 0 ? 1 : -1) * (along ? 1 : 0.6);
      const reach = (length * b.reach + height * 0.03) * Math.pow(t, 0.7);
      const end = [x + Math.sin(heading) * reach, y - Math.abs(Math.cos(heading)) * reach * 0.8] as const;
      // leaves near the trunk are seen from below, behind the wood: the crown is open underneath
      clusters.push({ x: end[0], y: end[1], full: t, seed: b.seed, near: l.near && (b.at > 0.76 || l.to[1] > 0.86), scale: b.at > 0.76 ? 0.95 : 0.88 });
      const w = (1 + (thick - 1) * Math.pow(1 - b.at, 0.7)) * 0.52 * t;
      return [{ line: bend([x, y], [x + (end[0] - x) * 0.4, y - reach * 0.05], [end[0], y + (end[1] - y) * 0.6], end, reach * 0.05, l.wave), w }];
    }));
    const end = points[points.length - 1];
    clusters.push({ x: end[0], y: end[1], full: Math.max(youth(l.born), a), seed: l.seed, near: l.near, scale: 1.05 });
  }
  for (const tuft of bones.tufts) {
    if (cycles < tuft.born || (tuft.born === 0 && cycles < 4)) continue;
    clusters.push({ x: tuft.born ? tuft.across * spread : trunk(1)[0], y: -tuft.up * height * 0.94, full: Math.max(youth(tuft.born) * 1.5, ripeness(cycles, tuft.born, 120)), seed: tuft.seed, near: tuft.near, scale: 1.12 });
  }
  // the farthest leaves fold in, so that the oldest crown is still whole on a phone
  for (const c of clusters) if (Math.abs(c.x) > 86) c.x = Math.sign(c.x) * (86 + (Math.abs(c.x) - 86) * 0.3);
  const wood = (list: Drawn[], dark: number) => {
    for (const b of list) for (const { line, w } of branches.get(b)!) stroke(brush, line, Math.max(1, w), 1, { dark });
    for (const b of list) stroke(brush, b.points, b.thick, Math.min(b.thick, 1.2), { dark, collar: 0.45, moss: dark ? 0.4 : 0.75 });
  };

  leaves(brush, clusters.filter((c) => !c.near), height, spread);
  wood(alive.filter((b) => !b.l.near), 1);
  // the low boughs come from behind the trunk; the high ones are what it divides into
  wood(alive.filter((b) => b.l.near && b.l.up < 0.57), 0);
  drawRoots(brush, bones, growth, girth, false);
  drawTrunk(brush, trunk, stem, girth, taper, bones, inner);
  drawRoots(brush, bones, growth, girth, true);
  // grass comes up against the wood
  const blade = rng(bones.seed + 11);
  for (let i = 0; i < 60; i += 1) {
    const [at, tall, born] = [(blade() - 0.5) * 1.9, 2 + blade() * 4, 40 + blade() * 500];
    const x = Math.round(ox + at * girth);
    const y = Math.round(oy + 2 + blade() * 2 - Math.abs(at) * 1.5);
    if (cycles > born) for (let k = 0; k < tall * clamp(girth / 26, 0.4); k += 1) p.set(x, y - k, k < 2 ? "grass1" : k < 4 ? "grass3" : "grass4");
  }
  wood(alive.filter((b) => b.l.near && b.l.up >= 0.57), 0);

  const spot = (index: number, t: number) => {
    const b = boughs[index];
    return b ? b.points[Math.floor(clamp(t) * (b.points.length - 1))] : null;
  };
  hang(brush, bones, spot, height, false);
  leaves(brush, clusters.filter((c) => c.near), height, spread);
  hang(brush, bones, spot, height, true);
  // and long trailing ones from under the outer leaves
  for (const c of clusters) {
    const own = (c.seed % 997) / 997;
    const born = 260 + own * 4000;
    if (!c.near || own > 0.24 || cycles <= born || c.y < -height * 0.72 || Math.abs(c.x) < spread * 0.3) continue;
    const age = ripeness(cycles, born, 300);
    const n = Math.round((0.12 + own * 0.7) * height * age);
    leafy(brush, Array.from({ length: n }, (_, i) => [c.x + (own - 0.12) * 40 + Math.sin(i / 8 + own * 60) * Math.min(1.6, i / 14), c.y + height * 0.02 + i] as const), c.seed, age, true);
  }
  const [tx, ty] = trunk(1);
  sprout(p, Math.round(ox + tx), Math.round(oy + ty), cycles);

  const shape: TreeShape = {
    height, spread, girth, low: LOW_BOUGH,
    bough: (index, t) => {
      const b = boughs[index];
      const at = spot(index, t);
      if (!b || !at) return null;
      const thick = 1 + (b.thick - 1) * Math.pow(1 - t, 0.7);
      return { x: Math.round(ox + at[0]), y: Math.round(oy + at[1] - thick / 2), thick };
    },
  };
  return { lights: lightsOf(p, ox, oy, bones, clusters, height, spread, inner), shape };
}

/** Its light after dark: a pool under the crown, and small lamps of its own among the leaves. */
function lightsOf(p: Pix, ox: number, oy: number, bones: Skeleton, clusters: Cluster[], height: number, spread: number, inner: number): Light[] {
  if (!inner) return [];
  const lights: Light[] = [
    { x: ox, y: oy - height * 0.4, radius: spread * 0.8, strength: 0.62 * inner, kind: "warm", squash: 0.72 },
    { x: ox, y: oy + 3, radius: spread * 0.95, strength: 0.85 * inner, kind: "warm", squash: 0.26 },
  ];
  clusters.forEach((c) => {
    // the same few masses all its life, each lit on its own day
    const own = (c.seed % 1009) / 1009;
    if (own > 0.07 || own > inner * 0.07 || c.y > -height * 0.36) return;
    const x = Math.round(ox + c.x * 0.94);
    const y = Math.round(oy + c.y + height * 0.03);
    // round and soft: a bright middle, then thinning into the leaves around it
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const d = Math.hypot(dx, dy);
        if (d < 1.6) p.set(x + dx, y + dy, "amber3");
        else if (d < 2.4) p.set(x + dx, y + dy, "amber2");
        else if (d < 4.3 && bayer(x + dx, y + dy) < (4.4 - d) / 2.6) p.set(x + dx, y + dy, "amber1");
      }
    }
    lights.push({ x, y, radius: 7 + height * 0.05, strength: 0.75 * inner });
  });
  return lights;
}

/** Vines that hang, vines that loop from bough to bough, and beards of moss. */
function hang(brush: Brush, bones: Skeleton, spot: (bough: number, at: number) => Point | null, height: number, before: boolean) {
  const { p, ox, oy, cycles } = brush;
  const r = rng(bones.seed + 5);
  for (let i = 0; i < 46 && !before; i += 1) {
    const [bough, at, long, born] = [[2, 3, 8, 9, 1, 0][i % 6], 0.12 + r() * 0.7, 2 + r() * 6, 240 + r() * 900];
    const q = cycles > born ? spot(bough, at) : null;
    if (!q) continue;
    const n = Math.round(long * ripeness(cycles, born, 200) * (height / 150));
    for (let k = 0; k < n; k += 1) p.set(ox + q[0], oy + q[1] + 1 + k + (height / 60), k < n - 2 ? "sage0" : k === n - 1 ? "sage2" : "sage1");
  }
  // half of them are lost among the leaves, half hang clear before them
  for (const [i, v] of bones.vines.entries()) {
    if ((i % 3 === 0) !== before) continue;
    const q = cycles > v.born ? spot(v.bough, v.at) : null;
    if (!q) continue;
    const age = ripeness(cycles, v.born, 260);
    const n = Math.round(v.length * height * age);
    const wave = (v.seed % 100) / 16;
    leafy(brush, Array.from({ length: n }, (_, i) => [q[0] + Math.sin(i / 9 + wave) * Math.min(2, i / 14), q[1] + 1 + i] as const), v.seed, age, true);
  }
  for (const [i, l] of bones.loops.entries()) {
    if ((i % 2 === 0) !== before) continue;
    const a = cycles > l.born ? spot(l.a, l.at) : null;
    const b = spot(l.b, l.bt);
    if (!a || !b) continue;
    const age = ripeness(cycles, l.born, 240);
    const sag = l.sag * height * (0.5 + 0.5 * age);
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) + sag * 1.6;
    const n = Math.ceil(long * 1.15);
    // it creeps out from its first bough until it reaches the second
    const shown = Math.ceil(n * clamp(age * 2.2));
    leafy(brush, Array.from({ length: shown }, (_, i) => {
      const t = i / n;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t)] as const;
    }), l.seed, age, true);
  }
}

/** Roots that leave the trunk as ridges, run over the ground and go under it. */
function drawRoots(brush: Brush, bones: Skeleton, growth: GrowthConfig, girth: number, near: boolean) {
  const { cycles } = brush;
  for (const root of [...bones.roots].sort((a, b) => a.fall - b.fall)) {
    if (root.fall > 0.34 !== near) continue;
    const a = ripeness(cycles, root.born, growth.ripen.root);
    if (a < 0.03) continue;
    const length = root.reach * (4 + girth * 1.35) * a;
    const x = root.side * girth * root.from * 0.62;
    const from = [x * 0.72, -girth * (near ? 0.62 : 0.3) * a] as const;
    const end = [x + root.side * length, near ? root.fall * girth * 0.4 * a + 1 : root.fall * 6 - 1] as const;
    const points = bend(from, [x * 1.05, -girth * 0.08], [x + root.side * length * 0.42, end[1] * 0.7 - girth * 0.05], end, Math.min(2.4, length * 0.06), root.wave);
    stroke(brush, points, Math.max(1, girth * 0.27 * root.weight * a), 1, { moss: 1.05, dark: near ? 0 : 1 });
  }
}

function drawTrunk({ p, ox, oy, cycles, grain, moss, lit }: Brush, at: (up: number) => [number, number], stem: number, girth: number, taper: (up: number) => number, bones: Skeleton, inner: number) {
  const rows = Math.ceil(stem);
  const deep = clamp((girth - 6) / 12);
  for (let i = 0; i <= rows; i += 1) {
    const up = i / rows;
    const [cx, y] = at(up);
    const flare = 1 + 0.75 * Math.pow(1 - up, 13) * clamp(girth / 10);
    const half = Math.max(0.5, (girth / 2) * taper(up) * flare);
    for (let k = -half; k < half; k += 1) {
      const u = (k + half) / (2 * half);
      let tone = girth < 3 ? 3 : u < 0.05 ? 2 : u < 0.2 ? 5 : u < 0.44 ? 4 : u < 0.68 ? 3 : u < 0.88 ? 2 : 1;
      const x = Math.round(cx + k);
      const py = Math.round(y);
      if (girth > 6) {
        // great twisting strands, each round in itself, then the fine furrows between them
        const strand = Math.sin(u * (6 + girth * 0.16) + i * 0.034 * bones.flip + Math.sin(i / 21 + bones.sway) * 1.1);
        if (strand < -0.72) tone -= 1 + Math.round(deep);
        else if (strand > 0.55 && u < 0.7) tone += 1;
        const fine = Math.sin(u * girth * 1.25 + i * 0.05 + grain(u * 6, i / 14) * 6);
        if (fine > 0.8) tone -= 1;
      }
      tone = clamp(tone, 0, 5);
      let colour = barkAt(cycles, x, py)[tone];
      const light = lit(x, py) * 0.8;
      const m = grain(x / 6 + 90, py / 8) * 0.7 + bayer(x, py) * 0.3 + up * 0.75 + clamp(0.14 - up) * 2.4 - (u > 0.6 ? 0.1 : 0);
      if (moss && m < moss * 0.86) colour = tone > 4 ? "leaf4" : tone > 2 ? "leaf3" : tone > 1 ? "leaf2" : "leaf1";
      else if (light > 0.1 && tone > 1 && bayer(x, py) < light * 0.8) colour = tone > 4 ? "amber2" : tone > 2 ? "amber1" : "amber0";
      p.set(ox + x, oy + py, colour);
    }
  }
  bones.knots.forEach((knot, i) => {
    const a = ripeness(cycles, knot.born, 160);
    if (a < 0.2) return;
    const [cx, y] = at(knot.up);
    const half = (girth / 2) * taper(knot.up);
    const x = ox + cx - half + knot.at * 2 * half;
    const rx = Math.max(1, half * (i ? 0.15 : 0.17) * a);
    p.ellipse(x, oy + y, rx + 1, rx * 1.9 + 1, (_x, _y, nx, ny) => (nx + ny < -0.6 ? "bark3" : "bark1"));
    p.ellipse(x, oy + y, rx, rx * 1.9, "bark0");
    // in its great age, the first hollow holds a little of the same light, low down
    const glow = i ? 0 : clamp((cycles - 620) / 900);
    if (glow) p.ellipse(x, oy + y + rx * 0.7, rx * 0.95, rx * 1.15, (_x, _y, nx, ny) => (Math.hypot(nx, ny - 0.3) < 0.7 * glow ? "amber2" : ny > -0.4 ? "amber1" : "amber0"));
  });
  // a slow light in a few of the deepest furrows: bark by day, alive after dark
  for (let v = 0; v < 2 && inner; v += 1) {
    const a = ripeness(cycles, 700 + v * 320, 500);
    if (a < 0.03) continue;
    for (let i = 4; i < rows * 0.4 * a; i += 1) {
      const up = i / rows;
      const [cx, y] = at(up);
      const x = cx + (girth / 2) * taper(up) * ((v ? 0.42 : 0.68) + Math.sin(i / 11 + v * 2) * 0.12);
      if (grain(i / 6, v * 9 + 3) > 0.52) p.set(ox + x, oy + y, "vein0");
    }
  }
}
