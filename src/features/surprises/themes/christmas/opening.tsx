"use client";

/**
 * The opening: the present settles in front of you, the bow comes loose,
 * the lid lifts away, warm light and a few sparks escape, and the box sinks
 * as what was inside rises (the stage shows the contents on onRevealed).
 * About two seconds. Under reduced motion the contents appear at once.
 */
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId } from "react";
import { ease } from "@/lib/motion";
import type { OpeningProps } from "../types";
import { Body, Bow, InnerLight, Lid, PaperDefs, geometry } from "./present-art";

const SPARKS = Array.from({ length: 12 }, (_, i) => {
  const angle = -Math.PI / 2 + ((i - 5.5) / 6) * 1.25;
  const distance = 90 + ((i * 37) % 60);
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    delay: 0.95 + (i % 4) * 0.06,
    size: 3 + (i % 3),
  };
});

const REVEAL_AT_MS = 1650;

export function ChristmasOpening({ wrapping, onRevealed }: OpeningProps) {
  const reduce = useReducedMotion();
  const id = useId().replace(/:/g, "");
  const g = geometry("cube");

  useEffect(() => {
    const timer = window.setTimeout(onRevealed, reduce ? 0 : REVEAL_AT_MS);
    return () => window.clearTimeout(timer);
  }, [onRevealed, reduce]);

  if (reduce) return null;

  return (
    <div className="pointer-events-none relative flex size-[min(64vw,18rem)] items-end justify-center" aria-hidden>
      {/* Light escaping from the box. */}
      <motion.div
        className="absolute inset-x-[-40%] top-[-30%] bottom-[20%] rounded-full bg-[radial-gradient(closest-side,rgb(255_236_190/0.85),rgb(255_200_120/0.35)_45%,transparent)]"
        initial={{ opacity: 0, scale: 0.4 }}
        animate={{ opacity: [0, 1, 0.75], scale: [0.4, 1.15, 1.25] }}
        transition={{ delay: 0.85, duration: 1.1, ease: ease.outSoft }}
      />
      {SPARKS.map((spark, i) => (
        <motion.span
          key={i}
          className="absolute top-[22%] left-1/2 rounded-full bg-[#fff1c9] shadow-[0_0_8px_2px_rgb(255_214_140/0.8)]"
          style={{ width: spark.size, height: spark.size }}
          initial={{ opacity: 0, x: 0, y: 0 }}
          animate={{ opacity: [0, 1, 0], x: spark.x, y: spark.y }}
          transition={{ delay: spark.delay, duration: 1.1, ease: ease.outSoft }}
        />
      ))}

      <motion.svg
        viewBox={`0 0 100 ${g.height}`}
        className="relative w-full overflow-visible"
        initial={{ opacity: 0, scale: 0.7, y: 24 }}
        animate={{ opacity: [0, 1, 1, 0], scale: [0.7, 1, 1, 0.94], y: [24, 0, 0, 40] }}
        transition={{ duration: 2, times: [0, 0.22, 0.7, 1], ease: ease.outSoft }}
      >
        <PaperDefs id={id} wrapping={wrapping} />
        <Body id={id} wrapping={wrapping} shape="cube" />
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.85, duration: 0.5 }}>
          <InnerLight id={id} shape="cube" />
        </motion.g>
        <motion.g
          style={{ transformBox: "fill-box", transformOrigin: "0% 100%" }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{ x: -34, y: -70, rotate: -18, opacity: 0 }}
          transition={{ delay: 0.75, duration: 0.75, ease: ease.inOutSoft }}
        >
          <Lid id={id} wrapping={wrapping} />
          <motion.g
            style={{ transformBox: "fill-box", transformOrigin: "50% 80%" }}
            initial={{ scale: 1, rotate: 0 }}
            animate={{ scale: [1, 1.12, 0.2], rotate: [0, -6, 28], opacity: [1, 1, 0] }}
            transition={{ delay: 0.4, duration: 0.5, ease: ease.inOutSoft }}
          >
            <Bow wrapping={wrapping} />
          </motion.g>
        </motion.g>
      </motion.svg>
    </div>
  );
}
