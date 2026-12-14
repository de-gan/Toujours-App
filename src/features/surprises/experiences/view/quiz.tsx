"use client";

/**
 * A quiz, one question at a time: pick an answer and hear at once whether
 * it was right (checked by the database against the owner's answers, never
 * known here in advance), with the owner's explanation; then the next. At
 * the end, the score, a few warm words and the owner's ending.
 */
import { Check, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { QuizConfig } from "../schemas";
import type { Checker, QuizCheck } from "../types";
import { Caption, Celebration, Ending, PlayButton } from "./shared";

type Stage = { at: "intro" } | { at: "question"; index: number } | { at: "done" };

export function QuizExperience({ config, checker }: { config: QuizConfig; checker: Checker }) {
  const { t } = useI18n();
  const tp = t.surprises.play.quiz;
  const reduce = useReducedMotion();
  const [stage, setStage] = useState<Stage>(config.intro ? { at: "intro" } : { at: "question", index: 0 });
  const [chosen, setChosen] = useState<number | null>(null);
  const [result, setResult] = useState<QuizCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [score, setScore] = useState(0);
  const total = config.questions.length;

  const restart = () => {
    setScore(0);
    setChosen(null);
    setResult(null);
    setStage({ at: "question", index: 0 });
  };

  if (stage.at === "intro") {
    return (
      <div className="flex flex-col items-center gap-8 text-center">
        <p className="max-w-[40ch] font-serif text-[1.2rem] leading-relaxed whitespace-pre-line">{config.intro}</p>
        <Caption>{interpolate(tp.count, { count: total })}</Caption>
        <PlayButton onClick={() => setStage({ at: "question", index: 0 })}>{tp.start}</PlayButton>
      </div>
    );
  }

  if (stage.at === "done") {
    const ratio = score / total;
    const remark = ratio === 1 ? tp.perfect : ratio >= 0.6 ? tp.great : tp.sweet;
    return (
      <div className="relative flex flex-col items-center gap-6 py-4 text-center">
        <Celebration />
        <p className="type-label text-[#6b5847]">{tp.scoreLabel}</p>
        <p className="font-serif text-[clamp(2.5rem,2rem+3vw,4rem)] leading-none text-[#6e1f2c]">
          {interpolate(tp.score, { score, total })}
        </p>
        <p className="font-serif text-[1.2rem] text-[#2a1b13] italic">{remark}</p>
        {config.ending ? <Ending>{config.ending}</Ending> : null}
        <PlayButton variant="quiet" onClick={restart}>
          {tp.again}
        </PlayButton>
      </div>
    );
  }

  const index = stage.index;
  const question = config.questions[index];
  const options = question.format === "truefalse" ? [tp.true, tp.false] : question.options;

  const answer = async (option: number) => {
    if (checking || result) return;
    setChosen(option);
    setChecking(true);
    const checked = await checker.quiz(index, option);
    setChecking(false);
    if (!checked) {
      setChosen(null);
      toast.error(t.surprises.errors.failed);
      return;
    }
    setResult(checked);
    if (checked.correct) setScore((value) => value + 1);
  };

  const next = () => {
    setChosen(null);
    setResult(null);
    setStage(index + 1 < total ? { at: "question", index: index + 1 } : { at: "done" });
  };

  return (
    <div className="flex flex-col gap-7">
      {/* Progress: one bauble per question. */}
      <div className="flex flex-col items-center gap-2">
        <div className="flex gap-1.5" aria-hidden>
          {config.questions.map((_, i) => (
            <span
              key={i}
              className={cn(
                "size-2.5 rounded-full transition-colors duration-300",
                i < index ? "bg-[#b8893b]" : i === index ? "bg-[#6e1f2c]" : "bg-[#2a1b13]/15",
              )}
            />
          ))}
        </div>
        <Caption>{interpolate(tp.progress, { current: index + 1, total })}</Caption>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: -24 }}
          transition={{ duration: 0.35, ease: ease.outSoft }}
          className="flex flex-col gap-5"
        >
          <h3 className="text-center font-serif text-[1.45rem] leading-snug text-balance">{question.prompt}</h3>
          <div role="group" aria-label={question.prompt} className={cn("grid gap-2.5", options.length === 2 ? "sm:grid-cols-2" : "")}>
            {options.map((label, option) => {
              const isChosen = chosen === option;
              const isRight = result !== null && result.answer === option;
              const isWrong = result !== null && isChosen && !result.correct;
              return (
                <motion.button
                  key={option}
                  type="button"
                  disabled={checking || result !== null}
                  onClick={() => void answer(option)}
                  aria-pressed={isChosen}
                  animate={isWrong && !reduce ? { x: [0, -6, 6, -3, 3, 0] } : { x: 0 }}
                  transition={{ duration: 0.4 }}
                  className={cn(
                    "flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-[3px] px-5 py-3 text-left text-body ring-1 transition-[background-color,box-shadow,color] duration-200 disabled:cursor-default",
                    "bg-[#fffaf0] text-[#2a1b13] ring-[#2a1b13]/15 hover:enabled:bg-[#fff3dc] hover:enabled:ring-[#b8893b] focus-visible:outline-2 focus-visible:outline-[#6e1f2c]",
                    isChosen && !result && "ring-2 ring-[#b8893b]",
                    isRight && "bg-[#e7efe1] ring-2 ring-[#55704f]",
                    isWrong && "bg-[#f6e1e1] ring-2 ring-[#6e1f2c]",
                  )}
                >
                  <span>{label}</span>
                  {isRight ? <Check aria-label={tp.right} className="size-5 shrink-0 text-[#55704f]" /> : null}
                  {isWrong ? <X aria-label={tp.wrong} className="size-5 shrink-0 text-[#6e1f2c]" /> : null}
                </motion.button>
              );
            })}
          </div>

          <div aria-live="polite" className="min-h-6">
            {result ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col items-center gap-3 text-center"
              >
                <p className={cn("font-serif text-[1.25rem] italic", result.correct ? "text-[#55704f]" : "text-[#6e1f2c]")}>
                  {result.correct ? tp.yes : tp.notQuite}
                </p>
                {result.explanation ? <p className="max-w-[44ch] text-small text-[#6b5847]">{result.explanation}</p> : null}
                <PlayButton onClick={next}>{index + 1 < total ? tp.next : tp.finish}</PlayButton>
              </motion.div>
            ) : checking ? (
              <Caption>{tp.checking}</Caption>
            ) : null}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
