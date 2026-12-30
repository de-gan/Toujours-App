/**
 * The two of them, every once in a while: a PROPOSAL for the design demo
 * only. Sketched in code at the scene's scale (ten pixels a metre, a little
 * more so that a face can be read), in colours the demo lets you choose.
 */
import { stone } from "@/features/tree/pixel/kit";
import type { ColorName } from "@/features/tree/pixel/palette";
import { rng, type Pix, type Sprite } from "@/features/tree/pixel/pix";
import type { Extra } from "@/features/tree/scene/scene";
import { streamAt } from "@/features/tree/scene/stream";
import { figure, standsOn } from "./figure";
import type { Zone } from "./visitors";

export const HAIR = { black: ["ink0", "slate0"], brown: ["wood1", "wood3"], auburn: ["brick0", "brick2"], blond: ["gold2", "gold3"], grey: ["stone2", "stone4"] } as const;
export const SKIN = { fair: ["rose4", "plaster2"], olive: ["wood5", "wood4"], caramel: ["skin1", "skin0"], brown: ["wood4", "wood3"], deep: ["brick1", "wood1"] } as const;
export const TOP = { burgundy: ["wine2", "wine3", "wine4"], cream: ["plaster2", "cream0", "cream2"], blue: ["blue1", "blue2", "blue3"], sage: ["sage1", "sage2", "sage3"], rose: ["rose1", "rose2", "rose3"], gold: ["gold1", "gold2", "gold3"] } as const;
export const WORN = ["short", "long", "braids"] as const;
export type Look = { hair: keyof typeof HAIR; worn: (typeof WORN)[number]; skin: keyof typeof SKIN; top: keyof typeof TOP };
export type Pair = readonly [Look, Look];
export const LOOKS: Pair = [
  { hair: "brown", worn: "braids", skin: "caramel", top: "cream" },
  { hair: "black", worn: "short", skin: "fair", top: "burgundy" },
];
const LEGS: readonly (readonly [ColorName, ColorName])[] = [["slate2", "slate3"], ["slate0", "slate1"]];

/** k: hair where it is worn long, nothing where it is not. m: long hair over the shoulder, or the top. Braids are laid over (`BRAIDS`). */
function keyOf(look: Look, who: 0 | 1): Sprite["key"] {
  const [h, H] = HAIR[look.hair];
  const [s, S] = SKIN[look.skin];
  const [u, t, T] = TOP[look.top];
  const [l, L] = LEGS[who];
  return { h, H, s, S, u, t, T, l, L, f: "bark1", e: "ink0", r: "rose3", ...(look.worn === "long" ? { k: h, m: h } : { m: t }), b: "cream2", B: "cream0", c: "wine3" };
}

/* ------------------------------------------------------------ the drawings */

const HEAD = {
  front: ["..hHHhh..", ".hHhhhhh.", ".hhssshh.", ".hsesesh.", ".krsssrk.", ".kksSskk."],
  /** Eyes closed, content. */
  rest: ["..hHHhh..", ".hHhhhhh.", ".hhssshh.", ".hsSsSsh.", ".krsssrk.", ".kksSskk."],
  side: [".hHHhh..", "hHHhhhh.", "hhhhsss.", "hhhsses.", "kkhssss.", "kk.sS..."],
};
const TORSO = {
  /** Hands in the lap. */
  front: [".mTTsTTm.", "tmTTTTTmu", "tTuTTTuTu", "tTuTTTuTu", ".tssssst."],
  /** An arm about the other. */
  arm: [".mTTsTTmtt", "tmTTTTTmuu", "tTuTTTuT..", "tTuTTTut..", ".tssTTt..."],
  book: [".mTTsTTm.", "tmTTTTTmu", "tTBBcBBTu", "tsBBcBBsu", ".tBBcBBt."],
  can: [".kTTt...", "kkTTTt..", ".tTtTT..", ".tTTtTss", ".tTTTt..", ".tTTT...", ".uttt..."],
  push: [".kTTt....", "kkTTTtttt", ".tTTTTTTs", ".tTTTt...", ".tTTT....", ".tTTT....", ".uttt...."],
  pull: [".kTTt...", "kkTTTt..", ".tTTtTts", ".tTTTt..", ".tTTT...", ".tTTT...", ".uttt..."],
};
const LEGS_OF = {
  crossed: [".LLlllLLl.", "LLlLlLllLl", ".ff....ff."],
  down: ["LLLlLLLl", "LLlllLLl", "Ll...Ll.", "Ll...Ll.", "ff...ff."],
  dip: ["LLLlLLLl", "LLlllLLl", "ss...ss.", "sS...sS."],
  stand: [".LLLl..", ".LLLl..", ".LLll..", ".LL.l..", ".Ll.ll.", ".ff.ff."],
  kneel: [".LLLLL..", "lLLLLLl.", "ffl..ll."],
};
/** Long braids, each its own strand with the clothes showing between, light and dark crossing down them; gold beads at the ends. */
const BRAIDS = {
  /** From the temples, over the shoulders, to the waist. */
  front: [".h.....h.", "hh.....hh", "hH.....Hh", "H.h...h.H", "h.H...H.h", "H.h...h.H", "h.H...H.h", "H.h...h.H", "h.g...g.h", "g.......g"],
  /** Down the back. */
  side: ["hh....", "hH....", "h.h...", "H.H...", "h.h...", "H.H...", "h.h...", "H.g...", "h.....", "g....."],
  /** Spread over the blanket, above and beyond the head. */
  lying: ["...hHhHhg", ".hHhH....", ".........", ".........", ".........", ".........", ".hHhHg...", "...hHhHhg"],
};
type Part = { s: Sprite; x: number; y: number; flip?: boolean };
const part = (rows: readonly string[], key: Sprite["key"], x: number, y: number, flip = false): Part => ({ s: { rows, key }, x, y, flip });

const plaits = (look: Look, view: keyof typeof BRAIDS, x: number, y: number, flip = false): Part[] => {
  if (look.worn !== "braids") return [];
  const [h, light] = HAIR[look.hair];
  // brown braids cross in two near tones, or they would look checked
  const H = look.hair === "brown" ? "wood2" : light;
  return [part(BRAIDS[view], { h, H, g: "gold3" }, x, y, flip)];
};

/** Someone sitting and seen from the front; (x, y) is under their middle. `bob` lowers the head and shoulders. */
function sitting(p: Pix, x: number, y: number, look: Look, who: 0 | 1, o: { legs?: "crossed" | "down" | "dip"; torso?: "front" | "arm" | "book"; head?: "front" | "rest"; bob?: number; lean?: number; flip?: boolean } = {}) {
  const key = keyOf(look, who);
  const legs = LEGS_OF[o.legs ?? "crossed"];
  const top = y - legs.length + 1;
  const bob = o.bob ?? 0;
  const torso = TORSO[o.torso ?? "front"];
  figure(p, [
    part(legs, key, x - (o.legs && o.legs !== "crossed" ? 4 : 5), top, o.flip),
    part(torso, key, x - 4 - (o.flip ? torso[0].length - 9 : 0), top - 5 + bob, o.flip),
    part(HEAD[o.head ?? "front"], key, x - 4 + (o.lean ?? 0), top - 11 + bob, o.flip),
    ...plaits(look, "front", x - 4 + (o.lean ?? 0), top - 8 + bob, o.flip),
  ]);
}

/** Someone on their feet or knees, seen from the side, facing right (or left). */
function upright(p: Pix, x: number, y: number, look: Look, who: 0 | 1, o: { legs: "stand" | "kneel"; torso: "can" | "push" | "pull"; flip?: boolean; lean?: number }) {
  const key = keyOf(look, who);
  const legs = LEGS_OF[o.legs];
  const torso = TORSO[o.torso];
  const wide = (rows: readonly string[]) => rows[0].length;
  const at = (rows: readonly string[], dx: number) => (o.flip ? x + 4 - dx - wide(rows) + 1 : x - 4 + dx);
  const top = y - legs.length + 1;
  const lean = o.lean ?? 0;
  standsOn(p, x, y, 5);
  figure(p, [
    part(legs, key, at(legs, 0), top, o.flip),
    part(torso, key, at(torso, lean), top - 7, o.flip),
    part(HEAD.side, key, at(HEAD.side, lean), top - 13, o.flip),
    ...plaits(look, "side", at(BRAIDS.side, lean - 1), top - 10, o.flip),
  ]);
}

/** On their back, head to the right (or left): 21 long. The chest rises a pixel with each breath. */
const LYING = [
  ["................kkk..", "..........TTTt.hhhhk.", "..LLLLLLlTTTTTshsshhk", "ffLLLLLLlTTTTTsesshHh", "ffllllllltttttssrshHh", "...lllllluuuuu.shhhk.", "........ssstt...kk..."],
  ["..........TTT...kkk..", ".........TTTTt.hhhhk.", "..LLLLLLlTTTTTshsshhk", "ffLLLLLLlTTTTTsesshHh", "ffllllllltttttssrshHh", "...lllllluuuuu.shhhk.", "........ssstt...kk..."],
];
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
  zone: (s: Setting) => Zone;
  make: (s: Setting, pair: Pair) => Extra[];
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
    id: "lying", name: "Lying under the tree", says: "The two of you are lying under the tree", from: 60,
    zone: () => ({ x: 28, y: 28, rx: 29, ry: 8 }),
    make: (_s, [a, b]) => [
      { ...still("people", 28, 28, { x: -30, y: -14, w: 64, h: 26 }, 8, 4.8, (p, x, y, f) => {
        blanket(p, x, y);
        figure(p, [...plaits(a, "lying", x - 8, y - 6), part(LYING[breath(f)], keyOf(a, 0), x - 21, y - 5)]);
        figure(p, [...plaits(b, "lying", x + 1, y - 2, true), part(LYING[breath(f, 3)], keyOf(b, 1), x + 1, y - 1, true)]);
      }), clear: { rx: 32, ry: 11 } },
    ],
  },
  {
    id: "sitting", name: "Leaning on the trunk", says: "The two of you are sitting against the trunk", from: 150,
    zone: (s) => ({ x: 0, y: 8 + s.trunk * 0.1, rx: 14, ry: 6 }),
    make: (s, [a, b]) => [
      { ...still("people", 0, Math.round(7 + s.trunk * 0.14), { x: -16, y: -20, w: 34, h: 24 }, 8, 5, (p, x, y, f) => {
        standsOn(p, x, y, 13);
        sitting(p, x - 5, y, a, 0, { head: "rest", lean: 1, bob: breath(f) });
        sitting(p, x + 5, y, b, 1, { torso: "arm", flip: true, bob: breath(f, 2) });
      }), clear: { rx: 18, ry: 7 } },
    ],
  },
  {
    id: "bench", name: "On the bench", says: "The two of you are on the bench", needs: ["bench"],
    zone: (s) => { const [x, y] = thing(s, ["bench"]); return { x, y, rx: 15, ry: 5 }; },
    make: (s, [a, b]) => {
      const [x, y] = thing(s, ["bench"]);
      return [still("people", x, y + 1, { x: -16, y: -22, w: 32, h: 25 }, 8, 5, (p, fx, fy, f) => {
        sitting(p, fx - 5, fy - 1, a, 0, { legs: "down", bob: breath(f), lean: 1, head: f > 5 ? "rest" : "front" });
        sitting(p, fx + 5, fy - 1, b, 1, { legs: "down", torso: "arm", flip: true, bob: breath(f, 2) });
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
          upright(p, fx, fy, b, 1, { legs: "stand", torso: out ? "push" : "pull", flip: s.side > 0, lean: out ? 1 : 0 });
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
        sitting(p, fx - 5, fy, a, 0, { torso: "book", bob: breath(f) });
        sitting(p, fx + 5, fy, b, 1, { head: f > 7 ? "rest" : "front", lean: -1, bob: breath(f, 2) });
      }), clear: { rx: 17, ry: 7 } }];
    },
  },
  {
    id: "stream", name: "Feet in the stream", says: "The two of you have your feet in the stream", from: 30,
    zone: () => ({ x: 56, y: 53, rx: 15, ry: 6 }),
    make: (_s, [a, b]) => {
      const y = Math.round(streamAt(56)) - 5;
      return [{ ...still("people", 56, y, { x: -18, y: -20, w: 38, h: 26 }, 8, 4, (p, fx, fy, f) => {
        sitting(p, fx - 5, fy, a, 0, { legs: "dip", bob: breath(f), lean: 1 });
        sitting(p, fx + 5, fy, b, 1, { legs: "dip", torso: "arm", flip: true, bob: breath(f, 3), head: f > 5 ? "rest" : "front" });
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
    id: "watering", name: "Looking after the tree", says: "The two of you are looking after the tree",
    zone: (s) => ({ x: -25 - s.trunk, y: 11, rx: 20, ry: 6 }),
    make: (s, [a, b]) => tending([Math.round(-13 - s.trunk), 13, false], [Math.round(-36 - s.trunk), 9, false], a, b),
  },
];

const CAN: Sprite = { rows: [".sss....", "s...s...", "sSSSs..S", "sSssbbS.", "sSssbS..", ".SssS...", "..bb...."], key: { s: "sage3", S: "sage4", b: "sage1" } };
type Stance = readonly [x: number, y: number, left: boolean];
/** One kneels with a hand in the grass, the other waters. */
function tending([kx, ky, kLeft]: Stance, [sx, sy, sLeft]: Stance, a: Look, b: Look): Extra[] {
  const dir = sLeft ? -1 : 1;
  return [
    { ...still("kneeling", kx, ky, { x: -10, y: -19, w: 21, h: 23 }, 8, 4.4, (p, x, y, f) => upright(p, x, y, a, 0, { legs: "kneel", torso: f > 3 ? "push" : "can", flip: kLeft, lean: f > 3 ? 1 : 0 })), clear: { rx: 8, ry: 4 } },
    { ...still("standing", sx, sy, { x: -17, y: -22, w: 35, h: 27 }, 6, 1.8, (p, x, y, f) => {
      upright(p, x, y, b, 1, { legs: "stand", torso: "can", flip: sLeft });
      figure(p, [{ s: CAN, x: sLeft ? x - 11 : x + 5, y: y - 12, flip: sLeft }]);
      for (let i = 0; i < 5; i += 1) p.set(x + dir * (13 + (i % 3)), y - 7 + ((i * 4 + f * 2) % 11), i % 2 ? "water5" : "water4");
    }), clear: { rx: 8, ry: 4 } },
  ];
}

/** The one in the swing: face to us, arms on the tire, legs over its edge. */
export function rider(p: Pix, x: number, y: number, look: Look) {
  const key = keyOf(look, 0);
  figure(p, [
    part(["LLlLLl", "Ll..Ll", "Ll..Ll", "ff..ff"], key, x - 3, y - 1),
    part([".mTTTm.", "tTTTTTu", "tTTTTTu", "s.TTT.s"], key, x - 3, y - 5),
    part(HEAD.front, key, x - 4, y - 11),
    ...plaits(look, "front", x - 4, y - 8),
  ]);
}

/** Now and then, on about a visit in four, they are there; or in the way you asked for. */
export function peopleOn(visit: number, wish: string, s: Setting, pair: Pair): { pose: Pose; extras: Extra[]; zone: Zone } | null {
  if (wish === "none") return null;
  const can = POSES.filter((q) => s.cycles >= (q.from ?? 0) && (!q.needs || q.needs.some((id) => s.owned.has(id))));
  const r = rng(visit * 6007 + 11);
  if (wish === "chance" && r() > 0.27) return null;
  const pose = wish === "chance" ? can[Math.floor(r() * can.length)] : can.find((q) => q.id === wish);
  return pose ? { pose, extras: pose.make(s, pair), zone: pose.zone(s) } : null;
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
