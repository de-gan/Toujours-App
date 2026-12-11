/**
 * Occasion → theme. To add Birthday, Valentine's Day…: build
 * themes/<occasion>/ (scene, opening, swatch, wrappings), add its wrappings
 * to catalog.ts and its Theme here. The stage, the reveal, the contents and
 * the owner's tools are shared and need no change.
 */
import type { Occasion } from "../constants";
import { christmasTheme } from "./christmas";
import type { Theme } from "./types";

const THEMES: Partial<Record<Occasion, Theme>> = {
  christmas: christmasTheme,
};

export function getTheme(occasion: Occasion): Theme | null {
  return THEMES[occasion] ?? null;
}
