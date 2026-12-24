"use client";

/**
 * A quiz, one question at a time: pick an answer (or type it, for a typed
 * question) and hear at once whether it was right (checked by the database against the owner's answers, never
 * known here in advance), with the owner's explanation; then the next. At
 * the end, the score, a few warm words and the owner's ending.
 *
 * QuizQuestions (the questions alone) and QuizScore are shared with the
 * lesson, which asks its questions after its long message.
 */
import { Check, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { LIMITS, type LessonConfig, type QuizConfig } from "../schemas";
import type { Checker, QuizCheck } from "../types";
import { Caption, Celebration, Ending, PlayButton } from "./shared";

type Stage = { at: "intro" } | { at: "questions"; round: number } | { at: "done"; round: number; score: number };

export function QuizExperience({ config, checker }: { config: QuizConfig; checker: Checker }) {
  const { t } = useI18n();
  const tp = t.surprises.play.quiz;
  const [stage, setStage] = useState<Stage>(config.intro ? { at: "intro" } : { at: "questions", round: 0 });
  const total = config.questions.length;

  if (stage.at === "intro") {
    return (
      <div className="flex flex-col items-center gap-8 text-center">
        <p className="max-w-[40ch] font-serif text-[1.2rem] leading-relaxed whitespace-pre-line">{config.intro}</p>
        <Caption>{interpolate(tp.count, { count: total })}</Caption>
        <PlayButton onClick={() => setStage({ at: "questions", round: 0 })}>{tp.start}</PlayButton>
      </div>
    );
  }

  if (stage.at === "done") {
    return (
      <QuizScore score={stage.score} total={total}>
        {config.ending ? <Ending>{config.ending}</Ending> : null}
        <PlayButton variant="quiet" onClick={() => setStage({ at: "questions", round: stage.round + 1 })}>
          {tp.again}
        </PlayButton>
      </QuizScore>
    );
  }

  return (
    <QuizQuestions
      key={stage.round}
      questions={config.questions}
      checker={checker}
      onDone={(score) => setStage({ at: "done", round: stage.round, score })}
    />
  );
}

/** The score at the end, a few warm words for it, then whatever follows (the owner's words, buttons). */
export function QuizScore({ score, total, children }: { score: number; total: number; children?: ReactNode }) {
  const { t } = useI18n();
  const tp = t.surprises.play.quiz;
  const ratio = total > 0 ? score / total : 0;
  const remark = ratio === 1 ? tp.perfect : ratio >= 0.6 ? tp.great : tp.sweet;
  return (
    <div className="relative flex flex-col items-center gap-6 py-4 text-center">
      <Celebration />
      <p className="type-label text-[#6b5847]">{tp.scoreLabel}</p>
      <p className="font-serif text-[clamp(2.5rem,2rem+3vw,4rem)] leading-none text-[#6e1f2c]">
        {interpolate(tp.score, { score, total })}
      </p>
      <p className="font-serif text-[1.2rem] text-[#2a1b13] italic">{remark}</p>
      {children}
    </div>
  );
}

type Question = (QuizConfig | LessonConfig)["questions"][number];

/** The questions, one at a time, each checked as it is answered; then onDone with the score. */
export function QuizQuestions({
  questions,
  checker,
  onDone,
}: {
  questions: Question[];
  checker: Checker;
  onDone: (score: number) => void;
}) {
  const { t } = useI18n();
  const tp = t.surprises.play.quiz;
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [result, setResult] = useState<QuizCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [score, setScore] = useState(0);
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const total = questions.length;

  const question = questions[index];
  const options = question.format === "truefalse" ? [tp.true, tp.false] : question.options;

  const answer = async (given: number | string) => {
    if (checking || result) return;
    if (typeof given === "number") setChosen(given);
    setChecking(true);
    const checked = await checker.quiz(index, given);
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
    setTyped("");
    if (index + 1 < total) setIndex(index + 1);
    else onDone(score);
  };

  return (
    <div className="flex flex-col gap-7">
      {/* Progress: one bauble per question. */}
      <div className="flex flex-col items-center gap-2">
        <div className="flex gap-1.5" aria-hidden>
          {questions.map((_, i) => (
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
          {question.format === "typed" ? (
            <form
              className="flex flex-col gap-2.5 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault();
                if (typed.trim()) void answer(typed);
              }}
            >
              <label htmlFor={inputId} className="sr-only">
                {question.prompt}
              </label>
              <input
                id={inputId}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                maxLength={LIMITS.answer}
                autoComplete="off"
                readOnly={checking || result !== null}
                aria-invalid={result !== null && !result.correct ? true : undefined}
                placeholder={tp.placeholder}
                className={cn(
                  "min-h-12 flex-1 rounded-[2px] bg-[#fffaf0] px-4 text-body text-[#2a1b13] ring-1 ring-[#2a1b13]/20 outline-none placeholder:text-[#6b5847]/70 focus:ring-2 focus:ring-[#b8893b]",
                  result?.correct && "bg-[#e7efe1] ring-2 ring-[#55704f] focus:ring-[#55704f]",
                  result && !result.correct && "bg-[#f6e1e1] ring-2 ring-[#6e1f2c] focus:ring-[#6e1f2c]",
                )}
              />
              {result === null ? (
                <PlayButton type="submit" disabled={checking || !typed.trim()}>
                  {tp.submit}
                </PlayButton>
              ) : null}
            </form>
          ) : (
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
          )}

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
                {!result.correct && result.expected ? (
                  <p className="font-serif text-[1.1rem] text-[#2a1b13]">{interpolate(tp.expected, { answer: result.expected })}</p>
                ) : null}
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
