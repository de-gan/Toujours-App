/**
 * Board surfaces, drawn with CSS and SVG noise (no image files). Sizes are
 * board units, so textures scale with the zoom like the real material.
 */
import type { CSSProperties } from "react";
import type { Background } from "../constants";

/**
 * Fractal noise as a seamless tile: `rgb` is "0 0 0" (dark grain) or "1 1 1"
 * (light fleck). The SVG is drawn at the tile's own size: a small tile
 * stretched larger blurs at its edges and shows as seams.
 */
function noise(frequency: string, opacity: number, size: number, rgb: "0 0 0" | "1 1 1" = "0 0 0", octaves = 3): [string, string] {
  const [r, g, b] = rgb.split(" ");
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>` +
    `<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='${octaves}' stitchTiles='stitch'/>` +
    `<feColorMatrix values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 ${opacity} 0'/></filter>` +
    `<rect width='100%' height='100%' filter='url(#n)'/></svg>`;
  return [`url("data:image/svg+xml,${encodeURIComponent(svg)}")`, `${size}px ${size}px`];
}

const layered = (color: string, layers: [string, string][]): CSSProperties => ({
  backgroundColor: color,
  backgroundImage: layers.map(([image]) => image).join(", "),
  backgroundSize: layers.map(([, size]) => size).join(", "),
});

export const BACKGROUND_STYLE: Record<Background, CSSProperties> = {
  cork: layered("#c99c6b", [
    noise("0.95", 0.36, 220, "0 0 0", 2),
    noise("1.7", 0.3, 160, "1 1 1", 1),
    noise("0.016", 0.14, 900),
    ["radial-gradient(ellipse at 45% 35%, rgb(255 238 214 / 0.22), transparent 70%)", "100% 100%"],
  ]),
  cream: layered("#f4eee2", [
    noise("0.75", 0.1, 260),
    noise("0.0025", 0.08, 1400),
  ]),
  linen: layered("#e6dfd2", [
    ["repeating-linear-gradient(0deg, rgb(70 55 40 / 0.05) 0 1px, transparent 1px 5px)", "auto"],
    ["repeating-linear-gradient(90deg, rgb(70 55 40 / 0.045) 0 1px, transparent 1px 6px)", "auto"],
    noise("0.6", 0.1, 260),
  ]),
  dotted: layered("#f7f3ec", [
    ["radial-gradient(circle, rgb(43 39 36 / 0.2) 2px, transparent 2.6px)", "48px 48px"],
    noise("0.7", 0.06, 260),
  ]),
  kraft: layered("#c3a074", [
    noise("0.0045 0.19", 0.28, 700, "0 0 0", 2),
    noise("1.1", 0.35, 200, "0 0 0", 2),
    noise("1.9", 0.18, 160, "1 1 1", 1),
  ]),
  wine: layered("#4a2730", [
    noise("0.85", 0.35, 220, "0 0 0", 2),
    noise("0.0014", 0.25, 1600, "1 1 1"),
    ["radial-gradient(ellipse at 50% 30%, rgb(255 210 220 / 0.08), transparent 65%)", "100% 100%"],
  ]),
};

/** Dark surfaces, where new text and pens start in chalk instead of ink. */
export const DARK_BACKGROUNDS: readonly Background[] = ["wine"];

/** A small swatch of each surface for the picker. */
export function swatchStyle(background: Background): CSSProperties {
  return { ...BACKGROUND_STYLE[background], backgroundPosition: "center" };
}
