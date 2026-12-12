"use client";

/**
 * A glass jar of folded notes, drawn in SVG.
 *
 * - The glass is mostly light: a faint body, bright edges and two long
 *   highlights, with a warm glow behind and a soft shadow beneath.
 * - The lid is a cloth cover tied with twine and a small paper tag with a
 *   heart; the cloth is in the ink of the person the jar belongs to.
 * - Inside, one folded note per note in the jar (up to JAR_VISIBLE_NOTES), in
 *   its paper colour, settled in a pile that grows as the jar fills.
 * - `opening`: the lid lifts and a note rises out (the reader takes over).
 *   `dropKey`: each new value drops a note in through the lifted lid.
 * Motion is skipped when the person prefers reduced motion.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useMemo } from "react";
import type { PartnerInk } from "@/components/brand/partner-ink";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { JAR_VISIBLE_NOTES, type Paper } from "../constants";
import { FoldedNote } from "./folded-note";

const BODY =
  "M66 46 L66 58 C66 68 30 70 28 94 L28 214 C28 233 40 242 58 242 L142 242 C160 242 172 233 172 214 L172 94 C170 70 134 68 134 58 L134 46 Z";
const CLOTH =
  "M58 44 C58 26 76 18 100 18 C124 18 142 26 142 44 L146 54 Q140 60 134 55 Q128 61 121 55 Q114 61 107 55 Q100 61 93 55 Q86 61 79 55 Q72 61 66 55 Q60 60 54 54 Z";
const HEART = "M0 1.6 C-2.6 -1.2 -5 0.8 -3.4 3 L0 6.2 L3.4 3 C5 0.8 2.6 -1.2 0 1.6 Z";
const CLOTH_COLOR: Record<PartnerInk, string> = { 1: "var(--color-sage)", 2: "var(--color-clay)" };

/** A small seeded generator, so a jar's pile looks the same on every render. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where each folded note rests: rows from the bottom, a little askew. */
function pile(count: number, seed: number) {
  const random = seeded(seed);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 5);
    const col = i % 5;
    const x = 44 + col * 28 + (row % 2 ? 13 : 0) + (random() - 0.5) * 10;
    return {
      x: Math.min(157, Math.max(43, x)),
      y: 228 - row * 12 - random() * 4,
      rotate: (random() - 0.5) * 70,
    };
  });
}

export function Jar({
  papers,
  ink,
  glow,
  opening = false,
  risingPaper = null,
  dropKey = 0,
  dropPaper = "cream",
  seed,
  label,
  disabled = false,
  busy = false,
  onClick,
  className,
}: {
  /** The notes inside, oldest first. */
  papers: readonly Paper[];
  /** Whose jar: colours the cloth. */
  ink: PartnerInk;
  /** Something new is waiting inside. */
  glow: boolean;
  opening?: boolean;
  risingPaper?: Paper | null;
  dropKey?: number;
  dropPaper?: Paper;
  seed: number;
  label: string;
  disabled?: boolean;
  busy?: boolean;
  onClick: () => void;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const id = useId().replace(/:/g, "");
  const shown = papers.slice(-JAR_VISIBLE_NOTES);
  const places = useMemo(() => pile(shown.length, seed), [shown.length, seed]);
  const lidUp = { y: -30, rotate: -14 };
  const lidDown = { y: 0, rotate: 0 };

  return (
    <motion.button
      type="button"
      aria-label={label}
      aria-busy={busy || undefined}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled && !busy) onClick();
      }}
      whileHover={reduce || disabled ? undefined : { y: -3 }}
      whileTap={reduce || disabled ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.3, ease: ease.outSoft }}
      className={cn(
        "group relative block w-full max-w-[15rem] cursor-pointer rounded-media text-ink outline-none",
        "focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-paper",
        disabled && "cursor-default",
        className,
      )}
    >
      <svg viewBox="0 -70 200 330" className="block w-full overflow-visible" aria-hidden>
        <defs>
          <radialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--color-gold)" stopOpacity="0.5" />
            <stop offset="60%" stopColor="var(--color-gold)" stopOpacity="0.12" />
            <stop offset="100%" stopColor="var(--color-gold)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-glass`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
            <stop offset="16%" stopColor="#ffffff" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="84%" stopColor="#ffffff" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.34" />
          </linearGradient>
          <radialGradient id={`${id}-shadow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#2b2724" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2b2724" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${id}-inside`}>
            <path d={BODY} />
          </clipPath>
          <pattern id={`${id}-linen`} width="3" height="3" patternUnits="userSpaceOnUse">
            <path d="M0 1.5 H3 M1.5 0 V3" stroke="#000" strokeOpacity="0.07" strokeWidth="0.6" />
          </pattern>
        </defs>

        {/* Warm light behind, stronger and breathing while something is waiting. */}
        <motion.ellipse
          cx="100"
          cy="150"
          rx="118"
          ry="128"
          fill={`url(#${id}-glow)`}
          initial={false}
          animate={
            glow && !reduce ? { opacity: [0.55, 0.95, 0.55] } : { opacity: glow ? 0.8 : 0.35 }
          }
          transition={glow && !reduce ? { duration: 4.5, repeat: Infinity, ease: "easeInOut" } : { duration: 0.6 }}
        />
        <ellipse cx="100" cy="246" rx="82" ry="10" fill={`url(#${id}-shadow)`} />

        {/* The glass, then the notes inside it, then its bright edges in front. */}
        <path d={BODY} fill="var(--color-paper)" fillOpacity="0.35" />
        <path d={BODY} fill={`url(#${id}-glass)`} />
        <g clipPath={`url(#${id}-inside)`}>
          {shown.map((paper, i) => (
            <g key={i} transform={`translate(${places[i].x} ${places[i].y}) rotate(${places[i].rotate})`}>
              <FoldedNote paper={paper} />
            </g>
          ))}
          <ellipse cx="100" cy="240" rx="70" ry="7" fill="#ffffff" fillOpacity="0.22" />
        </g>
        <path d={BODY} fill="none" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.3" />
        <path d={BODY} fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.8" transform="translate(1.2 0)" />
        <path d="M42 104 C38 140 38 182 42 216" fill="none" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="5" strokeLinecap="round" />
        <path d="M156 112 C159 132 159 152 157 168" fill="none" stroke="#ffffff" strokeOpacity="0.38" strokeWidth="3" strokeLinecap="round" />
        <path d="M46 86 C54 77 64 73 74 71" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="62" y="40" width="76" height="10" rx="4" fill={`url(#${id}-glass)`} stroke="currentColor" strokeOpacity="0.2" strokeWidth="1" />

        {/* A note on its way out (drawing) or in (a note just left). */}
        <AnimatePresence>
          {opening ? (
            <motion.g
              key="rising"
              initial={reduce ? { opacity: 0 } : { y: 150, rotate: 0, scale: 0.8, opacity: 0 }}
              animate={reduce ? { opacity: 1 } : { y: -46, rotate: -10, scale: 1.7, opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              transition={{ delay: reduce ? 0 : 0.22, duration: reduce ? 0.2 : 0.75, ease: ease.outSoft }}
              style={{ transformBox: "fill-box", originX: 0.5, originY: 0.5 }}
            >
              <g transform="translate(100 0)">
                <FoldedNote paper={risingPaper ?? "cream"} />
              </g>
            </motion.g>
          ) : null}
        </AnimatePresence>
        {dropKey > 0 && !reduce ? (
          <motion.g
            key={`drop-${dropKey}`}
            initial={{ y: -90, rotate: -24, opacity: 0 }}
            animate={{ y: [-90, -40, 150], rotate: [-24, -8, 18], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.1, times: [0, 0.35, 1], ease: "easeIn" }}
            style={{ transformBox: "fill-box", originX: 0.5, originY: 0.5 }}
          >
            <g transform="translate(100 0)">
              <FoldedNote paper={dropPaper} size={1.2} />
            </g>
          </motion.g>
        ) : null}

        {/* The cloth cover, tied with twine; it lifts on its right edge. */}
        <motion.g
          key={`lid-${dropKey}`}
          initial={false}
          animate={
            opening
              ? lidUp
              : dropKey > 0 && !reduce
                ? { y: [0, -26, -26, 0], rotate: [0, -12, -12, 0] }
                : lidDown
          }
          transition={
            opening || dropKey === 0 || reduce
              ? { duration: reduce ? 0 : 0.4, ease: ease.outSoft }
              : { duration: 1.3, times: [0, 0.2, 0.75, 1], ease: ease.inOutSoft }
          }
          style={{ transformBox: "fill-box", originX: 1, originY: 1 }}
        >
          <path d={CLOTH} fill={CLOTH_COLOR[ink]} />
          <path d={CLOTH} fill={`url(#${id}-linen)`} />
          <path d={CLOTH} fill="none" stroke="#000" strokeOpacity="0.16" strokeWidth="0.9" />
          <path d="M70 26 C80 21 94 20 104 21" fill="none" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M57 46 C80 51 120 51 143 46" fill="none" stroke="var(--color-gold)" strokeWidth="1.7" />
          <g fill="none" stroke="var(--color-gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M100 49 C92 40 83 43 89 50 C93 53 97 51 100 49 Z" />
            <path d="M100 49 C108 40 117 43 111 50 C107 53 103 51 100 49 Z" />
            <path d="M100 49 L95 61" />
            <path d="M100 49 L106 62 C109 66 111 69 115 72" />
          </g>
          <g transform="translate(120 79) rotate(12)">
            <rect x="-11" y="-7" width="22" height="15" rx="2" fill="#dcc7a4" stroke="#b79c72" strokeWidth="0.7" />
            <circle cx="-7.5" cy="-3.6" r="1.1" fill="none" stroke="#b79c72" strokeWidth="0.6" />
            <path d={HEART} transform="translate(1 -2.6) scale(0.95)" fill="var(--color-wine)" fillOpacity="0.85" />
          </g>
        </motion.g>
      </svg>
    </motion.button>
  );
}
