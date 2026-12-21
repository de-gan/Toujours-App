"use client";

/**
 * A room's furnishings on screen: where each piece is laid out, and (when
 * you're not arranging) one button per piece, over where room-picture.tsx
 * draws it, to see what it is and who placed it.
 */
import { useMemo } from "react";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { FurnishingInfo, RoomGrid, WorldCatalog } from "../../catalog";
import type { RoomId } from "../../constants";
import type { WorldFurnishing } from "../../model";
import type { Placement } from "../../house/grid";
import { layoutRoom, ROOM, type PieceLayout } from "../../scene/house";
import type { PieceLife } from "../../pixel/furniture";
import styles from "../../art/house/house.module.css";

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

export type Laid = { p: Placement; t: FurnishingInfo; at: PieceLayout };

/** Every placed piece with its type and where it's drawn, in paint order. */
export function useLaidOut(room: RoomId, grid: RoomGrid | null, items: readonly Placement[], typeOf: (id: string) => FurnishingInfo | undefined): Laid[] {
  return useMemo(() => {
    if (!grid) return [];
    const layout = layoutRoom(room, grid, items, typeOf);
    return items
      .flatMap((p) => {
        const t = typeOf(p.id);
        const at = layout.get(p.id);
        return t && at ? [{ p, t, at }] : [];
      })
      .sort((a, b) => a.at.order - b.at.order);
  }, [room, grid, items, typeOf]);
}

export type LifeOf = (id: string, t: FurnishingInfo) => PieceLife;
/** One button per piece, over where it's drawn (when you're not arranging). */
export function PieceButtons({
  laid,
  label,
  active,
  onOpen,
}: {
  laid: Laid[];
  label: (x: Laid) => string;
  active: string | null;
  onOpen: (id: string, el: HTMLElement) => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {laid.map((x) => {
        const b = x.at.box;
        return (
          <button
            key={x.p.id}
            type="button"
            data-piece={x.t.id}
            aria-label={label(x)}
            aria-pressed={active === x.p.id}
            onClick={(event) => onOpen(x.p.id, event.currentTarget)}
            className={cn(styles.spot, styles.piece, "pointer-events-auto")}
            style={{ left: pct(b.x0, ROOM.width), top: pct(b.y0, ROOM.height), width: pct(b.x1 - b.x0, ROOM.width), height: pct(b.y1 - b.y0, ROOM.height) }}
          />
        );
      })}
    </div>
  );
}

/** "Linen settee, placed by Sam": for buttons and lists. */
export function pieceLabel(name: string, placedBy: string | null, template: string): string {
  return placedBy ? `${name}, ${interpolate(template, { actor: placedBy })}` : name;
}

/** The world's pieces in a room, as placements. */
export function roomPlacements(furnishings: readonly WorldFurnishing[], room: RoomId): Placement[] {
  return furnishings.flatMap((f) =>
    f.room === room && f.layer ? [{ id: f.id, layer: f.layer, col: f.col, row: f.row, flipped: f.flipped, parent: f.parent, shelf: f.shelf, spot: f.spot, materials: f.materials }] : [],
  );
}

/** The type of each of the world's pieces, by id. */
export function typeLookup(furnishings: readonly WorldFurnishing[], catalog: WorldCatalog): (id: string) => FurnishingInfo | undefined {
  const map = new Map(furnishings.map((f) => [f.id, catalog.furnishingById[f.type]]));
  return (id) => map.get(id);
}
