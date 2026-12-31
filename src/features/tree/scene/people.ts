/**
 * The two of them, every once in a while. The poses that need something from
 * the shop are only in the design demo so far. Sketched in code at the scene's scale (ten pixels a metre, a little
 * more so that a face can be read), as each of them chose to look (characters.ts).
 */
import { stone } from "../pixel/kit";
import { rng, type Pix, type Sprite } from "../pixel/pix";
import type { Extra } from "./scene";
import { girthAt, type GrowthConfig } from "./growth";
import { streamAt } from "./stream";
import { LOW_BOUGH, skeletonOf } from "./tree";
import { figure, standsOn } from "./figure";
import { lying, sitting, upright, type Look } from "./characters";

/** Ground that is taken: nobody else stands there. */
export type Zone = { x: number; y: number; rx: number; ry: number };
/** The second is missing when only one of them is there. */
export type Company = readonly [Look, Look | null];

function blanket(p: Pix, x: number, y: number) {
  standsOn(p, x + 1, y + 2, 28);
  for (let j = -7; j <= 7; j += 1) {
    const inset = Math.round((7 - j) * 0.35);
    for (let i = -26 + inset; i <= 26 + inset; i += 1) {
      const edge = j === -7 || j === 7 || i === -26 + inset || i === 26 + inset;
      const check = (Math.floor((i + 40 - inset) / 6) + Math.floor((j + 14) / 4)) % 2;
      p.set(x + i, y + j, edge ? (j === 7 ? "wine1" : "wine3") : check ? "cream0" : "wine4");
    }
  }
}

/* ------------------------------------------------------------ what they do */

/** How far along the low bough the swing is tied. */
export const SWING_AT = 0.72;

export type Setting = {
  cycles: number;
  /** Half the trunk's width at the ground, in art pixels. */
  trunk: number;
  /** Where the things they own stand, by item id. */
  owned: ReadonlyMap<string, readonly [x: number, y: number]>;
  /** The low bough reaches this way. */
  side: 1 | -1;
};
export type Pose = {
  id: string;
  /** For the menu, and for the line that says who is here. */
  name: string;
  says: string;
  from?: number;
  /** One of these must be in the picture. */
  needs?: readonly string[];
  /** One person alone can do it too. */
  solo?: true;
  zone: (s: Setting) => Zone;
  make: (s: Setting, pair: Company) => Extra[];
};

const still = (id: string, x: number, y: number, box: { x: number; y: number; w: number; h: number }, frames: number, seconds: number, draw: Extra["draw"]): Extra => ({ id, x, y, draw, moves: { frames, seconds, box } });
/** Up and down with the breath, over eight drawings; `off` puts the second a little behind. */
const breath = (frame: number, off = 0) => ((frame + off) % 8 < 4 ? 0 : 1);
const FLOWERS = ["white-roses", "blue-roses", "tulips", "shrub", "butterflies", "moonflower"] as const;
const thing = (s: Setting, ids: readonly string[]) => ids.map((id) => s.owned.get(id)).find(Boolean) ?? ([0, 0] as const);
/** The side with more room for someone to stand beside it. */
const beside = (x: number) => (x > 0 ? -1 : 1);

export const POSES: readonly Pose[] = [
  {
    id: "lying", solo: true, name: "Lying under the tree", says: "The two of you are lying under the tree", from: 60,
    zone: () => ({ x: 28, y: 28, rx: 29, ry: 8 }),
    make: (_s, [a, b]) => [
      { ...still("people", 28, 28, { x: -30, y: -14, w: 64, h: 26 }, 8, 4.8, (p, x, y, f) => {
        blanket(p, x, y);
        lying(p, x - 21, y - 5, a, breath(f));
        if (b) lying(p, x + 1, y - 1, b, breath(f, 3), true);
      }), clear: { rx: 32, ry: 11 } },
    ],
  },
  {
    id: "sitting", solo: true, name: "Leaning on the trunk", says: "The two of you are sitting against the trunk", from: 150,
    zone: (s) => ({ x: 0, y: 8 + s.trunk * 0.1, rx: 14, ry: 6 }),
    make: (s, [a, b]) => [
      { ...still("people", 0, Math.round(7 + s.trunk * 0.14), { x: -16, y: -20, w: 34, h: 24 }, 8, 5, (p, x, y, f) => {
        standsOn(p, x, y, 13);
        sitting(p, x - 5, y, a, { head: "rest", lean: 1, bob: breath(f) });
        if (b) sitting(p, x + 5, y, b, { torso: "arm", flip: true, bob: breath(f, 2) });
      }), clear: { rx: 18, ry: 7 } },
    ],
  },
  {
    id: "bench", name: "On the bench", says: "The two of you are on the bench", needs: ["bench"],
    zone: (s) => { const [x, y] = thing(s, ["bench"]); return { x, y, rx: 15, ry: 5 }; },
    make: (s, [a, b]) => {
      const [x, y] = thing(s, ["bench"]);
      return [still("people", x, y + 1, { x: -16, y: -22, w: 32, h: 25 }, 8, 5, (p, fx, fy, f) => {
        sitting(p, fx - 5, fy - 1, a, { legs: "down", bob: breath(f), lean: 1, head: f > 5 ? "rest" : "front" });
        if (b) sitting(p, fx + 5, fy - 1, b, { legs: "down", torso: "arm", flip: true, bob: breath(f, 2) });
      })];
    },
  },
  {
    id: "swing", name: "On the tire swing", says: "One of you is on the swing, and the other is pushing", needs: ["swing"], from: 300,
    // the swing itself carries the one who rides (items.ts)
    zone: (s) => ({ x: s.side * 34, y: 5, rx: 26, ry: 6 }),
    make: (s, [, b]) => {
      return [{
        ...still("people", 0, 0, { x: -14, y: -24, w: 28, h: 28 }, 12, 3.6, (p, fx, fy, f) => {
          // the push comes just as the swing turns back
          const out = s.side > 0 ? f > 2 && f < 7 : f > 8 || f < 1;
          if (b) upright(p, fx, fy, b, { legs: "stand", torso: out ? "push" : "pull", flip: s.side > 0, lean: out ? 1 : 0 });
        }),
        on: (tree) => {
          const at = tree.bough(tree.low, SWING_AT);
          return at && { x: at.x + s.side * 24, y: tree.ground + 6 };
        },
      }, { id: "trodden", x: s.side * 48, y: 6, clear: { rx: 32, ry: 8 }, draw: () => {} }];
    },
  },
  {
    id: "reading", name: "Reading together", says: "The two of you are reading under the tree", needs: ["books"],
    zone: (s) => { const [x, y] = thing(s, ["books"]); return { x: x + 17, y: y + 2, rx: 14, ry: 5 }; },
    make: (s, [a, b]) => {
      const [x, y] = thing(s, ["books"]);
      return [{ ...still("people", x + 18, y + 2, { x: -15, y: -20, w: 32, h: 24 }, 12, 9, (p, fx, fy, f) => {
        standsOn(p, fx, fy, 13);
        sitting(p, fx - 5, fy, a, { torso: "book", bob: breath(f) });
        if (b) sitting(p, fx + 5, fy, b, { head: f > 7 ? "rest" : "front", lean: -1, bob: breath(f, 2) });
      }), clear: { rx: 17, ry: 7 } }];
    },
  },
  {
    id: "stream", solo: true, name: "Feet in the stream", says: "The two of you have your feet in the stream", from: 30,
    zone: () => ({ x: 56, y: 53, rx: 15, ry: 6 }),
    make: (_s, [a, b]) => {
      const y = Math.round(streamAt(56)) - 5;
      return [{ ...still("people", 56, y, { x: -18, y: -20, w: 38, h: 26 }, 8, 4, (p, fx, fy, f) => {
        sitting(p, fx - 5, fy, a, { legs: "dip", bob: breath(f), lean: 1 });
        if (b) sitting(p, fx + 5, fy, b, { legs: "dip", torso: "arm", flip: true, bob: breath(f, 3), head: f > 5 ? "rest" : "front" });
        // rings where the water is stirred
        const wide = [2, 3, 4, 4][f % 4];
        for (const at of [-8, -3, 2, 7]) p.hline(fx + at - (wide >> 1), fx + at + (wide >> 1), fy + 1 + (f % 4 > 1 ? 1 : 0), f % 4 === 3 ? "water3" : "water5");
      }), clear: { rx: 16, ry: 9 } }];
    },
  },
  {
    id: "flowers", name: "Tending the flowers", says: "The two of you are looking after the flowers", needs: FLOWERS,
    zone: (s) => { const [x, y] = thing(s, FLOWERS); return { x, y: y + 2, rx: 30, ry: 5 }; },
    make: (s, [a, b]) => {
      const [x, y] = thing(s, FLOWERS);
      const side = beside(x);
      return tending([x + side * 17, y + 4, side > 0], [x - side * 22, y + 1, side < 0], a, b);
    },
  },
  {
    id: "watering", solo: true, name: "Looking after the tree", says: "The two of you are looking after the tree",
    // on the right, as the watering can comes down on the left (watering.tsx), and nearer than the stone there
    zone: (s) => ({ x: 25 + s.trunk, y: 16, rx: 20, ry: 6 }),
    make: (s, [a, b]) => tending([Math.round(13 + s.trunk), 14, true], [Math.round(36 + s.trunk), 18, true], a, b),
  },
];

const CAN: Sprite = { rows: [".sss....", "s...s...", "sSSSs..S", "sSssbbS.", "sSssbS..", ".SssS...", "..bb...."], key: { s: "sage3", S: "sage4", b: "sage1" } };
type Stance = readonly [x: number, y: number, left: boolean];
/** One kneels with a hand in the grass, the other waters. */
function tending([kx, ky, kLeft]: Stance, [sx, sy, sLeft]: Stance, a: Look, b: Look | null): Extra[] {
  const dir = sLeft ? -1 : 1;
  return [
    { ...still("kneeling", kx, ky, { x: -10, y: -19, w: 21, h: 23 }, 8, 4.4, (p, x, y, f) => upright(p, x, y, a, { legs: "kneel", torso: f > 3 ? "push" : "can", flip: kLeft, lean: f > 3 ? 1 : 0 })), clear: { rx: 8, ry: 4 } },
    ...(b ? [{ ...still("standing", sx, sy, { x: -17, y: -22, w: 35, h: 27 }, 6, 1.8, (p, x, y, f) => {
      upright(p, x, y, b, { legs: "stand", torso: "can", flip: sLeft });
      figure(p, [{ s: CAN, x: sLeft ? x - 11 : x + 5, y: y - 12, flip: sLeft }]);
      for (let i = 0; i < 5; i += 1) p.set(x + dir * (13 + (i % 3)), y - 7 + ((i * 4 + f * 2) % 11), i % 2 ? "water5" : "water4");
    }), clear: { rx: 8, ry: 4 } }] : []),
  ];
}

/** Now and then ("chance", about one visit in four), whenever there is something they can do ("always"), or in the way you asked for. */
export function peopleOn(visit: number, wish: string, s: Setting, pair: Company): { pose: Pose; extras: Extra[]; zone: Zone } | null {
  if (wish === "none") return null;
  const can = POSES.filter((q) => s.cycles >= (q.from ?? 0) && (!q.needs || q.needs.some((id) => s.owned.has(id))) && (pair[1] || q.solo));
  const r = rng(visit * 6007 + 11);
  const luck = r();
  if (wish === "chance" && luck > 0.27) return null;
  const pose = wish === "chance" || wish === "always" ? can[Math.floor(r() * can.length)] : can.find((q) => q.id === wish);
  return pose ? { pose, extras: pose.make(s, pair), zone: pose.zone(s) } : null;
}

const NOTHING_OWNED: Setting["owned"] = new Map();
/**
 * The two of you on the live page. The day and the light decide, not a throw
 * of the dice, so both partners find the same picture however often they look.
 */
export function companyAt({ seed, cycles, growth, today, phase, looks, always }: { seed: number; cycles: number; growth: GrowthConfig; today: string; phase: string; looks: readonly Look[]; always: boolean }) {
  if (!looks.length) return null;
  let visit = seed % 65_521;
  for (const c of `${today}${phase}`) visit = (visit * 31 + c.charCodeAt(0)) % 65_521;
  const setting: Setting = { cycles, trunk: girthAt(growth, cycles) / 2, owned: NOTHING_OWNED, side: skeletonOf(seed).boughs[LOW_BOUGH].to[0] > 0 ? 1 : -1 };
  return peopleOn(visit, always ? "always" : "chance", setting, [looks[0], looks[1] ?? null]);
}

/** Kept here so the bench they sit on and the drawings of them share one scale. 30 × 13, seen from the front. */
export function parkBench(p: Pix, x: number, y: number) {
  standsOn(p, x + 1, y, 17);
  for (const ex of [x - 14, x + 13]) {
    p.vline(ex, y - 12, y, "ink1");
    p.vline(ex + 1, y - 12, y - 1, "slate1");
    p.hline(ex - 1, ex + 2, y, "ink1");
  }
  for (const [dy, c] of [[-13, "wood4"], [-12, "wood3"], [-11, "ink1"], [-10, "wood4"], [-9, "wood2"], [-8, "ink1"], [-6, "wood5"], [-5, "wood4"], [-4, "wood3"], [-3, "ink1"]] as const) p.hline(x - 15, x + 15, y + dy, c);
  p.vline(x - 16, y - 13, y - 3, "ink1");
  p.vline(x + 16, y - 13, y - 3, "ink1");
  p.hline(x - 15, x + 15, y - 14, "ink1");
  stone(p, x - 19, y - 1, 4, 3, ["stone0", "stone2", "stone3", "leaf3"]);
}
