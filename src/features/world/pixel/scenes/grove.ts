/**
 * The Moonlit Grove, in pixel art (migration phase 3): the Heartwood in its
 * clearing, everything its milestones bring, the day's moments, visitors
 * and secrets, and the light of the place after dark. One scene, 400 × 225
 * art pixels, on the same geometry as the SVG it replaces (scene/heartwood.ts:
 * one art pixel = 4 scene units), so every tap area keeps its place.
 *
 * Layers, back to front: the sky and the far wood, the clearing's floor, the
 * stream, the path in and the woods either side (all painted once, `base`);
 * then, by where each thing stands, the tree (heartwood-tree.ts), the
 * milestones' changes, today's moments and visitors; what sits up in the
 * branches; the near ferns. Light after dark comes from what glows (the
 * Grove's own `wisp` and `vein` light, fey; lanterns and the lights you left,
 * warm); the night itself is the palette's (deep blue and violet).
 *
 * The clearing grows richer with the tree, besides its milestones: wisps of
 * the Grove's light from the third stage (more at each), shafts of light
 * through the crown, leaves drifting down, pollen in the sun, glow-caps on
 * the old roots.
 *
 * Rendering only: what has grown, what is out today and who did what are
 * the database's. Creatures are hand-finished OpenPixel sprites
 * (art/world/creatures); everything else is code-drawn (P-6), and a drawn
 * asset with the same id replaces it through the registry.
 */
import type {
  GroveCreatureId,
  GroveMomentId,
  GrovePlaceId,
  GroveSecretId,
  HeartwoodMilestoneId,
  HeartwoodStage,
} from "../../constants";
import { FEATURE_PLACES, ROOT_REACH, TREE, TREE_ANCHORS, type Box as SceneBox } from "../../scene/heartwood";
import type { Category } from "../core";
import { sky, stone } from "../kit";
import { idx, type ColorName, type Phase } from "../palette";
import { Pix, bayer, noise2, rng, type Mote, type Overlay } from "../pix";
import type { AssetBook } from "../registry";
import { animationOf, artOf, generated, trim, type Animation, type Art, type Drawable, type Light, type SceneSpec } from "../scene";
import { heartwoodTree } from "./heartwood-tree";

export const GROVE_CATEGORIES = ["creatures", "environment", "decorations"] as const satisfies readonly Category[];

const W = 400;
const H = 225;
const a = (n: number) => n / 4;
const ar = (n: number) => Math.round(n / 4);

/** What the Grove needs from the world: the heartwood as the database gave it, laid out. */
export type GroveView = {
  stage: HeartwoodStage;
  has: ReadonlySet<HeartwoodMilestoneId>;
  /** Today's lights left on the bark. */
  lights: number;
  phase: Phase;
  rain: boolean;
  /** Before the Grove opens: the clearing only, no tree yet. */
  bare?: boolean;
  /** Today's moments and visitors: where each is (scene units, groveLayout) and whether it waits for you or is done. */
  moments: readonly { id: GroveMomentId | GroveCreatureId; box: SceneBox; state: "waiting" | "done"; branch: boolean }[];
  /** The secrets: a glimmer while one waits (never what it is), the thing itself once found. */
  secrets: readonly { id: GroveSecretId; box: SceneBox; state: "waiting" | "found" }[];
};

/** Places up in the tree: what is there draws over the tree (the foreground layer). */
export const GROVE_BRANCH_PLACES: ReadonlySet<GrovePlaceId> = new Set<GrovePlaceId>(["low-branch", "high-branch", "nest", "nest-rim", "crown", "hollow"]);

/** Drawable ids, so the page can ring what it shows or sparkle what arrives. */
export const groveIds = {
  tree: "tree",
  feature: (id: HeartwoodMilestoneId) => `feature:${id}`,
  moment: (id: string) => `moment:${id}`,
  secret: (id: GroveSecretId) => `secret:${id}`,
};

/** Ground colour → its shadow (the clearing's greens, the path, the moss). */
const SHADE: Record<ColorName, ColorName> = {
  grass1: "grass0", grass2: "grass1", grass3: "grass2", grass4: "grass2", grass5: "grass3",
  fey2: "fey1", fey3: "fey2", fey4: "fey2", fey5: "fey3",
  wood3: "wood2", wood4: "wood3", wood5: "wood4",
  stone3: "stone2", stone4: "stone3",
};

/* ------------------------------------------------------------ geometry */

type Pt = readonly [number, number];

/** Fill a polygon (art pixels), even-odd, scanline by scanline. */
function fillPoly(p: Pix, pts: readonly Pt[], colour: (x: number, y: number) => ColorName | null) {
  const ys = pts.map((q) => q[1]);
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(H - 1, Math.ceil(Math.max(...ys))); y += 1) {
    const cy = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i += 1) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= cy && y1 > cy) || (y1 <= cy && y0 > cy)) xs.push(x0 + ((cy - y0) / (y1 - y0)) * (x1 - x0));
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      for (let x = Math.ceil(xs[i] - 0.5); x <= Math.floor(xs[i + 1] - 0.5); x += 1) {
        const c = colour(x, y);
        if (c) p.set(x, y, c);
      }
    }
  }
}

const scaled = (pts: readonly Pt[]): Pt[] => pts.map(([x, y]) => [a(x), a(y)]);

/** A stable value per pixel (never a regular grid). */
const speck = (x: number, y: number, salt = 0) => {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/* --------------------------------------------------------- the scenery */

const STREAM_LEFT: Pt[] = scaled([
  [1600, 488], [1470, 536], [1384, 582], [1300, 626], [1222, 664], [1186, 712], [1170, 748], [1182, 792], [1238, 832], [1280, 862], [1346, 900],
]);
const STREAM_RIGHT: Pt[] = scaled([
  [1430, 900], [1398, 876], [1348, 846], [1306, 812], [1258, 776], [1240, 744], [1260, 712], [1290, 672], [1360, 634], [1440, 594], [1500, 564], [1560, 538], [1600, 530],
]);
const STREAM: Pt[] = [...STREAM_LEFT, ...STREAM_RIGHT];
/** The stream's middle, for its light on the water. */
const STREAM_MID: Pt[] = STREAM_LEFT.map(([x, y], i) => {
  const [rx, ry] = STREAM_RIGHT[STREAM_RIGHT.length - 1 - i] ?? [x, y];
  return [(x + rx) / 2, (y + ry) / 2];
});

const PATH: Pt[] = scaled([
  [930, 900], [918, 840], [900, 780], [872, 734], [852, 702], [834, 682], [818, 668],
  [848, 664], [874, 688], [900, 716], [924, 752], [952, 798], [980, 850], [1004, 900],
]);

type Trunk = { x: number; base: number; w: number; lean: number };
const LEFT_TRUNKS: Trunk[] = [
  { x: 52, base: 648, w: 46, lean: 6 }, { x: 176, base: 612, w: 36, lean: -4 }, { x: 300, base: 584, w: 30, lean: 8 }, { x: 392, base: 556, w: 22, lean: -6 },
];
const RIGHT_TRUNKS: Trunk[] = [
  { x: 1222, base: 552, w: 24, lean: 6 }, { x: 1316, base: 594, w: 32, lean: -6 }, { x: 1468, base: 626, w: 40, lean: 4 }, { x: 1572, base: 664, w: 48, lean: -4 },
];
const LEFT_CROWN: [number, number, number][] = [
  [-20, 60, 120], [80, 20, 110], [190, -10, 110], [300, 30, 96], [380, 70, 70], [30, 170, 90], [150, 130, 96],
  [262, 120, 80], [360, 150, 58], [96, 240, 70], [-10, 280, 80], [220, 210, 60], [410, 110, 44],
];
const RIGHT_CROWN: [number, number, number][] = [
  [1620, 80, 130], [1510, 40, 120], [1400, 70, 110], [1290, 110, 92], [1210, 150, 62], [1560, 200, 100], [1440, 180, 96],
  [1330, 190, 76], [1240, 220, 50], [1600, 300, 80], [1500, 290, 70], [1390, 260, 54],
];

function woods(p: Pix, trunks: Trunk[], crown: [number, number, number][], seed: number) {
  for (const t of trunks) {
    const base = a(t.base);
    const top = a(120);
    for (let y = Math.floor(top); y <= base; y += 1) {
      const u = (y - top) / (base - top);
      const half = a(t.w) * (0.28 + 0.22 * u * u);
      const cx = a(t.x) + a(t.lean) * (1 - u);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x += 1) {
        const k = (x - (cx - half)) / (2 * half || 1);
        p.set(x, y, k < 0.25 ? "bark3" : k < 0.7 ? "bark2" : "bark1");
      }
    }
    // a root flare either side, and the shade where it meets the moss
    for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) p.hline(Math.round(a(t.x) + s * (a(t.w) * 0.5 + i)), Math.round(a(t.x) + s * a(t.w) * 0.3), Math.round(base) - i, "bark1");
  }
  const sorted = [...crown].sort((m, n) => m[1] - n[1]);
  sorted.forEach(([x, y, r], i) => p.clump(a(x + r * 0.08), a(y + r * 0.12), a(r), a(r) * 0.92, ["leaf0", "leaf1"], seed + i));
  sorted.forEach(([x, y, r], i) => p.clump(a(x), a(y), a(r) * 0.84, a(r) * 0.78, ["leaf0", "leaf1", "leaf2", "leaf3"], seed + 40 + i));
}

/** A small fern, rooted at (cx, base). */
function fern(p: Pix, cx: number, base: number, size: number, flip = false, tones: [ColorName, ColorName, ColorName] = ["leaf2", "leaf3", "leaf4"]) {
  for (let i = -3; i <= 3; i += 1) {
    const len = Math.round((9 - Math.abs(i) * 1.4) * size);
    for (let k = 0; k < len; k += 1) {
      const x = Math.round(cx + (flip ? -1 : 1) * i * k * 0.48);
      const y = Math.round(base - k + (k * k) / (len * 1.7));
      p.set(x, y, k % 2 ? tones[1] : tones[2]);
      if (k % 2 === 0 && k > 1) p.set(x + Math.sign(i || 1) * (flip ? -1 : 1), y + 1, tones[0]);
    }
  }
}

/** A tuft of blades. */
function tuft(p: Pix, x: number, y: number, tones: [ColorName, ColorName] = ["grass2", "grass4"]) {
  p.set(x, y, tones[0]);
  p.set(x + 2, y, tones[0]);
  p.set(x + 1, y, tones[0]);
  p.set(x, y - 1, tones[1]);
  p.set(x + 2, y - 2, tones[1]);
  p.set(x + 1, y - 1, tones[0]);
}

function pebble(p: Pix, cx: number, base: number, w: number, h: number) {
  stone(p, Math.round(cx - w / 2), Math.round(base - h), w, h, ["stone1", "stone2", "stone3", "stone4"]);
}

/** The old stump, where the Grove's find is sometimes left. */
function stump(p: Pix) {
  const x = ar(470);
  const y = ar(684);
  // roots either side, the body, the cut top with its rings, moss on its shoulder
  p.hline(x - 18, x - 12, y + 1, "bark1");
  p.hline(x + 12, x + 19, y + 1, "bark1");
  for (let yy = y - 11; yy <= y; yy += 1) {
    const half = 12 + (yy > y - 2 ? 1 : 0);
    for (let xx = x - half; xx <= x + half; xx += 1) {
      const k = (xx - (x - half)) / (2 * half);
      p.set(xx, yy, k < 0.2 ? "bark3" : k < 0.55 ? "bark2" : k < 0.9 ? "bark1" : "bark0");
    }
  }
  p.ellipse(x, y - 11, 11, 3, (_px, _py, nx, ny) => {
    const d = Math.hypot(nx, ny);
    return d > 0.86 ? "wood3" : Math.abs(d - 0.55) < 0.1 || Math.abs(d - 0.25) < 0.1 ? "wood3" : "wood4";
  });
  for (let i = 0; i < 7; i += 1) p.set(x - 11 + i, y - 9 + (i % 2), i % 3 ? "grass4" : "grass3");
}

/** The ground and everything that never changes: painted once into the picture. */
function scenery(p: Pix, v: GroveView) {
  sky(p, 0, 112);
  // the far wood: hazy crowns along the horizon
  for (let i = 0; i < 34; i += 1) {
    const x = a(-20 + i * 50);
    const y = a(352 + ((i * 13) % 4) * 9);
    const r = a(40 + ((i * 7) % 5) * 6);
    p.ellipse(x, y, r, r, (px, py, nx, ny) => (ny < -0.3 && nx < 0.2 && i % 2 === 0 ? "far0" : ny > 0.5 ? "far2" : "far1"));
  }
  p.rect(0, ar(380), W, ar(60), "far2");

  // the floor: nearer is deeper; the clearing lighter, its heart lit where the crown opens.
  // Every edge wanders (low noise) and frays (a dithered band), so nothing reads as a ring.
  const wander = noise2(17);
  const sun = 52 + v.stage * 7;
  for (let y = ar(420); y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const midTop = a(516) - Math.cos(((x - 200) / 200) * (Math.PI / 2)) * a(48) + (wander(x / 14, 3) - 0.5) * 6;
      const near = y > a(770) + Math.sin(x / 31) * 3 + (x > 200 ? -((x - 200) / 200) * 4 : 0) + (wander(x / 11, 9) - 0.5) * 5;
      const fray = (d: number) => d < 1 - 0.06 || (d < 1 + 0.06 && bayer(x, y) < (1 + 0.06 - d) / 0.12);
      let c: ColorName = y < midTop || near ? "grass2" : "grass3";
      const ang = Math.atan2(y - a(690), x - 200);
      const dc = Math.hypot((x - 200) / a(500), (y - a(690)) / a(140)) - (wander(ang * 3 + 5, 1) - 0.5) * 0.3;
      if (fray(dc) && !near) c = "grass4";
      const ds = Math.hypot((x - 195) / sun, (y - a(676)) / (sun * 0.27)) - (wander(ang * 4 + 11, 2) - 0.5) * 0.36;
      if (fray(ds) && !near) c = "grass5";
      // moss and texture: a few darker and lighter flecks, never a pattern
      const s = speck(x, y, 1);
      if (s < 0.035) c = c === "grass5" ? "grass4" : c === "grass4" ? "grass3" : "grass1";
      else if (s > 0.975 && c !== "grass5") c = c === "grass2" ? "fey3" : "fey4";
      p.set(x, y, c);
    }
  }

  // the stream, from the right: its bank, its water, light along it
  fillPoly(p, STREAM.map(([x, y]) => [x - 2, y + 1.5] as Pt), () => "sage2");
  fillPoly(p, STREAM, (x, y) => {
    const t = (y - a(488)) / a(412);
    return t < 0.15 ? "water4" : speck(x, y, 5) < 0.06 ? "water4" : "water3";
  });
  for (let i = 0; i + 1 < STREAM_MID.length; i += 1) {
    const [x0, y0] = STREAM_MID[i];
    const [x1, y1] = STREAM_MID[i + 1];
    if (i % 2 === 0) p.line(x0 - 3, y0, x1 - 3, y1, "water5");
  }
  for (const [x, y, w, h] of [[1170, 782, 44, 22], [1262, 846, 34, 16], [1352, 640, 30, 14]]) pebble(p, a(x), a(y), a(w), a(h));

  // the path in, from the near edge to the tree
  fillPoly(p, PATH.map(([x, y]) => [x + 1, y + 1] as Pt), () => "wood3");
  fillPoly(p, PATH, (x, y) => (speck(x, y, 7) < 0.08 ? "wood3" : speck(x, y, 8) > 0.9 ? "wood5" : "wood4"));
  for (let y = ar(676); y < H; y += 2) {
    const t = (y - a(676)) / (H - a(676));
    const x = Math.round(a(842) + t * a(106) - 1);
    p.set(x, y, "wood5");
  }

  woods(p, LEFT_TRUNKS, LEFT_CROWN, 600);
  woods(p, RIGHT_TRUNKS, RIGHT_CROWN, 700);

  stump(p);
  pebble(p, a(560), a(716), 8, 4);
  pebble(p, a(1090), a(668), 7, 3);

  // undergrowth at the woods' feet
  fern(p, a(120), a(660), 1);
  fern(p, a(250), a(620), 0.8, true);
  fern(p, a(1290), a(610), 0.85);
  fern(p, a(1530), a(680), 1, true);
  for (const [x, y] of [[380, 600], [430, 640], [610, 760], [700, 790], [900, 740], [1080, 720], [1120, 640], [340, 720], [200, 780], [1420, 720]]) tuft(p, ar(x), ar(y));

  // where the shafts of light reach the ground (from the third stage, by day): small pools a step lighter
  if (v.stage >= 3 && v.phase !== "night" && !v.rain) {
    for (const [i, sh] of shafts(v.stage).entries()) {
      const cx = (sh.x0 + sh.x1) / 2 + a(120);
      const cy = a(700) + (i % 2) * 5;
      const rx = (sh.x1 - sh.x0) * 0.9;
      const ry = rx * 0.22;
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y += 1) {
        for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x += 1) {
          const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
          if (d > 1.1 || (d > 0.85 && bayer(x, y) > (1.1 - d) / 0.25)) continue;
          const to = GROUND_UP[p.get(x, y)];
          if (to) p.set(x, y, to);
        }
      }
    }
  }
}

/** Ground colour → one step lighter, under the day's shafts of light. */
const GROUND_UP: Record<number, ColorName> = Object.fromEntries(
  ([["grass2", "grass3"], ["grass3", "grass4"], ["grass4", "grass5"], ["wood4", "wood5"], ["fey3", "fey4"], ["fey4", "fey5"]] as const).map(([from, to]) => [idx(from), to]),
);

function shafts(stage: HeartwoodStage) {
  const crown = TREE_ANCHORS[stage].crown;
  const top = a(crown.cy - crown.ry * 0.2);
  return (
    [
      [crown.cx - crown.rx * 0.55, 64],
      [crown.cx - crown.rx * 0.12, 52],
      [crown.cx + crown.rx * 0.3, 44],
    ] as const
  )
    .slice(0, stage === 3 ? 2 : 3)
    .map(([x, w]) => ({ x0: a(x), x1: a(x + w), top }));
}

/* ------------------------------------------------------ small sprites */

/** Draw a small sprite from rows of letters (each letter a palette name in `key`). */
function rows(lines: readonly string[], key: Record<string, ColorName>, anchor: { x: number; y: number }): Art {
  const w = Math.max(...lines.map((l) => l.length));
  const p = new Pix(w, lines.length);
  lines.forEach((l, y) => [...l].forEach((ch, x) => key[ch] && p.set(x, y, key[ch])));
  return { pix: p, anchor };
}

function flower(p: Pix, x: number, y: number, petal: ColorName, centre: ColorName = "butter2", stem: ColorName = "leaf2", tall = 2) {
  for (let i = 1; i <= tall; i += 1) p.set(x, y + i, stem);
  p.set(x - 1, y, petal);
  p.set(x + 1, y, petal);
  p.set(x, y - 1, petal);
  p.set(x, y + 1, petal);
  p.set(x, y, centre);
}

/** A glimmer: a four-pointed sparkle (a secret waiting, never what it is). */
function glimmer(big: boolean): Art {
  return big
    ? rows(["...a...", "...b...", "..aba..", "abbcbba", "..aba..", "...b...", "...a..."], { a: "moon0", b: "white3", c: "moon1" }, { x: 3, y: 6 })
    : rows(["..a..", "..b..", "abcba", "..b..", "..a.."], { a: "moon0", b: "white2", c: "moon1" }, { x: 2, y: 4 });
}

/* ------------------------------------------------- the milestones' art */

type Built = { art: Art; animation?: Animation; lights?: Light[]; layer?: Drawable["layer"]; shadow?: { rx: number; ry: number } };

const spread = (stage: HeartwoodStage) => Math.max(1, ROOT_REACH[stage] / 120);

function feature(id: HeartwoodMilestoneId, stage: HeartwoodStage, phase: Phase, book: AssetBook): Built | null {
  const at = FEATURE_PLACES[id];
  if (!at) return null;
  const gen = (w: number, h: number, ax: number, ay: number, draw: (p: Pix, x: number, y: number) => void) => generated(w, h, { x: ax, y: ay }, draw);
  switch (id) {
    case "glowing-stone":
      return {
        art: gen(14, 10, 7, 9, (p, x, y) => {
          stone(p, x - 5, y - 6, 10, 6, ["stone1", "stone2", "stone3", "stone4"]);
          p.line(x - 2, y - 4, x + 1, y - 5, "wisp1");
          p.set(x + 2, y - 3, "wisp2");
          p.set(x - 1, y - 2, "wisp0");
        }),
        lights: [{ x: 0, y: -3, radius: 16, strength: 0.85, kind: "fey" }],
        shadow: { rx: 6, ry: 1.5 },
      };
    case "grass-tufts": {
      const s = spread(stage);
      return {
        art: gen(160, 12, 80, 8, (p, x, y) => {
          [[-150, -8], [-100, 4], [-56, 10], [64, 8], [112, -2], [168, 6], [-200, 14], [214, 16]].forEach(([dx, dy], i) =>
            tuft(p, Math.round(x + a(dx * s * 0.8)), Math.round(y + a(dy)), i % 2 ? ["grass3", "grass5"] : ["grass2", "grass4"]),
          );
        }),
        layer: "groundDecor",
      };
    }
    case "wild-violets": {
      const s = spread(stage);
      return {
        art: gen(170, 14, 85, 8, (p, x, y) => {
          [[-170, 0], [-158, 8], [-142, 2], [120, 6], [134, -2], [150, 8], [-80, 14], [86, 18]].forEach(([dx, dy], i) =>
            flower(p, Math.round(x + a(dx * s * 0.8)), Math.round(y + a(dy) - 2), i % 3 ? "lilac2" : "lilac3", "butter3"),
          );
        }),
        layer: "groundDecor",
      };
    }
    case "root-flowers": {
      const reach = a(ROOT_REACH[stage]);
      return {
        art: gen(Math.round(reach * 2 + 8), 8, Math.round(reach + 4), 4, (p, x, y) => {
          [-0.82, -0.5, -0.22, 0.28, 0.56, 0.88].forEach((t, i) => flower(p, Math.round(x + t * reach), y - 1 + (i % 2) * 2, i % 2 ? "cream1" : "rose4"));
        }),
        layer: "groundDecor",
      };
    }
    case "moss-carpet": {
      const reach = a(ROOT_REACH[stage]);
      return {
        art: gen(Math.round(reach * 2 + 24), 10, Math.round(reach + 12), 2, (p, x, y) => {
          p.ellipse(x, y + 2, reach * 0.9 + 7, 3 + reach * 0.03, (px, py) => (speck(px, py, 11) < 0.4 ? "fey4" : "fey3"));
          [-0.7, -0.3, 0.2, 0.6].forEach((t, i) => p.ellipse(x + t * reach, y + 1 + (i % 2), 4 + reach * 0.06, 1.2, "fey5"));
        }),
        layer: "groundDecor",
      };
    }
    case "little-pond":
      return {
        art: gen(56, 20, 28, 18, (p, x, y) => {
          p.ellipse(x, y - 4.5, 26, 8, "sage2");
          p.ellipse(x, y - 5, 23.5, 6.5, (_px, py, nx, ny) => (ny < -0.45 ? "water4" : ny > 0.55 ? "water2" : "water3"));
          p.hline(x - 13, x - 3, y - 8, "water5");
          p.ellipse(x + 11, y - 5, 3, 1.2, "grass3");
          p.set(x + 13, y - 6, "water3");
        }),
        layer: "groundDecor",
      };
    case "mushroom-ring":
      return {
        art: gen(32, 14, 16, 8, (p, x, y) => {
          Array.from({ length: 8 }, (_, i) => {
            const t = (Math.PI * 2 * i) / 8;
            return { x: Math.round(x + Math.cos(t) * 12), y: Math.round(y - 2 + Math.sin(t) * 3) };
          })
            .sort((m, q) => m.y - q.y)
            .forEach((m, i) => {
              p.vline(m.x, m.y - 1, m.y, "cream1");
              p.hline(m.x - 1, m.x + 1, m.y - 2, i % 3 ? "rose2" : "wood4");
              p.set(m.x, m.y - 3, i % 3 ? "rose3" : "wood5");
              p.set(m.x - 1, m.y - 2, "cream2");
            });
        }),
        lights: Array.from({ length: 4 }, (_, i) => {
          const t = (Math.PI * 2 * i) / 4 + 0.4;
          return { x: Math.cos(t) * 12, y: -4 + Math.sin(t) * 3, radius: 10, strength: 0.55, kind: "fey" as const };
        }),
      };
    case "reed-bank":
      return {
        art: gen(64, 22, 32, 20, (p, x, y) => {
          [-104, -92, -80, 78, 90, 102, -40, 30].forEach((dx, i) => {
            const bx = Math.round(x + a(dx) * 1.1);
            const by = Math.round(y - (Math.abs(dx) > 60 ? 4 : 10));
            const h = 10 + (i % 3) * 3;
            for (let k = 0; k < h; k += 1) p.set(bx + (k > h * 0.7 ? (i % 2 ? 1 : -1) : 0), by - k, i % 2 ? "grass3" : "grass2");
            if (i % 2 === 0) {
              const tx = bx + (i % 2 ? 1 : -1);
              p.vline(tx, by - h - 2, by - h + 1, "wood2");
              p.set(tx, by - h - 2, "wood3");
            }
          });
        }),
      };
    case "rare-blooms": {
      const s = spread(stage);
      const spots = [[-190, 0], [-176, 10], [200, 4], [214, 14], [-120, 18]];
      return {
        art: gen(150, 16, 75, 6, (p, x, y) => {
          spots.forEach(([dx, dy], i) => {
            const bx = Math.round(x + a(dx * s * 0.8));
            const by = Math.round(y + a(dy));
            for (let k = 0; k < 8; k += 1) p.set(bx + (k > 5 ? 1 : 0), by - k, "leaf2");
            p.set(bx - 1, by - 3, "leaf3");
            p.set(bx - 2, by - 4, "leaf3");
            const c: ColorName = i % 2 ? "blue4" : "white3";
            for (const [ox, oy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1]]) p.set(bx + 1 + ox, by - 10 + oy, c);
            p.set(bx + 1, by - 10, "butter3");
          });
        }),
        lights: spots.map(([dx, dy]) => ({ x: a(dx * s * 0.8) + 1, y: a(dy) - 10, radius: 9, strength: 0.55, kind: "fey" as const })),
        layer: "plants",
      };
    }
    case "stone-bench":
      return {
        art: gen(30, 12, 15, 11, (p, x, y) => {
          p.rect(x - 10, y - 6, 4, 6, "stone1");
          p.rect(x + 6, y - 6, 4, 6, "stone1");
          p.rect(x - 9, y - 6, 2, 5, "stone2");
          p.rect(x - 13, y - 9, 26, 3, "stone3");
          p.hline(x - 12, x + 12, y - 10, "stone4");
          p.hline(x - 13, x + 12, y - 6, "stone1");
          for (let i = 0; i < 6; i += 1) p.set(x - 11 + i, y - 10 + (i % 2), "grass3");
        }),
        shadow: { rx: 15, ry: 2 },
      };
    case "first-visitors": {
      const rabbit = book.get("creatures", "rabbit");
      if (!rabbit) return null;
      return { art: artOf(rabbit, { state: rabbit.states?.includes("idle") ? "idle" : undefined }), animation: loopOf(rabbit, 0), layer: "creatures", shadow: { rx: 4, ry: 1 } };
    }
    case "rare-visitors": {
      const stag = book.get("creatures", "stag");
      if (!stag) return null;
      return { art: artOf(stag, { state: stag.states?.includes("idle") ? "idle" : undefined }), animation: loopOf(stag, 1.3), layer: "creatures", shadow: { rx: 9, ry: 1.5 } };
    }
    case "heart-of-the-wood": {
      const pts = Array.from({ length: 16 }, (_, i) => {
        const t = (Math.PI * 2 * i) / 16;
        const hx = 16 * Math.sin(t) ** 3;
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        return [hx * 0.8, -3.5 - hy * 0.33] as const;
      });
      return {
        art: gen(34, 14, 17, 10, (p, x, y) => {
          p.ellipse(x, y - 3, 15, 4.5, (px, py) => (speck(px, py, 13) < 0.5 ? "fey4" : "grass4"));
          pts.forEach(([dx, dy], i) => {
            const fx = Math.round(x + dx);
            const fy = Math.round(y + dy);
            p.set(fx, fy, i % 2 ? "white3" : "cream2");
            p.set(fx + 1, fy, "white2");
            p.set(fx, fy - 1, i % 2 ? "white2" : "white3");
          });
        }),
        lights: [{ x: 0, y: -5, radius: 22, strength: 0.75, kind: "fey" }],
        layer: "groundDecor",
      };
    }
    case "cottage-lanterns":
      return {
        art: gen(30, 50, 15, 49, (p, x, y) => {
          // three post lanterns up the path, smaller as they go
          [[880, 876, 1], [860, 790, 0.86], [830, 724, 0.72]].forEach(([lx, ly, s]) => {
            const px = Math.round(x + a(lx - 880));
            const py = Math.round(y + a(ly - 876));
            const h = Math.round(11 * s);
            p.vline(px, py - h, py, "ink2");
            p.rect(px - 2, py - h - 4, 5, 4, "ink2");
            p.rect(px - 1, py - h - 4, 3, 3, "lamp1");
            p.set(px - 1, py - h - 4, "lamp2");
            p.hline(px - 2, px + 2, py - h - 5, "ink2");
            p.set(px, py - h - 6, "ink2");
          });
        }),
        lights: [[880, 876, 1], [860, 790, 0.86], [830, 724, 0.72]].map(([lx, ly, s]) => ({ x: a(lx - 880), y: a(ly - 876) - 13 * s, radius: 22 * s, strength: 1, kind: "warm" as const })),
        layer: "objects",
      };
    case "moonflowers": {
      const spots = [[-70, 0], [-52, 8], [58, 4], [74, 10], [-10, 14]];
      const open = phase === "night";
      return {
        art: gen(44, 14, 22, 8, (p, x, y) => {
          spots.forEach(([dx, dy]) => {
            const bx = Math.round(x + a(dx));
            const by = Math.round(y + a(dy));
            for (let k = 0; k < 5; k += 1) p.set(bx, by - k, "leaf2");
            p.set(bx - 1, by - 2, "leaf3");
            if (open) {
              for (const [ox, oy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) p.set(bx + ox, by - 6 + oy, "white3");
              p.set(bx, by - 6, "butter3");
            } else {
              p.vline(bx, by - 7, by - 5, "white2");
              p.set(bx, by - 7, "lilac4");
            }
          });
        }),
        lights: open ? spots.map(([dx, dy]) => ({ x: a(dx), y: a(dy) - 6, radius: 8, strength: 0.7, kind: "fey" as const })) : [],
        layer: "plants",
      };
    }
    case "star-blossoms":
      return {
        art: gen(26, 14, 13, 11, (p, x, y) => {
          p.clump(x, y - 4, 11, 4.5, ["leaf1", "leaf2", "leaf3", "leaf4"], 81);
          [[-24, -22], [-4, -30], [16, -20], [34, -12], [-34, -8], [6, -10]].forEach(([dx, dy], i) => {
            const bx = Math.round(x + a(dx));
            const by = Math.round(y + a(dy) + 2);
            const c: ColorName = i % 2 ? "butter2" : "butter3";
            p.set(bx, by, "cream2");
            p.set(bx - 1, by, c);
            p.set(bx + 1, by, c);
            p.set(bx, by - 1, c);
            p.set(bx, by + 1, c);
          });
        }),
        lights: [{ x: 0, y: -5, radius: 12, strength: 0.5, kind: "fey" }],
        layer: "plants",
      };
    case "rose-arbour":
      return {
        art: gen(28, 36, 14, 35, (p, x, y) => {
          // the arch, then leaves along it, then roses
          for (let t = 0; t <= Math.PI; t += 0.02) {
            const ax = Math.round(x - Math.cos(t) * 11);
            const ay = Math.round(y - 20 - Math.sin(t) * 12);
            p.set(ax, ay, "wood2");
            p.set(ax, ay + 1, "wood1");
          }
          p.vline(x - 11, y - 20, y, "wood2");
          p.vline(x + 11, y - 20, y, "wood1");
          [[-11, -8], [-11, -16], [-10, -25], [-4, -30], [4, -30], [9, -26], [11, -17], [11, -8]].forEach(([dx, dy], i) => {
            p.clump(x + dx, y + dy, 3.2, 2.8, ["leaf1", "leaf2", "leaf3", "leaf4"], 30 + i);
            p.set(x + dx + 1, y + dy + 1, i % 2 ? "rose2" : "rose3");
            p.set(x + dx, y + dy, i % 2 ? "rose3" : "rose4");
          });
        }),
        shadow: { rx: 14, ry: 1.5 },
      };
    default:
      return null;
  }
}

/** A creature's own frames as a gentle loop (a twitch, a flick of a tail), if it has more than one. */
function loopOf(asset: NonNullable<ReturnType<AssetBook["get"]>>, delay: number): Animation | undefined {
  if (asset.frames.length < 2) return undefined;
  if (asset.kind === "loop") return animationOf(asset, { delay: -delay });
  const arts = asset.frames.map((_f, i) => artOf(asset, { state: asset.states?.[i] }));
  // mostly still: the first state long, the others a moment each
  return { arts, durations: arts.map((_x, i) => (i === 0 ? 3200 : 420)), delay: -delay };
}

/* --------------------------------------------------- moments and secrets */

const MOMENT_KEY: Record<string, ColorName> = {
  s: "leaf2", S: "leaf3", t: "leaf4", w: "wood2", W: "wood3",
};

/** One of the day's moments, waiting or done, as a small drawing (foot at its stem). */
function momentArt(id: GroveMomentId, done: boolean): Art {
  switch (id) {
    case "glowing-dew":
      // a fern frond bent under its drops; once gathered, a glint where they were
      return done
        ? rows(["......c.....", ".....c.c....", "......c.....", "......tS.tS.", "...tS.SS.S..", ".tSSsS......", "SSs.........", "s..........."], { ...MOMENT_KEY, c: "moon1" }, { x: 0, y: 7 })
        : rows(["........d...", "......d.D...", "....d.D.....", "....D.tS.tS.", "...tS.SS.S..", ".tSSsS......", "SSs.........", "s..........."], { ...MOMENT_KEY, d: "wisp2", D: "wisp1" }, { x: 0, y: 7 });
    case "violet-bud":
    case "root-flower-bud":
    case "rare-bloom-bud": {
      const [petal, deep] =
        id === "violet-bud" ? (["lilac3", "lilac1"] as const) : id === "root-flower-bud" ? (["rose4", "rose2"] as const) : (["white3", "blue3"] as const);
      return done
        ? rows([".p.p.", "ppcpp", ".ppp.", "..s..", "Ss.s.", ".SsS.", "..s.."], { ...MOMENT_KEY, p: petal, c: "butter2" }, { x: 2, y: 6 })
        : rows(["..p..", ".dpd.", ".ddd.", "..s..", "Ss.s.", ".SsS.", "..s.."], { ...MOMENT_KEY, p: petal, d: deep }, { x: 2, y: 6 });
    }
    case "moss-sprout":
      return done
        ? rows(["...tt...", "..tttS..", ".StSSSs.", "sSSsSSss"], MOMENT_KEY, { x: 4, y: 3 })
        : rows(["........", "....t...", ".SSsSSs.", "sSSsSSss"], MOMENT_KEY, { x: 4, y: 3 });
    case "mushroom-cap":
      return done
        ? rows(["..rrr..", ".rcrrr.", "rrrrcrr", "..mmm..", "..mmm..", "...m..."], { r: "rose2", c: "cream2", m: "cream1" }, { x: 3, y: 5 })
        : rows([".......", ".......", ".......", "..www..", ".wWWWw.", "......."], { w: "wood3", W: "wood4" }, { x: 3, y: 5 });
    case "reed-shoot":
      return done
        ? rows(["..b", ".bb", ".bb", ".s.", ".s.", "s..", "s..", "s..", "s.."], { s: "grass3", b: "wood2" }, { x: 0, y: 8 })
        : rows(["...", "...", "...", "...", "...", "...", "s..", "s..", "s.."], { s: "grass3" }, { x: 0, y: 8 });
    case "new-leaf":
    case "new-bud": {
      // a twig out of the branch, with a fresh leaf (or a bud that opened)
      const tip =
        id === "new-leaf"
          ? done
            ? ["......tt.", ".....tSt.", "....tS..."]
            : [".........", "......t..", "....tS..."]
          : done
            ? ["......p..", ".....pcp.", "....Sp..."]
            : [".........", "......q..", "....Sq..."];
      return rows([...tip, "...w.....", "WWw......", "w........"], { ...MOMENT_KEY, p: "rose4", c: "butter2", q: "butter3" }, { x: 1, y: 5 });
    }
  }
}

/** A visitor: the creature's sprite (OpenPixel), or for the fireflies, a little cluster of light. */
function visitorArt(id: GroveCreatureId, book: AssetBook): { art: Art; animation?: Animation; lights?: Light[] } | null {
  if (id === "firefly") {
    const art = rows(["a...b", "..c..", ".b..a"], { a: "firefly0", b: "firefly1", c: "firefly1" }, { x: 2, y: 2 });
    const two = rows([".a..b", "b.c..", "...a."], { a: "firefly0", b: "firefly1", c: "firefly1" }, { x: 2, y: 2 });
    return { art, animation: { arts: [art, two], durations: [700, 700] }, lights: [{ x: 0, y: -1, radius: 10, strength: 0.8, kind: "fey" }] };
  }
  const asset = book.get("creatures", id);
  if (!asset) return null;
  return { art: artOf(asset, { state: asset.states?.includes("idle") ? "idle" : undefined }), animation: loopOf(asset, id.length * 0.7) };
}

/** A secret, once found: kept in the scene for good. */
function secretArt(id: GroveSecretId): { art: Art; lights?: Light[] } {
  switch (id) {
    case "stone-constellation":
      return {
        art: rows(["......b", "..a....", "b...a..", "...c...", ".....a.", "a......"], { a: "white2", b: "moon1", c: "moon1" }, { x: 3, y: 5 }),
        lights: [{ x: 0, y: -3, radius: 10, strength: 0.6, kind: "fey" }],
      };
    case "nest-feather":
      return { art: rows(["....c", "...cf", "..cfc", ".cfc.", "cfc..", "q...."], { c: "cream2", f: "wood4", q: "wood3" }, { x: 0, y: 5 }) };
    case "moonflower-open":
      return {
        art: rows([".p.p.", "ppcpp", ".ppp.", "p.s.p", "..s..", ".Ss..", "..s.."], { p: "white3", c: "butter3", s: "leaf2", S: "leaf3" }, { x: 2, y: 6 }),
        lights: [{ x: 0, y: -5, radius: 12, strength: 0.75, kind: "fey" }],
      };
    case "hollow-acorn":
      return {
        art: rows(["..w..", ".bbb.", "bBbbb", "gGggg", "gGgg.", ".gg..."], { w: "wood1", b: "wood2", B: "wood3", g: "gold2", G: "gold4" }, { x: 2, y: 5 }),
        lights: [{ x: 0, y: -2, radius: 9, strength: 0.6, kind: "warm" }],
      };
  }
}

/* ------------------------------------------------------- motes and stars */

function motes(v: GroveView): Mote[] {
  const out: Mote[] = [];
  const crown = TREE_ANCHORS[v.stage].crown;
  const r = rng(31 + v.stage);
  // fireflies: a few always after dark; a dozen in the branches with the fireflies milestone
  const few: Pt[] = [[140, 160], [275, 152], [172, 140]];
  const lots: Pt[] = v.has.has("fireflies")
    ? Array.from({ length: 9 }, (_, i) => {
        const t = (Math.PI * 2 * i) / 9 + 0.3;
        return [a(crown.cx + Math.cos(t) * crown.rx * 0.8), a(crown.cy + crown.ry * 0.4 + Math.sin(t) * crown.ry * 0.6)] as Pt;
      })
    : [];
  [...few, ...lots].forEach(([x, y], i) =>
    out.push({
      x: Math.round(x),
      y: Math.round(y),
      path: [[0, 0], [2 + (i % 3), -2], [4, 0], [2, 2 + (i % 2)], [-1, 1]],
      duration: 8 + (i % 4),
      delay: -((i * 7) % 11),
      colour: "firefly1",
      halo: "firefly0",
    }),
  );
  // the Grove's own light: wisps drifting up from the roots, more at each stage from the third
  const wisps = [0, 0, 2, 4, 7][v.stage - 1];
  for (let i = 0; i < wisps; i += 1) {
    const x = Math.round(200 + (r() - 0.5) * a(ROOT_REACH[v.stage]) * 2.2);
    const y = Math.round(150 + r() * 22);
    out.push({ x, y, path: [[0, 0], [1, -3], [-1, -6], [1, -9], [0, -12]], duration: 10 + i * 1.5, delay: -i * 2.3, colour: "wisp2", halo: "wisp0" });
  }
  // leaves drifting down from the crown, by day and at evening (none in the rain)
  if (!v.rain && v.stage >= 2) {
    const leaf: ColorName = v.stage === 5 ? "gold3" : v.stage === 4 ? "fey4" : "leaf4";
    [[-0.5, 0.6], [0.35, 0.7], [0.05, 0.8]].slice(0, v.stage >= 4 ? 3 : 2).forEach(([dx, dy], i) => {
      const x = Math.round(a(crown.cx + crown.rx * dx));
      const y = Math.round(a(crown.cy + crown.ry * dy));
      const drop = Math.max(10, Math.round(a(TREE.base + 40) - y));
      out.push({
        x,
        y,
        path: [[0, 0], [3, Math.round(drop * 0.25)], [-1, Math.round(drop * 0.5)], [3, Math.round(drop * 0.75)], [1, drop]],
        duration: 17 + i * 5,
        delay: -i * 7 - 3,
        colour: i === 1 ? "gold4" : leaf,
        phases: ["day", "evening"],
      });
    });
  }
  // pollen in the sun's shafts (from the third stage, by day)
  if (!v.rain && v.stage >= 3) {
    for (const [i, s] of shafts(v.stage).entries()) {
      out.push({
        x: Math.round((s.x0 + s.x1) / 2 + 20),
        y: 150,
        path: [[0, 0], [2, -2], [3, 1], [1, 3], [-1, 1]],
        duration: 9 + i * 2,
        delay: -i * 3,
        colour: "cream2",
        phases: ["day"],
      });
    }
  }
  // butterflies over the flowers by day, once flowers grow at the roots
  if (v.has.has("root-flowers") && !v.rain) {
    out.push({ x: 160, y: 150, path: [[0, 0], [6, -4], [12, -1], [18, -6], [10, -3], [4, 2]], duration: 16, delay: -5, colour: "cream2", phases: ["day"] });
    out.push({ x: 225, y: 160, path: [[0, 0], [-5, -3], [-10, 1], [-15, -4], [-8, -1], [-3, 2]], duration: 14, delay: -9, colour: "lilac3", phases: ["day"] });
  }
  // the heart of the wood breathes a little light upwards
  if (v.has.has("heart-of-the-wood")) {
    for (let i = 0; i < 3; i += 1) out.push({ x: 192 + i * 7, y: 186, path: [[0, 0], [0, -4], [1, -8], [0, -12]], duration: 7 + i, delay: -i * 2.5, colour: "moon1", halo: "white1" });
  }
  return out;
}

/** Stars over the Grove: only the sky between the crowns shows them (the renderer checks). */
const STARS: [number, number, number][] = (() => {
  const r = rng(20261220);
  return Array.from({ length: 140 }, () => [Math.floor(r() * W), Math.floor(r() * 96), r() < 0.12 ? 2 : 1] as [number, number, number]);
})();

/** The stream's light on the water: three frames of short glints moving down it. */
function streamShimmer(p: Pix): Overlay[] {
  const xs = STREAM.map((q) => q[0]);
  const ys = STREAM.map((q) => q[1]);
  const x0 = Math.floor(Math.min(...xs));
  const y0 = Math.floor(Math.min(...ys));
  const w = Math.min(W, Math.ceil(Math.max(...xs))) - x0;
  const h = Math.min(H, Math.ceil(Math.max(...ys))) - y0;
  const water = new Set([idx("water3"), idx("water4")]);
  const frames = [0, 1, 2].map((k) => {
    const f = p.crop(x0, y0, w, h);
    for (let i = 0; i + 1 < STREAM_MID.length; i += 1) {
      const [ax, ay] = STREAM_MID[i];
      const [bx, by] = STREAM_MID[i + 1];
      for (let s = 0; s < 3; s += 1) {
        const t = (s + k / 3) / 3;
        const gx = Math.round(ax + (bx - ax) * t - x0 + ((i + s) % 2 ? 2 : -2));
        const gy = Math.round(ay + (by - ay) * t - y0);
        if (!water.has(f.get(gx, gy))) continue;
        f.set(gx, gy, "water5");
        if (water.has(f.get(gx + 1, gy))) f.set(gx + 1, gy, "water5");
      }
    }
    return f;
  });
  return [{ id: "stream", x: x0, y: y0, frames, duration: 2.4 }];
}

/* ------------------------------------------------------------ the scene */

/** Build the Grove's scene description; compose() paints it. */
export function groveScene(v: GroveView, book: AssetBook): SceneSpec {
  const drawables: Drawable[] = [];
  const lights: Light[] = [];

  // the tree
  const tree = heartwoodTree({ stage: v.stage, has: v.has, lights: v.lights });
  if (!v.bare) drawables.push({
    id: groveIds.tree,
    layer: "objects",
    x: ar(TREE.cx),
    y: ar(TREE.base),
    art: tree.art,
    animation: tree.animation,
    lights: tree.lights,
    shadow: { rx: tree.shadow.rx, ry: tree.shadow.ry, dy: 1, steps: SHADE },
  });

  // what the milestones bring to the clearing
  for (const id of v.has) {
    const built = feature(id, v.stage, v.phase, book);
    const at = FEATURE_PLACES[id];
    if (!built || !at) continue;
    drawables.push({
      id: groveIds.feature(id),
      layer: built.layer ?? "objects",
      x: ar(at.x),
      y: ar(at.base),
      art: built.art,
      animation: built.animation,
      lights: built.lights,
      shadow: built.shadow ? { ...built.shadow, dx: 1, steps: SHADE } : undefined,
    });
  }
  // the squirrel came with the first visitors: on a root, or on the bench once there is one
  if (v.has.has("first-visitors")) {
    const squirrel = book.get("creatures", "squirrel");
    if (squirrel) {
      const bench = v.has.has("stone-bench") ? FEATURE_PLACES["stone-bench"] : undefined;
      const x = bench ? ar(bench.x + 30) : ar(TREE.cx + Math.min(ROOT_REACH[v.stage] * 0.6, 120) + 14);
      const y = bench ? ar(bench.base) - 9 : ar(TREE.base + 18);
      drawables.push({
        id: "feature:first-visitors:squirrel",
        layer: "creatures",
        x,
        y,
        art: artOf(squirrel, { state: squirrel.states?.includes("idle") ? "idle" : undefined }),
        animation: loopOf(squirrel, 2.1),
        shadow: bench ? undefined : { rx: 3, ry: 1, dx: 1, steps: SHADE },
      });
    }
  }

  // today's moments and visitors, where they are
  for (const m of v.moments) {
    const cx = ar((m.box.x0 + m.box.x1) / 2);
    const cy = ar((m.box.y0 + m.box.y1) / 2);
    const id = groveIds.moment(m.id);
    if (isMoment(m.id)) {
      drawables.push({ id, layer: m.branch ? "foreground" : "plants", x: cx, y: cy + 5, art: momentArt(m.id, m.state === "done"), z: 1 });
    } else {
      const vis = visitorArt(m.id, book);
      if (!vis) continue;
      drawables.push({
        id,
        layer: m.branch ? "foreground" : "creatures",
        x: cx,
        y: cy + (m.branch ? 2 : 5),
        art: vis.art,
        animation: vis.animation,
        lights: vis.lights,
        shadow: m.branch || m.id === "firefly" || m.id === "moth" || m.id === "butterfly" ? undefined : { rx: 3, ry: 1, dx: 1, steps: SHADE },
      });
    }
  }
  for (const s of v.secrets) {
    const cx = ar((s.box.x0 + s.box.x1) / 2);
    const cy = ar((s.box.y0 + s.box.y1) / 2);
    if (s.state === "found") {
      const art = secretArt(s.id);
      drawables.push({ id: groveIds.secret(s.id), layer: "foreground", x: cx, y: cy + 3, art: art.art, lights: art.lights });
    } else {
      const big = glimmer(true);
      const small = glimmer(false);
      drawables.push({
        id: groveIds.secret(s.id),
        layer: "effects",
        x: cx,
        y: cy + 1,
        art: small,
        animation: { arts: [small, big, small], durations: [1600, 400, 400], delay: -(s.id.length % 3) },
        lights: [{ x: 0, y: -3, radius: 8, strength: 0.6, kind: "fey" }],
      });
    }
  }

  // the near ferns, in front of everything
  drawables.push({
    id: "near-ferns",
    layer: "foreground",
    x: 0,
    y: H,
    art: trim({
      pix: (() => {
        const p = new Pix(W, 40);
        const fy = 40;
        bigFern(p, a(40), fy + 3, 1.6);
        bigFern(p, a(190), fy + 5, 1.1, true);
        bigFern(p, a(1560), fy + 4, 1.7, true);
        bigFern(p, a(1420), fy + 6, 1.05);
        for (const [x] of [[300], [360], [640], [1300], [1110]]) tuft(p, ar(x), fy - 1, ["leaf1", "leaf3"]);
        return p;
      })(),
      anchor: { x: 0, y: 40 },
    }),
  });

  return {
    w: W,
    h: H,
    base: (p) => scenery(p, v),
    baseOverlays: streamShimmer,
    drawables,
    lights,
    motes: motes(v),
    stars: STARS,
    moon: { x: ar(1180), y: ar(44) },
  };
}

const isMoment = (id: string): id is GroveMomentId =>
  ["glowing-dew", "new-leaf", "new-bud", "violet-bud", "root-flower-bud", "moss-sprout", "mushroom-cap", "reed-shoot", "rare-bloom-bud"].includes(id);

/** A big fern at the near edge, in the deepest greens. */
function bigFern(p: Pix, cx: number, base: number, size: number, flip = false) {
  const fronds = [-62, -34, -8, 20, 48];
  for (const [i, angle] of fronds.entries()) {
    const len = (70 - Math.abs(angle) * 0.35) * size * 0.25;
    const rad = (((flip ? -angle : angle) - 90) * Math.PI) / 180;
    for (let k = 0; k < len; k += 1) {
      const t = k / len;
      const x = Math.round(cx + Math.cos(rad) * k + (flip ? 1 : -1) * t * t * 3);
      const y = Math.round(base + Math.sin(rad) * k + t * t * len * 0.35);
      p.set(x, y, "leaf1");
      if (k % 2 === 0 && k > 1 && k < len - 1) {
        p.set(x - 1, y + 1, i % 2 ? "leaf2" : "leaf1");
        p.set(x + 1, y + 1, "leaf2");
        if (t < 0.6) p.set(x + (flip ? -2 : 2), y + 1, "leaf3");
      }
    }
  }
}

/** A secret, once found, by itself (its panel): the same drawing the scene keeps. */
export function secretPortrait(id: GroveSecretId): Pix {
  const { pix } = secretArt(id).art;
  const out = new Pix(pix.w + 2, pix.h + 2);
  out.blit(pix, 1, 1);
  return out;
}
