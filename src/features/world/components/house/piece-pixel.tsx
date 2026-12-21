"use client";

/**
 * A piece of furniture, small, for lists, the editor's tray, panels and the
 * Collection: the same pixel art as the room (pixel/furniture.ts), in the
 * chosen materials, at a whole number of device pixels per art pixel.
 * Lights show lit; a vessel shows its own flowers (or a few sample stems).
 */
import { useEffect, useMemo, useState } from "react";
import type { FurnishingInfo } from "../../catalog";
import type { FurnishingId, MaterialPart, SpeciesId, SwatchId } from "../../constants";
import { NO_LIFE, materialRamps, piecePortrait, standingSize, type PieceLife } from "../../pixel/furniture";
import { Pix } from "../../pixel/pix";
import { AssetBook, loadAssets } from "../../pixel/registry";
import { artOf } from "../../pixel/scene";
import { HOUSE_ART_CATEGORIES } from "../../pixel/scenes/house";
import { PixPortrait } from "../../pixel/stage";
import { CELL_WIDTH, FURNISHING_HEIGHT, WALL } from "../../scene/house";
import { cn } from "@/lib/utils";

const EMPTY = new AssetBook({});

/** The house's drawn assets (each category loads once per page); until then, the code-drawn forms. */
function useHouseAssets(): AssetBook {
  const [book, setBook] = useState<AssetBook>(EMPTY);
  useEffect(() => {
    let live = true;
    void loadAssets(HOUSE_ART_CATEGORIES).then((b) => live && setBook(b));
    return () => {
      live = false;
    };
  }, []);
  return book;
}

export function PiecePixel({
  type,
  t,
  materials,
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
  const book = useHouseAssets();
  const primary = materials?.primary;
  const secondary = materials?.secondary;
  const flowerKey = flowers?.join(",") ?? "";
  const pix = useMemo(() => {
    const drawn = book.get("furniture", type);
    if (drawn) {
      const art = artOf(drawn);
      const out = new Pix(art.pix.w + 2, art.pix.h + 2);
      out.blit(art.pix, 1, 1);
      return out;
    }
    const layer = t?.layer ?? "floor";
    const w = t?.w ?? 1;
    const d = t?.d ?? 1;
    const sample: readonly SpeciesId[] = t?.vessel
      ? t.vessel.kinds.includes("lotus")
        ? ["lotus-pink", "lotus-white"]
        : (["tulip-pink", "daisy", "lavender"] as const).slice(0, t.vessel.stems)
      : [];
    const life: PieceLife = { ...NO_LIFE, on: !!t?.glow, flowers: flowerKey ? (flowerKey.split(",") as SpeciesId[]) : sample };
    const ramps = materialRamps(type, { ...(primary ? { primary } : {}), ...(secondary ? { secondary } : {}) });
    const standing = layer === "rug" || layer === "window" ? undefined : standingSize(type, layer, w, d, FURNISHING_HEIGHT[type], 1, CELL_WIDTH, WALL.row);
    return piecePortrait(type, layer, w, d, ramps, life, standing);
  }, [book, type, t, primary, secondary, flowerKey]);
  return (
    <span aria-hidden className={cn("inline-block size-11 shrink-0", className)}>
      <PixPortrait pix={pix} />
    </span>
  );
}
