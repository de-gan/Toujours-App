"use client";

/**
 * A room's furnishings on screen: drawn under the evening tint, their lamp
 * and candle light above it, and (when you're not arranging) one button
 * per piece, to see what it is and who placed it. The editor draws its
 * draft with the same pieces (house-editor.tsx).
 */
import { useMemo } from "react";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { FurnishingInfo, RoomGrid, WorldCatalog } from "../../catalog";
import type { FurnishingId, MaterialPart, RoomId, SpeciesId, SwatchId } from "../../constants";
import type { WorldFurnishing } from "../../model";
import type { Placement } from "../../house/grid";
import { CELL_WIDTH, FURNISHING_HEIGHT, layoutRoom, ROOM, WALL, type PieceLayout } from "../../scene/house";
import { NO_LIFE, Piece, PieceGlow, PIECE_ART, type PieceLife } from "../../art/house/furniture";
import { pieceColours } from "../../art/house/materials";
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
const noLife: LifeOf = () => NO_LIFE;

/** The pieces, drawn, each with its own life (lit, flowers, tea, places, music). */
export function FurnishingArt({ room, grid, laid, lifeOf = noLife, ghost }: { room: RoomId; grid: RoomGrid; laid: Laid[]; lifeOf?: LifeOf; ghost?: string | null }) {
  return (
    <svg viewBox={`0 0 ${ROOM.width} ${ROOM.height}`} className="absolute inset-0 h-full w-full" aria-hidden>
      {laid.map(({ p, t, at }) => {
        const life = lifeOf(p.id, t);
        return <Piece key={p.id} room={room} grid={grid} p={p} t={t} at={at} lit={life.on} life={life} ghost={ghost === p.id} />;
      })}
    </svg>
  );
}

/** The light of lamps and candles that are on. */
export function FurnishingGlows({ laid, lifeOf = noLife, uid }: { laid: Laid[]; lifeOf?: LifeOf; uid: string }) {
  const glowing = laid.filter((x) => x.t.glow && lifeOf(x.p.id, x.t).on);
  if (!glowing.length) return null;
  return (
    <svg viewBox={`0 0 ${ROOM.width} ${ROOM.height}`} className="absolute inset-0 h-full w-full" aria-hidden>
      {glowing.map(({ p, t, at }) => (
        <PieceGlow key={p.id} id={`glow-${uid}-${p.id}`} t={t} at={at} />
      ))}
    </svg>
  );
}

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

/** A piece, small, for lists: as it comes, or in chosen materials. */
export function PieceIcon({
  type,
  t,
  materials = {},
  flowers,
  className,
}: {
  type: FurnishingId;
  t: FurnishingInfo | undefined;
  materials?: Partial<Record<MaterialPart, SwatchId>>;
  /** A vessel's own flowers (else a few sample stems). */
  flowers?: readonly SpeciesId[];
  className?: string;
}) {
  const { primary: a, secondary: b } = pieceColours(type, materials);
  const art = PIECE_ART[type];
  // A vessel shows a few stems; lights show lit.
  const life: PieceLife = {
    ...NO_LIFE,
    on: !!t?.glow,
    flowers: flowers ?? (t?.vessel ? (t.vessel.kinds.includes("lotus") ? ["lotus-pink", "lotus-white"] : ["tulip-pink", "daisy", "lavender"].slice(0, t.vessel.stems)) : []),
  } as PieceLife;
  let body = null;
  let box = "0 0 100 100";
  if (art?.kind === "floor") {
    const W = t?.layer === "surface" ? 56 : (t?.w ?? 1) * CELL_WIDTH * 0.92;
    const H = FURNISHING_HEIGHT[type] ?? 100;
    const side = Math.max(W, H) + 16;
    box = `${-side / 2} ${-H - (side - H) / 2} ${side} ${side}`;
    body = art.draw({ W, H, a, b, lit: life.on, life });
  } else if (art?.kind === "wall") {
    const width = (t?.w ?? 1) * CELL_WIDTH;
    const height = (t?.d ?? 1) * WALL.row;
    const side = Math.max(width, height);
    box = `${(width - side) / 2} ${(height - side) / 2} ${side} ${side}`;
    body = art.draw({ x: 0, y: 0, width, height, a, b, lit: false, life });
  } else if (t?.layer === "rug") {
    body = (
      <g>
        <ellipse cx={50} cy={58} rx={44} ry={24} fill={a.shade} />
        <ellipse cx={50} cy={58} rx={34} ry={17} fill={b.main} />
        <ellipse cx={50} cy={58} rx={22} ry={10} fill={a.main} />
      </g>
    );
  } else if (t?.layer === "window") {
    body = (
      <g>
        <rect x={30} y={22} width={40} height={52} fill="#cfe0e8" />
        <path d="M14,16H86" stroke={b.main} strokeWidth={4} strokeLinecap="round" />
        <path d="M16,16H38C34,40 30,52 36,84H16Z" fill={a.main} />
        <path d="M84,16H62C66,40 70,52 64,84H84Z" fill={a.shade} />
      </g>
    );
  }
  return (
    <svg viewBox={box} className={cn("size-11 shrink-0 overflow-visible", className)} aria-hidden>
      {body}
    </svg>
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
