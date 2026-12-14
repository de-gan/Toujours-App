"use client";

/**
 * A fortune cookie. Tap it and it cracks in two, the halves tipping apart
 * as a slip of paper slides out with one of the owner's fortunes, drawn at
 * random. With more than one, another cookie brings a fortune not yet read
 * (until all have been).
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { ease } from "@/lib/motion";
import { randomIndex } from "../play";
import type { FortuneConfig } from "../schemas";
import { Caption, Ending, PlayButton } from "./shared";

function Half({ side }: { side: "left" | "right" }) {
  const flip = side === "right";
  return (
    <svg viewBox="0 0 100 120" aria-hidden className="h-full w-full" style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <defs>
        <linearGradient id={`crust-${side}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#f2c879" />
          <stop offset="0.55" stopColor="#d99a45" />
          <stop offset="1" stopColor="#a86a26" />
        </linearGradient>
      </defs>
      <path d="M100 18 C55 0 4 22 4 70 C4 98 30 116 62 110 C78 106 90 96 100 86 C86 78 80 60 86 44 C90 32 96 24 100 18 Z" fill={`url(#crust-${side})`} />
      <path d="M100 30 C70 22 30 40 26 72" fill="none" stroke="#fbe3b0" strokeOpacity="0.55" strokeWidth="4" strokeLinecap="round" />
      <path d="M100 86 C90 96 78 106 62 110" fill="none" stroke="#8a5419" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function FortuneExperience({ config }: { config: FortuneConfig }) {
  const { t } = useI18n();
  const tp = t.surprises.play.fortune;
  const reduce = useReducedMotion();
  const { fortunes } = config;
  const [cracked, setCracked] = useState(false);
  const [round, setRound] = useState(0);
  const [read, setRead] = useState<number[]>([]);
  const [current, setCurrent] = useState<number | null>(null);

  const crack = () => {
    if (cracked) return;
    const unread = fortunes.map((_, i) => i).filter((i) => !read.includes(i));
    const pool = unread.length > 0 ? unread : fortunes.map((_, i) => i);
    const pick = pool[randomIndex(pool.length)];
    setCurrent(pick);
    setRead((previous) => (unread.length > 0 ? [...previous, pick] : [pick]));
    setCracked(true);
  };

  const another = () => {
    setCracked(false);
    setCurrent(null);
    setRound((value) => value + 1);
  };

  const spread = reduce ? 0 : 1;

  return (
    <div className="flex flex-col items-center gap-6">
      <AnimatePresence mode="wait">
        <motion.button
          key={round}
          type="button"
          onClick={crack}
          disabled={cracked}
          aria-label={cracked ? tp.cracked : tp.crack}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0 }}
          whileHover={cracked || reduce ? undefined : { rotate: [0, -3, 3, 0], transition: { duration: 0.5 } }}
          className="relative h-40 w-64 cursor-pointer rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6e1f2c] disabled:cursor-default sm:h-44 sm:w-72"
        >
          {/* The slip, tucked inside until the cookie breaks. */}
          <motion.div
            aria-hidden={!cracked}
            initial={false}
            animate={cracked ? { scaleX: 1, opacity: 1, y: 0 } : { scaleX: 0.15, opacity: 0, y: 6 }}
            transition={{ duration: reduce ? 0.2 : 0.7, delay: cracked && !reduce ? 0.35 : 0, ease: ease.outSoft }}
            className="absolute top-1/2 left-1/2 z-0 w-[19rem] max-w-[86vw] -translate-x-1/2 -translate-y-1/2 origin-center bg-[#fffdf6] px-5 py-3 text-center shadow-[0_6px_16px_-6px_rgb(20_10_5/0.45)] ring-1 ring-[#2a1b13]/10"
          >
            <p className="font-serif text-[1.05rem] leading-snug text-[#4f141f]">{current !== null ? fortunes[current] : " "}</p>
          </motion.div>
          <motion.div
            className="absolute inset-y-0 left-0 z-10 w-1/2"
            initial={false}
            animate={cracked ? { x: -70 * spread, y: 18 * spread, rotate: -24 * spread, opacity: reduce ? 0 : 1 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
            transition={{ duration: 0.6, ease: ease.outSoft }}
          >
            <Half side="left" />
          </motion.div>
          <motion.div
            className="absolute inset-y-0 right-0 z-10 w-1/2"
            initial={false}
            animate={cracked ? { x: 70 * spread, y: 18 * spread, rotate: 24 * spread, opacity: reduce ? 0 : 1 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
            transition={{ duration: 0.6, ease: ease.outSoft }}
          >
            <Half side="right" />
          </motion.div>
          {/* Crumbs. */}
          {cracked && !reduce
            ? [-28, -10, 6, 22].map((x, i) => (
                <motion.span
                  key={i}
                  aria-hidden
                  className="absolute top-1/2 left-1/2 z-20 size-1.5 rounded-full bg-[#c98a3c]"
                  initial={{ x: 0, y: 0, opacity: 1 }}
                  animate={{ x: x * 2, y: 70 + i * 8, opacity: 0 }}
                  transition={{ duration: 0.9, ease: "easeIn" }}
                />
              ))
            : null}
        </motion.button>
      </AnimatePresence>

      <div aria-live="polite" className="flex min-h-24 flex-col items-center gap-3 pt-6 text-center">
        {cracked && current !== null ? (
          <>
            <span className="sr-only">{fortunes[current]}</span>
            {config.ending ? <Ending className="text-[1.05rem] text-[#6b5847]">{config.ending}</Ending> : null}
            {fortunes.length > 1 ? (
              <PlayButton variant="quiet" onClick={another}>
                {tp.another}
              </PlayButton>
            ) : null}
          </>
        ) : (
          <Caption>{tp.instructions}</Caption>
        )}
      </div>
    </div>
  );
}
