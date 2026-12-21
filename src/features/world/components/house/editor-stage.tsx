"use client";

/**
 * The room while you arrange it: the piece you've chosen, outlined (drag
 * it, or use the arrow keys), and every place it could go: lit where it
 * fits, faint where it doesn't. Tap a lit cell or spot to put it there;
 * hovering, focusing or dragging previews it first. Places snap to the
 * room's grid, so nothing needs a precise pointer.
 */
import { useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { interpolate } from "@/i18n/format";
import type { FurnishingInfo, RoomGrid } from "../../catalog";
import type { RoomId } from "../../constants";
import { blockedCells, targetsFor, type Placement, type Target } from "../../house/grid";
import type { WorldDictionary } from "../../i18n/en";
import { floorCellPolygon, floorPoint, layoutRoom, ROOM, WINDOW_FRAMES, wallRect, type PieceLayout } from "../../scene/house";
import styles from "../../art/house/house.module.css";
import type { RoomEditor } from "./use-room-editor";

const pct = (n: number, of: number) => `${(n / of) * 100}%`;
const sameTarget = (a: Target | null, b: Target | null) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);

type Spot = { target: Target; ok: boolean; x: number; y: number };

/** Where a cell or the window is, for dragging to the nearest (spots carry their own point). */
function anchorOf(target: Target, t: FurnishingInfo, grid: RoomGrid, room: RoomId): { x: number; y: number } | null {
  if (target.kind === "cell") {
    if (target.layer === "wall") {
      const r = wallRect(grid, target.col, target.row, t.w, t.d);
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }
    return floorPoint((target.col + t.w / 2) / grid.floor.cols, (target.row + t.d / 2) / grid.floor.rows);
  }
  if (target.kind === "window") {
    const f = WINDOW_FRAMES[room];
    return { x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 };
  }
  return null;
}

export function EditorStage({
  editor,
  room,
  w,
  stage,
  layout,
  name,
}: {
  editor: RoomEditor;
  room: RoomId;
  w: WorldDictionary;
  stage: React.RefObject<HTMLDivElement | null>;
  layout: Map<string, PieceLayout>;
  name: (id: string) => string;
}) {
  const { ctx, draft, selected, hover, setHover, place, nudge, select } = editor;
  const grid = ctx?.grid ?? null;
  const piece = selected ? draft.find((p) => p.id === selected) ?? null : null;
  const t = piece && ctx ? ctx.typeOf(piece.id) : undefined;
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);
  const chosen = useRef<HTMLButtonElement>(null);
  // On a phone the room pans: bring a newly chosen piece into view.
  // The room re-fits (whole art pixels) when arranging starts on a phone, so
  // centre it again whenever the stage changes size.
  useEffect(() => {
    if (!selected) return;
    chosen.current?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    const el = stage.current;
    if (!el) return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      chosen.current?.scrollIntoView({ inline: "center", block: "nearest" });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [selected, stage]);

  const options = useMemo(() => (piece && t && ctx ? targetsFor(piece, t, draft, ctx) : []), [piece, t, ctx, draft]);

  // Cells: each covered by some fitting footprint, with the footprint to use when tapped.
  const cells = useMemo(() => {
    if (!grid || !t || (t.layer !== "floor" && t.layer !== "rug" && t.layer !== "wall")) return null;
    const plane = t.layer === "wall" ? grid.wall : grid.floor;
    const blocked = blockedCells(grid, ctx!.ready);
    const out: { c: number; r: number; target: Target | null; fixed: boolean }[] = [];
    for (let r = 0; r < plane.rows; r += 1) {
      for (let c = 0; c < plane.cols; c += 1) {
        let best: Target | null = null;
        let bestD = Infinity;
        for (const o of options) {
          if (!o.ok || o.target.kind !== "cell") continue;
          const { col, row } = o.target;
          if (c < col || c >= col + t.w || r < row || r >= row + t.d) continue;
          const d = Math.abs(col + (t.w - 1) / 2 - c) + Math.abs(row + (t.d - 1) / 2 - r);
          if (d < bestD) {
            bestD = d;
            best = o.target;
          }
        }
        out.push({ c, r, target: best, fixed: blocked.has(`${t.layer === "wall" ? "wall" : "floor"}:${c}:${r}`) });
      }
    }
    return out;
  }, [grid, t, options, ctx]);

  // Spots (small things) and the window (curtains).
  const spots: Spot[] = useMemo(() => {
    if (!grid || !t || !ctx) return [];
    if (t.layer === "window") {
      const f = WINDOW_FRAMES[room];
      return options.map((o) => ({ ...o, x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 }));
    }
    if (t.layer !== "surface" || !piece) return [];
    return options.flatMap((o) => {
      if (o.target.kind !== "spot") return [];
      // Where it would stand: lay the room out with it there.
      const tried: Placement[] = [...draft.filter((p) => p.id !== piece.id), { ...piece, layer: "surface", col: null, row: null, parent: o.target.parent, shelf: o.target.shelf, spot: o.target.spot }];
      const at = layoutRoom(room, grid, tried, ctx.typeOf).get(piece.id);
      return at ? [{ ...o, x: at.x, y: at.y }] : [];
    });
  }, [grid, t, ctx, options, room, piece, draft]);

  if (!grid || !ctx || !piece || !t) return null;

  const toScene = (event: PointerEvent) => {
    const rect = stage.current?.getBoundingClientRect();
    if (!rect) return null;
    return { x: ((event.clientX - rect.left) / rect.width) * ROOM.width, y: ((event.clientY - rect.top) / rect.height) * ROOM.height };
  };
  const nearest = (x: number, y: number): Target | null => {
    let best: Target | null = null;
    let bestD = Infinity;
    for (const o of options) {
      if (!o.ok) continue;
      const a = o.target.kind === "spot" ? spots.find((s) => sameTarget(s.target, o.target)) : anchorOf(o.target, t, grid, room);
      if (!a) continue;
      const d = (a.x - x) ** 2 + (a.y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = o.target;
      }
    }
    return best;
  };

  const here = layout.get(piece.id);
  const centre = (() => {
    const own = options.find((o) => o.ok && sameTarget(o.target, currentTarget(piece)));
    if (own) {
      const a = own.target.kind === "spot" ? spots.find((s) => sameTarget(s.target, own.target)) : anchorOf(own.target, t, grid, room);
      if (a) return a;
    }
    return here ? { x: (here.box.x0 + here.box.x1) / 2, y: (here.box.y0 + here.box.y1) / 2 } : { x: 0, y: 0 };
  })();

  const onKey = (event: KeyboardEvent) => {
    const dirs: Record<string, "left" | "right" | "up" | "down"> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
    const dir = dirs[event.key];
    if (dir) {
      event.preventDefault();
      nudge(dir);
    } else if (event.key === "Escape") {
      event.stopPropagation();
      select(null);
    }
  };

  const where = (target: Target) => {
    if (target.kind === "window") return w.house.editor.windowWhere;
    if (target.kind === "spot") {
      const thing = target.shelf ? (w.house.editor.shelves[target.shelf] ?? target.shelf) : target.parent ? name(target.parent).toLowerCase() : "";
      return interpolate(w.house.editor.spotWhere, { thing, n: target.spot + 1 });
    }
    return interpolate(target.layer === "wall" ? w.house.editor.wallWhere : w.house.editor.floorWhere, { col: target.col + 1, row: target.row + 1 });
  };
  const label = (target: Target) => interpolate(w.house.editor.cellLabel, { name: name(piece.id), where: where(target) });

  const hot = hover ?? null;
  const hotFootprint = hot && hot.kind === "cell" ? hot : null;

  return (
    <div className="absolute inset-0" onKeyDown={onKey}>
      {/* the places: lit where it fits, faint where it doesn't */}
      <svg viewBox={`0 0 ${ROOM.width} ${ROOM.height}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        {cells?.map(({ c, r, target, fixed }) =>
          t.layer === "wall" ? (
            <rect key={`${c}:${r}`} {...insetRect(wallRect(grid, c, r), 4)} rx={6} className={target ? styles.target : styles.blocked} opacity={fixed ? 0.5 : 1} />
          ) : (
            <polygon key={`${c}:${r}`} points={floorCellPolygon(grid, c, r)} className={target ? styles.target : styles.blocked} opacity={fixed ? 0.5 : 1} />
          ),
        )}
        {hotFootprint ? (
          t.layer === "wall" ? (
            <rect {...insetRect(wallRect(grid, hotFootprint.col, hotFootprint.row, t.w, t.d), 3)} rx={8} className={styles.footprint} />
          ) : (
            <polygon points={floorCellPolygon(grid, hotFootprint.col, hotFootprint.row, t.w, t.d)} className={styles.footprint} />
          )
        ) : null}
        {spots.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y - 10} r={s.target.kind === "window" ? 40 : 20} className={s.ok ? styles.spotTarget : styles.blocked} data-hot={sameTarget(hot, s.target) ? "" : undefined} />
        ))}
      </svg>

      {/* buttons for the lit places */}
      {cells?.map(({ c, r, target }) => {
        if (!target) return null;
        const box = t.layer === "wall" ? rectBox(wallRect(grid, c, r)) : polygonBox(floorCellPolygon(grid, c, r));
        return (
          <button
            key={`${c}:${r}`}
            type="button"
            className={styles.cell}
            aria-label={label(target)}
            onClick={() => place(target)}
            onPointerEnter={() => setHover(target)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(target)}
            onBlur={() => setHover(null)}
            style={{ left: pct(box.x0, ROOM.width), top: pct(box.y0, ROOM.height), width: pct(box.x1 - box.x0, ROOM.width), height: pct(box.y1 - box.y0, ROOM.height) }}
          />
        );
      })}
      {spots.map((s, i) =>
        s.ok ? (
          <button
            key={i}
            type="button"
            className={styles.cell}
            aria-label={label(s.target)}
            onClick={() => place(s.target)}
            onPointerEnter={() => setHover(s.target)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(s.target)}
            onBlur={() => setHover(null)}
            style={{
              left: pct(s.x - (s.target.kind === "window" ? 60 : 40), ROOM.width),
              top: pct(s.y - (s.target.kind === "window" ? 70 : 50), ROOM.height),
              width: pct(s.target.kind === "window" ? 120 : 80, ROOM.width),
              height: pct(s.target.kind === "window" ? 120 : 80, ROOM.height),
              borderRadius: 999,
            }}
          />
        ) : null,
      )}

      {/* the chosen piece: drag it to a lit place, or use the arrow keys */}
      {here ? (
        <button
          type="button"
          ref={chosen}
          className={styles.chosen}
          aria-label={interpolate(w.house.editor.selected, { name: name(piece.id) })}
          aria-describedby="editor-hint"
          autoFocus
          onPointerDown={(event) => {
            const at = toScene(event);
            if (!at) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { dx: centre.x - at.x, dy: centre.y - at.y, moved: false };
          }}
          onPointerMove={(event) => {
            const d = drag.current;
            const at = toScene(event);
            if (!d || !at) return;
            d.moved = true;
            const next = nearest(at.x + d.dx, at.y + d.dy);
            if (!sameTarget(next, hover)) setHover(next);
          }}
          onPointerUp={() => {
            const d = drag.current;
            drag.current = null;
            if (d?.moved && hover) place(hover);
            else setHover(null);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setHover(null);
          }}
          style={{ left: pct(here.box.x0, ROOM.width), top: pct(here.box.y0, ROOM.height), width: pct(here.box.x1 - here.box.x0, ROOM.width), height: pct(here.box.y1 - here.box.y0, ROOM.height) }}
        />
      ) : null}
      <p id="editor-hint" className="sr-only">
        {t.layer === "surface" ? w.house.editor.chooseSpot : w.house.editor.choose}
      </p>
    </div>
  );
}

function currentTarget(p: Placement): Target {
  if (p.layer === "surface") return { kind: "spot", parent: p.parent, shelf: p.shelf, spot: p.spot ?? 0 };
  if (p.layer === "window") return { kind: "window" };
  return { kind: "cell", layer: p.layer, col: p.col ?? 0, row: p.row ?? 0 };
}

const insetRect = (r: { x: number; y: number; width: number; height: number }, by: number) => ({ x: r.x + by, y: r.y + by, width: r.width - by * 2, height: r.height - by * 2 });
const rectBox = (r: { x: number; y: number; width: number; height: number }) => ({ x0: r.x, y0: r.y, x1: r.x + r.width, y1: r.y + r.height });
function polygonBox(points: string) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const pair of points.split(" ")) {
    const [x, y] = pair.split(",").map(Number);
    xs.push(x);
    ys.push(y);
  }
  // The middle band of a floor cell: the polygon is a trapezium; its bounding box overlaps neighbours a little.
  const x0 = (Math.min(...xs) + (xs[0] + xs[3]) / 2) / 2;
  const x1 = (Math.max(...xs) + (xs[1] + xs[2]) / 2) / 2;
  return { x0, y0: Math.min(...ys), x1, y1: Math.max(...ys) };
}
