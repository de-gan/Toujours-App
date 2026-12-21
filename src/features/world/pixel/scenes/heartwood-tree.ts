/**
 * The Heartwood itself, in pixel art (migration phase 3): five stages, each
 * its own structure, drawn from the same geometry as the SVG it replaces
 * (scene/heartwood.ts: TREE, TREE_ANCHORS; one art pixel = 4 scene units).
 *
 * What changes from stage to stage, besides size:
 *   1 a sapling: a leader, two twigs, a handful of fresh leaves;
 *   2 a young tree: forked limbs, first roots, bright young greens;
 *   3 a spreading crown over a knotted trunk, deeper greens, the first
 *     silvered leaves, roots reaching into the clearing;
 *   4 low sweeping limbs on buttress roots, old grey bark, the Heartwood's
 *     own silvered foliage (`fey`), moss on the roots, ferns at its feet;
 *   5 ancient and asymmetric: a great drooping limb hung with fronds, an
 *     arching root, a hollow with a light far inside, glow-caps on the roots,
 *     a golden crown.
 *
 * Milestones that change the tree within its stage are drawn here (a second
 * branch, reaching branches, a nest, ribbons, lanterns, hollows, rare
 * blossoms, veins of light, starlit roots), and so are today's lights left
 * on the bark. Light from the upper left; no outline (it is foliage and a
 * set piece, guide §8). Rendering only: the stage and the milestones are the
 * database's.
 */
import type { HeartwoodMilestoneId, HeartwoodStage } from "../../constants";
import { TREE, TREE_ANCHORS } from "../../scene/heartwood";
import { NAMES, idx, type ColorName } from "../palette";
import { Pix, bayer, noise2, rng } from "../pix";
import { trim, type Animation, type Art, type Light } from "../scene";

/** Scene units → art pixels. */
const a = (n: number) => n / 4;

/** A limb in scene units, as the SVG had it: from, to, full width at each end, bend. */
type Limb = readonly [x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, bend?: number];
type Clump = readonly [x: number, y: number, r: number];

type Form = {
  trunk: Limb;
  roots: Limb[];
  limbs: Limb[];
  extra?: { milestone: HeartwoodMilestoneId; limbs: Limb[]; clumps: Clump[] };
  clumps: Clump[];
  twigs: Limb[];
  grooves: number;
  shadow: { rx: number; ry: number };
};

const X = TREE.cx;
const B = TREE.base;

const FORMS: Record<HeartwoodStage, Form> = {
  1: {
    trunk: [X, B, X + 4, 488, 15, 6, 3],
    roots: [
      [X - 6, B - 2, X - 30, B + 6, 6, 2, 2],
      [X + 6, B - 2, X + 30, B + 5, 6, 2, -2],
    ],
    limbs: [[X + 2, 562, X + 46, 520, 5, 2, -4]],
    extra: { milestone: "second-branch", limbs: [[X, 590, X - 48, 554, 5, 2, 5]], clumps: [[X - 52, 546, 17], [X - 34, 536, 12]] },
    clumps: [[X + 6, 474, 24], [X - 16, 494, 16], [X + 28, 492, 17], [X + 48, 514, 16], [X + 12, 452, 14]],
    twigs: [[X + 4, 500, X - 6, 470, 2, 1], [X + 30, 530, X + 58, 528, 2, 1]],
    grooves: 0,
    shadow: { rx: 46, ry: 7 },
  },
  2: {
    trunk: [X, B, X + 6, 470, 34, 15, -6],
    roots: [
      [X - 14, B - 4, X - 70, B + 14, 12, 3, 4],
      [X + 14, B - 4, X + 72, B + 12, 12, 3, -4],
      [X - 4, B - 2, X - 30, B + 22, 9, 2],
      [X + 6, B - 2, X + 42, B + 20, 8, 2],
    ],
    limbs: [
      [X, 540, X - 86, 456, 12, 4, 8],
      [X + 6, 510, X + 98, 440, 11, 4, -8],
      [X + 4, 480, X - 56, 388, 9, 3, 6],
      [X + 6, 476, X + 30, 350, 12, 4, -4],
      [X + 8, 490, X + 72, 396, 8, 3],
    ],
    extra: {
      milestone: "reaching-branches",
      limbs: [
        [X - 4, 575, X - 136, 500, 10, 3, 10],
        [X + 8, 560, X + 148, 486, 9, 3, -10],
      ],
      clumps: [[X - 138, 490, 32], [X + 150, 478, 30], [X - 110, 474, 22], [X + 130, 458, 22]],
    },
    clumps: [
      [X - 86, 446, 40], [X - 52, 380, 44], [X, 350, 40], [X + 36, 340, 46], [X + 84, 384, 42],
      [X + 102, 436, 38], [X - 28, 414, 34], [X + 50, 420, 32], [X + 10, 392, 30], [X - 100, 410, 26],
    ],
    twigs: [[X - 86, 456, X - 116, 446, 2, 1], [X + 98, 440, X + 126, 430, 2, 1]],
    grooves: 1,
    shadow: { rx: 96, ry: 12 },
  },
  3: {
    trunk: [X, B, X + 8, 430, 64, 30, -8],
    roots: [
      [X - 24, B - 10, X - 110, B + 18, 22, 4, 6],
      [X + 24, B - 10, X + 112, B + 16, 22, 4, -6],
      [X - 10, B - 4, X - 56, B + 34, 14, 3],
      [X + 12, B - 4, X + 60, B + 36, 14, 3],
      [X - 30, B - 14, X - 150, B, 12, 2, 8],
      [X + 30, B - 14, X + 148, B - 2, 12, 2, -8],
    ],
    limbs: [
      [X, 470, X - 150, 370, 26, 8, 14],
      [X + 12, 460, X + 160, 360, 24, 8, -14],
      [X + 4, 440, X - 40, 250, 20, 6, 8],
      [X + 10, 436, X + 80, 240, 20, 6, -8],
      [X - 100, 400, X - 210, 360, 10, 3],
      [X + 130, 380, X + 240, 350, 10, 3],
      [X - 10, 520, X - 170, 450, 12, 3, 10],
    ],
    clumps: [
      [600, 350, 52], [650, 300, 60], [720, 250, 66], [800, 226, 70], [880, 240, 66], [952, 292, 60], [1010, 344, 50],
      [560, 392, 36], [1050, 386, 36], [700, 330, 56], [800, 300, 60], [900, 330, 56], [760, 382, 44], [850, 386, 44],
      [640, 412, 34], [960, 412, 34], [800, 184, 44], [700, 208, 38], [900, 202, 40],
    ],
    twigs: [[X - 170, 450, X - 196, 446, 3, 1], [X + 240, 350, X + 262, 342, 3, 1]],
    grooves: 2,
    shadow: { rx: 170, ry: 18 },
  },
  4: {
    trunk: [X, B + 2, X + 12, 400, 104, 44, -10],
    roots: [
      [X - 36, B - 10, X - 160, B + 26, 36, 6, 8],
      [X + 36, B - 10, X + 162, B + 24, 36, 6, -8],
      [X - 20, B - 4, X - 76, B + 50, 22, 4],
      [X + 22, B - 4, X + 80, B + 52, 22, 4],
      [X - 48, B - 20, X - 240, B + 2, 18, 3, 12],
      [X + 48, B - 20, X + 246, B, 18, 3, -12],
      [X, B - 2, X + 6, B + 40, 16, 3],
    ],
    limbs: [
      [X - 10, 470, X - 260, 382, 38, 10, 26],
      [X + 20, 460, X + 280, 376, 34, 10, -24],
      [X + 4, 420, X - 100, 200, 30, 8, 12],
      [X + 16, 414, X + 130, 190, 30, 8, -12],
      [X, 410, X + 6, 120, 26, 6],
      [X - 140, 330, X - 280, 290, 12, 3],
      [X + 180, 300, X + 310, 270, 12, 3],
      [X - 80, 280, X - 200, 200, 12, 3],
      [X + 100, 260, X + 210, 180, 12, 3],
    ],
    clumps: [
      [470, 330, 50], [540, 280, 64], [610, 220, 74], [690, 170, 80], [780, 140, 84], [870, 150, 80], [950, 190, 76],
      [1030, 250, 66], [1110, 310, 52], [520, 360, 40], [1080, 350, 42], [640, 280, 70], [740, 240, 74], [840, 230, 74],
      [940, 270, 70], [700, 330, 56], [900, 340, 56], [800, 318, 50], [600, 360, 36], [1000, 370, 36], [760, 92, 50],
      [860, 98, 48], [660, 112, 44], [960, 122, 44],
    ],
    twigs: [[X - 260, 382, X - 296, 392, 4, 1], [X + 280, 376, X + 316, 388, 4, 1]],
    grooves: 3,
    shadow: { rx: 250, ry: 22 },
  },
  5: {
    trunk: [X, B + 4, X + 16, 380, 152, 60, -12],
    roots: [
      [X - 54, B - 10, X - 200, B + 40, 50, 8, 12],
      [X + 54, B - 10, X + 250, B + 34, 50, 8, -14],
      [X - 30, B - 2, X - 110, B + 66, 30, 5],
      [X + 30, B - 2, X + 112, B + 68, 30, 5],
      [X - 70, B - 24, X - 250, B + 8, 26, 4, 14],
      [X + 70, B - 24, X + 310, B + 2, 26, 4, -16],
      [X, B, X - 10, B + 62, 22, 4],
      // the arching root, to the right
      [X + 100, B + 12, X + 155, B - 22, 14, 10, -6],
      [X + 155, B - 22, X + 212, B + 22, 10, 5, -6],
    ],
    limbs: [
      // the great limb, sweeping left and drooping
      [X - 10, 450, X - 240, 330, 48, 20, 30],
      [X - 240, 330, X - 440, 360, 20, 7, 30],
      [X + 30, 430, X + 300, 330, 44, 12, -28],
      [X + 300, 330, X + 420, 300, 12, 4],
      [X + 6, 400, X - 120, 160, 36, 10, 14],
      [X + 22, 396, X + 160, 140, 36, 10, -14],
      [X + 12, 390, X + 20, 70, 30, 8],
      [X - 150, 260, X - 280, 200, 14, 4],
      [X + 190, 220, X + 330, 170, 14, 4],
      [X - 80, 200, X - 160, 90, 12, 3],
      [X + 130, 180, X + 200, 80, 12, 3],
    ],
    clumps: [
      [380, 330, 40], [440, 300, 54], [510, 250, 66], [580, 190, 78], [660, 140, 84], [750, 100, 88], [850, 96, 88],
      [940, 130, 84], [1020, 180, 76], [1090, 240, 64], [1160, 290, 50], [1220, 310, 36], [560, 290, 64], [650, 240, 76],
      [750, 210, 80], [850, 206, 80], [950, 236, 76], [1040, 290, 60], [700, 300, 60], [880, 300, 62], [790, 280, 56],
      [620, 340, 40], [980, 350, 44], [700, 52, 44], [800, 36, 48], [900, 44, 46], [600, 84, 44], [1000, 84, 44],
    ],
    twigs: [[X + 420, 300, X + 452, 296, 4, 1]],
    grooves: 4,
    shadow: { rx: 330, ry: 26 },
  },
};

/* ------------------------------------------------------------- the look */

/** Bark ages: young brown wood, then the old tree's grey-violet bark. */
const BARK: Record<HeartwoodStage, readonly ColorName[]> = {
  1: ["wood1", "wood2", "wood3", "wood4", "wood5"],
  2: ["wood0", "wood1", "wood2", "wood3", "wood4"],
  3: ["bark1", "wood1", "wood2", "wood3", "bark4"],
  4: ["bark0", "bark1", "bark2", "bark3", "bark4"],
  5: ["bark0", "bark1", "bark2", "bark3", "bark5"],
};

/** Leaves age too: fresh greens, deeper greens, then the Heartwood's own silvered leaves. */
const CROWN: Record<HeartwoodStage, { back: readonly ColorName[]; front: readonly ColorName[]; sprinkle: [ColorName, ColorName] }> = {
  1: { back: ["leaf2", "leaf3"], front: ["leaf2", "leaf3", "leaf4", "leaf5"], sprinkle: ["leaf5", "grass5"] },
  2: { back: ["leaf1", "leaf2"], front: ["leaf2", "leaf3", "leaf4", "leaf5"], sprinkle: ["leaf5", "grass5"] },
  3: { back: ["leaf0", "leaf1"], front: ["leaf1", "leaf2", "leaf3", "leaf4"], sprinkle: ["fey4", "leaf5"] },
  4: { back: ["fey0", "fey1"], front: ["fey1", "fey2", "fey3", "fey4"], sprinkle: ["fey5", "fey4"] },
  5: { back: ["fey0", "fey1"], front: ["fey1", "fey2", "fey3", "fey4", "fey5"], sprinkle: ["fey5", "fey4"] },
};

/* --------------------------------------------------------- the drawing */

/** Every pixel a limb covers, with where across it lies (the same walk draws it and finds its top). */
function walk([x0, y0, x1, y1, w0, w1, bend = 0]: Limb, visit: (x: number, y: number, across: number, facing: number) => void) {
  const ax = a(x0), ay = a(y0), bx = a(x1), by = a(y1);
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const steps = Math.ceil(len * 2);
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const curve = Math.sin(t * Math.PI) * a(bend) * 0.5;
    const cx = ax + (bx - ax) * t + nx * curve;
    const cy = ay + (by - ay) * t + ny * curve;
    const half = Math.max(0.5, a(w0 + (w1 - w0) * t) / 2);
    for (let k = -half; k <= half; k += 0.5) {
      visit(Math.round(cx + nx * k), Math.round(cy + ny * k), k / half, (nx * -0.6 + ny * -0.8) * Math.sign(k || 1));
    }
  }
}

/** A tapered limb (or root, or the trunk), shaded across its width, lit from the upper left. */
function limb(p: Pix, l: Limb, bark: readonly ColorName[]) {
  walk(l, (x, y, across, facing) => {
    const u = Math.abs(across);
    let tone = facing > 0.15 ? (u > 0.5 ? 3 : 2) : u > 0.55 ? 1 : 2;
    if (facing > 0.15 && u > 0.82) tone = 4;
    if (facing <= 0.15 && u > 0.9) tone = 0;
    p.set(x, y, bark[tone]);
  });
}

/** How much the trunk flares into buttresses at its foot, by stage. */
const FLARE: Record<HeartwoodStage, number> = { 1: 0, 2: 0.2, 3: 0.45, 4: 0.75, 5: 1 };
/** And how much stouter the old tree's trunk is than its young geometry. */
const GIRTH: Record<HeartwoodStage, number> = { 1: 1, 2: 1, 3: 1.06, 4: 1.18, 5: 1.32 };

/** The trunk's centre and half-width (art pixels) in a row. */
function trunkRow(f: Form, stage: HeartwoodStage, y: number) {
  const [x0, y0, x1, y1, w0, w1, bend = 0] = f.trunk;
  const top = a(y1);
  const base = a(y0);
  const t = Math.max(0, Math.min(1, (y - top) / (base - top))); // 0 at the top, 1 at the foot
  const cx = a(x1 + (x0 - x1) * t) + Math.sin(t * Math.PI) * a(bend) * 0.5;
  const half = (a(w1 + (w0 - w1) * t) / 2) * GIRTH[stage] * (1 + FLARE[stage] * t ** 4 * 1.1);
  return { cx, half, t };
}

/**
 * The trunk: shaded across its width (lit from the upper left), flaring into
 * buttresses at the foot as it ages, furrowed with old bark that twists a
 * little as it climbs.
 */
function trunk(p: Pix, f: Form, stage: HeartwoodStage, bark: readonly ColorName[]) {
  const [, y0, , y1] = f.trunk;
  const top = Math.round(a(y1));
  const base = Math.round(a(y0));
  const furrows = 6 + f.grooves * 5;
  for (let y = top; y <= base; y += 1) {
    const { cx, half } = trunkRow(f, stage, y);
    const left = cx - half;
    for (let x = Math.round(left); x <= Math.round(cx + half); x += 1) {
      const u = (x + 0.5 - left) / (2 * half);
      let tone = u < 0.06 ? 1 : u < 0.2 ? 4 : u < 0.46 ? 3 : u < 0.76 ? 2 : u < 0.92 ? 1 : 0;
      if (f.grooves) {
        const s = Math.sin(u * furrows + y * 0.07 + Math.sin(y / 11) * 0.9);
        if (Math.abs(s) < 0.13) tone = Math.max(0, tone - 2);
        else if (s > 0.13 && s < 0.3 && tone >= 2 && tone < 4) tone += 1; // the furrow's lit lip
      }
      p.set(x, y, bark[tone]);
    }
  }
  const [x0, , x1, , w0, w1] = f.trunk;
  // old silvered bark catching the light on the upper left of the trunk
  if (stage >= 4) {
    walk([x0 - w0 * 0.28, y0 - 30, x1 - w1 * 0.3, y1 + 30, w0 * 0.05, w1 * 0.04, f.trunk[6]], (x, y) => {
      if ((x + y) % 9 !== 0) p.set(x, y, bark[4]);
    });
  }
  // a knot where an old branch fell
  if (stage >= 3) {
    const kx = Math.round(a(X + 14));
    const ky = Math.round(a(560));
    const r = stage === 3 ? 1.6 : 2.4;
    p.ellipse(kx, ky, r, r * 1.3, (_x, _y, nx, ny) => (Math.hypot(nx, ny) < 0.5 ? bark[0] : nx < 0 && ny < 0 ? bark[3] : bark[1]));
  }
}

/**
 * The crown's masses widen and flatten as the tree ages, from a sapling's
 * round tufts to the old tree's broad, layered shelves of leaves.
 */
const SHELF: Record<HeartwoodStage, { wide: number; tall: number }> = {
  1: { wide: 0.92, tall: 0.84 },
  2: { wide: 1.04, tall: 0.78 },
  3: { wide: 1.16, tall: 0.7 },
  4: { wide: 1.28, tall: 0.64 },
  5: { wide: 1.36, tall: 0.6 },
};

/**
 * One mass of leaves: lit along its crown, its edge broken into leafy
 * scallops, and its underside falling into shade, so that each mass drawn
 * below another reads as a shelf with a shadow over it.
 */
function shelf(p: Pix, cx: number, cy: number, rx: number, ry: number, ramp: readonly ColorName[], seed: number) {
  const r = rng(seed);
  const n = noise2(seed);
  const jag = Array.from({ length: 30 }, () => 0.84 + r() * 0.17);
  const last = ramp.length - 1;
  p.ellipse(cx, cy, rx, ry, (x, y, nx, ny) => {
    const ang = Math.atan2(ny, nx);
    const edge = jag[Math.floor(((ang + Math.PI) / (2 * Math.PI)) * 30) % 30] + (n(x / 2.2, y / 2.2) - 0.5) * 0.16;
    const d = Math.hypot(nx, ny);
    if (d > edge) return null;
    if (ny > 0.42 && d > edge * 0.55) return ramp[0];
    const l = (-nx * 0.4 - ny * 0.92) * 0.5 + 0.5 - d * 0.16 + (n(x / 4, y / 3) - 0.5) * 0.18;
    const t = l + (bayer(x, y) - 0.5) * 0.1;
    return ramp[Math.max(0, Math.min(last, Math.floor(t * ramp.length)))];
  });
}

/** A ramp colour one step lighter or darker (the same colour at the ends). */
function step(c: ColorName | undefined, by: number): ColorName | undefined {
  const m = c && /^(fey|leaf)(\d)$/.exec(c);
  if (!m) return undefined;
  return `${m[1]}${Math.max(0, Math.min(5, Number(m[2]) + by))}` as ColorName;
}

/**
 * A crown: a dark mass behind everything, then the shelves from the top
 * down, then leaf marks: small bright clusters on the lit sides and dark
 * notches in the shade, never single-pixel noise.
 */
function crown(p: Pix, clumps: readonly Clump[], stage: HeartwoodStage, seed: number) {
  const tone = CROWN[stage];
  const { wide, tall } = SHELF[stage];
  const sorted = [...clumps].sort((m, n) => m[1] - n[1]);
  sorted.forEach(([x, y, r], i) => p.clump(a(x + r * 0.06), a(y + r * 0.16), a(r) * wide * 1.04, a(r) * tall * 1.12, tone.back, seed + i));
  sorted.forEach(([x, y, r], i) => shelf(p, a(x), a(y), a(r) * wide * 0.9, a(r) * tall, tone.front, seed + 50 + i));
  const r = rng(seed + 99);
  const area = sorted.reduce((s, [, , rr]) => s + a(rr) ** 2 * wide, 0);
  const bright = new Set(tone.front.slice(-2).map((n) => idx(n)));
  const shade = new Set(tone.front.slice(0, 2).map((n) => idx(n)));
  for (let i = 0; i < area * 0.42; i += 1) {
    const [cx, cy, cr] = sorted[Math.floor(r() * sorted.length)];
    const x = Math.round(a(cx) + (r() - 0.5) * a(cr) * 1.8 * wide);
    const y = Math.round(a(cy) + (r() - 0.6) * a(cr) * 1.3 * tall);
    const c = p.get(x, y);
    if (bright.has(c)) {
      p.set(x, y, tone.sprinkle[0]);
      if (r() < 0.6) p.set(x + 1, y, tone.sprinkle[1]);
      const below = step(nameOf(p.get(x, y + 1)), -1);
      if (below) p.set(x, y + 1, below);
    } else if (shade.has(c) && r() < 0.5) {
      const d = step(nameOf(c), -1);
      if (d) {
        p.set(x, y, d);
        p.set(x + 1, y + 1, d);
      }
    } else if (r() < 0.35) {
      const l = step(nameOf(c), 1);
      if (l && p.get(x - 1, y) === c && p.get(x + 1, y) === c) {
        p.set(x, y, l);
        p.set(x - 1, y + 1, l);
      }
    }
  }
}

/**
 * Glowing leaves (night-glow): some of the crown's brightest leaves are the
 * Grove's own light, a silver-green by day (between fey4 and fey5) that
 * glows softly after dark. Sparse, on the lit side of each clump.
 */
function glowLeaves(p: Pix, clumps: readonly Clump[], stage: HeartwoodStage, L: Light[]) {
  const r = rng(808 + stage);
  const bright = new Set(CROWN[stage].front.slice(-2).map((n) => idx(n)));
  const share = stage === 3 ? 0.025 : stage === 4 ? 0.04 : 0.05;
  for (const [cx, cy, cr] of clumps) {
    for (let i = 0; i < a(cr) ** 2 * share; i += 1) {
      const x = Math.round(a(cx) + (r() - 0.55) * a(cr) * 1.5);
      const y = Math.round(a(cy) + (r() - 0.7) * a(cr) * 1.3);
      if (!bright.has(p.get(x, y))) continue;
      p.set(x, y, r() < 0.8 ? "wisp0" : "wisp1");
    }
  }
  // the crown's own light after dark: a few soft pools, never a halo
  const big = [...clumps].sort((m, n) => n[2] - m[2]).slice(0, stage === 3 ? 2 : stage === 4 ? 4 : 5);
  for (const [cx, cy, cr] of big) L.push({ x: a(cx), y: a(cy), radius: a(cr) * 1.1, strength: 0.4, kind: "fey" });
}

/** The fifth stage's crown catches the light like gold: gold leaves on the upper clumps. */
function goldLeaves(p: Pix, clumps: readonly Clump[]) {
  const r = rng(515);
  for (const [cx, cy, cr] of clumps) {
    if (cy > 200) continue;
    for (let i = 0; i < a(cr) * 0.7; i += 1) {
      const x = Math.round(a(cx) + (r() - 0.6) * a(cr) * 1.4);
      const y = Math.round(a(cy) + (r() - 0.75) * a(cr));
      const c = nameOf(p.get(x, y));
      if (!c?.startsWith("fey") || c === "fey0") continue;
      p.set(x, y, r() < 0.55 ? "gold3" : "gold4");
      if (r() < 0.35) p.set(x + 1, y + 1, "gold2");
    }
  }
}

/** Fronds hanging from the great limb (fifth stage). */
function fronds(p: Pix) {
  const strands: [number, number, number][] = [
    [372, 352, 96], [398, 344, 118], [424, 336, 84], [452, 326, 128], [480, 318, 98], [508, 312, 74], [536, 306, 108],
  ];
  for (const [sx, sy, len] of strands) {
    const x0 = Math.round(a(sx));
    const y0 = Math.round(a(sy));
    const n = Math.round(a(len));
    for (let k = 0; k <= n; k += 1) {
      const x = x0 + Math.round(Math.sin(k / 6) * 0.8);
      const y = y0 + k;
      p.set(x, y, k % 3 === 0 ? "fey4" : k % 3 === 1 ? "fey3" : "fey2");
      if (k % 3 === 0 && k > 1) p.set(x - 1, y, "fey2");
      if (k % 3 === 1 && k > 2) p.set(x + 1, y, "fey3");
    }
  }
}

function rootMoss(p: Pix, f: Form) {
  for (const root of f.roots) {
    walk(root, (x, y, across, facing) => {
      if (facing > 0.15 && Math.abs(across) > 0.7 && bayer(x, y) < 0.55) p.set(x, y, (x + y) % 3 ? "fey4" : "fey3");
    });
  }
}

/** Moss along the lit top of the great limbs (from the fourth stage), and a lip of moss where each root dives into the ground. */
function limbMoss(p: Pix, f: Form, stage: HeartwoodStage) {
  for (const l of f.limbs.slice(0, stage === 5 ? 4 : 2)) {
    walk(l, (x, y, across, facing) => {
      if (facing > 0.15 && Math.abs(across) > 0.78 && bayer(x, y) < 0.5) p.set(x, y, (x * 3 + y) % 4 ? "fey3" : "fey4");
    });
  }
  for (const [, , rx, ry, , w1] of f.roots) {
    const w = Math.max(2.5, a(w1) * 1.2);
    p.ellipse(a(rx), a(ry) + 0.5, w, 1.6, (_x, _y, _nx, ny) => (ny < 0 ? "fey4" : "fey2"));
  }
}

/**
 * Veins of light in the bark (night-glow): long, unbroken, wandering lines
 * from the roots up the trunk, bark-coloured by day and a slow living light
 * after dark (`k` brightens them). More of them as the tree ages; at the
 * fifth stage they run out along the great roots too.
 */
function veins(p: Pix, f: Form, stage: HeartwoodStage, k: 0 | 1, L: Light[]) {
  const c: ColorName = k ? "vein1" : "vein0";
  const [, y0, , y1] = f.trunk;
  const top = Math.round(a(y1)) + 2;
  const base = Math.round(a(y0)) - 1;
  const n = stage === 3 ? 2 : stage === 4 ? 3 : 5;
  for (let g = 0; g < n; g += 1) {
    const u = ((g + 0.5) / n - 0.5) * 1.25;
    const stop = top + Math.round((base - top) * (g % 2 ? 0.28 : 0.04));
    let prev: [number, number] | null = null;
    for (let y = base; y >= stop; y -= 2) {
      const { cx, half } = trunkRow(f, stage, y);
      const x = Math.round(cx + u * half * 0.82 + Math.sin(y / 7 + g * 1.9) * 1.4);
      if (prev) p.line(prev[0], prev[1], x, y, c);
      prev = [x, y];
    }
    if (k === 0) {
      for (const at of stage === 5 ? [0.4] : [0.25, 0.65]) {
        const y = base - (base - stop) * at;
        const { cx, half } = trunkRow(f, stage, y);
        L.push({ x: cx + u * half * 0.82, y, radius: 16, strength: 0.5, kind: "fey" });
      }
    }
  }
  if (stage === 5) {
    for (const root of f.roots.slice(0, 2)) {
      walk(root, (x, y, across) => {
        if (Math.abs(across) < 0.1) p.set(x, y, c);
      });
      if (k === 0) L.push({ x: a((root[0] + root[2]) / 2), y: a((root[1] + root[3]) / 2), radius: 14, strength: 0.5, kind: "fey" });
    }
  }
}

/**
 * Strands hanging from the crown's underside: a few leafy tendrils on the
 * third stage, curtains of silvered fronds on the old tree, some of them
 * tipped with the Grove's own light at the fifth.
 */
function hangers(p: Pix, f: Form, stage: HeartwoodStage, box: { cx: number; cy: number; rx: number; ry: number }) {
  const tone = CROWN[stage];
  const crownSet = new Set([...tone.back, ...tone.front, ...tone.sprinkle, "gold2", "gold3", "gold4"].map((n) => idx(n as ColorName)));
  const r = rng(620 + stage);
  const count = stage === 3 ? 12 : stage === 4 ? 34 : 60;
  const reach = stage === 3 ? 5 : stage === 4 ? 11 : 16;
  const [a1, b1] = stage === 3 ? ["leaf1", "leaf2"] as const : ["fey2", "fey3"] as const;
  const x0 = a(box.cx - box.rx * 1.25);
  const x1 = a(box.cx + box.rx * 1.25);
  const clear = trunkRow(f, stage, a(f.trunk[3])).half + 3;
  for (let i = 0; i < count; i += 1) {
    const x = Math.round(x0 + r() * (x1 - x0));
    if (Math.abs(x - a(X)) < clear) continue;
    let y = Math.round(a(box.cy + box.ry * 1.6));
    const stopAt = Math.round(a(box.cy - box.ry));
    while (y > stopAt && !crownSet.has(p.get(x, y))) y -= 1;
    if (y <= stopAt) continue;
    const len = 3 + Math.round(r() * reach);
    const lit = stage === 5 && r() < 0.22;
    for (let j = 1; j <= len; j += 1) {
      const sx = x + (j > len * 0.55 ? 1 : 0);
      p.set(sx, y + j, j === len ? (lit ? "wisp1" : stage === 3 ? "leaf3" : "fey4") : j % 2 ? b1 : a1);
      if (j % 3 === 2 && j < len - 1 && r() < 0.5) p.set(sx - 1, y + j, a1);
    }
  }
}

/** Wisps resting in the old crown: small crosses of the Grove's light, soft pools after dark. */
function crownWisps(p: Pix, clumps: readonly Clump[], stage: HeartwoodStage, k: 0 | 1, L: Light[]) {
  const SHAPE = SHELF[stage];
  const low = [...clumps].sort((m, n) => n[1] - m[1]);
  const picks = low.filter((_, i) => i % 3 === 1).slice(0, stage === 4 ? 3 : 6);
  picks.forEach(([cx, cy, cr], i) => {
    const x = Math.round(a(cx) + (i % 2 ? 0.35 : -0.3) * a(cr) * SHAPE.wide);
    const y = Math.round(a(cy) + a(cr) * SHAPE.tall * 0.55);
    const on = (i + k) % 2 === 0;
    p.set(x, y, on ? "wisp2" : "wisp1");
    p.set(x - 1, y, "wisp1");
    p.set(x + 1, y, "wisp1");
    p.set(x, y - 1, on ? "wisp1" : "wisp0");
    p.set(x, y + 1, "wisp0");
    if (k === 0) L.push({ x, y, radius: 18, strength: 0.75, kind: "fey" });
  });
}

/** Small ferns at the tree's feet (from the fourth stage). */
function fern(p: Pix, cx: number, base: number, size: number, flip = false) {
  for (let i = -2; i <= 2; i += 1) {
    const len = Math.round((7 - Math.abs(i)) * size);
    for (let k = 0; k < len; k += 1) {
      const x = Math.round(cx + (flip ? -1 : 1) * i * k * 0.45);
      const y = Math.round(base - k + (k * k) / (len * 1.9));
      p.set(x, y, k % 2 ? "fey3" : "fey4");
      if (k % 2 === 0 && k > 1) p.set(x + Math.sign(i || 1), y + 1, "fey2");
    }
  }
}

/** Glow-caps: the Grove's own mushrooms, pale by day, lit after dark. */
function glowCaps(p: Pix, x: number, base: number, lights: Light[]) {
  p.vline(x + 1, base - 1, base, "cream0");
  p.hline(x, x + 2, base - 2, "wisp1");
  p.set(x + 1, base - 3, "wisp2");
  p.set(x + 2, base - 2, "wisp0");
  p.set(x + 4, base, "cream0");
  p.hline(x + 3, x + 5, base - 1, "wisp1");
  p.set(x + 3, base - 1, "wisp2");
  lights.push({ x: x + 2, y: base - 2, radius: 9, strength: 0.7, kind: "fey" });
}

/** A small round nest of twigs; two birds' heads over its rim. `peek`: they duck down. */
function nest(p: Pix, x: number, y: number, peek: boolean) {
  p.ellipse(x, y + 1, 6, 2.5, (_x, _y, _nx, ny) => (ny < -0.2 ? "wood4" : ny < 0.4 ? "wood2" : "wood1"));
  for (let i = -5; i <= 5; i += 2) p.set(x + i, y, "wood5");
  p.line(x - 4, y + 2, x + 3, y + 1, "wood1");
  if (!peek) {
    // a brown head and a robin-red one
    p.rect(x - 3, y - 2, 2, 2, "wood3");
    p.set(x - 4, y - 1, "gold3");
    p.set(x - 3, y - 2, "ink1");
    p.rect(x + 1, y - 2, 2, 2, "brick3");
    p.set(x + 3, y - 1, "gold3");
    p.set(x + 2, y - 2, "ink1");
  } else {
    p.rect(x - 3, y - 1, 2, 1, "wood3");
    p.rect(x + 1, y - 1, 2, 1, "brick3");
  }
}

/** Ribbons tied to a branch, one for each colour; `k` sways them a pixel. */
function ribbons(p: Pix, x: number, y: number, k: number) {
  const colours: ColorName[] = ["rose3", "butter2", "blue3", "rose4"];
  p.hline(x - 1, x + 8, y, "rose2");
  colours.forEach((c, i) => {
    const rx = x + i * 2 + 1;
    const len = 9 + (i % 2) * 2;
    for (let j = 1; j <= len; j += 1) p.set(rx + (j > len / 2 ? ((i + k) % 2 ? 1 : 0) : 0), y + j, c);
  });
}

/** A lantern on a short cord, lit warm (its glass is emissive: pale by day). */
function lantern(p: Pix, x: number, y: number, lights: Light[]) {
  const top = y - 6;
  p.vline(x, top, y - 3, "ink2");
  p.hline(x - 2, x + 2, y - 2, "gold1");
  p.rect(x - 2, y - 1, 5, 5, "gold1");
  p.rect(x - 1, y - 1, 3, 4, "lamp1");
  p.set(x - 1, y - 1, "lamp2");
  p.hline(x - 1, x + 1, y + 4, "gold1");
  lights.push({ x, y: y + 1, radius: 26, strength: 1, kind: "warm" });
}

/** A hollow high in the branches, a glint kept inside. */
function hollow(p: Pix, x: number, y: number, bark: readonly ColorName[], lights: Light[]) {
  p.ellipse(x, y, 2.2, 3.2, (_x, _y, nx, ny) => (ny < -0.7 ? bark[3] : Math.hypot(nx, ny) < 0.7 ? "ink0" : "ink1"));
  p.set(x + 1, y + 1, "lamp2");
  lights.push({ x: x + 1, y: y + 1, radius: 8, strength: 0.6, kind: "warm" });
}

/** Rare blossoms among the leaves: pale five-petal flowers. */
function blossoms(p: Pix, clumps: readonly Clump[]) {
  clumps
    .filter((_, i) => i % 3 === 0)
    .forEach(([cx, cy, cr], i) => {
      for (const [dx, dy, pale] of [[-0.3, -0.1, false], [0.35, 0.25, true]] as const) {
        const x = Math.round(a(cx + cr * dx));
        const y = Math.round(a(cy + cr * dy));
        const petal: ColorName = pale || i % 2 ? "white3" : "rose4";
        p.set(x - 1, y, petal);
        p.set(x + 1, y, petal);
        p.set(x, y - 1, petal);
        p.set(x, y + 1, petal);
        p.set(x, y, "butter2");
      }
    });
}

/** Where today's lights rest on the bark: low on the trunk, either side (art pixels). */
export function lightAt(stage: HeartwoodStage, i: number): [number, number] {
  const [, y0, , y1, w0] = FORMS[stage].trunk;
  const y = y0 - (y0 - y1) * (i ? 0.42 : 0.3);
  return [Math.round(a(X + (i ? 1 : -1) * Math.max(10, w0 * 0.22))), Math.round(a(y))];
}

/** What the tree needs to know. */
export type TreeView = {
  stage: HeartwoodStage;
  has: ReadonlySet<HeartwoodMilestoneId>;
  /** Today's lights left on the bark (0–2 are drawn). */
  lights: number;
};

export type TreeArt = {
  art: Art;
  /** The crown breathing, the veins' slow light, the birds peeking, the ribbons stirring. */
  animation?: Animation;
  lights: Light[];
  shadow: { rx: number; ry: number };
  /** Where the crown is (art pixels), for the shafts and the falling leaves. */
  crown: { cx: number; cy: number; rx: number; ry: number };
  /** Root tips, for the starlit roots. */
  tips: [number, number][];
};

/** A palette index's name (undefined for transparent). */
const nameOf = (i: number): ColorName | undefined => NAMES[i - 1];

/**
 * The tree at its stage, as one drawable's art: a buffer the size of the
 * scene, foot at TREE (art pixels), lights relative to that foot. Frames:
 * the still, and the same with the crown's light shifted, the veins lit, the
 * birds ducked and the ribbons stirred, shown in turn.
 */
export function heartwoodTree(v: TreeView): TreeArt {
  const { stage, has } = v;
  const f = FORMS[stage];
  const bark = BARK[stage];
  const anchors = TREE_ANCHORS[stage];
  const foot = { x: Math.round(a(X)), y: Math.round(a(B)) };
  const lights: Light[] = [];
  const extra = f.extra && has.has(f.extra.milestone) ? f.extra : null;
  const clumps = extra ? [...f.clumps, ...extra.clumps] : f.clumps;

  const draw = (k: 0 | 1) => {
    const p = new Pix(400, 225);
    for (const r of f.roots) limb(p, r, bark);
    if (stage >= 4) rootMoss(p, f);
    trunk(p, f, stage, bark);
    if (extra) for (const l of extra.limbs) limb(p, l, bark);
    for (const l of f.limbs) limb(p, l, bark);
    for (const t of f.twigs) limb(p, t, bark);
    if (stage >= 4) limbMoss(p, f, stage);
    if (stage === 5) {
      // the hollow low in the trunk, a light far inside
      const hx = foot.x + 2;
      const hy = Math.round(a(560)) + 6;
      p.ellipse(hx, hy, 3, 4.5, (_x, _y, nx, ny) => (ny < -0.75 ? bark[1] : Math.hypot(nx, ny + 0.2) < 0.5 ? "ink1" : "ink0"));
      p.set(hx, hy + 1, "wisp1");
      p.hline(hx - 3, hx + 3, hy + 5, bark[4]);
      if (k === 0) lights.push({ x: hx - foot.x, y: hy + 1 - foot.y, radius: 14, strength: 0.6, kind: "fey" });
      fronds(p);
    }
    crown(p, clumps, stage, 300 + stage * 17);
    if (stage === 5) goldLeaves(p, clumps);
    if (stage >= 3) hangers(p, f, stage, anchors.crown);
    const glow: Light[] = [];
    if (stage >= 3 && has.has("night-glow")) glowLeaves(p, clumps, stage, glow);
    if (stage >= 4 && has.has("rare-blooms")) blossoms(p, clumps);
    // the crown breathes: a few lit leaves change places
    if (k === 1) {
      const r = rng(77);
      const box = anchors.crown;
      for (let i = 0; i < 90 + stage * 30; i += 1) {
        const x = Math.round(a(box.cx + (r() - 0.5) * box.rx * 2));
        const y = Math.round(a(box.cy + (r() - 0.5) * box.ry * 2));
        const c = nameOf(p.get(x, y));
        if (!c) continue;
        const m = /^(fey|leaf)(\d)$/.exec(c);
        if (m && Number(m[2]) >= 3) p.set(x, y, `${m[1]}${Math.min(5, Number(m[2]) + 1)}`);
      }
    }
    if (stage >= 3 && has.has("nesting-birds")) nest(p, Math.round(a(anchors.nest[0])), Math.round(a(anchors.nest[1])), k === 1);
    if (has.has("wishing-ribbons")) ribbons(p, Math.round(a(anchors.ribbon[0])), Math.round(a(anchors.ribbon[1])), k);
    const L: Light[] = [...glow];
    if (stage >= 4) crownWisps(p, clumps, stage, k, L);
    if (stage >= 4 && has.has("hanging-lanterns")) for (const [lx, ly] of anchors.lanterns) lantern(p, Math.round(a(lx)), Math.round(a(ly)), L);
    if (stage === 5 && has.has("branch-hollows")) for (const [hx, hy] of anchors.hollows) hollow(p, Math.round(a(hx)), Math.round(a(hy)), bark, L);
    if (stage >= 3 && has.has("night-glow")) veins(p, f, stage, k, L);
    // starlit roots: a little star at each root's tip
    if (stage === 5 && has.has("starlit-roots")) {
      for (const [, , rx, ry] of f.roots) {
        const x = Math.round(a(rx));
        const y = Math.round(a(ry));
        p.set(x, y, "moon1");
        p.set(x - 1, y, k ? "moon0" : "white2");
        p.set(x + 1, y, k ? "moon0" : "white2");
        p.set(x, y - 1, "white2");
        if (k === 0) L.push({ x, y, radius: 10, strength: 0.75, kind: "fey" });
      }
    }
    if (stage >= 4) {
      fern(p, foot.x - Math.round(a(f.shadow.rx) * 0.55), foot.y + 4, 1);
      fern(p, foot.x + Math.round(a(f.shadow.rx) * 0.6), foot.y + 5, 0.9, true);
    }
    if (stage === 5) {
      for (const [dx, dy] of [[-30, 3], [-19, 7], [24, 6], [36, 2], [-44, 9]]) glowCaps(p, foot.x + dx, foot.y + dy, L);
    }
    // today's lights, left on the bark: warm, by day too
    for (let i = 0; i < Math.min(2, v.lights); i += 1) {
      const [lx, ly] = lightAt(stage, i);
      p.set(lx, ly, "flame4");
      p.set(lx - 1, ly, "flame3");
      p.set(lx + 1, ly, "flame3");
      p.set(lx, ly - 1, "flame3");
      p.set(lx, ly + 1, k ? "flame3" : "flame2");
      L.push({ x: lx, y: ly, radius: 16, strength: 0.9, kind: "warm" });
    }
    if (k === 0) for (const l of L) lights.push({ ...l, x: l.x - foot.x, y: l.y - foot.y });
    return p;
  };

  const still = draw(0);
  const moving = draw(1);
  const crownBox = anchors.crown;
  return {
    art: trim({ pix: still, anchor: foot }),
    animation: { arts: [trim({ pix: still, anchor: foot }), trim({ pix: moving, anchor: foot })], durations: [4200, 3000] },
    lights,
    shadow: { rx: a(f.shadow.rx), ry: a(f.shadow.ry) },
    crown: { cx: a(crownBox.cx), cy: a(crownBox.cy), rx: a(crownBox.rx), ry: a(crownBox.ry) },
    tips: f.roots.map(([, , rx, ry]) => [Math.round(a(rx)), Math.round(a(ry))]),
  };
}
