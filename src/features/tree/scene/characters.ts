/**
 * What each partner's character can look like, and how it is drawn: a body,
 * hair over and behind the head, and clothes, in every way the two of them
 * sit, stand and lie. Small enough to belong by the tree; code sketches until
 * OpenPixel. Every choice is open to everyone.
 */
import type { Look } from "../constants";
import type { ColorName } from "../pixel/palette";
import { Pix, type Sprite } from "../pixel/pix";
import { figure, standsOn } from "./figure";

type Tones<K extends keyof Look> = Record<Look[K], readonly ColorName[]>;
/** Dark to light. */
export const HAIR_COLOURS = { black: ["ink0", "slate0"], brown: ["wood1", "wood2"], auburn: ["brick0", "brick2"], blond: ["gold2", "gold3"], grey: ["stone2", "stone4"] } as const satisfies Tones<"hairColour">;
/** Skin, its shade, and where the light catches a bare head. */
export const SKINS = { fair: ["rose4", "plaster2", "cream1"], olive: ["wood5", "wood4", "cream0"], caramel: ["skin1", "skin0", "skin2"], brown: ["brick3", "brick2", "skin1"], deep: ["brick1", "wood1", "brick2"] } as const satisfies Tones<"skin">;
export const TOP_COLOURS = { cream: ["plaster2", "cream0", "cream2"], burgundy: ["wine2", "wine3", "wine4"], rose: ["rose1", "rose2", "rose3"], gold: ["gold1", "gold2", "gold3"], sage: ["sage1", "sage2", "sage3"], blue: ["blue1", "blue2", "blue3"], lilac: ["lilac1", "lilac2", "lilac3"], charcoal: ["ink1", "slate0", "slate1"] } as const satisfies Tones<"top">;
export const BOTTOM_COLOURS = { denim: ["slate2", "slate3"], navy: ["slate0", "slate1"], sand: ["plaster0", "plaster2"], olive: ["sage0", "sage1"], burgundy: ["wine1", "wine2"], white: ["white1", "white2"] } as const satisfies Tones<"bottom">;

export type { Look };
export type Pair = readonly [Look, Look];
/** Where someone who has no character yet may start from. */
export const LOOKS: Pair = [
  { gender: "woman", hair: "braids", hairColour: "brown", skin: "caramel", outfit: "trousers", sleeves: "long", top: "cream", bottom: "denim" },
  { gender: "man", hair: "bald", hairColour: "black", skin: "fair", outfit: "trousers", sleeves: "long", top: "burgundy", bottom: "navy" },
];

/* ---------------------------------------------------------------- the key */

/**
 * s skin, S its shade; h hair, H its light; k hair that falls beside the face
 * and m over the shoulder, when it is long; t T u the top; a A the forearms;
 * l L thighs, n N shins, q Q a skirt; r a blush; the rest are fixed.
 */
function keyOf(look: Look): Record<string, ColorName> {
  const [h, H] = HAIR_COLOURS[look.hairColour];
  const [s, S, shine] = SKINS[look.skin];
  const [u, t, T] = TOP_COLOURS[look.top];
  const [l, L] = BOTTOM_COLOURS[look.bottom];
  const bare = look.outfit !== "trousers";
  const key: Record<string, ColorName> = {
    s, S, u, t, T, l, L, m: t,
    ...(look.hair === "bald" ? { h: s, H: shine } : look.hair === "buzz" ? { h: H, H } : { h, H }),
    ...(look.sleeves === "long" ? { a: t, A: u } : { a: s, A: S }),
    ...(bare ? { N: s, n: S } : { N: L, n: l }),
    ...(look.outfit === "dress" ? { Q: t, q: u } : { Q: L, q: l }),
    r: look.gender === "woman" ? "rose3" : s,
    e: "ink0", f: "bark1", b: "cream2", B: "cream0", c: "wine3", g: "gold3",
  };
  if (look.hair === "long") Object.assign(key, { k: h, m: h });
  return key;
}
const skirted = (look: Look) => look.outfit === "skirt" || look.outfit === "dress";

/* ----------------------------------------------------------------- bodies */

const HEAD = {
  front: ["..hHHhh..", ".hHhhhhh.", ".hhssshh.", ".hsesesh.", ".krsssrk.", ".kksSskk."],
  /** Eyes closed, content. */
  rest: ["..hHHhh..", ".hHhhhhh.", ".hhssshh.", ".hsSsSsh.", ".krsssrk.", ".kksSskk."],
  side: [".hHHhh..", "hHHhhhh.", "hhhhsss.", "hhhsses.", "kkhssss.", "kk.sS..."],
};
const TORSO = {
  /** Hands in the lap. */
  front: [".mTTsTTm.", "tmTTTTTmu", "aTuTTTuTA", "aTuTTTuTA", ".assssss."],
  /** An arm about the other. */
  arm: [".mTTsTTmtt", "tmTTTTTmuA", "aTuTTTuT..", "aTuTTTut..", ".assTTt..."],
  book: [".mTTsTTm.", "tmTTTTTmu", "aTBBcBBTA", "asBBcBBsA", ".tBBcBBt."],
  sides: [".mTTsTTm.", "tmTTTTTmu", "aTTTTTuTA", "aTTTTTuTA", "sTTTTTuus"],
  can: [".kTTt...", "kkTTTt..", ".tTtTT..", ".tTTtass", ".tTTTt..", ".tTTT...", ".uttt..."],
  push: [".kTTt....", "kkTTTttaa", ".tTTTTTas", ".tTTTt...", ".tTTT....", ".tTTT....", ".uttt...."],
  pull: [".kTTt...", "kkTTTt..", ".tTTtas.", ".tTTTt..", ".tTTT...", ".tTTT...", ".uttt..."],
  ride: [".mTTTm.", "tTTTTTu", "aTTTTTA", "s.TTT.s"],
};
type LegsId = "crossed" | "down" | "dip" | "stand" | "kneel" | "front" | "ride";
/** Two legs, then the same in a skirt. */
const LEGS: Record<LegsId, readonly [string[], string[]]> = {
  crossed: [[".LLlllLLl.", "NNnNnNnnNn", ".ff....ff."], [".QQQQQQQq.", "QQqQQQqQQq", ".ff....ff."]],
  down: [["LLLlLLLl", "LLlllLLl", "Nn...Nn.", "Nn...Nn.", "ff...ff."], ["QQQQQQQq", "QQqQQQqq", "Nn...Nn.", "Nn...Nn.", "ff...ff."]],
  dip: [["LLLlLLLl", "LLlllLLl", "ss...ss.", "sS...sS."], ["QQQQQQQq", "QQqQQQqq", "ss...ss.", "sS...sS."]],
  stand: [[".LLLl..", ".LLLl..", ".LLll..", ".NN.n..", ".Nn.nn.", ".ff.ff."], [".QQQq..", ".QQQQq.", "QQQQQq.", ".Nn.n..", ".Nn.nn.", ".ff.ff."]],
  kneel: [[".LLLLL..", "lLLLLLl.", "ffn..nn."], [".QQQQQ..", "qQQQQQQq", "ffn..nn."]],
  front: [["..LLlLl..", "..LLlLl..", "..NN.Nn..", "..Nn.Nn..", "..Nn.Nn..", "..ff.ff.."], ["..QQQQq..", ".QQQQQqq.", ".QQqQQqq.", "..Nn.Nn..", "..Nn.Nn..", "..ff.ff.."]],
  ride: [["LLlLLl", "Nn..Nn", "Nn..Nn", "ff..ff"], ["QQQQQq", "QQqQQq", "Nn..Nn", "ff..ff"]],
};
/** On their back, head to the right: the chest rises a pixel with each breath. */
const LYING = [
  ["................kkk..", "..........TTTt.hhhhk.", "..NNNLLLlTTTTTshsshhk", "ffNNNLLLlTTTTTsesshHh", "ffnnnllllttttssrshHh.", "...nnllluuuuu.shhhk..", "........asstt...kk..."],
  ["..........TTT...kkk..", ".........TTTTt.hhhhk.", "..NNNLLLlTTTTTshsshhk", "ffNNNLLLlTTTTTsesshHh", "ffnnnllllttttssrshHh.", "...nnllluuuuu.shhhk..", "........asstt...kk..."],
];

/* ------------------------------------------------------------------- hair */

/** A buzz cut follows the skull: a thin cap in the lighter tone, as the scalp shows through, fading into the skin at the sides. */
const BUZZ = new Map<readonly string[], readonly string[]>([
  [HEAD.front, ["..hhhhh..", ".hhhhhhh.", ".SsssssS.", ".ssesess.", ".krsssrk.", ".kksSskk."]],
  [HEAD.rest, ["..hhhhh..", ".hhhhhhh.", ".SsssssS.", ".ssSsSss.", ".krsssrk.", ".kksSskk."]],
  [HEAD.side, [".hhhhh..", "hhhhhhh.", "hhSssss.", "SSssses.", "kkSssss.", "kk.sS..."]],
  ...LYING.map((rows) => [rows, rows.map((r) => r.replace("shsshhk", "shssshk").replace("sesshHh", "sessshh").replace("srshHh.", "srsshh."))] as const),
]);

type View = "front" | "side" | "lying";
/** Drawn before the head, or after it; (dx, dy) from the head's corner (the whole body's when lying). */
type Lock = { rows: string[]; dx: number; dy: number; behind?: true };
const HAIR: Partial<Record<Look["hair"], Record<View, Lock[]>>> = {
  curly: {
    front: [{ behind: true, dx: -1, dy: -2, rows: ["...hHhHh...", ".hHhhhhHhh.", "hhhhHhhhhHh", "hHhhhhhhhhh", "hhhhhhhhhHh", "hhHhhhhhhhh", "hhhhhhhhhh.", ".hhh...hhh."] }],
    side: [{ behind: true, dx: -2, dy: -2, rows: ["...hHhHh..", ".hhhhhhHh.", "hHhhHhhhhh", "hhhhhhhh..", "hhHhhhh...", "hhhhhh....", "hhhHhh....", ".hhhh....."] }],
    lying: [{ behind: true, dx: 14, dy: -1, rows: ["...hhHhh.", "..hHhhhhh", ".hhhhhHhh", "..hhHhhhh", "...hhhhHh", "..hhhhhhh", ".hhHhhhhh", "..hhhhHh.", "...hhhh.."] }],
  },
  bun: {
    front: [{ behind: true, dx: 3, dy: -2, rows: ["hHh", "hhh"] }],
    side: [{ behind: true, dx: -1, dy: -2, rows: ["hHh.", "hhhh", "hhh."] }],
    lying: [{ behind: true, dx: 20, dy: 2, rows: ["hh.", "hHh", "hh."] }],
  },
  ponytail: {
    front: [{ dx: 7, dy: 1, rows: ["h.", "hh", "Hh", "hh", "hH", "hh", ".h", ".h"] }],
    side: [{ behind: true, dx: -3, dy: 0, rows: ["..hh", ".hHh", "hHh.", "hh..", "Hh..", "hh..", ".h..", ".h.."] }],
    lying: [{ behind: true, dx: 19, dy: 3, rows: ["hh....", "hHhh..", "..hHhh", "....h."] }],
  },
  // each braid its own strand, the clothes showing between, a gold bead at its end
  braids: {
    front: [{ dx: 0, dy: 3, rows: [".h.....h.", "hh.....hh", "hH.....Hh", "H.h...h.H", "h.H...H.h", "H.h...h.H", "h.H...H.h", "H.h...h.H", "h.g...g.h", "g.......g"] }],
    side: [{ dx: -1, dy: 3, rows: ["hh....", "hH....", "h.h...", "H.H...", "h.h...", "H.H...", "h.h...", "H.g...", "h.....", "g....."] }],
    lying: [{ behind: true, dx: 13, dy: -1, rows: ["...hHhHhg", ".hHhH....", ".........", ".........", ".........", ".........", ".hHhHg...", "...hHhHhg"] }],
  },
};

type Part = { s: Sprite; x: number; y: number; flip?: boolean };
const wide = (rows: readonly string[]) => Math.max(...rows.map((r) => r.length));
const part = (rows: readonly string[], key: Sprite["key"], x: number, y: number, flip = false): Part => ({ s: { rows, key }, x, y, flip });

/** A head (or a lying body) with its hair, its corner at (x, y). */
function haired(look: Look, view: View, full: readonly string[], key: Sprite["key"], x: number, y: number, flip = false): Part[] {
  const rows = (look.hair === "buzz" && BUZZ.get(full)) || full;
  const locks = (HAIR[look.hair]?.[view] ?? []).map((l) => ({ behind: l.behind, part: part(l.rows, key, flip ? x + wide(rows) - l.dx - wide(l.rows) : x + l.dx, y + l.dy, flip) }));
  return [...locks.filter((l) => l.behind).map((l) => l.part), part(rows, key, x, y, flip), ...locks.filter((l) => !l.behind).map((l) => l.part)];
}
const legsOf = (look: Look, id: LegsId) => LEGS[id][skirted(look) ? 1 : 0];
/** A man's shoulders are squarer. */
const torsoOf = (look: Look, id: keyof typeof TORSO) => {
  const rows = TORSO[id];
  return look.gender === "man" && rows[0].startsWith(".mTTsTTm") ? [`tmTTsTTm${rows[0][8] === "." ? "u" : rows[0].slice(8)}`, ...rows.slice(1)] : rows;
};

/* ---------------------------------------------------------------- figures */

export type Sit = { legs?: "crossed" | "down" | "dip"; torso?: "front" | "arm" | "book"; head?: "front" | "rest"; bob?: number; lean?: number; flip?: boolean };
/** Someone sitting and seen from the front; (x, y) is under their middle. `bob` lowers the head and shoulders. */
export function sitting(p: Pix, x: number, y: number, look: Look, o: Sit = {}) {
  const key = keyOf(look);
  const legs = legsOf(look, o.legs ?? "crossed");
  const top = y - legs.length + 1;
  const bob = o.bob ?? 0;
  const torso = torsoOf(look, o.torso ?? "front");
  figure(p, [
    part(legs, key, x - (o.legs && o.legs !== "crossed" ? 4 : 5), top, o.flip),
    part(torso, key, x - 4 - (o.flip ? wide(torso) - 9 : 0), top - 5 + bob, o.flip),
    ...haired(look, "front", HEAD[o.head ?? "front"], key, x - 4 + (o.lean ?? 0), top - 11 + bob, o.flip),
  ]);
}

/** Someone on their feet or knees, seen from the side, facing right (or left). */
export function upright(p: Pix, x: number, y: number, look: Look, o: { legs: "stand" | "kneel"; torso: "can" | "push" | "pull"; flip?: boolean; lean?: number }) {
  const key = keyOf(look);
  const legs = legsOf(look, o.legs);
  const torso = TORSO[o.torso];
  const at = (rows: readonly string[], dx: number) => (o.flip ? x + 4 - dx - wide(rows) + 1 : x - 4 + dx);
  const top = y - legs.length + 1;
  const lean = o.lean ?? 0;
  standsOn(p, x, y, 5);
  figure(p, [part(legs, key, at(legs, 0), top, o.flip), part(torso, key, at(torso, lean), top - 7, o.flip), ...haired(look, "side", HEAD.side, key, at(HEAD.side, lean), top - 13, o.flip)]);
}

/** Someone on their back, 21 long, their corner at (x, y); the head to the right, or to the left when flipped. */
export function lying(p: Pix, x: number, y: number, look: Look, breath: number, flip = false) {
  const key = keyOf(look);
  // a skirt covers what the thighs would
  if (skirted(look)) Object.assign(key, { L: key.Q, l: key.q });
  figure(p, haired(look, "lying", LYING[breath], key, x, y, flip));
}

/** The one in the swing: face to us, arms on the tire, legs over its edge. */
export function rider(p: Pix, x: number, y: number, look: Look) {
  const key = keyOf(look);
  figure(p, [part(legsOf(look, "ride"), key, x - 3, y - 1), part(TORSO.ride, key, x - 3, y - 5), ...haired(look, "front", HEAD.front, key, x - 4, y - 11)]);
}

/** The character alone, facing you, for choosing how it looks. */
export function portrait(look: Look): Pix {
  const p = new Pix(19, 24);
  const key = keyOf(look);
  figure(p, [part(legsOf(look, "front"), key, 5, 16), part(torsoOf(look, "sides"), key, 5, 11), ...haired(look, "front", HEAD.front, key, 5, 5)]);
  return p;
}
/** Only the head and shoulders, for a row of hairstyles. */
export const bust = (look: Look): Pix => portrait(look).crop(2, 1, 15, 15);
