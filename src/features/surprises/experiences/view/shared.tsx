"use client";

/**
 * Pieces every experience shares, in the Christmas paper's palette: warm
 * ink on cream, burgundy and gold. A button, the closing words, and the
 * small celebration that marks a finished game.
 */
import { motion, useReducedMotion } from "motion/react";
import type { ComponentProps, ReactNode } from "react";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

export const palette = {
  ink: "#2a1b13",
  muted: "#6b5847",
  burgundy: "#6e1f2c",
  gold: "#b8893b",
  goldLight: "#ecd394",
  cream: "#f8f2e6",
  sage: "#55704f",
} as const;

/** The paper's main action: burgundy, near-square, like the app's buttons. */
export function PlayButton({ className, variant = "primary", ...props }: ComponentProps<"button"> & { variant?: "primary" | "quiet" }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[2px] px-6 font-sans text-small font-semibold tracking-[0.01em] transition-[background-color,color,transform] duration-200 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6e1f2c]",
        variant === "primary"
          ? "bg-[#6e1f2c] text-[#f8f2e6] hover:bg-[#5a1824]"
          : "bg-transparent text-[#6e1f2c] underline-offset-4 hover:underline",
        className,
      )}
      {...props}
    />
  );
}

/** Words the owner wrote for the end, set apart. */
export function Ending({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.p
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, delay: 0.25, ease: ease.outSoft }}
      className={cn("mx-auto max-w-[36ch] text-center font-serif text-[1.25rem] leading-relaxed whitespace-pre-line italic", className)}
    >
      {children}
    </motion.p>
  );
}

const SPARKS = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2;
  const distance = 70 + ((i * 29) % 50);
  return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, size: 3 + (i % 3), delay: (i % 4) * 0.05 };
});

/** A burst of warm sparks and light, once, over whatever just finished. Purely decorative. */
export function Celebration({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 flex items-center justify-center", className)}>
      <motion.div
        className="absolute size-48 rounded-full bg-[radial-gradient(closest-side,rgb(255_230_170/0.8),transparent)]"
        initial={{ opacity: 0, scale: 0.3 }}
        animate={{ opacity: [0, 1, 0], scale: [0.3, 1.3, 1.6] }}
        transition={{ duration: 1.4, ease: ease.outSoft }}
      />
      {SPARKS.map((spark, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-[#f3d58a] shadow-[0_0_8px_2px_rgb(236_200_120/0.8)]"
          style={{ width: spark.size, height: spark.size }}
          initial={{ opacity: 0, x: 0, y: 0 }}
          animate={{ opacity: [0, 1, 0], x: spark.x, y: spark.y }}
          transition={{ delay: spark.delay, duration: 1.2, ease: ease.outSoft }}
        />
      ))}
    </div>
  );
}

/** A short line under a game: progress, a hint, a status. */
export function Caption({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-center text-small text-[#6b5847]", className)}>{children}</p>;
}

/** A day from the owner ("YYYY-MM-DD"), in the reader's words. */
export function formatDay(day: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
}
