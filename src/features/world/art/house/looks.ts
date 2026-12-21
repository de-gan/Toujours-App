/**
 * The house's colours: each room's restored look, and every finish. The
 * database decides which finishes exist and who owns them; this only says
 * how each one is painted. Two or three values per surface, lit from the
 * upper left, as the art bible asks (docs/our-little-world/art-direction.md).
 */
import type { FinishId, RoomId } from "../../constants";

export type WallLook = { base: string; shade: string; pattern?: "sprig" | "wildrose" | "stars"; ink?: string; ink2?: string };
export type FloorLook = { kind: "boards" | "flags" | "tiles" | "chequer"; a: string; b: string; line: string };
export type TextileLook = { main: string; shade: string; accent: string; pattern?: "gingham" | "damask" };
export type GlassLook = "clear" | "leaded" | "butterfly";

/** Each room as restored, before any finish is chosen. */
export const ROOM_DEFAULTS: Record<RoomId, { wall: WallLook; floor: FloorLook; textile: TextileLook; ceiling: string; trim: string; wood: string; woodShade: string }> = {
  living: {
    wall: { base: "#eadcc0", shade: "#d8c7a6" },
    floor: { kind: "boards", a: "#b98652", b: "#ac7a48", line: "#8f6237" },
    textile: { main: "#d8c9a8", shade: "#c2b290", accent: "#b8a47e" },
    ceiling: "#e8dcc4",
    trim: "#efe7d6",
    wood: "#7a5a3c",
    woodShade: "#644a31",
  },
  kitchen: {
    wall: { base: "#f0ebde", shade: "#ddd6c4" },
    floor: { kind: "flags", a: "#aca799", b: "#a29d8e", line: "#878274" },
    textile: { main: "#e6dccb", shade: "#d3c7b2", accent: "#c4b69c" },
    ceiling: "#ede6d6",
    trim: "#f3eee2",
    wood: "#8a6a49",
    woodShade: "#73573a",
  },
  bedroom: {
    wall: { base: "#f1ebdf", shade: "#ded6c6" },
    floor: { kind: "boards", a: "#d8b98c", b: "#ceae80", line: "#b39465" },
    textile: { main: "#f4f0e8", shade: "#e2dbcd", accent: "#d6cdbb" },
    ceiling: "#ece4d4",
    trim: "#f4efe5",
    wood: "#8b6a4b",
    woodShade: "#74573c",
  },
};

export const WALL_FINISHES: Partial<Record<FinishId, WallLook>> = {
  "wall-sage": { base: "#b9c6a8", shade: "#a5b494" },
  "wall-rose": { base: "#e0bfb5", shade: "#cda89e" },
  "wall-ochre": { base: "#dfbd7e", shade: "#c9a668" },
  "wall-twilight": { base: "#8e99bd", shade: "#7a85aa" },
  "wall-sprig": { base: "#ede3cc", shade: "#d9cdb1", pattern: "sprig", ink: "#7f9a6c", ink2: "#a9be98" },
  "wall-wildrose": { base: "#f0e4d6", shade: "#dcccba", pattern: "wildrose", ink: "#d78f98", ink2: "#7f9a6c" },
  "wall-stars": { base: "#2c3a63", shade: "#233056", pattern: "stars", ink: "#d8bb76", ink2: "#a6b7d9" },
};

export const FLOOR_FINISHES: Partial<Record<FinishId, FloorLook>> = {
  "floor-limed": { kind: "boards", a: "#d9cdb6", b: "#cfc2a8", line: "#b3a68c" },
  "floor-painted": { kind: "boards", a: "#a3b294", b: "#98a888", line: "#7f8f70" },
  "floor-chequer": { kind: "chequer", a: "#ece3cf", b: "#3d3a38", line: "#2e2b29" },
  "floor-terracotta": { kind: "tiles", a: "#c0714f", b: "#b56746", line: "#97543a" },
};

export const TEXTILE_FINISHES: Partial<Record<FinishId, TextileLook>> = {
  "textile-rose": { main: "#d9a3a4", shade: "#c38c8d", accent: "#ecd2cd" },
  "textile-moss": { main: "#6f8a5c", shade: "#5c7549", accent: "#a9be98" },
  "textile-gingham": { main: "#8fa8c8", shade: "#7891b3", accent: "#f2f0ea", pattern: "gingham" },
  "textile-midnight": { main: "#34406b", shade: "#283358", accent: "#d8bb76" },
  "textile-plum": { main: "#7d5476", shade: "#684462", accent: "#b892ad", pattern: "damask" },
};

export const GLASS_FINISHES: Partial<Record<FinishId, GlassLook>> = {
  "window-leaded": "leaded",
  "window-butterfly": "butterfly",
};

/** Neglect: how things looked when you found them. */
export const NEGLECT = {
  paper: "#d6c9ae",
  paperStripe: "#c9b398",
  paperShade: "#c3b498",
  plaster: "#e4d7be",
  plasterDark: "#d2c2a3",
  stain: "#bba67f",
  dust: "#cfc6b4",
  boards: "#9e9584",
  boardsLine: "#82796a",
  gap: "#43392f",
  sheet: "#ece8de",
  sheetShade: "#d6d0c2",
  cobweb: "#f4f1ea",
  ivy: "#5f8a55",
  ivyDark: "#47664a",
} as const;

export const LIGHT = "#ffd98f";

/** A room's colours as they stand: the defaults until a surface is restored, then its finish. */
export function resolveLooks(
  room: RoomId,
  steps: { walls: number; floor: number; furniture: number; window: number },
  finishes: Partial<Record<"wall" | "floor" | "textile" | "window", FinishId>>,
) {
  const d = ROOM_DEFAULTS[room];
  const pick = <T,>(table: Partial<Record<FinishId, T>>, id: FinishId | undefined, fallback: T) => (id && table[id]) || fallback;
  return {
    ...d,
    wall: steps.walls >= 2 ? pick(WALL_FINISHES, finishes.wall, d.wall) : d.wall,
    floor: steps.floor >= 2 ? pick(FLOOR_FINISHES, finishes.floor, d.floor) : d.floor,
    textile: pick(TEXTILE_FINISHES, finishes.textile, d.textile),
    glass: steps.window >= 1 ? pick<GlassLook>(GLASS_FINISHES, finishes.window, "clear") : ("clear" as GlassLook),
  };
}
export type ResolvedLooks = ReturnType<typeof resolveLooks>;
