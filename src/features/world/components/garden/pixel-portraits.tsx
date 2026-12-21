"use client";

/**
 * Portraits of the Meadow's plants and decorations in panels, the shop and
 * storage: the same pixel art as the scene (pixel/scenes/meadow.ts), at a
 * whole number of device pixels per art pixel.
 */
import { useEffect, useMemo, useState } from "react";
import type { DecorId, SpeciesId } from "../../constants";
import { AssetBook, loadAssets } from "../../pixel/registry";
import { MEADOW_CATEGORIES, decorationPortrait, plantPortrait } from "../../pixel/scenes/meadow";
import { PixPortrait } from "../../pixel/stage";

const EMPTY = new AssetBook({});

/** The Meadow's drawn assets (each category loads once per page); until then, the code-drawn forms. */
function useMeadowAssets(): AssetBook {
  const [book, setBook] = useState<AssetBook>(EMPTY);
  useEffect(() => {
    let live = true;
    void loadAssets(MEADOW_CATEGORIES).then((b) => live && setBook(b));
    return () => {
      live = false;
    };
  }, []);
  return book;
}

export function PlantPixel({ species, stage, className }: { species: SpeciesId; stage: number; className?: string }) {
  const book = useMeadowAssets();
  const pix = useMemo(() => plantPortrait(species, stage, book), [species, stage, book]);
  return <PixPortrait pix={pix} className={className} />;
}

export function DecorPixel({ id, className }: { id: DecorId; className?: string }) {
  const book = useMeadowAssets();
  const pix = useMemo(() => decorationPortrait(id, book), [id, book]);
  return <PixPortrait pix={pix} className={className} />;
}
