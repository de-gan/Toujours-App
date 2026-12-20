/**
 * Furnishing a room: its grids, where a piece is drawn, and whether an
 * arrangement fits. The rules repeat house_arrange's (world_house_check,
 * in the furnishing migration) so the editor can light only the cells a
 * piece can go to; the database checks every save again and is the
 * authority. A unit test runs both against the same cases.
 *
 * Planes, in cells of a room's grid (world_rooms.grid):
 *   floor: cols × rows, from the back wall (row 0) to the front edge;
 *   wall:  cols × rows of the back wall, from the top (row 0);
 *   rug:   the floor's cells again, for rugs (they only meet other rugs).
 * Surface pieces stand on a spot of a placed piece (`parent`) or of one of
 * the room's fixtures (`shelf`: the mantel, a sill, the worktop); curtains
 * hang at the room's one window.
 *
 * Only type imports: the unit tests load this file directly with Node.
 */
import type { FurnishingInfo, RoomGrid } from "../catalog";
import type { MaterialPart, ProjectId, SwatchId } from "../constants";
import type { WorldPlacement } from "../model";

export type Placement = WorldPlacement;
export type Plane = "floor" | "wall" | "rug";
export type Cell = { plane: Plane; c: number; r: number };

/** A refusal the database would give: the same codes, so messages match. */
export type FitRefusal = "invalid_input" | "invalid_slot" | "not_eligible" | "slot_taken" | "locked" | "not_found";

export type FitContext = {
  room: string;
  grid: RoomGrid;
  /** The type of each piece in the draft, by piece id (missing: not the world's). */
  typeOf: (id: string) => FurnishingInfo | undefined;
  /** Renovation steps done and ready. */
  ready: ReadonlySet<ProjectId | string>;
  /** Whether the room's window has been restored (curtains). */
  windowReady: boolean;
  /** Swatches open to you. */
  swatchOpen: ReadonlySet<SwatchId | string>;
  /** Each swatch's family (wood, fabric…). */
  familyOf: (swatch: string) => string | undefined;
};

/** Every cell a placed piece takes, with the wall behind a tall piece at the back. */
export function cellsOf(p: Pick<Placement, "layer" | "col" | "row">, t: Pick<FurnishingInfo, "w" | "d" | "tall">): Cell[] {
  if ((p.layer !== "floor" && p.layer !== "rug" && p.layer !== "wall") || p.col == null || p.row == null) return [];
  const cells: Cell[] = [];
  for (let i = 0; i < t.w; i += 1) for (let j = 0; j < t.d; j += 1) cells.push({ plane: p.layer, c: p.col + i, r: p.row + j });
  if (p.layer === "floor" && t.tall && p.row === 0) for (let i = 0; i < t.w; i += 1) cells.push({ plane: "wall", c: p.col + i, r: 1 });
  return cells;
}

const key = (plane: Plane, c: number, r: number) => `${plane}:${c}:${r}`;

/** The cells a room's fixtures take now: for good, and until their step is done. */
export function blockedCells(grid: RoomGrid, ready: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  for (const [c, r] of grid.blocked.floor) out.add(key("floor", c, r));
  for (const [c, r] of grid.blocked.wall) out.add(key("wall", c, r));
  for (const u of grid.until) {
    if (ready.has(u.project)) continue;
    for (const [c, r] of u.floor) out.add(key("floor", c, r));
    for (const [c, r] of u.wall) out.add(key("wall", c, r));
  }
  return out;
}

const isBlocked = (blocked: Set<string>, cell: Cell) =>
  blocked.has(key(cell.plane === "rug" ? "floor" : cell.plane, cell.c, cell.r));

function shapeOk(p: Placement): boolean {
  switch (p.layer) {
    case "floor":
    case "rug":
    case "wall":
      return p.col != null && p.row != null && p.parent == null && p.shelf == null && p.spot == null;
    case "surface":
      return p.col == null && p.row == null && p.spot != null && (p.parent == null) !== (p.shelf == null);
    case "window":
      return p.col == null && p.row == null && p.parent == null && p.shelf == null && p.spot == null;
    default:
      return false;
  }
}

/**
 * The first rule a whole room's arrangement breaks, in the database's
 * order, or null when it fits. `items` are every piece in the room.
 */
export function checkArrangement(items: readonly Placement[], ctx: FitContext): FitRefusal | null {
  const { grid } = ctx;
  const ids = new Set<string>();
  for (const p of items) {
    if (ids.has(p.id)) return "invalid_input";
    ids.add(p.id);
  }
  const typed = items.map((p) => ({ p, t: ctx.typeOf(p.id) }));
  if (typed.some((x) => !x.t)) return "not_found";
  const all = typed as { p: Placement; t: FurnishingInfo }[];

  for (const { p, t } of all) {
    if (p.layer !== t.layer || (p.flipped && !t.flip) || !shapeOk(p)) return "invalid_input";
  }
  for (const { t } of all) if (t.rooms && !t.rooms.includes(ctx.room as never)) return "not_eligible";

  for (const { p, t } of all) {
    if (p.col == null || p.row == null) continue;
    const plane = p.layer === "wall" ? grid.wall : grid.floor;
    if (p.col < 0 || p.row < 0 || p.col + t.w > plane.cols || p.row + t.d > plane.rows) return "invalid_slot";
  }
  for (const { p, t } of all) if (t.backed && p.row !== 0) return "not_eligible";

  const blocked = blockedCells(grid, ctx.ready);
  const taken = new Map<string, string>();
  for (const { p, t } of all) {
    for (const cell of cellsOf(p, t)) if (isBlocked(blocked, cell)) return "invalid_slot";
  }
  for (const { p, t } of all) {
    for (const cell of cellsOf(p, t)) {
      const k = key(cell.plane, cell.c, cell.r);
      const other = taken.get(k);
      if (other && other !== p.id) return "slot_taken";
      taken.set(k, p.id);
    }
  }

  const windows = all.filter((x) => x.p.layer === "window");
  if (windows.length > 1) return "slot_taken";
  if (windows.length === 1) {
    if (!grid.window) return "not_eligible";
    if (!ctx.windowReady) return "locked";
  }

  const byId = new Map(all.map((x) => [x.p.id, x]));
  for (const { p } of all) {
    if (p.layer !== "surface" || p.spot == null) continue;
    if (p.spot < 0) return "invalid_slot";
    if (p.parent != null) {
      const parent = byId.get(p.parent);
      if (!parent || (parent.p.layer !== "floor" && parent.p.layer !== "wall") || p.spot >= parent.t.surfaces) return "invalid_slot";
    } else if (p.shelf != null) {
      const shelf = grid.shelves[p.shelf];
      if (!shelf || p.spot >= shelf.spots) return "invalid_slot";
    }
  }
  for (const { p } of all) {
    if (p.shelf != null) {
      const project = grid.shelves[p.shelf]?.project;
      if (project && !ctx.ready.has(project)) return "locked";
    }
  }
  const spots = new Set<string>();
  for (const { p } of all) {
    if (p.layer !== "surface") continue;
    const k = `${p.parent ?? `shelf:${p.shelf}`}:${p.spot}`;
    if (spots.has(k)) return "slot_taken";
    spots.add(k);
  }

  for (const { p, t } of all) {
    for (const [part, swatch] of Object.entries(p.materials)) {
      const family = t.materials[part as MaterialPart];
      if (!family || !swatch || ctx.familyOf(swatch) !== family) return "not_eligible";
    }
  }
  for (const { p } of all) {
    for (const swatch of Object.values(p.materials)) if (swatch && !ctx.swatchOpen.has(swatch)) return "locked";
  }
  return null;
}

/** Where a piece could stand: a position in its plane, a spot, or the window. */
export type Target =
  | { kind: "cell"; layer: "floor" | "rug" | "wall"; col: number; row: number }
  | { kind: "spot"; parent: string | null; shelf: string | null; spot: number }
  | { kind: "window" };

export function targetPlacement(base: Placement, target: Target): Placement {
  const cleared = { ...base, col: null, row: null, parent: null, shelf: null, spot: null };
  if (target.kind === "cell") return { ...cleared, layer: target.layer, col: target.col, row: target.row };
  if (target.kind === "spot") return { ...cleared, layer: "surface", parent: target.parent, shelf: target.shelf, spot: target.spot };
  return { ...cleared, layer: "window" };
}

/**
 * Every place a piece could go in the room as it otherwise stands, whether
 * it fits there or not (the editor draws both): positions on its plane,
 * spots on placed pieces and fixtures, the window.
 */
export function targetsFor(
  piece: Placement,
  t: FurnishingInfo,
  others: readonly Placement[],
  ctx: FitContext,
): { target: Target; ok: boolean }[] {
  const out: { target: Target; ok: boolean }[] = [];
  const test = (target: Target) => {
    const placed = targetPlacement(piece, target);
    // What stood on the piece moves with it; it isn't in the way of itself.
    const rest = others.filter((o) => o.id !== piece.id);
    out.push({ target, ok: checkArrangement([...rest, placed], ctx) === null });
  };
  if (t.layer === "floor" || t.layer === "rug" || t.layer === "wall") {
    const plane = t.layer === "wall" ? ctx.grid.wall : ctx.grid.floor;
    for (let row = 0; row + t.d <= plane.rows; row += 1) {
      if (t.backed && row !== 0) continue;
      for (let col = 0; col + t.w <= plane.cols; col += 1) test({ kind: "cell", layer: t.layer, col, row });
    }
  } else if (t.layer === "surface") {
    for (const o of others) {
      if (o.id === piece.id || (o.layer !== "floor" && o.layer !== "wall")) continue;
      const ot = ctx.typeOf(o.id);
      for (let spot = 0; spot < (ot?.surfaces ?? 0); spot += 1) test({ kind: "spot", parent: o.id, shelf: null, spot });
    }
    for (const [shelf, info] of Object.entries(ctx.grid.shelves)) {
      for (let spot = 0; spot < info.spots; spot += 1) test({ kind: "spot", parent: null, shelf, spot });
    }
  } else if (t.layer === "window" && ctx.grid.window) {
    test({ kind: "window" });
  }
  return out;
}

/** The pieces standing on a piece (and on those), which go where it goes. */
export function riders(items: readonly Placement[], id: string): string[] {
  const out: string[] = [];
  const queue = [id];
  while (queue.length) {
    const parent = queue.shift()!;
    for (const p of items) {
      if (p.parent === parent && !out.includes(p.id)) {
        out.push(p.id);
        queue.push(p.id);
      }
    }
  }
  return out;
}

// ------------------------------------------------------------ the editor's draft
// A room's arrangement while you change it: the placements of every piece
// in it. Saved whole (house_arrange); these only build it.

/** A piece's placement now, from the world's snapshot. */
export function placementOf(f: Pick<Placement, "id" | "layer" | "col" | "row" | "flipped" | "parent" | "shelf" | "spot" | "materials">): Placement | null {
  if (!f.layer) return null;
  return { id: f.id, layer: f.layer, col: f.col, row: f.row, flipped: f.flipped, parent: f.parent, shelf: f.shelf, spot: f.spot, materials: f.materials };
}

const same = (a: Placement, b: Placement) =>
  a.layer === b.layer &&
  a.col === b.col &&
  a.row === b.row &&
  a.flipped === b.flipped &&
  a.parent === b.parent &&
  a.shelf === b.shelf &&
  a.spot === b.spot &&
  JSON.stringify(Object.entries(a.materials).sort()) === JSON.stringify(Object.entries(b.materials).sort());

/** How many pieces a draft changes: moved, turned, recoloured, brought in or put away. */
export function changeCount(base: readonly Placement[], draft: readonly Placement[]): number {
  const before = new Map(base.map((p) => [p.id, p]));
  const after = new Map(draft.map((p) => [p.id, p]));
  let n = 0;
  for (const [id, p] of after) if (!before.has(id) || !same(before.get(id)!, p)) n += 1;
  for (const id of before.keys()) if (!after.has(id)) n += 1;
  return n;
}

/** Puts a piece somewhere (in the room or newly in): what stands on it comes along. */
export function moveTo(items: readonly Placement[], piece: Placement, target: Target): Placement[] {
  const placed = targetPlacement(piece, target);
  const at = items.findIndex((p) => p.id === piece.id);
  if (at < 0) return [...items, placed];
  return items.map((p, i) => (i === at ? placed : p));
}

/** Puts a piece away, and what stood on it. */
export function putAway(items: readonly Placement[], id: string): Placement[] {
  const gone = new Set([id, ...riders(items, id)]);
  return items.filter((p) => !gone.has(p.id));
}

/** Changes one piece's placement fields (its facing, its materials). */
export function update(items: readonly Placement[], id: string, change: Partial<Pick<Placement, "flipped" | "materials">>): Placement[] {
  return items.map((p) => (p.id === id ? { ...p, ...change } : p));
}

/**
 * Swaps a placed piece for another of yours (stored, or in the room): the
 * new one takes its place; the old one goes to storage; what stood on it
 * stays if the new one has the spots. Null if the new one can't stand there.
 */
export function replace(items: readonly Placement[], id: string, next: Placement, ctx: FitContext): Placement[] | null {
  const old = items.find((p) => p.id === id);
  if (!old) return null;
  const nt = ctx.typeOf(next.id);
  if (!nt) return null;
  const taken: Placement = { ...old, id: next.id, materials: next.materials, flipped: nt.flip ? old.flipped : false };
  let out = putAway(items.filter((p) => p.id !== next.id), next.id).map((p) => (p.id === id ? taken : p));
  // What stood on the old piece now stands on the new one, if it has room.
  out = out.map((p) => (p.parent === id ? { ...p, parent: next.id } : p));
  out = out.filter((p) => !(p.parent === next.id && (p.spot ?? 0) >= nt.surfaces));
  return checkArrangement(out, ctx) === null ? out : null;
}

/** The first place a piece fits, scanning from the back left (or the first free spot). */
export function firstFit(items: readonly Placement[], piece: Placement, t: FurnishingInfo, ctx: FitContext): Target | null {
  return targetsFor(piece, t, items, ctx).find((x) => x.ok)?.target ?? null;
}

export type Direction = "left" | "right" | "up" | "down";

/**
 * The nearest place a piece fits in a direction: a cell on its plane, or
 * the next spot (left and up go back, right and down forward).
 */
export function nudge(items: readonly Placement[], id: string, dir: Direction, ctx: FitContext): Target | null {
  const piece = items.find((p) => p.id === id);
  const t = piece && ctx.typeOf(id);
  if (!piece || !t) return null;
  const options = targetsFor(piece, t, items, ctx).filter((x) => x.ok).map((x) => x.target);
  if (piece.layer === "surface" || piece.layer === "window") {
    const keyOf = (x: Target) => (x.kind === "spot" ? `${x.parent ?? x.shelf}:${x.spot}` : "window");
    const here = options.findIndex((x) => keyOf(x) === keyOf(targetOfPlacement(piece)));
    const all = options.length;
    if (all < 2) return null;
    const step = dir === "left" || dir === "up" ? -1 : 1;
    return options[((here < 0 ? 0 : here) + step + all) % all];
  }
  const dc = dir === "left" ? -1 : dir === "right" ? 1 : 0;
  // On the floor, "up" goes back (towards the wall); on the wall, up.
  const dr = dir === "up" ? -1 : dir === "down" ? 1 : 0;
  let best: Target | null = null;
  let bestScore = Infinity;
  for (const x of options) {
    if (x.kind !== "cell" || piece.col == null || piece.row == null) continue;
    const c = x.col - piece.col;
    const r = x.row - piece.row;
    if (dc && Math.sign(c) !== dc) continue;
    if (dr && Math.sign(r) !== dr) continue;
    const along = dc ? Math.abs(c) : Math.abs(r);
    const across = dc ? Math.abs(r) : Math.abs(c);
    const score = along + across * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = x;
    }
  }
  return best;
}

export function targetOfPlacement(p: Placement): Target {
  if (p.layer === "surface") return { kind: "spot", parent: p.parent, shelf: p.shelf, spot: p.spot ?? 0 };
  if (p.layer === "window") return { kind: "window" };
  return { kind: "cell", layer: p.layer, col: p.col ?? 0, row: p.row ?? 0 };
}

/**
 * Your changes on top of a newer arrangement (the other partner saved the
 * room while you were arranging): every piece you moved, brought in or put
 * away, as you left it, where it still fits; theirs for everything else.
 */
export function rebase(base: readonly Placement[], mine: readonly Placement[], theirs: readonly Placement[], ctx: FitContext): { items: Placement[]; dropped: number } {
  const before = new Map(base.map((p) => [p.id, p]));
  const mineById = new Map(mine.map((p) => [p.id, p]));
  const changed = [
    ...mine.filter((p) => !before.has(p.id) || !same(before.get(p.id)!, p)),
  ];
  const removed = base.filter((p) => !mineById.has(p.id)).map((p) => p.id);
  let out: Placement[] = [...theirs];
  for (const id of removed) out = putAway(out, id);
  let dropped = 0;
  for (const p of changed) {
    const next = [...out.filter((o) => o.id !== p.id), p];
    if (checkArrangement(next, ctx) === null) out = next;
    else dropped += 1;
  }
  return { items: out, dropped };
}

/** A preset's piece, as the type and where it goes. */
export type PresetPlacement =
  | { type: string; layer: "floor" | "rug" | "wall"; col: number; row: number; flipped?: boolean }
  | { type: string; layer: "surface"; shelf: string; spot: number }
  | { type: string; layer: "surface"; on: number; spot: number }
  | { type: string; layer: "window" };

/**
 * A preset, with the pieces you own: each of its places gets one of your
 * pieces of that type (one already in the room first), if it fits; the
 * rest of the room goes to storage. Materials stay as each piece has them.
 */
export function applyPreset(
  pieces: readonly PresetPlacement[],
  owned: readonly { id: string; type: string; room: string | null; materials: Placement["materials"] }[],
  ctx: FitContext,
): Placement[] {
  const used = new Set<string>();
  const assigned: (string | null)[] = [];
  let out: Placement[] = [];
  for (const piece of pieces) {
    const candidate =
      owned.find((o) => o.type === piece.type && !used.has(o.id) && o.room === ctx.room) ??
      owned.find((o) => o.type === piece.type && !used.has(o.id) && o.room === null);
    if (!candidate) {
      assigned.push(null);
      continue;
    }
    const base: Placement = { id: candidate.id, layer: piece.layer, col: null, row: null, flipped: false, parent: null, shelf: null, spot: null, materials: candidate.materials };
    let placed: Placement;
    if (piece.layer === "surface") {
      const parent = "on" in piece ? assigned[piece.on] : null;
      if ("on" in piece && !parent) {
        assigned.push(null);
        continue;
      }
      placed = { ...base, parent: parent ?? null, shelf: "shelf" in piece ? piece.shelf : null, spot: piece.spot };
    } else if (piece.layer === "window") {
      placed = base;
    } else {
      placed = { ...base, col: piece.col, row: piece.row, flipped: !!piece.flipped && !!ctx.typeOf(candidate.id)?.flip };
    }
    const next = [...out, placed];
    if (checkArrangement(next, ctx) === null) {
      out = next;
      used.add(candidate.id);
      assigned.push(candidate.id);
    } else {
      assigned.push(null);
    }
  }
  return out;
}
