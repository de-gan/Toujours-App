/**
 * Character: the tone and ornament that set one part of Toujours apart from
 * the next (a Home widget, a part of Together, a section's opener).
 *
 * A container sets the variables (characterStyle), and surfaces inside it
 * read them:
 * - --tone, --tone-ink: a palette fill and its text variant;
 * - --ornament, --ornament-on: the ornament as a CSS mask, for
 *   `ornamentBackdrop`.
 * Without them, surfaces stay plain ivory and draw no ornament.
 *
 * Tones use the raw palette (--tj-*), which is always defined: Tailwind
 * emits its --color-* variables only where a class uses them.
 */
import type { CSSProperties } from "react";
import { ornamentMask, type OrnamentName } from "./ornament-art";

export const TONES = ["brand", "gold", "rosewood", "mocha", "sage", "plum"] as const;
export type Tone = (typeof TONES)[number];

/** A tone as CSS colours. Brand rather than primary: as a fill, primary stays dark in the dark theme. */
export function toneColors(tone: Tone): { fill: string; ink: string } {
  return tone === "brand"
    ? { fill: "var(--tj-brand)", ink: "var(--tj-brand)" }
    : { fill: `var(--tj-${tone})`, ink: `var(--tj-${tone}-text)` };
}

export function characterStyle(tone: Tone, ornament?: OrnamentName): CSSProperties {
  const { fill, ink } = toneColors(tone);
  return {
    "--tone": fill,
    "--tone-ink": ink,
    ...(ornament ? { "--ornament": ornamentMask(ornament), "--ornament-on": "''" } : null),
  } as CSSProperties;
}

/** An ivory surface tinted faintly toward the tone around it. */
export const tintedSurface = "bg-[color-mix(in_oklab,var(--tone,var(--color-ivory))_8%,var(--color-ivory))]";

/**
 * The ornament, faint in the surface's lower corner and behind its content
 * (the surface becomes a stacking context), turning a little under the
 * pointer. The surface must be positioned. `--card-pad` places it, when set.
 */
export const ornamentBackdrop = [
  "isolate before:pointer-events-none before:absolute before:-z-10 before:content-(--ornament-on)",
  "before:right-[calc(var(--card-pad,1.5rem)*0.6)] before:bottom-[calc(var(--card-pad,1.5rem)*0.6)] before:size-[clamp(4.5rem,34cqi,9.5rem)]",
  "before:bg-(--tone) before:opacity-[0.16] before:[mask:var(--ornament)_center/contain_no-repeat]",
  "before:transition-[rotate,scale,opacity] before:duration-700 before:ease-out-soft",
  "hover:before:rotate-[5deg] hover:before:scale-105 hover:before:opacity-[0.26] motion-reduce:hover:before:rotate-0 motion-reduce:hover:before:scale-100",
].join(" ");
