/**
 * Which occasions can be prepared, and what each one's presents may look
 * like. Plain data, safe on the server (actions validate against it); the
 * matching scenes and art live in themes/registry.ts.
 *
 * Adding an occasion: create themes/<occasion>/ with its wrappings and a
 * Theme (scene, present art, opening), then list it here and in the
 * registry. Nothing else in the Surprises feature changes.
 */
import type { Occasion } from "../constants";
import { CHRISTMAS_WRAPPINGS } from "./christmas/wrappings";

export const THEME_WRAPPINGS: Partial<Record<Occasion, readonly string[]>> = {
  christmas: CHRISTMAS_WRAPPINGS,
};

/** Occasions the owner can prepare today. */
export const AVAILABLE_OCCASIONS = Object.keys(THEME_WRAPPINGS) as Occasion[];

export const hasTheme = (occasion: Occasion) => occasion in THEME_WRAPPINGS;

export function isWrappingFor(occasion: Occasion, wrapping: string): boolean {
  return THEME_WRAPPINGS[occasion]?.includes(wrapping) ?? false;
}

/** A new present's wrapping: the next one along, so neighbours differ. */
export function nextWrapping(occasion: Occasion, count: number): string | null {
  const list = THEME_WRAPPINGS[occasion];
  return list && list.length > 0 ? list[count % list.length] : null;
}
