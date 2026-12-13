/**
 * Board lettering. Caveat for handwriting and Parisienne for an elegant
 * script join the app's Newsreader and Manrope. Both cover French accents
 * (latin subset). They load only where the board is shown.
 */
import { Caveat, Parisienne } from "next/font/google";
import type { FontKey } from "../constants";

const caveat = Caveat({ subsets: ["latin"], variable: "--font-caveat", display: "swap" });
const parisienne = Parisienne({ subsets: ["latin"], weight: "400", variable: "--font-parisienne", display: "swap" });

/** Put on the board's root so its elements can use the two faces. */
export const boardFontVariables = `${caveat.variable} ${parisienne.variable}`;

export const FONT_FAMILY: Record<FontKey, string> = {
  hand: "var(--font-caveat), 'Bradley Hand', cursive",
  script: "var(--font-parisienne), 'Snell Roundhand', cursive",
  serif: "var(--font-serif)",
  sans: "var(--font-sans)",
};

/** Optical tweaks so the four faces sit similarly at the same size. */
export const FONT_TUNING: Record<FontKey, { lineHeight: number; weight: number }> = {
  hand: { lineHeight: 1.12, weight: 500 },
  script: { lineHeight: 1.3, weight: 400 },
  serif: { lineHeight: 1.22, weight: 400 },
  sans: { lineHeight: 1.3, weight: 500 },
};
