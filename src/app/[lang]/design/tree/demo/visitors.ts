/**
 * Who comes by: a PROPOSAL for phase 2, for the design demo only. Each visit
 * has a number; it alone decides who is there, so the same visit always looks
 * the same. More come as the tree grows old.
 */
import { placeAt } from "@/features/tree/pixel/asset";
import type { Phase } from "@/features/tree/pixel/palette";
import { rng, type Sprite } from "@/features/tree/pixel/pix";
import { SPRITES } from "@/features/tree/pixel/sprites/creatures.gen";
import { clamp } from "@/features/tree/scene/growth";
import type { Extra } from "@/features/tree/scene/scene";
import { fromStream, streamAt } from "@/features/tree/scene/stream";
import { standsOn } from "@/features/tree/scene/figure";
import type { Zone } from "@/features/tree/scene/people";

type Step = readonly [frame: number, dx?: number, dy?: number];
type Body = { w: number; h: number; anchor: { x: number; y: number }; frames: readonly Sprite[] };

/* --------------------------------------------- drawn here, until OpenPixel */

const stag: Body = SPRITES.stag;
const DEER = { a: "ink0", b: "ink1", c: "stone4", d: "wood2", e: "wood3", f: "wood4" };
/** A doe: the stag without its antlers, looking about and then grazing. */
const doe: Body = {
  w: 22, h: 20, anchor: stag.anchor,
  frames: [
    ...stag.frames.map((f) => ({ key: f.key, rows: f.rows.map((row, i) => (i < 4 ? "......................" : row)) })),
    { key: DEER, rows: [
      "......................", "......................", "......................", "......................", "......................",
      "......................", "......................", "......................", "......................", "....................b.",
      "......bbbbbbbbbbbbbbcb", "....bbffffffffffffffb.", "...bfeeeeeeeeeeeeeeeeb", "..bfeeeeeeeeeeeeeeeedb", ".bfeeebdeeeeeeeeeddb..",
      ".bfeeb.bddddddddddddb.", "bbfebb.beb.beb.beb.beb", "bfffeb.beb.beb.beb.beb", "bffaeb.beb.beb.beb.beb", ".bbbb..bbb.bbb.bbb.bbb",
    ] },
  ],
};
const DUCK = { a: "ink0", b: "ink1", g: "leaf3", G: "leaf4", w: "white2", y: "gold2", c: "wood3", d: "wood4", s: "stone4", t: "stone3" };
const duck: Body = { w: 13, h: 9, anchor: { x: 6, y: 8 }, frames: [
  { key: DUCK, rows: ["..bbb........", ".bGGgb.......", "bbaGgb.......", "yybggb.....b.", ".bbwwbbbbbbtb", "..bcddsssttb.", "..bccsssstb..", "...bbssttb...", ".....bbbb...."] },
  { key: DUCK, rows: [".............", ".............", ".............", "..bbb......b.", ".bGGgbbbbbbtb", "bbaGgddsssttb", "yybggcsssstb.", ".bbbbssttbb..", ".....bbbb...."] },
] };
const HOG = { a: "ink0", b: "ink1", c: "bark2", d: "bark3", e: "bark4", s: "cream0", t: "plaster2" };
const hedgehog: Body = { w: 12, h: 7, anchor: { x: 6, y: 6 }, frames: [
  { key: HOG, rows: ["....bbbbb...", "..bbcdced b.", ".bdcedcecdb.", "bscdcedcdceb", "assacdcecdcb", ".bttscdcdcb.", "..bbbbbbbb.."] },
  { key: HOG, rows: ["............", "...bbbbbb...", "..bcdcedcb..", ".bcdcedcdcb.", "bsscdcecdceb", "attascdcdcb.", ".bbbbbbbbb.."] },
] };
const FOX = { a: "ink0", b: "ink1", c: "brick1", d: "brick2", e: "brick3", w: "cream1", k: "bark1" };
const fox: Body = { w: 17, h: 14, anchor: { x: 6, y: 13 }, frames: [
  { key: FOX, rows: [".b...b...........", "beb.beb..........", "bdebedb..........", "beeeeeb..........", "beaeaeb..........", "bweeewb..........", ".bwawb...........", "..bedbbb.........", "..bweeddb...bbb..", ".bwwedddcb.beddb.", ".bwedddccbbedddwb", ".bedbdccccbdddwwb", ".bkbbkbccddddwwb.", ".bbbbbbbbbbbbbb.."] },
  { key: FOX, rows: [".b...............", "beb..bb..........", "bdebbedb.........", "beeeeeb..........", "bebebeb..........", "bweeewb..........", ".bwawb...........", "..bedbbb.........", "..bweeddb..bbb...", ".bwwedddcbbeddb..", ".bwedddccbedddwb.", ".bedbdcccbbdddwwb", ".bkbbkbccddddwwb.", ".bbbbbbbbbbbbbb.."] },
] };

/* ------------------------------------------------------------- how they move */

type Stand = { id: string; x: number; y: number; flip?: boolean; body: Body; steps: readonly Step[]; seconds: number; delay?: number; ground?: boolean };

/** One creature: its drawings in turn, each perhaps a step to the side or a hop up. */
function creature({ id, x, y, flip = false, body, steps, seconds, delay = 0, ground = true }: Stand): Omit<Extra, "on"> {
  const room = 14;
  return {
    id, x, y,
    draw: (p, fx, fy, frame) => {
      const [n, dx = 0, dy = 0] = steps[frame % steps.length];
      const at = placeAt(body, fx + (flip ? -dx : dx), fy + dy, flip);
      if (ground) standsOn(p, fx + (flip ? -dx : dx), fy, body.w * 0.42);
      p.sprite(body.frames[n], at.x, at.y, flip);
    },
    moves: { frames: steps.length, seconds, delay, box: { x: -body.w - room, y: -body.h - 8, w: (body.w + room) * 2, h: body.h + 13 } },
  };
}
/** Still for most of it, then the other drawing for a moment. */
const blink = (n: number, at: readonly number[], of = 1): Step[] => Array.from({ length: n }, (_, i) => [at.includes(i) ? of : 0] as const);
const HOP: Step[] = [[0], [0], [0], [1], [0], [0], [0, -2, -2], [0, -4, -1], [0, -5], [0, -5], [1, -5], [0, -5], [0, -5], [0, -3, -2], [0, -1, -1], [0]];
const PECK: Step[] = [[0], [0], [1], [0], [1], [0], [0], [0, 1, -1], [0, 2], [1, 2], [0, 2], [0, 2], [0, 1, -1], [0]];

/* --------------------------------------------------------------------- who */

type Spot = { x: number; y: number; flip?: boolean };
type Kind = {
  id: string;
  /** For the line that says who is here. */
  name: string;
  phases: readonly Phase[];
  /** Watered days before the first comes. */
  from: number;
  /** How often one is there, once the tree is grown. */
  often: number;
  spots: readonly Spot[];
  /** The ground it takes. */
  room: { rx: number; ry: number };
  make: (at: Spot, r: () => number, cycles: number) => Extra[];
};

const bank = (x: number, side: 1 | -1, off = 0) => {
  let y = streamAt(x);
  while (fromStream(x, y) < 1.12) y += side * 0.5;
  return Math.round(y + side * off);
};
/** On a bough, once it can bear one: `bough` counts as the tree does, -1 its low one. */
const perched = (e: Omit<Extra, "on">, bough: number, t: number): Extra => ({
  ...e,
  on: (tree) => {
    const b = tree.bough(bough < 0 ? tree.low : bough, t);
    return b && b.thick > 3 ? { x: b.x, y: b.y } : null;
  },
});
const facing = (at: Spot, r: () => number) => at.flip ?? r() < 0.5;

export const KINDS: readonly Kind[] = [
  { id: "deer", name: "a stag and a doe", phases: ["day", "evening", "night"], from: 200, often: 0.22, room: { rx: 26, ry: 8 },
    spots: [{ x: -72, y: -43 }, { x: 70, y: -42 }, { x: 84, y: 36 }],
    make: (at, r) => {
      const flip = facing(at, r);
      const far = flip ? 1 : -1;
      return [
        creature({ id: "stag", x: at.x + far * 11, y: at.y, flip, body: stag, steps: blink(20, [7, 15]), seconds: 8 }),
        creature({ id: "doe", x: at.x - far * 15, y: at.y + 6, flip, body: doe, steps: [[0], [0], [0], [1], [0], [0], [2], [2], [2], [2], [2], [2], [2], [2], [0], [0]], seconds: 11, delay: -3 }),
      ];
    } },
  { id: "rabbits", name: "rabbits", phases: ["day", "evening", "night"], from: 45, often: 0.35, room: { rx: 17, ry: 5 },
    spots: [{ x: -46, y: 26 }, { x: 88, y: -10 }, { x: -88, y: -8 }, { x: 56, y: 26 }, { x: -58, y: -28 }],
    make: (at, r) => {
      const flip = facing(at, r);
      return [
        creature({ id: "rabbit-1", x: at.x, y: at.y, flip, body: SPRITES.rabbit, steps: HOP, seconds: 5.6 }),
        ...(r() < 0.7 ? [creature({ id: "rabbit-2", x: at.x + (flip ? -14 : 14), y: at.y + 3, flip: !flip, body: SPRITES.rabbit, steps: blink(16, [4, 5, 11]), seconds: 6, delay: -2 })] : []),
      ];
    } },
  { id: "squirrel", name: "a squirrel", phases: ["day", "evening"], from: 90, often: 0.35, room: { rx: 9, ry: 4 },
    spots: [{ x: -34, y: 12 }, { x: 36, y: 12, flip: true }, { x: 62, y: -16 }],
    make: (at, r, cycles) => {
      const flip = facing(at, r);
      const e = creature({ id: "squirrel", x: at.x, y: at.y, flip, body: SPRITES.squirrel, steps: blink(14, [3, 4, 9, 11]), seconds: 5, ground: true });
      const up = creature({ id: "squirrel", x: 0, y: 0, flip, body: SPRITES.squirrel, steps: blink(14, [3, 4, 9, 11]), seconds: 5, ground: false });
      return [cycles > 420 && r() < 0.6 ? perched(up, -1, 0.34) : e];
    } },
  { id: "songbirds", name: "songbirds", phases: ["day", "evening"], from: 5, often: 0.5, room: { rx: 14, ry: 5 },
    spots: [{ x: -20, y: 32 }, { x: 40, y: 18 }, { x: -74, y: 18 }, { x: 92, y: 10 }, { x: 10, y: 76 }],
    make: (at, r, cycles) => [
      creature({ id: "bird-1", x: at.x, y: at.y, flip: r() < 0.5, body: SPRITES.songbird, steps: PECK, seconds: 5 }),
      ...(r() < 0.6 ? [creature({ id: "bird-2", x: at.x + 13, y: at.y + 4, flip: r() < 0.5, body: SPRITES.wren, steps: blink(14, [5, 10]), seconds: 5.4, delay: -2 })] : []),
      ...(cycles > 300 ? [perched(creature({ id: "bird-3", x: 0, y: 0, flip: r() < 0.5, body: SPRITES.wren, steps: blink(14, [2, 8]), seconds: 6, ground: false }), -1, 0.95)] : []),
    ] },
  { id: "frogs", name: "frogs by the water", phases: ["day", "evening", "night"], from: 25, often: 0.35, room: { rx: 9, ry: 4 },
    spots: [{ x: 28, y: bank(28, -1, 1) }, { x: -40, y: bank(-40, -1, 1) }, { x: 90, y: bank(90, -1, 1) }, { x: -88, y: bank(-88, 1, 5) }],
    make: (at, r) => [
      creature({ id: "frog-1", x: at.x, y: at.y, flip: r() < 0.5, body: SPRITES.frog, steps: blink(12, [2, 3, 7, 8]), seconds: 4.2 }),
      ...(r() < 0.6 ? [creature({ id: "frog-2", x: at.x + 34, y: bank(at.x + 34, 1, 6), flip: r() < 0.5, body: SPRITES.frog, steps: [[0], [0], [1], [1], [0], [0], [0, -2, -3], [0, -4, -4], [0, -6, -2], [0, -7], [1, -7], [0, -7]], seconds: 6, delay: -2 })] : []),
    ] },
  { id: "ducks", name: "ducks on the stream", phases: ["day", "evening"], from: 120, often: 0.25, room: { rx: 22, ry: 6 },
    spots: [{ x: 84, y: Math.round(streamAt(84)) + 3 }, { x: -30, y: Math.round(streamAt(-30)) + 3 }],
    make: (at) => {
      // they drift up the stream and let it carry them back
      const drift: Step[] = Array.from({ length: 16 }, (_, i) => [i === 5 || i === 6 ? 1 : 0, Math.round(-5 * Math.sin((i / 16) * Math.PI * 2)), i % 4 === 1 ? 1 : 0] as const);
      return [
        creature({ id: "duck-1", x: at.x, y: at.y, body: duck, steps: drift, seconds: 9, ground: false }),
        creature({ id: "duck-2", x: at.x + 17, y: at.y - 3, body: duck, steps: drift, seconds: 9, delay: -1.5, ground: false }),
      ];
    } },
  { id: "butterflies", name: "butterflies", phases: ["day"], from: 20, often: 0.45, room: { rx: 0, ry: 0 },
    spots: [{ x: -50, y: 4 }, { x: 54, y: 2 }, { x: 20, y: 34 }],
    make: (at, r) => [0, 1].map((i) => fluttering(`butterfly-${i}`, SPRITES.butterfly, at.x + i * 30, at.y - i * 14, 8 + r() * 3)) },
  { id: "fox", name: "a fox", phases: ["evening", "night"], from: 320, often: 0.2, room: { rx: 13, ry: 5 },
    spots: [{ x: -90, y: -14 }, { x: 92, y: -14, flip: true }, { x: -84, y: 70 }],
    make: (at, r) => [creature({ id: "fox", x: at.x, y: at.y, flip: facing(at, r), body: fox, steps: blink(18, [5, 6, 13]), seconds: 7 })] },
  { id: "hedgehog", name: "a hedgehog", phases: ["evening", "night"], from: 75, often: 0.3, room: { rx: 11, ry: 4 },
    spots: [{ x: -16, y: 38 }, { x: 46, y: 30 }, { x: -66, y: 24 }],
    make: (at, r) => [creature({ id: "hedgehog", x: at.x, y: at.y, flip: facing(at, r), body: hedgehog, steps: [[0], [1], [1], [0], [0, -1], [0, -2], [1, -3], [1, -3], [0, -4], [0, -4], [1, -3], [0, -2], [0, -1], [0]], seconds: 7 })] },
  { id: "owl", name: "an owl", phases: ["night"], from: 420, often: 0.4, room: { rx: 0, ry: 0 },
    spots: [{ x: 0, y: 0 }],
    make: () => [perched(creature({ id: "owl", x: 0, y: 0, body: SPRITES.owl, steps: blink(18, [4, 12, 13]), seconds: 7, ground: false }), -1, 0.9)] },
  { id: "moths", name: "moths", phases: ["night", "evening"], from: 60, often: 0.4, room: { rx: 0, ry: 0 },
    spots: [{ x: -44, y: -8 }, { x: 46, y: -4 }],
    make: (at, r) => [0, 1].map((i) => fluttering(`moth-${i}`, SPRITES.moth, at.x + i * 26, at.y - 10 - i * 16, 9 + r() * 3)) },
];

/** Wings that wander in a slow loop above the grass. */
function fluttering(id: string, body: Body, x: number, y: number, seconds: number): Extra {
  const steps: Step[] = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return [i % 2, Math.round(Math.sin(a) * 12 + Math.sin(a * 3) * 2), Math.round(-14 + Math.sin(a * 2) * 6)] as const;
  });
  const e = creature({ id, x, y, body, steps, seconds, ground: false });
  return { ...e, moves: { ...e.moves!, box: { x: -22, y: -28, w: 44, h: 32 } } };
}

export type Wish = "chance" | "all" | "none";

/** Everyone who is there on this visit: only on ground nobody and nothing else has. */
export function visitorsOn(visit: number, phase: Phase, cycles: number, wish: Wish, busy: readonly Zone[]) {
  const names: string[] = [];
  const extras: Extra[] = [];
  const zones = [...busy];
  if (wish === "none") return { names, extras };
  for (const [i, k] of KINDS.entries()) {
    // each kind has its own luck, so one more at night never moves another by day
    const r = rng(visit * 7919 + i * 104_729 + 1);
    const luck = r();
    const first = Math.floor(r() * k.spots.length);
    if (!k.phases.includes(phase) || cycles < k.from) continue;
    if (wish === "chance" && luck > k.often * (0.45 + 0.55 * clamp((cycles - k.from) / 500))) continue;
    const at = k.spots.map((_, n) => k.spots[(first + n) % k.spots.length]).find((s) => !k.room.rx || zones.every((z) => Math.abs(s.x - z.x) > k.room.rx + z.rx || Math.abs(s.y - z.y) > k.room.ry + z.ry));
    if (!at) continue;
    if (k.room.rx) zones.push({ ...at, ...k.room });
    names.push(k.name);
    extras.push(...k.make(at, r, cycles));
  }
  return { names, extras };
}
