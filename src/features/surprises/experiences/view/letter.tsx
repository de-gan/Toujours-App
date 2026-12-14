"use client";

/**
 * A letter: first a sealed envelope. Breaking the seal lifts the flap, the
 * letter slides up out of it, and unfolds into a page to read: the date,
 * then the words with the letters' own formatting (paragraphs, bold,
 * italic, line breaks; never HTML).
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { LetterText } from "@/features/letters/components/letter-text";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { ease } from "@/lib/motion";
import type { LetterConfig } from "../schemas";
import { PlayButton, formatDay } from "./shared";

type Phase = "sealed" | "opening" | "open";

export function LetterExperience({ title, config }: { title: string; config: LetterConfig }) {
  const { t, locale } = useI18n();
  const tp = t.surprises.play.letter;
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("sealed");

  useEffect(() => {
    if (phase !== "opening") return;
    const timer = window.setTimeout(() => setPhase("open"), reduce ? 0 : 1500);
    return () => window.clearTimeout(timer);
  }, [phase, reduce]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {phase !== "open" ? (
        <motion.div
          key="envelope"
          exit={{ opacity: 0, y: -24, transition: { duration: 0.35 } }}
          className="flex flex-col items-center gap-8 py-4"
        >
          <div className="relative w-full max-w-[22rem] [perspective:900px]" aria-hidden>
            {/* The letter inside, rising as the flap opens. */}
            <motion.div
              className="absolute inset-x-[7%] top-[8%] bottom-[10%] rounded-[2px] bg-[#fffaf0] shadow-[0_2px_6px_rgb(60_40_20/0.18)]"
              initial={false}
              animate={phase === "opening" ? { y: "-58%" } : { y: 0 }}
              transition={{ delay: 0.55, duration: 0.8, ease: ease.outSoft }}
            >
              <div className="mx-[12%] mt-[14%] flex flex-col gap-2">
                {[78, 92, 64, 86].map((width, i) => (
                  <span key={i} className="h-[3px] rounded-full bg-[#d9c9ae]" style={{ width: `${width}%` }} />
                ))}
              </div>
            </motion.div>
            <div className="relative aspect-[7/4.6] w-full">
              {/* Back and front of the envelope: the pocket covers the letter's lower part. */}
              <div className="absolute inset-0 -z-10 rounded-[3px] bg-[#e9dcc3]" />
              <div
                className="absolute inset-0 rounded-[3px] bg-[#f1e6d1] shadow-[0_18px_40px_-18px_rgb(40_20_10/0.6)]"
                style={{ clipPath: "polygon(0 22%, 50% 62%, 100% 22%, 100% 100%, 0 100%)" }}
              />
              {/* The flap, folding back on its top edge. */}
              <motion.div
                className="absolute inset-x-0 top-0 h-[64%] origin-top bg-[#eadcc0] [backface-visibility:hidden]"
                style={{ clipPath: "polygon(0 0, 100% 0, 50% 96%)" }}
                initial={false}
                animate={phase === "opening" ? { rotateX: 180, zIndex: -1 } : { rotateX: 0, zIndex: 1 }}
                transition={{ duration: 0.6, ease: ease.inOutSoft, zIndex: { delay: 0.3 } }}
              />
              {/* The wax seal. */}
              <motion.div
                className="absolute top-[58%] left-1/2 z-10 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#9b2f40,#6e1f2c_60%,#4f141f)] text-[#f3d6a0] shadow-[0_3px_6px_rgb(40_10_10/0.45)]"
                initial={false}
                animate={phase === "opening" ? { scale: [1, 1.15, 0], rotate: [0, -12, 20], opacity: [1, 1, 0] } : {}}
                transition={{ duration: 0.45 }}
              >
                <svg viewBox="0 0 24 24" className="size-6" fill="currentColor">
                  <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.6 3 5 6.6 5c2.1 0 3.6 1.2 4.4 2.6C11.8 6.2 13.3 5 15.4 5 19 5 21.1 8.6 19.6 11.8 17.5 16.4 12 21 12 21z" />
                </svg>
              </motion.div>
            </div>
          </div>
          <PlayButton onClick={() => setPhase("opening")} disabled={phase === "opening"}>
            {tp.open}
          </PlayButton>
        </motion.div>
      ) : (
        <motion.div
          key="letter"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40, scaleY: 0.92 }}
          animate={{ opacity: 1, y: 0, scaleY: 1 }}
          transition={{ duration: 0.8, ease: ease.outSoft }}
          style={{ transformOrigin: "top" }}
          className="mx-auto flex w-full max-w-measure flex-col gap-6 rounded-[2px] bg-[#fffaf0] px-6 py-8 shadow-[0_1px_0_#e7dcc6,0_16px_40px_-24px_rgb(60_40_20/0.5)] sm:px-10 sm:py-12"
        >
          {config.date ? (
            <p className="text-right font-serif text-[#6b5847] italic">{formatDay(config.date, intlLocale[locale])}</p>
          ) : null}
          <h3 className="sr-only">{title}</h3>
          <LetterText body={config.body} className="text-[#2a1b13]" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
