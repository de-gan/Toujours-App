/**
 * Starting points for arranging a room: a few designed layouts each. A
 * preset names types and where they go; applying one uses the pieces you
 * own (in the room or stored), skips what you don't have or what doesn't
 * fit, and becomes the editor's draft, to change and save like any other.
 * The first of each room is the furniture as its renovation restored it.
 *
 * Only type imports: the unit tests load this file directly with Node.
 */
import type { FurnishingId, RoomId } from "../constants";

export type PresetPiece =
  | { type: FurnishingId; layer: "floor" | "rug" | "wall"; col: number; row: number; flipped?: boolean }
  | { type: FurnishingId; layer: "surface"; shelf: string; spot: number }
  /** On the preset's piece at `on` (its index in the list). */
  | { type: FurnishingId; layer: "surface"; on: number; spot: number }
  | { type: FurnishingId; layer: "window" };

export const PRESET_IDS = ["as-restored", "by-the-fire", "reading-nook", "long-table", "bistro", "morning-light"] as const;
export type PresetId = (typeof PRESET_IDS)[number];

export const PRESETS: Record<RoomId, { id: PresetId; pieces: PresetPiece[] }[]> = {
  living: [
    {
      id: "as-restored",
      pieces: [
        { type: "bookshelf-tall", layer: "floor", col: 2, row: 0 },
        { type: "armchair-wingback", layer: "floor", col: 1, row: 2 },
      ],
    },
    {
      id: "by-the-fire",
      pieces: [
        { type: "bookshelf-tall", layer: "floor", col: 2, row: 0 },
        { type: "rug-braided", layer: "rug", col: 4, row: 1 },
        { type: "armchair-wingback", layer: "floor", col: 2, row: 1 },
        { type: "settee-linen", layer: "floor", col: 7, row: 1 },
        { type: "table-coffee", layer: "floor", col: 5, row: 2 },
        { type: "vase-ceramic", layer: "surface", on: 4, spot: 0 },
        { type: "candles", layer: "surface", shelf: "mantel", spot: 0 },
        { type: "clock-mantel", layer: "surface", shelf: "mantel", spot: 1 },
        { type: "painting-meadow", layer: "wall", col: 2, row: 0 },
        { type: "curtains-linen", layer: "window" },
      ],
    },
    {
      id: "reading-nook",
      pieces: [
        { type: "bookshelf-tall", layer: "floor", col: 2, row: 0 },
        { type: "armchair-wingback", layer: "floor", col: 1, row: 2 },
        { type: "lamp-floor", layer: "floor", col: 3, row: 2 },
        { type: "table-side", layer: "floor", col: 0, row: 2 },
        { type: "books-stack", layer: "surface", on: 3, spot: 0 },
        { type: "rug-runner", layer: "rug", col: 6, row: 1 },
        { type: "settee-linen", layer: "floor", col: 8, row: 2 },
        { type: "plant-fern", layer: "floor", col: 11, row: 0 },
        { type: "clock-wall", layer: "wall", col: 11, row: 0 },
      ],
    },
  ],
  kitchen: [
    {
      id: "as-restored",
      pieces: [
        { type: "table-farmhouse", layer: "floor", col: 4, row: 1 },
        { type: "chair-ladderback", layer: "floor", col: 3, row: 1 },
        { type: "chair-ladderback", layer: "floor", col: 8, row: 1, flipped: true },
        { type: "plate-rack", layer: "wall", col: 10, row: 0 },
      ],
    },
    {
      id: "long-table",
      pieces: [
        { type: "table-farmhouse", layer: "floor", col: 4, row: 2 },
        { type: "chair-ladderback", layer: "floor", col: 3, row: 2 },
        { type: "chair-ladderback", layer: "floor", col: 8, row: 2, flipped: true },
        { type: "bowl-fruit", layer: "surface", on: 0, spot: 1 },
        { type: "table-setting", layer: "surface", on: 0, spot: 0 },
        { type: "teapot", layer: "surface", on: 0, spot: 2 },
        { type: "plate-rack", layer: "wall", col: 10, row: 0 },
        { type: "cabinet-kitchen", layer: "floor", col: 10, row: 0 },
        { type: "trolley-herbs", layer: "floor", col: 7, row: 0 },
        { type: "kettle", layer: "surface", shelf: "worktop", spot: 1 },
      ],
    },
    {
      id: "bistro",
      pieces: [
        { type: "table-bistro", layer: "floor", col: 8, row: 2 },
        { type: "chair-spindle", layer: "floor", col: 7, row: 2 },
        { type: "chair-spindle", layer: "floor", col: 10, row: 2, flipped: true },
        { type: "teapot", layer: "surface", on: 0, spot: 0 },
        { type: "dresser-painted", layer: "floor", col: 10, row: 0 },
        { type: "table-farmhouse", layer: "floor", col: 1, row: 2 },
        { type: "chair-ladderback", layer: "floor", col: 0, row: 2 },
        { type: "canisters", layer: "surface", shelf: "worktop", spot: 0 },
        { type: "plant-trailing", layer: "surface", shelf: "sill", spot: 0 },
      ],
    },
  ],
  bedroom: [
    {
      id: "as-restored",
      pieces: [{ type: "bed-brass", layer: "floor", col: 4, row: 0 }],
    },
    {
      id: "morning-light",
      pieces: [
        { type: "bed-brass", layer: "floor", col: 4, row: 0 },
        { type: "bedside-table", layer: "floor", col: 8, row: 1 },
        { type: "lamp-table", layer: "surface", on: 1, spot: 0 },
        { type: "rug-sheepskin", layer: "rug", col: 3, row: 2 },
        { type: "chest-blanket", layer: "floor", col: 5, row: 2 },
        { type: "dresser-chest", layer: "floor", col: 9, row: 0 },
        { type: "vase-bud", layer: "surface", on: 5, spot: 0 },
        { type: "curtains-linen", layer: "window" },
        { type: "armchair-cane", layer: "floor", col: 10, row: 2 },
      ],
    },
  ],
};
