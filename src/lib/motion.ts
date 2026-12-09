/**
 * Motion tokens for `motion/react`, mirroring the CSS tokens in globals.css.
 *
 * Motion in Toujours is quiet: it eases things into place, it doesn't bounce.
 * - Page transitions: fade + 10px rise (PageTransition).
 * - Content reveals: once, as content enters the viewport (Reveal).
 * - Navigation: the active marker glides between items (layoutId).
 * - Dialogs: fade + scale on desktop, slide up as a sheet on mobile.
 * - Surprises: the seal lifts away before the content appears (Unveil).
 * All of it is disabled by MotionConfig reducedMotion="user".
 */
export const ease = {
  outSoft: [0.22, 1, 0.36, 1],
  inOutSoft: [0.65, 0, 0.35, 1],
} as const;

/** Seconds, as motion/react expects. */
export const duration = {
  quick: 0.15,
  base: 0.22,
  slow: 0.36,
  page: 0.48,
  reveal: 0.7,
} as const;

/** Sheets and the navigation marker: settles without overshoot. */
export const springSoft = { type: "spring", stiffness: 420, damping: 42, mass: 0.9 } as const;
