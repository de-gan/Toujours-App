/**
 * The tree, drawn from its seed and its growth cycles.
 *
 * There is one skeleton for the tree's whole life. Every limb, twig, root and
 * leaf has a fixed place in it and a cycle on which it is born; growing only
 * makes what exists longer, thicker and fuller, and lets the next things be
 * born. No picture is ever swapped for another, so one day differs from the
 * next by a few pixels, and the same seed and cycles always draw the same tree.
 *
 * Coordinates are art pixels from the foot of the trunk (x right, y up is
 * negative). Light comes from the upper left (docs/PIXEL_ART_STYLE_GUIDE.md).
 */
import type { ColorName } from "../pixel/palette";
import { bayer, rng, type Pix } from "../pixel/pix";
import type { Light } from "../pixel/scene";
import { clamp, girthAt, heightAt, ripeness, type GrowthConfig } from "./growth";

type Twig = { born: number; at: number; turn: number; reach: number; seed: number };
type Limb = { born: number; up: number; lean: number; reach: number; bend: number; seed: number; twigs: Twig[] };
type Root = { born: number; side: 1 | -1; slope: number; reach: number; wave: number };
type Tuft = { born: number; up: number; dx: number; seed: number };
export type Skeleton = { sway: number; limbs: Limb[]; roots: Root[]; tufts: Tuft[]; knots: { up: number; at: number; born: number }[] };

const LIMBS = 18;
const TWIGS = 5;

/** Everything the tree will ever be, decided once by its seed. */
export function skeletonOf(seed: number): Skeleton {
  const r = rng(seed);
  const flip = r() < 0.5 ? 1 : -1;
  const offset = r();
  const limbs: Limb[] = [];
  for (let i = 0; i < LIMBS; i += 1) {
    const born = i === 0 ? 3 : Math.round(5 * Math.pow(i, 1.75) + r() * 6);
    // heights spread by the golden ratio: no two neighbours, no ladder of rungs
    const up = clamp(0.95 - 0.52 * ((i * 0.618 + offset * 0.2) % 1) + (r() - 0.5) * 0.07, 0.42, 0.97);
    const side = (i % 2 ? 1 : -1) * flip;
    const low = 1 - up;
    limbs.push({
      born,
      up,
      lean: side * (0.24 + low * 1.35 + r() * 0.36),
      reach: (0.17 + 0.17 * Math.sin(Math.PI * clamp((1.05 - up) / 0.78))) * (0.82 + r() * 0.3),
      bend: r() * 0.7 + 0.05,
      seed: 1 + Math.floor(r() * 1e9),
      twigs: Array.from({ length: TWIGS }, (_, j) => ({
        born: born + 16 + j * 32 + Math.round(r() * 18),
        // a low limb is bare near the trunk, so the branching stays in sight
        at: clamp((low > 0.38 ? 0.5 : 0.3) + (low > 0.38 ? 0.48 : 0.66) * ((j + 0.5) / TWIGS)),
        turn: (j % 2 ? 1 : -1) * (0.4 + r() * 0.55),
        reach: 0.34 + r() * 0.28,
        seed: 1 + Math.floor(r() * 1e9),
      })),
    });
  }
  limbs.forEach(keepInDome);
  const roots: Root[] = Array.from({ length: 13 }, (_, i) => ({
    born: Math.round(24 + i * i * 3.4 + r() * 8),
    side: ((i % 2 ? 1 : -1) * flip) as 1 | -1,
    slope: 0.04 + r() * 0.42,
    reach: 0.55 + r() * 0.6,
    wave: r() * 6,
  }));
  const tufts: Tuft[] = [
    [1, 0, 0], [1.02, 55, 0.02], [0.88, 105, 0.08], [0.9, 135, -0.09], [0.79, 200, -0.05],
    [0.81, 250, 0.06], [0.98, 320, 0.1], [0.97, 390, -0.11], [0.93, 470, 0.02],
  ].map(([up, born, dx]) => ({ up, born, dx: dx * flip, seed: 1 + Math.floor(r() * 1e9) }));
  const knots = [0.3, 0.46, 0.18].map((up, i) => ({ up: up + (r() - 0.5) * 0.06, at: 0.3 + r() * 0.35, born: 150 + i * 170 }));
  return { sway: (r() - 0.5) * 1.4, limbs, roots, tufts, knots };
}

/**
 * The crown's shape: how far to either side a limb leaving the trunk at `up`
 * may ever end, as a share of the tree's height. A dome, wide at its lower
 * limbs and closing towards the top, that a phone always shows whole.
 */
const domeAt = (up: number) => 0.242 - 0.12 * clamp((up - 0.55) / 0.42) ** 1.6;
/** And how high anything may end: highest in the middle, so the crown is round. */
const ceilingAt = (x: number) => 0.99 - 2.6 * x * x;

/** Shortens, for good, a limb or twig that would one day outgrow the dome: twigs first, so limbs keep their sweep. */
function keepInDome(limb: Limb) {
  const full = 240;
  const root = -limb.up * 0.86 * full;
  const side = domeAt(limb.up) * full;
  const fits = (x: number, y: number, room: number) => Math.abs(x) <= room && -(root + y) <= ceilingAt(x / full) * full;
  const shrink = (ok: () => boolean, cut: () => void) => {
    for (let i = 0; i < 40 && !ok(); i += 1) cut();
  };
  const points = () => curve(0, 0, limb.lean, full * limb.reach, limb.bend);
  shrink(() => {
    const [x, y] = points()[points().length - 1];
    return fits(x, y, side);
  }, () => (limb.reach *= 0.95));
  const line = points();
  for (const twig of limb.twigs) {
    const [x, y] = line[Math.floor(twig.at * (line.length - 1))];
    shrink(() => {
      const end = curve(x, y, limb.lean * 0.7 + twig.turn, full * limb.reach * twig.reach, 0.2);
      return fits(end[end.length - 1][0], end[end.length - 1][1], side + 5);
    }, () => (twig.reach *= 0.9));
  }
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

/** A tapering limb along its points, shaded across its width. */
function stroke(p: Pix, ox: number, oy: number, points: readonly Point[], w0: number, w1: number, cycles: number) {
  const last = points.length - 1 || 1;
  points.forEach(([x, y, nx, ny], i) => {
    const half = Math.max(0.5, (w0 + (w1 - w0) * (i / last)) / 2);
    for (let k = -half; k <= half; k += 0.5) {
      const facing = (nx * -0.6 + ny * -0.8) * (k / half);
      const tone = half < 0.9 ? 2 : facing > 0.6 ? 5 : facing > 0.2 ? 4 : facing > -0.25 ? 3 : facing > -0.65 ? 2 : 1;
      const px = Math.round(x + nx * k);
      const py = Math.round(y + ny * k);
      p.set(ox + px, oy + py, barkAt(cycles, px, py)[tone]);
    }
  });
}

/** Points along a limb leaving at `lean` from upright, that rises as it reaches out. */
function curve(x: number, y: number, lean: number, length: number, bend: number): Point[] {
  const n = Math.max(2, Math.ceil(length * 1.6));
  const points: Point[] = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const a = lean * (1 + 0.22 * Math.sin(t * Math.PI)) - Math.sign(lean) * bend * t * t;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    points.push([x, y, dy, -dx]);
    x += (dx * length) / n;
    y += (dy * length) / n;
  }
  return points;
}

/* ------------------------------------------------------------ the leaves */

type Cluster = { x: number; y: number; full: number; seed: number };

/** A leaf's colour: fresh green, then deeper, then the old tree's silvered teal, each leaf on its own day. */
function leafTone(level: number, cycles: number, own: number): ColorName {
  const age = cycles - own * 420;
  if (age > 330) return `fey${clamp(level, 0, 5)}`;
  if (age > -60 && cycles > 90 && level < 4) return `leaf${clamp(level - 1, 0, 5)}`;
  return `leaf${clamp(level, 0, 5)}`;
}

function leaves(p: Pix, ox: number, oy: number, clusters: Cluster[], height: number, cycles: number) {
  const size = 2.4 + height * 0.071;
  const middle = -height * 0.7;
  // from the top down: each mass is lit along its crown and shades the one below
  clusters.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const shade of [true, false]) {
    if (shade && cycles < 14) continue;
    for (const c of clusters) {
      const r = rng(c.seed);
      const radius = size * (0.4 + 0.6 * c.full) * (0.82 + r() * 0.36);
      const rx = radius * 1.34;
      const ry = radius * 0.72;
      const count = Math.round((cycles < 20 ? 3 : 5) + rx * ry * 0.6);
      for (let i = 0; i < count; i += 1) {
        // always the same draws in the same order, so a leaf keeps its place for life
        const angle = r() * Math.PI * 2;
        const out = Math.sqrt(r());
        const own = r();
        const kind = r();
        const born = r();
        if (born > 0.35 + 0.65 * c.full) continue;
        const nx = Math.cos(angle) * out;
        const ny = Math.sin(angle) * out;
        const x = Math.round(ox + c.x + nx * rx);
        const y = Math.round(oy + c.y + ny * ry);
        if (shade) {
          p.set(x + 1, y + 2, leafTone(0, cycles, own));
          p.set(x + 2, y + 2, leafTone(1, cycles, own));
          p.set(x + 1, y + 3, leafTone(0, cycles, own));
          continue;
        }
        const lit = -nx * 0.45 - ny * 0.95;
        if (lit < -0.62 && cycles > 30) continue; // the underside stays in the mass's own shade
        const overall = ((middle - c.y) / height) * 0.95 - (c.x / height) * 0.4;
        const level = Math.round(2.35 + lit * 2.05 + overall * 1.05 + (kind - 0.5) * 0.6);
        const tone = leafTone(cycles < 30 ? Math.max(3, level + 1) : level, cycles, own);
        p.set(x, y, tone);
        p.set(x + 1, y, tone);
        if (kind > 0.35 && cycles > 8) p.set(x, y + 1, leafTone(Math.max(0, level - 1), cycles, own));
        if (kind > 0.8) p.set(x + 1, y - 1, leafTone(level + 1, cycles, own));
        // blossoms from the first spring on, and in time leaves with a light of their own
        if (own < 0.022 && lit > -0.1 && cycles > 150 + kind * 900) {
          p.set(x, y, "white3");
          p.set(x + 1, y, "white2");
          p.set(x, y + 1, "blue4");
          p.set(x + 1, y + 1, "blue3");
        } else if (own > 0.978 && cycles > 380 + kind * 1500) {
          p.set(x, y, "wisp1");
          p.set(x + 1, y, "wisp0");
        }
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

/* -------------------------------------------------------------- the tree */

/** A young tree's first limbs come out in leaf at once; later ones start as buds. */
const youth = (born: number) => 0.1 + 0.28 * clamp(1 - born / 60);

/** Paints the tree with its foot at (ox, oy); returns the light it gives. */
export function drawTree(p: Pix, ox: number, oy: number, bones: Skeleton, growth: GrowthConfig, cycles: number): Light[] {
  const height = heightAt(growth, cycles);
  const girth = girthAt(growth, cycles);
  const stem = height * 0.86;
  const trunk = (up: number): [number, number] => {
    const lean = (u: number) => Math.sin(u * 3.3 + bones.sway) - Math.sin(bones.sway);
    return [lean(up) * stem * 0.026, -stem * up];
  };
  const clusters: Cluster[] = [];

  for (const root of bones.roots) {
    const a = ripeness(cycles, root.born, growth.ripen.root);
    if (a < 0.03) continue;
    const length = root.reach * (5 + girth * 1.7) * a;
    const n = Math.ceil(length * 2);
    const points: Point[] = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      return [root.side * (girth * 0.3 + length * t), -girth * 0.2 * (1 - t) ** 2 + length * t * root.slope * 0.42 + Math.sin(t * 5 + root.wave) * 1.2 * t, 0, -1];
    });
    stroke(p, ox, oy, points, Math.max(1, girth * 0.34 * a), 1, cycles);
  }

  const limbs = bones.limbs
    .filter((l) => l.born <= cycles)
    .map((l) => {
      const a = ripeness(cycles, l.born, growth.ripen.limb);
      const [x, y] = trunk(l.up);
      const length = height * l.reach * Math.pow(a, 0.62);
      return { l, a, length, points: curve(x, y, l.lean, length, l.bend) };
    });
  const drawLimb = ({ l, a, length, points }: (typeof limbs)[number]) => {
    const thick = Math.max(1, girth * (0.26 + (l.seed % 100) / 700) * (1.4 - l.up) * Math.pow(a, 0.8));
    for (const twig of l.twigs) {
      const t = ripeness(cycles, twig.born, growth.ripen.twig);
      if (!t) continue;
      const [x, y] = points[Math.floor(twig.at * (points.length - 1))];
      const line = curve(x, y, l.lean * 0.7 + twig.turn, length * twig.reach * Math.pow(t, 0.7), 0.2);
      stroke(p, ox, oy, line, Math.max(1, thick * 0.45 * t), 1, cycles);
      const end = line[line.length - 1];
      clusters.push({ x: end[0], y: end[1], full: t, seed: twig.seed });
    }
    stroke(p, ox, oy, points, thick, 1, cycles);
    const end = points[points.length - 1];
    clusters.push({ x: end[0], y: end[1], full: Math.max(youth(l.born), a), seed: l.seed });
  };
  // the trunk last: limbs leave from its sides, and never cross its face
  limbs.forEach(drawLimb);
  drawTrunk(p, ox, oy, trunk, stem, girth, bones, cycles);

  for (const tuft of bones.tufts) {
    if (cycles < tuft.born || (tuft.born === 0 && cycles < 4)) continue;
    const [x, y] = trunk(tuft.up);
    clusters.push({ x: x + tuft.dx * height, y, full: Math.max(youth(tuft.born) * 1.5, ripeness(cycles, tuft.born, 120)), seed: tuft.seed });
  }
  leaves(p, ox, oy, clusters, height, cycles);
  const [tx, ty] = trunk(1);
  sprout(p, Math.round(ox + tx), Math.round(oy + ty), cycles);

  // after dark, an old crown holds a little light of its own
  const glow = clamp((cycles - 300) / 600);
  if (!glow) return [];
  return clusters.filter((_, i) => i % 11 === 0).map((c) => ({ x: ox + c.x, y: oy + c.y, radius: 8 + height * 0.1, strength: 0.42 * glow, kind: "fey" as const }));
}

function drawTrunk(p: Pix, ox: number, oy: number, at: (up: number) => [number, number], stem: number, girth: number, bones: Skeleton, cycles: number) {
  const rows = Math.ceil(stem);
  for (let i = 0; i <= rows; i += 1) {
    const up = i / rows;
    const [cx, y] = at(up);
    const half = Math.max(0.5, (girth / 2) * (1 - 0.72 * Math.pow(up, 0.8)) * (1 + 0.8 * Math.pow(1 - up, 9)));
    for (let k = -half; k < half; k += 1) {
      const u = (k + half) / (2 * half);
      let tone = girth < 3 ? 3 : u < 0.06 ? 2 : u < 0.22 ? 5 : u < 0.48 ? 4 : u < 0.72 ? 3 : u < 0.9 ? 2 : 1;
      if (girth > 8) {
        // furrows that twist as they climb, each with a lit lip
        const s = Math.sin(u * (5 + girth * 0.4) + i * 0.055 + Math.sin(i / 13) * 0.9);
        const deep = clamp((girth - 8) / 8);
        if (Math.abs(s) < 0.1 + 0.08 * deep) tone = Math.max(0, tone - 2);
        else if (s > 0.18 && s < 0.34 && tone >= 2 && tone < 5) tone += 1;
      }
      const x = Math.round(cx + k);
      const py = Math.round(y);
      let colour = barkAt(cycles, x, py)[tone];
      // moss climbs the shaded foot of an old trunk
      const moss = clamp((cycles - 170) / 500) * 0.5 * (1 - up * 2.6) + (u > 0.55 ? 0.08 : -0.12);
      if (cycles > 170 && moss > bayer(x + 1, py) * 0.7 + bayer(Math.floor(x / 4), Math.floor(py / 4)) * 0.35) colour = tone > 3 ? "leaf4" : tone > 2 ? "leaf3" : "leaf1";
      p.set(ox + x, oy + py, colour);
    }
  }
  for (const knot of bones.knots) {
    const a = ripeness(cycles, knot.born, 160);
    if (a < 0.2) continue;
    const [cx, y] = at(knot.up);
    const half = (girth / 2) * (1 - 0.72 * Math.pow(knot.up, 0.8));
    const rx = Math.max(1, half * 0.2 * a);
    p.ellipse(ox + cx - half + knot.at * 2 * half, oy + y, rx, rx * 1.5, (_x, _y, nx, ny) => (Math.hypot(nx, ny) < 0.55 ? "bark0" : nx + ny < -0.3 ? "wood3" : "bark1"));
  }
  // in great age, a slow light under the bark: bark by day, alive after dark
  for (let v = 0; v < 3; v += 1) {
    const a = ripeness(cycles, 560 + v * 260, 400);
    if (a < 0.03) continue;
    const top = Math.floor(rows * 0.62 * a);
    for (let i = 2; i < top; i += 1) {
      const up = i / rows;
      const [cx, y] = at(up);
      const half = (girth / 2) * (1 - 0.72 * Math.pow(up, 0.8));
      const x = cx + half * ((v - 1) * 0.55 + Math.sin(i / 9 + v * 2) * 0.16);
      if ((i + v * 5) % 13 < 10) p.set(ox + x, oy + y, i % 5 === 0 ? "vein1" : "vein0");
    }
  }
}
