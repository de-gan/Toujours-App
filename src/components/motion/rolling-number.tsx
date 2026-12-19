"use client";

/**
 * A number whose digits roll when they change: the old digit slips down and
 * out as the new one drops in from above, each digit on its own, so only
 * what changed moves (59 → 00 turns both; 42 → 41 turns one).
 *
 * The digits are decorative: pair it with an accessible label elsewhere (a
 * countdown has its own spoken timer). With reduced motion the digits just
 * change. Tabular figures keep the width steady while they turn.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function RollingNumber({
  value,
  minDigits = 1,
  className,
}: {
  value: number;
  /** Pad with leading zeros to at least this many digits. */
  minDigits?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const digits = String(Math.max(0, Math.trunc(value))).padStart(minDigits, "0").split("");

  if (reduce)
    return (
      <span aria-hidden className={cn("numerals-tabular", className)}>
        {digits.join("")}
      </span>
    );

  return (
    <span aria-hidden className={cn("inline-flex numerals-tabular", className)}>
      {digits.map((digit, index) => (
        // Keyed by place from the right, so a digit keeps its column when the number grows.
        <span key={digits.length - index} className="relative inline-block overflow-hidden py-[0.08em] -my-[0.08em]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={digit}
              className="inline-block"
              initial={{ y: "-70%", opacity: 0 }}
              animate={{ y: "0%", opacity: 1 }}
              exit={{ y: "70%", opacity: 0 }}
              transition={{ duration: duration.slow, ease: ease.outSoft }}
            >
              {digit}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}
