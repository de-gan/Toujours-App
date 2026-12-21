"use client";

/**
 * A room's picture, in pixel art (migration phase 2): the room as the store
 * has it (or the arranging draft), composed once per change and shown at a
 * whole number of device pixels per art pixel, under the room's buttons.
 *
 * It draws only. Every tap area, label, panel and rule stays with the
 * buttons over it (house-experience.tsx, furnishings-layer.tsx, the
 * editor), on the same geometry (one art pixel = 4 scene units). What it
 * adds on top of the art is feedback: a 1 art-pixel ring round the piece
 * you opened or are arranging.
 */
import { useEffect, useMemo, useState } from "react";
import type { RoomGrid } from "../../catalog";
import type { Mood, RoomId } from "../../constants";
import type { RoomLook } from "../../house/look";
import { CELL_WIDTH, FURNISHING_HEIGHT, WALL } from "../../scene/house";
import { standingSize } from "../../pixel/furniture";
import type { Phase } from "../../pixel/palette";
import { loadAssets, type AssetBook } from "../../pixel/registry";
import { compose, silhouetteRing } from "../../pixel/scene";
import { HOUSE_ART_CATEGORIES, roomScene, type RoomPiece, type RoomView } from "../../pixel/scenes/house";
import { PixelPicture, PixelRing } from "../../pixel/stage";
import type { Laid, LifeOf } from "./furnishings-layer";

export function RoomPicture({
  px,
  room,
  phase,
  rain,
  look,
  burning,
  kettle,
  windowOpen,
  mood,
  grid,
  laid,
  lifeOf,
  ghost,
  selected,
  arranging,
  paused,
}: {
  px: number;
  room: RoomId;
  phase: Phase;
  rain: boolean;
  look: RoomLook;
  burning: boolean;
  kettle: boolean;
  windowOpen: boolean;
  mood: Mood;
  grid: RoomGrid | null;
  laid: Laid[];
  lifeOf: LifeOf;
  /** The piece drawn see-through where it would go, while it's dragged. */
  ghost: string | null;
  /** The piece whose panel is open. */
  selected: string | null;
  /** The piece chosen in the editor. */
  arranging: string | null;
  paused: boolean;
}) {
  const [book, setBook] = useState<AssetBook | null>(null);
  useEffect(() => {
    let live = true;
    void loadAssets(HOUSE_ART_CATEGORIES).then((b) => live && setBook(b));
    return () => {
      live = false;
    };
  }, []);

  const pieces = useMemo<RoomPiece[]>(() => {
    const footOf = new Map(laid.map((x) => [x.p.id, x.at.y]));
    return laid.map(({ p, t, at }) => ({
      id: p.id,
      type: t.id,
      layer: p.layer,
      w: t.w,
      d: t.d,
      col: p.col,
      row: p.row,
      x: at.x,
      y: at.y,
      scale: at.scale,
      depthY: p.layer === "surface" && p.parent ? (footOf.get(p.parent) ?? at.y) : at.y,
      size: standingSize(t.id, p.layer, t.w, t.d, FURNISHING_HEIGHT[t.id], at.scale, CELL_WIDTH, WALL.row),
      flipped: !!p.flipped,
      materials: p.materials ?? {},
      life: lifeOf(p.id, t),
      ghost: ghost === p.id,
    }));
  }, [laid, lifeOf, ghost]);

  const view = useMemo<RoomView>(
    () => ({ room, phase, steps: look.steps, finishes: look.finishes, lampOn: look.lampOn, burning, kettle, windowOpen, mood, rain, grid, pieces }),
    [room, phase, look, burning, kettle, windowOpen, mood, rain, grid, pieces],
  );
  // composed when the room changes, never per frame
  const scene = useMemo(() => (book ? compose(roomScene(view, book)) : null), [view, book]);

  const rings = useMemo(() => {
    if (!scene) return [];
    const want = arranging ? { id: arranging, tone: "target" as const } : selected ? { id: selected, tone: "select" as const } : null;
    const still = want ? scene.stills[want.id] : null;
    return want && still ? [{ ...want, ring: silhouetteRing(still.art), x: still.x, y: still.y }] : [];
  }, [scene, selected, arranging]);

  return (
    <PixelPicture scene={scene} phase={phase} px={px} paused={paused}>
      {rings.map((r) => (
        <PixelRing key={r.id} ring={r.ring} x={r.x} y={r.y} tone={r.tone} />
      ))}
    </PixelPicture>
  );
}
