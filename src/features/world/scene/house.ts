/**
 * The cottage's rooms: one composition each, in the Meadow's own scene
 * units (1600 × 900), seen as a dollhouse cut-away from a little above. The
 * back wall runs from x 150 to 1450 and y 90 to 600; the floor recedes from
 * the bottom edge to it; the side walls and the ceiling close the box.
 *
 * Every renovation category of a room has one or more tap areas here, and
 * the drawing is made to them. Boxes are at least MIN_TAP on each side and
 * never overlap within a room (tests/unit/world-house.test.mjs).
 *
 * Only type imports: the unit tests load this file directly with Node.
 */
import type { FurnishingInfo, RoomGrid } from "../catalog";
import type { FurnishingId, HouseCategory, KeepsakeId, RoomId } from "../constants";
import type { WorldPlacement } from "../model";
import type { Box } from "./meadow";

export const ROOM = { width: 1600, height: 900 } as const;

/** The box: back wall, and how the floor meets the front edge. */
export const SHELL = { left: 150, right: 1450, top: 90, floor: 600 } as const;

/**
 * A point on the floor: `u` across (0 left, 1 right), `v` from the back wall
 * (0) to the front edge (1). Edges are straight; rows crowd towards the back.
 */
export function floorPoint(u: number, v: number): { x: number; y: number } {
  const depth = Math.pow(v, 1.18);
  const left = SHELL.left - SHELL.left * depth;
  const right = SHELL.right + (ROOM.width - SHELL.right) * depth;
  return { x: left + (right - left) * u, y: SHELL.floor + (ROOM.height - SHELL.floor) * depth };
}

export type RoomGeometry = {
  /** Where each category of renovation is tapped. */
  spots: Record<HouseCategory, Box[]>;
  /** Where the phone layout starts its sideways pan. */
  focusX: number;
};

export const ROOMS: Record<RoomId, RoomGeometry> = {
  living: {
    focusX: 760,
    spots: {
      door: [{ x0: 190, y0: 300, x1: 330, y1: 600 }],
      furniture: [
        { x0: 350, y0: 290, x1: 530, y1: 592 },
        { x0: 220, y0: 610, x1: 560, y1: 866 },
      ],
      fixtures: [{ x0: 600, y0: 396, x1: 896, y1: 604 }],
      details: [{ x0: 560, y0: 0, x1: 1000, y1: 90 }],
      lighting: [{ x0: 900, y0: 186, x1: 990, y1: 330 }],
      window: [{ x0: 1010, y0: 146, x1: 1340, y1: 500 }],
      walls: [{ x0: 160, y0: 100, x1: 540, y1: 282 }],
      floor: [{ x0: 640, y0: 660, x1: 1420, y1: 884 }],
    },
  },
  kitchen: {
    focusX: 800,
    spots: {
      door: [{ x0: 190, y0: 300, x1: 330, y1: 600 }],
      fixtures: [{ x0: 380, y0: 200, x1: 650, y1: 604 }],
      walls: [{ x0: 662, y0: 370, x1: 930, y1: 590 }],
      lighting: [{ x0: 752, y0: 180, x1: 848, y1: 340 }],
      window: [{ x0: 950, y0: 164, x1: 1256, y1: 450 }],
      details: [{ x0: 1270, y0: 186, x1: 1444, y1: 440 }],
      furniture: [{ x0: 560, y0: 640, x1: 1060, y1: 880 }],
      floor: [{ x0: 1090, y0: 660, x1: 1440, y1: 884 }],
    },
  },
  bedroom: {
    focusX: 800,
    spots: {
      door: [{ x0: 190, y0: 330, x1: 324, y1: 600 }],
      fixtures: [{ x0: 346, y0: 270, x1: 574, y1: 604 }],
      window: [{ x0: 684, y0: 114, x1: 916, y1: 346 }],
      furniture: [{ x0: 590, y0: 450, x1: 1010, y1: 870 }],
      lighting: [{ x0: 1028, y0: 396, x1: 1156, y1: 604 }],
      details: [{ x0: 560, y0: 0, x1: 1040, y1: 90 }],
      walls: [{ x0: 1176, y0: 300, x1: 1444, y1: 580 }],
      floor: [{ x0: 1090, y0: 660, x1: 1450, y1: 884 }],
    },
  },
};

/** Every tap area of a room, for the tests. */
export function roomBoxes(room: RoomId): { id: string; box: Box }[] {
  return Object.entries(ROOMS[room].spots).flatMap(([category, boxes]) => boxes.map((box, i) => ({ id: `${category}#${i}`, box })));
}

/** The first box of a category: where its marker and feedback show. */
export function spotAnchor(room: RoomId, category: HouseCategory): { x: number; y: number } {
  const box = ROOMS[room].spots[category][0];
  return { x: box.x1, y: box.y0 };
}

// ------------------------------------------------------------ furnishing
// Where furnishings are drawn on a room's grids (world_rooms.grid; the
// rules are house/grid.ts). Floor cells follow floorPoint; wall cells are
// rows of the back wall from WALL.top down.

/** The wall's top and the height of one wall row (scene units). */
export const WALL = { top: 150, row: 150 } as const;

/** How far into its footprint a floor piece stands (0 back … 1 front). */
const STAND = 0.6;

/**
 * Where a floor or rug piece is drawn: the middle of its standing line,
 * and how much it's scaled (the floor widens towards you).
 */
export function floorAnchor(grid: RoomGrid, col: number, row: number, w: number, d: number): { x: number; y: number; scale: number } {
  const u = (col + w / 2) / grid.floor.cols;
  const v = (row + d * STAND) / grid.floor.rows;
  const p = floorPoint(u, v);
  const left = floorPoint(0, v).x;
  const right = floorPoint(1, v).x;
  return { x: p.x, y: p.y, scale: (right - left) / (SHELL.right - SHELL.left) };
}

/** A floor (or rug) cell as a polygon, for the editor's lit cells. */
export function floorCellPolygon(grid: RoomGrid, c: number, r: number, w = 1, d = 1): string {
  const u0 = c / grid.floor.cols;
  const u1 = (c + w) / grid.floor.cols;
  const v0 = r / grid.floor.rows;
  const v1 = (r + d) / grid.floor.rows;
  return [floorPoint(u0, v0), floorPoint(u1, v0), floorPoint(u1, v1), floorPoint(u0, v1)].map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

/** A wall cell's rectangle. */
export function wallRect(grid: RoomGrid, c: number, r: number, w = 1, d = 1): { x: number; y: number; width: number; height: number } {
  const cell = (SHELL.right - SHELL.left) / grid.wall.cols;
  return { x: SHELL.left + c * cell, y: WALL.top + r * WALL.row, width: w * cell, height: d * WALL.row };
}

/** Painter's order: rugs, then the wall, the window, then floor pieces from the back. */
export function drawOrder(p: WorldPlacement, t: Pick<FurnishingInfo, "d">): number {
  if (p.layer === "rug") return 0;
  if (p.layer === "wall") return 1;
  if (p.layer === "window") return 2;
  if (p.layer === "floor" && p.row != null) return 10 + (p.row + t.d * STAND);
  return 100;
}

/** Spots on the rooms' fixtures, where small things stand (world_rooms.grid.shelves). */
export const SHELF_SPOTS: Record<RoomId, Record<string, { x: number; y: number }[]>> = {
  living: {
    mantel: [
      { x: 660, y: 402 },
      { x: 748, y: 402 },
      { x: 836, y: 402 },
    ],
    sill: [{ x: 1176, y: 462 }],
  },
  kitchen: {
    worktop: [
      { x: 752, y: 500 },
      { x: 852, y: 500 },
    ],
    sill: [{ x: 1125, y: 396 }],
  },
  bedroom: {},
};

/** Each room's window, where curtains hang. */
export const WINDOW_FRAMES: Record<RoomId, { x0: number; y0: number; x1: number; y1: number }> = {
  living: { x0: 1036, y0: 172, x1: 1316, y1: 462 },
  kitchen: { x0: 1030, y0: 186, x1: 1220, y1: 396 },
  bedroom: { x0: 704, y0: 134, x1: 896, y1: 326 },
};

/**
 * How tall each floor piece stands, and each surface piece (scene units at
 * the back wall; pieces nearer you are drawn bigger). Wall pieces fill
 * their cells; rugs lie flat.
 */
export const FURNISHING_HEIGHT: Partial<Record<FurnishingId, number>> = {
  "settee-linen": 120,
  "sofa-camelback": 130,
  "sofa-chesterfield": 116,
  "armchair-wingback": 170,
  "armchair-cane": 130,
  "table-coffee": 64,
  "table-side": 96,
  "bookshelf-tall": 320,
  "cabinet-record": 110,
  "lamp-floor": 250,
  "table-farmhouse": 104,
  "table-bistro": 104,
  "chair-ladderback": 150,
  "chair-spindle": 150,
  "dresser-painted": 300,
  "cabinet-kitchen": 116,
  "trolley-herbs": 120,
  "bed-brass": 200,
  "bed-carved": 200,
  "bedside-table": 86,
  "dresser-chest": 130,
  "wardrobe-painted": 310,
  "chest-blanket": 70,
  "plant-fern": 150,
  "plant-olive": 230,
  "vase-ceramic": 72,
  "vase-bud": 52,
  "jug-stoneware": 76,
  "vase-crystal": 96,
  "bowl-floating": 26,
  "music-box": 34,
  candles: 50,
  "books-stack": 28,
  "clock-mantel": 46,
  "lamp-table": 70,
  teapot: 36,
  "bowl-fruit": 26,
  "table-setting": 18,
  kettle: 40,
  canisters: 44,
  "plant-trailing": 44,
  "lantern-star": 52,
  "jar-fireflies": 40,
};

/**
 * Where small things stand on a piece: offsets from its standing point, at
 * the back wall's scale. As many as its `surfaces` (a unit test checks).
 */
export const FURNISHING_SPOTS: Partial<Record<FurnishingId, { x: number; y: number }[]>> = {
  "table-coffee": [
    { x: -44, y: -64 },
    { x: 44, y: -64 },
  ],
  "table-side": [{ x: 0, y: -96 }],
  "cabinet-record": [
    { x: -48, y: -110 },
    { x: 48, y: -110 },
  ],
  "table-farmhouse": [
    { x: -130, y: -104 },
    { x: 0, y: -104 },
    { x: 130, y: -104 },
  ],
  "table-bistro": [{ x: 0, y: -104 }],
  "dresser-painted": [
    { x: -48, y: -150 },
    { x: 48, y: -150 },
  ],
  "cabinet-kitchen": [
    { x: -48, y: -116 },
    { x: 48, y: -116 },
  ],
  // on the wall: from the bottom middle of its cells
  "shelf-wall": [
    { x: -48, y: -46 },
    { x: 48, y: -46 },
  ],
  "bedside-table": [{ x: 0, y: -86 }],
  "dresser-chest": [
    { x: -48, y: -130 },
    { x: 48, y: -130 },
  ],
};

/** Where a placed piece is drawn: its standing point, scale and paint order, and the box you tap. */
export type PieceLayout = { x: number; y: number; scale: number; order: number; box: Box };

/**
 * Lays out a room's placed pieces. Surface pieces follow what they stand
 * on (a piece missing from `items` leaves them out); wall pieces stand on
 * the bottom middle of their cells.
 */
export function layoutRoom(
  room: RoomId,
  grid: RoomGrid,
  items: readonly WorldPlacement[],
  typeOf: (id: string) => FurnishingInfo | undefined,
): Map<string, PieceLayout> {
  const out = new Map<string, PieceLayout>();
  const box = (x: number, y: number, width: number, height: number): Box => ({ x0: x - width / 2, y0: y - height, x1: x + width / 2, y1: y });
  const place = (p: WorldPlacement, t: FurnishingInfo) => {
    if (p.layer === "floor" && p.col != null && p.row != null) {
      const a = floorAnchor(grid, p.col, p.row, t.w, t.d);
      const width = t.w * (CELL_WIDTH * 0.92) * a.scale;
      const height = (FURNISHING_HEIGHT[t.id] ?? 100) * a.scale;
      out.set(p.id, { ...a, order: drawOrder(p, t), box: box(a.x, a.y + 8 * a.scale, width, height + 8 * a.scale) });
    } else if (p.layer === "rug" && p.col != null && p.row != null) {
      const p0 = floorPoint(p.col / grid.floor.cols, p.row / grid.floor.rows);
      const p1 = floorPoint((p.col + t.w) / grid.floor.cols, (p.row + t.d) / grid.floor.rows);
      const a = floorAnchor(grid, p.col, p.row, t.w, t.d);
      out.set(p.id, { ...a, order: 0, box: { x0: Math.min(p0.x, floorPoint(p.col / grid.floor.cols, (p.row + t.d) / grid.floor.rows).x), y0: p0.y, x1: Math.max(p1.x, floorPoint((p.col + t.w) / grid.floor.cols, p.row / grid.floor.rows).x), y1: p1.y } });
    } else if (p.layer === "wall" && p.col != null && p.row != null) {
      const r = wallRect(grid, p.col, p.row, t.w, t.d);
      out.set(p.id, { x: r.x + r.width / 2, y: r.y + r.height, scale: 1, order: 1, box: { x0: r.x + 6, y0: r.y + 6, x1: r.x + r.width - 6, y1: r.y + r.height - 6 } });
    } else if (p.layer === "window") {
      const f = WINDOW_FRAMES[room];
      out.set(p.id, { x: (f.x0 + f.x1) / 2, y: f.y1, scale: 1, order: 2, box: { x0: f.x0 - 50, y0: f.y0 - 20, x1: f.x1 + 50, y1: f.y1 + 30 } });
    }
  };
  for (const p of items) {
    const t = typeOf(p.id);
    if (t) place(p, t);
  }
  // Surface pieces, on what they stand on (always a floor or wall piece, or a fixture).
  for (const p of items) {
    const t = typeOf(p.id);
    if (p.layer !== "surface" || !t || p.spot == null) continue;
    let at: { x: number; y: number; scale: number; order: number } | null = null;
    if (p.shelf) {
      const s = SHELF_SPOTS[room][p.shelf]?.[p.spot];
      if (s) at = { ...s, scale: 1, order: 3 };
    } else if (p.parent) {
      const parent = out.get(p.parent);
      const pt = typeOf(p.parent);
      const offset = pt ? FURNISHING_SPOTS[pt.id]?.[p.spot] : undefined;
      if (parent && offset) at = { x: parent.x + offset.x * parent.scale, y: parent.y + offset.y * parent.scale, scale: parent.scale, order: parent.order + 0.001 };
    }
    if (!at) continue;
    const height = Math.max(60, (FURNISHING_HEIGHT[t.id] ?? 40) + 16) * at.scale;
    out.set(p.id, { ...at, box: box(at.x, at.y + 6, Math.max(64, 64 * at.scale), height) });
  }
  return out;
}

/** A cell's width on the back wall. */
export const CELL_WIDTH = (SHELL.right - SHELL.left) / 12;

/**
 * Where each keepsake hides (its centre, in the room's drawing): initials
 * cut into the mantel, a mouse by the range, a floorboard not quite flat.
 * The pressed flower is in the herbarium, not in a room. Each box is at
 * least 74 units tall, like the other tap areas, so it stays tappable on a phone.
 */
export const KEEPSAKE_SPOTS: Partial<Record<KeepsakeId, { room: RoomId; x: number; y: number; w: number; h: number }>> = {
  "carved-initials": { room: "living", x: 824, y: 414, w: 100, h: 74 },
  "mouse-hole": { room: "kitchen", x: 676, y: 584, w: 100, h: 74 },
  "old-letters": { room: "bedroom", x: 1250, y: 826, w: 120, h: 74 },
};
