"use client";

/**
 * A lesson: first the owner's long message, on a page to read (the
 * letters' own formatting). Continue leads to its questions, one at a
 * time, checked like a quiz's (by the database, never known here). At the
 * end, the score and the owner's closing words.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRef, useState } from "react";
import { LetterText } from "@/features/letters/components/letter-text";
import { useI18n } from "@/i18n/client";
import { plural } from "@/i18n/format";
import { ease } from "@/lib/motion";
import type { LessonConfig } from "../schemas";
import type { Checker } from "../types";
import { QuizQuestions, QuizScore } from "./quiz";
import { Caption, PlayButton } from "./shared";

type Stage = { at: "reading" } | { at: "questions" } | { at: "done"; score: number };

const PAGE =
  "mx-auto flex w-full max-w-measure flex-col gap-6 rounded-[2px] bg-[#fffaf0] px-6 py-8 text-left shadow-[0_1px_0_#e7dcc6,0_16px_40px_-24px_rgb(60_40_20/0.5)] sm:px-10 sm:py-12";

export function LessonExperience({ title, config, checker }: { title: string; config: LessonConfig; checker: Checker }) {
  const { t, locale } = useI18n();
  const tp = t.surprises.play.lesson;
  const reduce = useReducedMotion();
  const [stage, setStage] = useState<Stage>({ at: "reading" });
  const [round, setRound] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const total = config.questions.length;

  // A long lesson leaves the reader far down the page: each new stage starts at its top.
  const go = (next: Stage) => {
    setStage(next);
    top.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  };

  const again = () => {
    setRound((value) => value + 1);
    go({ at: "reading" });
  };

  return (
    <div ref={top} className="scroll-mt-6">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${stage.at}-${round}`}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
          transition={{ duration: 0.5, ease: ease.outSoft }}
        >
          {stage.at === "reading" ? (
            <div className="flex flex-col items-center gap-8 text-center">
              <div className={PAGE}>
                <h3 className="sr-only">{title}</h3>
                <LetterText body={config.lesson} className="text-[#2a1b13]" />
              </div>
              <Caption>{plural(tp.count, total, locale)}</Caption>
              <PlayButton onClick={() => go({ at: "questions" })}>{tp.continue}</PlayButton>
            </div>
          ) : stage.at === "questions" ? (
            <QuizQuestions questions={config.questions} checker={checker} onDone={(score) => go({ at: "done", score })} />
          ) : (
            <QuizScore score={stage.score} total={total}>
              <div className={PAGE}>
                <p className="type-label text-[#6b5847]">{tp.closingLabel}</p>
                <LetterText body={config.closing} dropCap={false} className="text-[#2a1b13]" />
              </div>
              <PlayButton variant="quiet" onClick={again}>
                {tp.again}
              </PlayButton>
            </QuizScore>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
