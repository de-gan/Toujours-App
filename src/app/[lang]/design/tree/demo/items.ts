/**
 * What the shop could sell: a PROPOSAL for phase 3, for the design demo only.
 * Prices are the brief's. The drawings are sketches in code, in the locked
 * palette; the final ones are to be drawn in OpenPixel.
 */
import { ROSE_BLUE, ROSE_BUD, ROSE_BUD_WHITE, ROSE_WHITE, shadow, shrub, stone, tulips } from "@/features/tree/pixel/kit";
import { NAMES, type ColorName } from "@/features/tree/pixel/palette";
import { bayer, noise2, Pix, rng, type Mote, type Sprite } from "@/features/tree/pixel/pix";
import type { Light } from "@/features/tree/pixel/scene";
import { heightAt, ripeness, type GrowthConfig } from "@/features/tree/scene/growth";
import type { Extra } from "@/features/tree/scene/scene";
import { streamAt } from "@/features/tree/scene/stream";
import { figure, leafy, SHADE } from "@/features/tree/scene/figure";
import { rider, type Look } from "@/features/tree/scene/characters";
import { parkBench, SWING_AT } from "@/features/tree/scene/people";

export type Size = "small" | "large" | "water" | "seat" | "shade" | "tree";
export type Item = {
  id: string;
  name: string;
  group: "Flora" | "Around the tree" | "Magic" | "On the tree";
  price: number;
  /** Watered days the tree needs first (things that hang on it). */
  from?: number;
  /** Which places it may take; "tree" hangs on it. */
  size: Size;
  clear?: { rx: number; ry: number };
  draw?: (p: Pix, x: number, y: number) => Light[] | void;
  motes?: Mote[];
};

/* ------------------------------------------------------------- around it */

/** A pond: a stone rim, banded water and lily pads. */
function pond(p: Pix, x: number, y: number) {
  p.ellipse(x, y, 25, 9.5, (_x, _y, nx, ny) => (Math.hypot(nx, ny) > 0.93 && bayer(_x, _y) > 0.5 ? null : "grass1"));
  p.ellipse(x, y, 22, 7.6, (px, py, nx, ny) => {
    const v = ny * 0.7 + nx * 0.2 + Math.sin(px / 5 + py) * 0.12 + (bayer(px, py) - 0.5) * 0.16;
    return ny < -0.62 ? "water0" : v < -0.2 ? "water1" : v < 0.28 ? "water2" : "water3";
  });
  for (const [dx, dy, w] of [[-11, -3, 5], [6, 3, 6], [9, -4, 4], [-4, 4, 4]]) p.hline(x + dx, x + dx + w, y + dy, "water4");
  const r = rng(12);
  for (let i = 0; i < 15; i += 1) {
    const a = (i / 15) * Math.PI * 2 + r() * 0.2;
    const w = 5 + Math.round(r() * 3);
    stone(p, Math.round(x + Math.cos(a) * 23 - w / 2), Math.round(y + Math.sin(a) * 8.4 - 2), w, 4, ["stone0", "stone2", "stone3", "stone4"]);
  }
  for (const [dx, dy] of [[-8, 1], [4, -2], [9, 1]]) {
    p.ellipse(x + dx, y + dy, 3.4, 1.6, (_x, _y, nx, ny) => (nx > 0.1 && Math.abs(ny) < 0.35 ? null : ny < 0 ? "leaf4" : "leaf3"));
  }
}

const LOTUS: Sprite = { rows: ["....d....", "..d.d.d..", ".cdcdcdc.", "bcddcddcb", ".bcbcbcb.", "..aabaa.."], key: { a: "rose1", b: "rose2", c: "rose3", d: "rose4" } };
const LOTUS_BUD: Sprite = { rows: [".d.", "cdb", "ccb", ".a."], key: { a: "leaf2", b: "rose1", c: "rose2", d: "rose4" } };
/** Lotus: three flowers and a bud above their round leaves, on whatever water there is. */
function lotus(p: Pix, x: number, y: number) {
  for (const [dx, dy, rx] of [[-9, 1, 5], [0, -2.5, 4.4], [8, 1.5, 5.4], [-1, 3.5, 4]] as const) {
    p.ellipse(x + dx, y + dy + 1, rx, rx * 0.42, "water0");
    p.ellipse(x + dx, y + dy, rx, rx * 0.42, (_x, _y, nx, ny) => (nx > 0.15 && Math.abs(ny) < 0.3 ? null : ny < -0.25 ? "leaf5" : ny < 0.4 ? "leaf4" : "leaf3"));
  }
  p.sprite(LOTUS, x - 13, y - 5);
  p.sprite(LOTUS, x + 4, y - 4);
  p.sprite({ rows: LOTUS.rows, key: { a: "white0", b: "white1", c: "white2", d: "white3" } }, x - 5, y - 1);
  p.vline(x + 1, y - 6, y - 3, "leaf3");
  p.sprite(LOTUS_BUD, x, y - 10);
}

/** Two rose bushes of one colour, one tall, one low. */
const roses = (white: boolean) => (to: Pix, tx: number, ty: number) => {
  shadow(to, tx + 3, ty + 1, 14, 2.8, SHADE);
  leafy(to, tx, ty, (p, x, y) => {
    p.clump(x - 5, y - 7, 8.5, 8, ["leaf0", "leaf1", "leaf2", "leaf3"], 9);
    p.clump(x + 6, y - 4, 7.5, 5.5, ["leaf0", "leaf1", "leaf2", "leaf3"], 14);
    const r = rng(white ? 31 : 32);
    for (let i = 0; i < 12; i += 1) {
      const [px, py] = [Math.round(x - 11 + r() * 24), Math.round(y - 14 + r() * 12)];
      if (p.get(px, py)) p.set(px, py, "leaf4");
    }
    const [bloom, bud] = white ? [ROSE_WHITE, ROSE_BUD_WHITE] : [ROSE_BLUE, ROSE_BUD];
    for (const [i, [dx, dy]] of [[-12, -12], [-5, -15], [-7, -7], [2, -9], [8, -6]].entries()) p.sprite(bloom, x + dx, y + dy, i % 2 === 1);
    for (const [dx, dy] of [[0, -4], [-12, -5]]) p.sprite(bud, x + dx, y + dy);
  });
};

/** A pile of books in the shade, one left open beside it. */
function books(p: Pix, x: number, y: number) {
  shadow(p, x + 2, y + 1, 12, 2.4, SHADE);
  const cover = { a: "wine2", b: "wine3", p: "cream1", q: "cream0", c: "blue1", d: "blue2", g: "gold2", e: "sage1", f: "sage2" };
  figure(p, [
    { s: { rows: [".eeeeeefff.", ".qpppppppf.", "ccccccddddd", "cqpppppppgd", "ccccccddddd", "aaaaabbbb..", "aqppppppb..", "aaaaabbbb.."], key: cover }, x: x - 10, y: y - 8 },
    { s: { rows: [".ppp.ppp.", "pqqppqqpp", "pppqcpppq", "aaaaaaaaa"], key: { ...cover, c: "plaster1" } }, x: x + 3, y: y - 3 },
  ]);
}

/** A stone arch with ivy and white roses on it. 34 × 42. */
function arch(p: Pix, x: number, y: number) {
  shadow(p, x + 4, y + 1, 20, 3, SHADE);
  const top = y - 26;
  const r = rng(4);
  const block = (bx: number, by: number, w: number, h: number) => {
    p.rect(bx, by, w, h, "stone2");
    p.hline(bx, bx + w - 1, by, "stone4");
    p.vline(bx, by, by + h - 1, "stone3");
    p.hline(bx, bx + w - 1, by + h - 1, "stone1");
    p.vline(bx + w - 1, by + 1, by + h - 1, "stone1");
    if (r() < 0.5) p.set(bx + 2, by + 2, "stone1");
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i += 1) block(x + side * 13 - 3 - (i % 2), y - 5 - i * 5, 7 + (i % 2), 5);
    block(x + side * 13 - 5, y - 2, 10, 3);
  }
  for (let py = top - 18; py <= top; py += 1) {
    for (let px = x - 17; px <= x + 17; px += 1) {
      const d = Math.hypot(px - x, (py - top) * 1.05);
      if (d < 9.5 || d > 16.5) continue;
      const joint = Math.abs(((Math.atan2(py - top, px - x) * 5.2) % 1 + 1) % 1) < 0.13;
      p.set(px, py, d > 15.6 ? "stone4" : d < 10.4 ? "stone1" : joint ? "stone1" : px < x ? "stone3" : "stone2");
    }
  }
  // ivy down one side, thinning towards the crown, with roses in it
  for (let i = 0; i < 130; i += 1) {
    const t = r();
    const a = Math.PI + t * 1.9;
    const up = r();
    const [ix, iy] = up < 0.5 ? [x - 13 + (r() - 0.5) * 9, y - r() * 26] : [x + Math.cos(a) * 14, top + Math.sin(a) * 13.5];
    p.set(ix, iy, r() < 0.3 ? "leaf4" : r() < 0.6 ? "leaf3" : "leaf2");
    if (r() < 0.5) p.set(ix + 1, iy, "leaf1");
  }
  for (const [dx, dy] of [[-15, -10], [-11, -21], [-15, -31], [-7, -40], [3, -41]]) p.sprite({ rows: [".d.", "dcb", ".b."], key: { b: "white1", c: "white2", d: "white3" } }, x + dx, y + dy);
}

/** What is left of a small round temple: three columns, one broken, moss at their feet. */
function ruin(p: Pix, x: number, y: number) {
  shadow(p, x + 5, y + 1, 25, 4, SHADE);
  p.ellipse(x, y - 1, 24, 4.4, (_x, _y, _nx, ny) => (ny < -0.3 ? "stone4" : ny < 0.25 ? "stone3" : "stone1"));
  p.ellipse(x, y - 4, 20, 3.6, (px, py, _nx, ny) => (ny < 0.4 ? (bayer(px, py) > 0.86 ? "stone3" : "stone4") : "stone2"));
  const column = (cx: number, h: number, broken: boolean) => {
    const base = y - 4;
    for (let i = 0; i < h; i += 1) for (let k = -3; k <= 3; k += 1) if (!broken || i < h - 3 || k < 1 - (i - h + 3)) p.set(cx + k, base - i, k === -3 ? "stone3" : k < 0 ? (k === -1 ? "stone3" : "stone5") : k < 2 ? "stone3" : "stone1");
    p.rect(cx - 4, base - 1, 9, 2, "stone2");
    p.hline(cx - 4, cx + 4, base - 2, "stone4");
    if (!broken) {
      p.rect(cx - 5, base - h - 2, 11, 3, "stone3");
      p.hline(cx - 5, cx + 5, base - h - 3, "stone5");
      p.hline(cx - 5, cx + 5, base - h, "stone1");
    }
  };
  column(x - 14, 31, false);
  column(x + 1, 31, false);
  column(x + 15, 15, true);
  // the lintel still lying across two of them
  p.rect(x - 20, y - 43, 28, 5, "stone3");
  p.hline(x - 20, x + 7, y - 43, "stone5");
  p.hline(x - 20, x + 7, y - 39, "stone1");
  for (let i = 0; i < 6; i += 1) p.vline(x - 17 + i * 4, y - 41, y - 40, "stone2");
  const r = rng(8);
  for (let i = 0; i < 70; i += 1) {
    const hx = x - 21 + r() * 30;
    p.set(hx, y - 44 + Math.floor(r() * r() * 13) * (hx < x - 14 ? 1 : 0.3), r() < 0.4 ? "leaf4" : "leaf2");
    p.set(x - 22 + r() * 44, y - 2 + r() * 3, r() < 0.4 ? "leaf3" : "leaf1");
  }
  return [{ x, y: y - 14, radius: 20, strength: 0.4, kind: "fey" as const }];
}

function stones(p: Pix, x: number, y: number) {
  shadow(p, x + 2, y + 1, 9, 2, SHADE);
  const tones: ColorName[] = ["stone0", "stone2", "stone3", "stone4"];
  stone(p, x - 7, y - 5, 14, 6, tones);
  stone(p, x - 5, y - 9, 10, 5, ["stone1", "stone2", "stone4", "stone5"]);
  stone(p, x - 3, y - 12, 7, 4, tones);
  for (const [dx, dy] of [[-5, -3], [-4, -3], [-6, -2], [3, -7]]) p.set(x + dx, y + dy, "leaf3");
}

/** Three red caps, tall, middling and small. */
function toadstools(p: Pix, x: number, y: number) {
  shadow(p, x + 2, y + 1, 9, 2, SHADE);
  const cap = (cx: number, base: number, half: number, tall: number) => {
    for (let i = 0; i < tall; i += 1) {
      p.set(cx - 1, base - i, "cream2");
      p.set(cx, base - i, "cream1");
      p.set(cx + 1, base - i, "cream0");
    }
    const top = base - tall;
    p.hline(cx - half + 1, cx + half - 1, top + 1, "rose0");
    p.ellipse(cx + 0.5, top + 0.5, half + 0.5, half * 0.8, (_x, py, nx, ny) => (py > top ? null : nx + ny < -0.75 ? "rose3" : nx + ny < 0.1 ? "rose2" : "rose1"));
    p.set(cx - 1, top - Math.floor(half * 0.5), "cream2");
    if (half > 3) p.set(cx + 2, top - 1, "cream2");
  };
  cap(x + 5, y - 1, 3, 4);
  cap(x - 1, y, 5, 7);
  cap(x - 7, y + 1, 2, 3);
}

function crystal(p: Pix, x: number, y: number) {
  shadow(p, x + 2, y + 1, 9, 2, SHADE);
  const shard = (cx: number, h: number, w: number, lean: number) => {
    for (let i = 0; i < h; i += 1) {
      const up = i / h;
      const half = up > 0.72 ? (w * (1 - up)) / 0.28 : w * (0.75 + up * 0.35);
      const at = cx + lean * up * h;
      for (let k = Math.ceil(-half); k <= half; k += 1) p.set(at + k, y - i, k < -half * 0.45 ? "wisp2" : k < half * 0.25 ? "wisp1" : k < half * 0.7 ? "wisp0" : "fey3");
    }
  };
  shard(x - 5, 11, 2, -0.3);
  shard(x + 6, 9, 2, 0.34);
  shard(x, 19, 3, 0.05);
  stone(p, x - 7, y - 2, 6, 4, ["stone0", "stone2", "stone3", "stone4"]);
  stone(p, x + 2, y - 2, 6, 4, ["stone0", "stone2", "stone3", "stone4"]);
  return [{ x, y: y - 8, radius: 24, strength: 0.95, kind: "fey" as const }];
}

/** Moonflowers: pale bells that open their light after dark. */
function moonflower(p: Pix, x: number, y: number) {
  shadow(p, x + 2, y + 1, 9, 2, SHADE);
  const bell: Sprite = { rows: [".bb.", "bccb", "accb", "a.a."], key: { a: "wisp0", b: "wisp1", c: "wisp2" } };
  for (const [dx, h, bend] of [[-5, 13, -3], [0, 19, 2], [5, 11, 3]]) {
    p.line(x + dx * 0.4, y, x + dx, y - h + 3, "fey4");
    p.line(x + dx, y - h + 3, x + dx + bend, y - h, "fey4");
    p.sprite(bell, x + dx + bend - 1, y - h);
  }
  p.clump(x, y - 2, 7, 3, ["fey0", "fey1", "fey2", "fey3", "fey4"], 5);
  return [{ x, y: y - 12, radius: 26, strength: 0.9, kind: "fey" as const }];
}

/** A star that came down and stayed, a little above the grass. */
function star(p: Pix, x: number, y: number) {
  shadow(p, x, y, 7, 1.8, SHADE);
  const s: Sprite = {
    rows: ["......c......", "......c......", ".....bdb.....", ".....bdc.....", "ccccbddcbcccc", ".abcdddddcba.", "...bcdddcb...", "...bcdddcb...", "..abcb.bcba..", "..bca...acb..", ".aba.....aba."],
    key: { a: "flame2", b: "flame3", c: "flame4", d: "white3" },
  };
  p.sprite(s, x - 6, y - 17);
  return [{ x, y: y - 11, radius: 30, strength: 1 }];
}

function butterflyBush(p: Pix, x: number, y: number) {
  shrub(p, x, y, 17, 14, 21, ["lilac1", "lilac2", "lilac3"]);
  const wing: Sprite = { rows: ["bc.cb", "abkba", ".aka."], key: { a: "flame1", b: "flame2", c: "flame3", k: "ink0" } };
  p.sprite(wing, x - 9, y - 17);
  p.sprite({ rows: wing.rows, key: { a: "blue1", b: "blue2", c: "blue3", k: "ink0" } }, x + 5, y - 13);
}
const flutter = (x: number, y: number, colour: ColorName, delay: number): Mote => ({ x, y, path: [[0, 0], [9, -7], [-6, -12], [-12, -3]], duration: 9, delay, colour, phases: ["day", "evening"] });

/* ------------------------------------------------------------- the list */

export const ITEMS: readonly Item[] = [
  { id: "white-roses", name: "White roses", group: "Flora", price: 5, size: "small", clear: { rx: 13, ry: 6 }, draw: roses(true) },
  { id: "blue-roses", name: "Blue roses", group: "Flora", price: 5, size: "small", clear: { rx: 13, ry: 6 }, draw: roses(false) },
  { id: "tulips", name: "Tulips", group: "Flora", price: 5, size: "small", clear: { rx: 14, ry: 6 }, draw: (to, tx, ty) => { shadow(to, tx + 3, ty + 1, 14, 2.8, SHADE); leafy(to, tx, ty, (p, x, y) => { tulips(p, x - 7, y - 2, "rose", 4); tulips(p, x + 7, y - 1, "butter", 8, 1); tulips(p, x, y + 2, "white", 12); }); } },
  { id: "mushrooms", name: "Mushrooms", group: "Flora", price: 7, size: "small", clear: { rx: 9, ry: 5 }, draw: toadstools },
  { id: "shrub", name: "Hydrangea", group: "Flora", price: 10, size: "small", clear: { rx: 12, ry: 6 }, draw: (p, x, y) => shrub(p, x, y, 20, 15, 5, ["blue1", "blue2", "blue3"]) },
  { id: "butterflies", name: "Butterfly bush", group: "Flora", price: 15, size: "small", clear: { rx: 11, ry: 6 }, draw: butterflyBush, motes: [flutter(-4, -18, "flame2", 0), flutter(6, -14, "blue3", -4), flutter(1, -22, "white2", -6)] },
  { id: "lotus", name: "Lotus flowers", group: "Flora", price: 10, size: "water", draw: lotus },
  { id: "books", name: "Books under the tree", group: "Around the tree", price: 12, size: "shade", clear: { rx: 14, ry: 6 }, draw: books },
  { id: "bench", name: "Bench", group: "Around the tree", price: 25, size: "seat", clear: { rx: 19, ry: 5 }, draw: parkBench },
  { id: "stones", name: "Balanced stones", group: "Around the tree", price: 8, size: "small", clear: { rx: 10, ry: 5 }, draw: stones },
  { id: "pond", name: "Lily pond", group: "Around the tree", price: 25, size: "large", clear: { rx: 27, ry: 13 }, draw: pond },
  { id: "arch", name: "Rose arch", group: "Around the tree", price: 40, size: "large", clear: { rx: 21, ry: 7 }, draw: arch },
  { id: "ruin", name: "Old temple", group: "Around the tree", price: 100, size: "large", clear: { rx: 26, ry: 8 }, draw: ruin },
  { id: "crystal", name: "Crystal", group: "Magic", price: 30, size: "small", clear: { rx: 10, ry: 5 }, draw: crystal },
  { id: "moonflower", name: "Moonflowers", group: "Magic", price: 50, size: "small", clear: { rx: 10, ry: 5 }, draw: moonflower },
  { id: "star", name: "Fallen star", group: "Magic", price: 75, size: "small", clear: { rx: 9, ry: 5 }, draw: star, motes: [0, 1, 2].map((i) => ({ x: -4 + i * 4, y: -14, path: [[0, 0], [2 - i * 2, -9], [i, -16], [0, -5]], duration: 7 + i, delay: -i * 2, colour: "flame4" })) },
  { id: "lanterns", name: "Hanging lanterns", group: "On the tree", price: 12, from: 45, size: "tree" },
  { id: "swing", name: "Tire swing", group: "On the tree", price: 35, from: 300, size: "tree" },
  { id: "blossom", name: "Blossoming branches", group: "On the tree", price: 20, from: 120, size: "tree" },
];
export const priceOf = (id: string) => ITEMS.find((i) => i.id === id)?.price ?? 0;

const inStream = (x: number, dy = 0) => [x, Math.round(streamAt(x)) + dy] as const;
/** Where things may stand: clear of the trunk, the stream and one another, and whole on a phone. */
export const SPOTS: Record<Size, readonly (readonly [x: number, y: number])[]> = {
  large: [[80, 28], [-74, 78], [76, -22], [-78, -22], [34, -36]],
  small: [[-54, 28], [46, -16], [-42, -16], [98, -4], [-98, -6], [-38, -42], [100, -44], [-100, -48], [-98, 14], [-36, 74], [26, 82], [94, 82], [-6, 80]],
  water: [inStream(14, 1), inStream(-58), inStream(100, 1)],
  seat: [[-72, 10], [70, 8]],
  shade: [[-28, 21], [-6, 24]],
  tree: [],
};
/** A pond of their own is one more place for the lotus. */
export const spotsOf = (item: Item, pond?: readonly [number, number] | null) => (item.size === "water" && pond ? [...SPOTS.water, [pond[0], pond[1] + 1] as const] : SPOTS[item.size]);

/** The next free place for it after `from`, or -1. */
export function nextSpot(item: Item, from: number, taken: ReadonlySet<number>, pond?: readonly [number, number] | null) {
  const n = spotsOf(item, pond).length;
  for (let i = 1; i <= n; i += 1) {
    const at = (((from + i) % n) + n) % n;
    if (!taken.has(at)) return at;
  }
  return -1;
}

/* ----------------------------------------------------------- on the tree */

const LANTERN: Sprite = { rows: ["..g..", ".gGg.", "gabcg", "gbccg", "gabcg", ".ggg."], key: { g: "gold1", G: "gold3", a: "lamp0", b: "lamp1", c: "lamp2" } };

/** Three lanterns on cords below the crown, higher and wider apart as the tree grows. */
const lanterns = (height: number): Extra => ({
  id: "lanterns", x: 0, y: 0,
  on: (tree) => ({ x: 0, y: tree.ground }),
  draw: (p, _x, y, _frame, tree) => {
    const lights: Light[] = [];
    const foot = Math.floor(p.w / 2);
    for (const [side, up, cord] of [[-0.3, 0.66, 9], [-0.14, 0.62, 15], [0.42, 0.7, 7]]) {
      const cx = Math.round(foot + side * height);
      // tied to the lowest leaves above
      let from = Math.round(y - height * 0.2);
      const stop = y - height * up;
      while (from > stop && !tree!.isTree(cx, from)) from -= 1;
      if (from <= stop) continue;
      p.vline(cx, from - 2, from + cord, "wood1");
      p.sprite(LANTERN, cx - 2, from + cord);
      lights.push({ x: cx, y: from + cord + 3, radius: 22, strength: 1 });
    }
    return lights;
  },
});

const LEAF = /^(leaf|fey)/;
/** Blossom among the leaves, opening over the weeks after it is bought. */
const blossom = (height: number, open: number): Extra => ({
  id: "blossom", x: 0, y: 0,
  on: (tree) => ({ x: 0, y: tree.ground }),
  draw: (p, _x, y, _frame, tree) => {
    const r = rng(2718);
    const { isTree } = tree!;
    // in drifts, thick on some branches and hardly there on others
    const drift = noise2(94);
    const n = Math.round(height * 9 * (0.35 + 0.65 * open));
    for (let i = 0; i < n; i += 1) {
      const px = Math.round(p.w / 2 + (r() - 0.5) * height * 1.24);
      const py = Math.round(y - height * (0.32 + r() * 0.72));
      const pink = r() < 0.72;
      if (drift((px - p.w / 2) / 11 + 400, (py - y) / 7 + 400) < 0.6) continue;
      if (!isTree(px, py) || !LEAF.test(NAMES[p.get(px, py) - 1] ?? "")) continue;
      p.set(px, py, pink ? "rose4" : "white3");
      if (isTree(px + 1, py)) p.set(px + 1, py, pink ? "rose3" : "white2");
      if (isTree(px, py + 1)) p.set(px, py + 1, pink ? "rose3" : "white2");
      if (r() < 0.5 && isTree(px - 1, py)) p.set(px - 1, py, pink ? "rose3" : "white2");
    }
  },
});

/** The tire itself, 13 across, hung face on. */
function tire(p: Pix, x: number, y: number) {
  p.ellipse(x + 0.5, y + 0.5, 6.5, 6.5, (_x, _y, nx, ny) => {
    const d = Math.hypot(nx, ny);
    return d < 0.5 ? null : d > 0.88 || d < 0.6 ? "ink0" : nx + ny < -0.5 ? "slate2" : nx + ny < 0.5 ? "slate1" : "slate0";
  });
}
const SWING_FRAMES = 12;
/** A tire on a long rope from the low bough. It hardly stirs in the wind; with someone in it, it swings. */
const swing = (who: Look | null): Extra => ({
  id: "swing", x: 0, y: 0,
  on: (tree) => {
    const b = tree.bough(tree.low, SWING_AT);
    return b && b.thick > 2 ? { x: b.x, y: tree.ground + 4 } : null;
  },
  draw: (p, x, y, frame, tree) => {
    const b = tree?.bough(tree.low, SWING_AT);
    const top = b ? b.y + Math.round(b.thick * 0.6) : y - 44;
    const long = y - 10 - top;
    const angle = Math.sin((frame / SWING_FRAMES) * Math.PI * 2) * (who ? 0.2 : 0.045);
    const [tx, ty] = [Math.round(x + Math.sin(angle) * long), Math.round(top + Math.cos(angle) * long)];
    shadow(p, tx + 1, y + 1, 7, 1.8, SHADE);
    for (const dx of [0, 1]) p.line(x + dx, top, tx + dx, ty - 6, dx ? "plaster0" : "wood2");
    // tied twice round the wood
    for (const dy of [-2, 0]) if (b) p.vline(x + dy, b.y, top, "plaster1");
    tire(p, tx, ty);
    if (who) rider(p, tx, ty + 2, who);
  },
  moves: { frames: SWING_FRAMES, seconds: who ? 3.6 : 5.4, box: { x: -26, y: -92, w: 53, h: 97 } },
});

/** An item in the picture, `age` watered days after it was bought. `riding`: someone is in the swing. */
export function extraOf(item: Item, spot: number, growth: GrowthConfig, cycles: number, age: number, { pond, riding }: { pond?: readonly [number, number] | null; riding?: Look | null } = {}): Extra | null {
  if (item.size === "tree") {
    if (cycles < (item.from ?? 0)) return null;
    if (item.id === "swing") return swing(riding ?? null);
    return item.id === "lanterns" ? lanterns(heightAt(growth, cycles)) : blossom(heightAt(growth, cycles), ripeness(age, 0, 25));
  }
  const at = spotsOf(item, pond)[spot];
  return at && item.draw ? { id: item.id, x: at[0], y: at[1], clear: item.clear, draw: item.draw, motes: item.motes } : null;
}

const NO_TREE = { height: 60, spread: 30, girth: 4, low: 0, ground: 74, bough: () => null };
/** The item alone, cut to what is painted, for the list. */
export function portraitOf(item: Item): Pix {
  const p = new Pix(80, 70);
  if (item.draw) item.draw(p, 40, 58);
  else if (item.id === "lanterns") {
    p.vline(40, 30, 38, "wood1");
    p.sprite(LANTERN, 38, 38);
  } else if (item.id === "swing") {
    p.vline(40, 22, 44, "wood2");
    p.vline(41, 22, 44, "plaster0");
    tire(p, 40, 50);
  } else {
    p.line(26, 50, 52, 38, "wood2");
    p.clump(46, 38, 11, 8, ["leaf1", "leaf2", "leaf3", "leaf4"], 3);
    p.clump(33, 43, 8, 6, ["leaf1", "leaf2", "leaf3", "leaf4"], 6);
    blossom(60, 1).draw(p, 40, 74, 0, { ...NO_TREE, isTree: (x, y) => p.get(x, y) !== 0 });
  }
  let [x0, y0, x1, y1] = [p.w, p.h, 0, 0];
  for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) if (p.get(x, y)) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  return p.crop(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}
