import type { Paper } from "../constants";

/**
 * Paper colours. Papers stay paper-coloured in the dark theme too (they are
 * objects, not surfaces), so their text is always the dark ink below.
 * Muted on purpose: warm and soft, never candy.
 */
export const PAPER: Record<Paper, { fill: string; shade: string }> = {
  cream: { fill: "#f4ecdc", shade: "#ddcfb4" },
  blush: { fill: "#f0dcd5", shade: "#d9bcb1" },
  sage: { fill: "#dfe4d3", shade: "#c1caaf" },
  mist: { fill: "#dce3e8", shade: "#bdc8d0" },
  butter: { fill: "#f3e6c0", shade: "#dccb95" },
  lilac: { fill: "#e5dde9", shade: "#c9bcd2" },
};

/** Text on paper, in both themes. */
export const PAPER_INK = "#2b2724";
export const PAPER_INK_SOFT = "#5c5450";
