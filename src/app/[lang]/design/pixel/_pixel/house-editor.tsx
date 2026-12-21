"use client";

/**
 * PROTOTYPE: arranging the pixel living room (design review only).
 *
 * Local state only: nothing is saved. It shows that the existing
 * furnishing model carries over unchanged. A piece is a type, a cell
 * (col, row) on its plane, flipped or not, and its swatches; fitting uses
 * the app's own cellsOf and blockedCells (house/grid.ts) on the living
 * room's real grid; recolouring a swatch is a palette swap of the same
 * sprite.
 */
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { blockedCells, cellsOf } from "@/features/world/house/grid";
import {
  CELL, FABRICS, FLOOR_Y, LIVING_GRID, PIECE_TYPES, ROOM_X, RH, RW, START, WALL_ROW, WALL_Y, WOODS, livingRoom, pieceBox,
  type Fabric, type Placed, type Wood,
} from "./house";
import type { Phase } from "@/features/world/pixel/palette";
import type { AssetBook } from "@/features/world/pixel/registry";
import { PixelStage } from "@/features/world/pixel/stage";
import styles from "@/features/world/pixel/pixel.module.css";
import type { Labels } from "./labels";

const BLOCKED = blockedCells(LIVING_GRID, new Set());
const cellKey = (plane: string, c: number, r: number) => `${plane}:${c}:${r}`;

function cellsTaken(p: Placed) {
  const t = PIECE_TYPES[p.kind];
  return cellsOf({ layer: t.layer, col: p.col, row: p.row }, t).map((c) => cellKey(c.plane, c.c, c.r));
}

/** Whether a piece fits at (col, row), the way house_arrange decides it. */
function fits(pieces: readonly Placed[], piece: Placed, col: number, row: number): boolean {
  const t = PIECE_TYPES[piece.kind];
  const plane = t.layer === "wall" ? LIVING_GRID.wall : LIVING_GRID.floor;
  if (col < 0 || row < 0 || col + t.w > plane.cols || row + t.d > plane.rows) return false;
  if (t.againstWall && row !== 0) return false;
  const mine = cellsOf({ layer: t.layer, col, row }, t);
  for (const c of mine) if (BLOCKED.has(cellKey(c.plane === "rug" ? "floor" : c.plane, c.c, c.r))) return false;
  const taken = new Set(pieces.filter((p) => p.id !== piece.id).flatMap(cellsTaken));
  return mine.every((c) => !taken.has(cellKey(c.plane, c.c, c.r)));
}

export function HouseEditor({ phase, native, l, book }: { phase: Phase; native: boolean; l: Labels; book: AssetBook }) {
  const [pieces, setPieces] = useState<Placed[]>(START);
  const [fire, setFire] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [scene, setScene] = useState<ReturnType<typeof livingRoom> | null>(null);
  useEffect(() => {
    // composed on the client (canvas), and again only when something changes
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the picture is drawn client-side
    setScene(livingRoom(pieces, { fire }, book));
  }, [pieces, fire, book]);
  const piece = pieces.find((p) => p.id === selected) ?? null;

  const update = useCallback((id: string, change: Partial<Placed>) => setPieces((ps) => ps.map((p) => (p.id === id ? { ...p, ...change } : p))), []);

  const move = useCallback(
    (col: number, row: number) => {
      if (!piece || !fits(pieces, piece, col, row)) return false;
      update(piece.id, { col, row });
      return true;
    },
    [piece, pieces, update],
  );

  // Keyboard: arrows move the selected piece a cell (the drag alternative), Escape lets go.
  useEffect(() => {
    if (!piece) return;
    const onKey = (e: KeyboardEvent) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) {
        e.preventDefault();
        move(piece.col + d[0], piece.row + d[1]);
      } else if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [piece, move]);

  const targets = useMemo(() => {
    if (!piece) return [];
    const t = PIECE_TYPES[piece.kind];
    const plane = t.layer === "wall" ? LIVING_GRID.wall : LIVING_GRID.floor;
    const out: { col: number; row: number; ok: boolean }[] = [];
    for (let row = 0; row < plane.rows; row += 1) for (let col = 0; col < plane.cols; col += 1) out.push({ col, row, ok: fits(pieces, piece, col, row) });
    return out;
  }, [piece, pieces]);

  const fabricIds = Object.keys(FABRICS) as Fabric[];
  const woodIds = Object.keys(WOODS) as Wood[];

  return (
    <div className="flex flex-col gap-3">
      <div className="h-[64dvh] w-full sm:aspect-video sm:h-auto sm:max-h-[78dvh]">
        <PixelStage scene={scene} phase={phase} width={RW} height={RH} focusX={200} label={l.houseLabel} bleed="#2b2026" native={native}>
          {piece
            ? targets.map(({ col, row, ok }) => {
                const wall = PIECE_TYPES[piece.kind].layer === "wall";
                return (
                  <button
                    key={`${col}:${row}`}
                    type="button"
                    className={styles.cell}
                    data-fits={ok ? "" : undefined}
                    disabled={!ok}
                    aria-label={`${l.moveTo} ${col + 1}, ${row + 1}`}
                    onClick={() => move(col, row)}
                    style={{ "--x": ROOM_X + col * CELL, "--y": wall ? WALL_Y + row * WALL_ROW : FLOOR_Y + row * CELL, "--w": CELL, "--h": wall ? WALL_ROW : CELL } as CSSProperties}
                  />
                );
              })
            : null}
          {pieces.map((p) => {
            const b = pieceBox(p, book);
            if (piece && piece.id !== p.id) return null;
            return (
              <button
                key={p.id}
                type="button"
                className={styles.pieceButton}
                aria-pressed={selected === p.id}
                aria-label={l.pieces[p.kind]}
                onClick={() => setSelected((s) => (s === p.id ? null : p.id))}
                style={{ "--x": b.x, "--y": b.y, "--w": b.w, "--h": b.h, zIndex: 950 + b.z } as CSSProperties}
              />
            );
          })}
        </PixelStage>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-small">
        {piece ? (
          <>
            <span className="font-semibold text-ink">{l.pieces[piece.kind]}</span>
            <span className="text-ink-soft">{l.arrowsHint}</span>
            {PIECE_TYPES[piece.kind].flippable ? (
              <Chip onClick={() => update(piece.id, { flipped: !piece.flipped })}>{l.flip}</Chip>
            ) : null}
            {PIECE_TYPES[piece.kind].fabric ? (
              <Chip onClick={() => update(piece.id, { fabric: fabricIds[(fabricIds.indexOf(piece.fabric) + 1) % fabricIds.length] })}>
                {l.fabric}: {piece.fabric}
              </Chip>
            ) : null}
            {piece.kind !== "rug-braided" && piece.kind !== "plant-fern" ? (
              <Chip onClick={() => update(piece.id, { wood: woodIds[(woodIds.indexOf(piece.wood) + 1) % woodIds.length] })}>
                {l.wood}: {piece.wood}
              </Chip>
            ) : null}
            {PIECE_TYPES[piece.kind].glow ? <Chip onClick={() => update(piece.id, { on: !piece.on })}>{piece.on ? l.lampOff : l.lampOn}</Chip> : null}
            <Chip onClick={() => setSelected(null)}>{l.done}</Chip>
          </>
        ) : (
          <span className="text-ink-soft">{l.houseHint}</span>
        )}
        <span className="grow" />
        <Chip onClick={() => setFire((f) => !f)}>{fire ? l.fireOut : l.fireLight}</Chip>
        <Chip onClick={() => { setPieces(START); setSelected(null); }}>{l.reset}</Chip>
      </div>
    </div>
  );
}

function Chip({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 rounded-control border border-line px-3 text-small text-ink hover:bg-ink/5">
      {children}
    </button>
  );
}
