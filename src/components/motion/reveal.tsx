"use client";

/**
 * Subtle content reveal: fades and rises once as the content scrolls into view.
 *
 * Never hides content that is already on screen when the page hydrates, and
 * never hides anything without JavaScript, so there is no flash and no
 * invisible content. Reduced motion: shown immediately.
 */
import { motion, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { duration, ease } from "@/lib/motion";

type State = "static" | "waiting" | "shown";

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  /** Seconds; use small steps (0.08) to stagger siblings. */
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [state, setState] = useState<State>("static");

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reduce) return;
    // Below the fold at hydration: hide (unseen) and reveal on entry.
    if (el.getBoundingClientRect().top > window.innerHeight) setState("waiting");
  }, [reduce]);

  return (
    <motion.div
      ref={ref}
      className={className}
      initial={false}
      animate={state === "waiting" ? { opacity: 0, y: 24 } : { opacity: 1, y: 0 }}
      onViewportEnter={() => state === "waiting" && setState("shown")}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={
        state === "shown" ? { duration: duration.reveal, ease: ease.outSoft, delay } : { duration: 0 }
      }
    >
      {children}
    </motion.div>
  );
}
