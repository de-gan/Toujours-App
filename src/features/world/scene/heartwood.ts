/**
 * The Moonlit Grove's geometry: one composition, 1600 × 900 scene units,
 * like the Meadow (scene/meadow.ts): fitted whole on desktop, fitted to the
 * height and panned sideways on phones, starting at the Heartwood.
 *
 * Everything the Grove draws is placed here, so the drawings never know
 * where they stand: the tree (its base, and for each stage where its
 * branches hold a nest, lanterns, ribbons and hollows), the tap areas (the
 * tree, and the three spots where the Grove's find can be), and where each
 * milestone's change appears. Things lower on the screen are nearer and
 * drawn in front (z-order = base y).
 *
 * Tap areas never overlap and are at least MIN_TAP (tests/unit/world-heartwood.test.mjs).
 *
 * Only type imports: the unit tests load this file directly with Node.
 */
import type { GrovePlaceId, GroveSpotId, HeartwoodMilestoneId, HeartwoodStage } from "../constants";

export const GROVE_SCENE = { width: 1600, height: 900, horizon: 420 } as const;

/** 44 CSS px at the smallest scale the phone layout reaches (0.6), as in the Meadow. */
export const GROVE_MIN_TAP = 74;

/** Where the phone layout starts its sideways pan: the Heartwood's trunk. */
export const GROVE_FOCUS_X = 800;

export type Box = { x0: number; y0: number; x1: number; y1: number };
type Footprint = { cx: number; base: number; width: number; height: number };

const boxOf = (f: Footprint): Box => ({ x0: f.cx - f.width / 2, x1: f.cx + f.width / 2, y0: f.base - f.height, y1: f.base });

/** The Heartwood stands here at every stage: the foot of its trunk. */
export const TREE = { cx: 800, base: 650 } as const;

/** Tapping the trunk opens the Heartwood. */
export const TREE_TAP: Box = boxOf({ cx: 800, base: 664, width: 140, height: 250 });

/** Where the Grove's daily find can be: among the roots, on the old stump, by the stream. */
export const GROVE_SPOTS: Record<GroveSpotId, Box> = {
  roots: boxOf({ cx: 656, base: 700, width: 112, height: 90 }),
  stump: boxOf({ cx: 470, base: 690, width: 124, height: 104 }),
  stream: boxOf({ cx: 1196, base: 772, width: 130, height: 90 }),
};

/** Where the stage's branches can hold things (scene units). */
export type TreeAnchors = {
  /** How high the crown reaches (its top, in y), for the stars and the falling leaves. */
  crownTop: number;
  crown: { cx: number; cy: number; rx: number; ry: number };
  nest: [number, number];
  ribbon: [number, number];
  lanterns: [number, number][];
  hollows: [number, number][];
};

export const TREE_ANCHORS: Record<HeartwoodStage, TreeAnchors> = {
  1: { crownTop: 448, crown: { cx: 800, cy: 500, rx: 92, ry: 56 }, nest: [770, 520], ribbon: [748, 548], lanterns: [[742, 560], [858, 548]], hollows: [] },
  2: { crownTop: 330, crown: { cx: 800, cy: 410, rx: 170, ry: 92 }, nest: [716, 446], ribbon: [690, 474], lanterns: [[700, 488], [906, 470]], hollows: [] },
  3: { crownTop: 196, crown: { cx: 800, cy: 316, rx: 270, ry: 136 }, nest: [662, 386], ribbon: [612, 420], lanterns: [[640, 432], [944, 420], [868, 446]], hollows: [[812, 520]] },
  4: { crownTop: 86, crown: { cx: 800, cy: 236, rx: 380, ry: 170 }, nest: [604, 330], ribbon: [548, 372], lanterns: [[560, 392], [700, 420], [960, 404], [1060, 384]], hollows: [[818, 478]] },
  5: { crownTop: 24, crown: { cx: 790, cy: 196, rx: 470, ry: 190 }, nest: [560, 300], ribbon: [470, 352], lanterns: [[492, 370], [640, 404], [972, 396], [1120, 372], [1040, 300]], hollows: [[826, 452], [690, 352], [944, 330]] },
};

/**
 * Where each milestone's change stands (its base y orders it among the
 * rest). Changes to the tree itself (its branches, trunk, crown, glow) are
 * drawn with the tree, so they have no place here.
 */
export const FEATURE_PLACES: Partial<Record<HeartwoodMilestoneId, { x: number; base: number }>> = {
  "glowing-stone": { x: 906, base: 676 },
  "grass-tufts": { x: 800, base: 700 },
  "wild-violets": { x: 800, base: 712 },
  "root-flowers": { x: 800, base: 668 },
  "first-visitors": { x: 1088, base: 724 },
  "moss-carpet": { x: 800, base: 662 },
  "little-pond": { x: 524, base: 800 },
  "mushroom-ring": { x: 650, base: 748 },
  "reed-bank": { x: 524, base: 806 },
  "rare-blooms": { x: 800, base: 718 },
  "stone-bench": { x: 1020, base: 682 },
  "rare-visitors": { x: 1392, base: 566 },
  "heart-of-the-wood": { x: 800, base: 760 },
  "cottage-lanterns": { x: 960, base: 860 },
  moonflowers: { x: 524, base: 812 },
  "star-blossoms": { x: 1010, base: 796 },
  "rose-arbour": { x: 300, base: 618 },
};

/** The path from the near edge to the tree, and the stream's course, for the drawings and the lanterns. */
export const PATH = "M930,900C918,840 900,780 872,734C852,702 834,682 818,668L848,664C874,688 900,716 924,752C952,798 980,850 1004,900Z";
export const STREAM =
  "M1600,488C1540,500 1470,536 1384,582C1300,626 1222,664 1186,712C1160,748 1182,792 1238,832C1280,862 1320,884 1346,900L1430,900C1398,876 1348,846 1306,812C1258,776 1240,744 1260,712C1290,672 1360,634 1440,594C1500,564 1560,538 1600,530Z";

/** How far the roots reach at each stage (the drawings spread with them). */
export const ROOT_REACH: Record<HeartwoodStage, number> = { 1: 30, 2: 72, 3: 150, 4: 246, 5: 330 };

/**
 * Where each of the day's moments, visitors and secrets is drawn and tapped
 * (its centre, scene units), at each stage: the ground places stay put (each
 * moment draws its own small change there), the branches move as the tree grows. The tap area is GROVE_PLACE_TAP
 * around it; two places that can show at the same stage never overlap, and
 * none overlaps the tree or a find spot (tests/unit/world-heartwood.test.mjs).
 * No centre is below y 790, so none is under the bottom navigation, on a
 * phone (centred) or on a desktop (bottom left).
 */
export const GROVE_PLACE_TAP = 80;

export function grovePlace(place: GrovePlaceId, stage: HeartwoodStage): { x: number; y: number } {
  const a = TREE_ANCHORS[stage];
  const { cx, cy, rx, ry } = a.crown;
  switch (place) {
    case "ferns": return { x: 250, y: 700 };
    case "grass": return { x: 1470, y: 760 };
    case "roots": return { x: 740, y: 790 };
    case "low-branch": return { x: Math.max(cx + rx * 0.7, 920), y: cy + ry * 0.55 };
    case "high-branch": return { x: Math.min(cx - rx * 0.5, 690), y: cy - ry * 0.4 };
    case "root-flowers": return { x: 760, y: 706 };
    case "moss": return { x: 840, y: 706 };
    case "stone": return { x: 922, y: 670 };
    case "violets": return { x: 1010, y: 740 };
    case "glade": return { x: 1090, y: 680 };
    case "rare-blooms": return { x: 920, y: 790 };
    case "mushrooms": return { x: 650, y: 760 };
    case "pond": return { x: 530, y: 790 };
    case "reeds": return { x: 410, y: 770 };
    case "moonflowers": return { x: 300, y: 780 };
    case "pond-edge": return { x: 330, y: 690 };
    case "clearing": return { x: 1392, y: 520 };
    case "nest": return { x: a.nest[0], y: a.nest[1] };
    case "nest-rim": return { x: a.nest[0] - 80, y: a.nest[1] + 6 };
    case "crown": return { x: cx + rx * 0.28, y: cy - ry * 0.25 };
    case "hollow": {
      const h = a.hollows.at(-1) ?? [cx + rx * 0.4, cy + ry * 0.2];
      return { x: h[0], y: h[1] };
    }
  }
}

/** The stage from which each place can be in use (its milestones' stages). */
export const GROVE_PLACE_FROM: Record<GrovePlaceId, HeartwoodStage> = {
  ferns: 1, grass: 1, roots: 1, "low-branch": 1, "high-branch": 1, violets: 1, glade: 1, stone: 1,
  "root-flowers": 2, moss: 2,
  mushrooms: 3, reeds: 3, pond: 3, moonflowers: 3, nest: 3, "nest-rim": 3, crown: 3,
  "pond-edge": 4, "rare-blooms": 4,
  clearing: 5, hollow: 5,
};

export function grovePlaceBox(place: GrovePlaceId, stage: HeartwoodStage): Box {
  const { x, y } = grovePlace(place, stage);
  const r = GROVE_PLACE_TAP / 2;
  return { x0: x - r, y0: y - r, x1: x + r, y1: y + r };
}


/** Where a second thing at a taken place may go instead (steps of 40 units, just clear of it), nearest first. */
const NUDGES = Array.from({ length: 81 }, (_, i) => [((i % 9) - 4) * 40, (Math.floor(i / 9) - 4) * 40] as const)
  .filter(([dx, dy]) => Math.abs(dx) >= GROVE_PLACE_TAP || Math.abs(dy) >= GROVE_PLACE_TAP)
  .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
const overlapping = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * The tap areas of the day's things, in order. Two of them can share a place
 * (a visitor and a moment at the roots, the moth and a secret among the
 * moonflowers): the first keeps it, a later one moves beside it, clear of
 * the tree, the find spots, every place open at this stage and everything
 * laid out before it, inside the scene and above the navigation.
 */
export function groveLayout(places: readonly GrovePlaceId[], stage: HeartwoodStage): Box[] {
  const fixed: Box[] = [TREE_TAP, ...Object.values(GROVE_SPOTS)];
  const open = (Object.keys(GROVE_PLACE_FROM) as GrovePlaceId[]).filter((p) => GROVE_PLACE_FROM[p] <= stage);
  const taken: Box[] = [];
  const used = new Set<GrovePlaceId>();
  return places.map((place) => {
    let box = grovePlaceBox(place, stage);
    if (used.has(place)) {
      const others = [...fixed, ...open.filter((p) => p !== place).map((p) => grovePlaceBox(p, stage)), ...taken];
      const { x, y } = grovePlace(place, stage);
      const r = GROVE_PLACE_TAP / 2;
      for (const [dx, dy] of NUDGES) {
        const cx = x + dx;
        const cy = y + dy;
        const next = { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r };
        const inside = next.x0 >= 0 && next.y0 >= 0 && next.x1 <= GROVE_SCENE.width && cy <= 790;
        if (inside && !others.some((o) => overlapping(o, next))) {
          box = next;
          break;
        }
      }
    }
    used.add(place);
    taken.push(box);
    return box;
  });
}
