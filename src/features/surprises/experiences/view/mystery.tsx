"use client";

/**
 * A small mystery: an opening, then clues one after another (each may
 * hide a hint behind a tap), and a box for the answer. Guesses are checked
 * by the database against the owner's answers, which never reach this
 * page; a wrong one shakes the box and says so, kindly. The right one opens
 * the final reveal, with its photo if the owner added one.
 */
import { Lightbulb } from "lucide-react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { LIMITS, type MysteryConfig } from "../schemas";
import type { Checker, MysteryCheck } from "../types";
import { DevelopingImage } from "./photo";
import { Caption, Celebration, PlayButton } from "./shared";

export function MysteryExperience({ title, config, checker }: { title: string; config: MysteryConfig; checker: Checker }) {
  const { t } = useI18n();
  const tp = t.surprises.play.mystery;
  const reduce = useReducedMotion();
  const inputId = useId();
  const [begun, setBegun] = useState(!config.intro);
  const [shown, setShown] = useState(1);
  const [hints, setHints] = useState<ReadonlySet<number>>(() => new Set());
  const [guess, setGuess] = useState("");
  const [checking, setChecking] = useState(false);
  const [misses, setMisses] = useState(0);
  const [solved, setSolved] = useState<MysteryCheck | null>(null);
  const [scope, animate] = useAnimate<HTMLFormElement>();

  if (!begun) {
    return (
      <div className="flex flex-col items-center gap-8 text-center">
        <p className="max-w-[40ch] font-serif text-[1.2rem] leading-relaxed whitespace-pre-line">{config.intro}</p>
        <PlayButton onClick={() => setBegun(true)}>{tp.begin}</PlayButton>
      </div>
    );
  }

  if (solved) {
    return (
      <div className="relative flex flex-col items-center gap-6 text-center">
        <Celebration />
        <p className="type-label text-[#6b5847]">{tp.solved}</p>
        {solved.media ? <DevelopingImage media={solved.media} alt={title} className="w-full max-w-[28rem] rounded-[2px] shadow-[0_20px_40px_-22px_rgb(20_10_5/0.7)]" /> : null}
        {solved.reveal ? (
          <motion.p
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3, ease: ease.outSoft }}
            className="max-w-[40ch] font-serif text-[1.3rem] leading-relaxed whitespace-pre-line text-[#2a1b13]"
          >
            {solved.reveal}
          </motion.p>
        ) : null}
      </div>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const answer = guess.trim();
    if (!answer || checking) return;
    setChecking(true);
    const checked = await checker.mystery(answer);
    setChecking(false);
    if (!checked) {
      toast.error(t.surprises.errors.failed);
      return;
    }
    if (checked.correct) setSolved(checked);
    else {
      setMisses((value) => value + 1);
      if (!reduce && scope.current) void animate(scope.current, { x: [0, -8, 8, -4, 4, 0] }, { duration: 0.45 });
    }
  };

  const clues = config.clues.slice(0, shown);
  const more = shown < config.clues.length;

  return (
    <div className="flex flex-col gap-7">
      <ol className="flex flex-col gap-4">
        <AnimatePresence initial={false}>
          {clues.map((clue, i) => (
            <motion.li
              key={i}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: ease.outSoft }}
              className="relative rounded-[2px] bg-[#fffaf0] px-5 py-4 shadow-[0_1px_0_rgb(42_27_19/0.08),0_10px_24px_-18px_rgb(20_10_5/0.6)] ring-1 ring-[#2a1b13]/8"
            >
              <p className="type-label text-[#b8893b]">{interpolate(tp.clue, { n: i + 1 })}</p>
              <p className="mt-1.5 font-serif text-[1.12rem] leading-relaxed whitespace-pre-line text-[#2a1b13]">{clue.text}</p>
              {clue.hint ? (
                hints.has(i) ? (
                  <p className="mt-3 flex gap-2 text-small text-[#6b5847] italic">
                    <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0 text-[#b8893b]" />
                    {clue.hint}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => setHints((previous) => new Set(previous).add(i))}
                    className="mt-2 -ml-1 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[2px] px-1 text-small text-[#6e1f2c] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[#6e1f2c]"
                  >
                    <Lightbulb aria-hidden className="size-4" />
                    {tp.showHint}
                  </button>
                )
              ) : null}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>

      {more ? (
        <div className="flex justify-center">
          <PlayButton variant="quiet" onClick={() => setShown((value) => value + 1)}>
            {interpolate(tp.nextClue, { left: config.clues.length - shown })}
          </PlayButton>
        </div>
      ) : null}

      <form
        ref={scope}
        onSubmit={(event) => void submit(event)}
        className="flex flex-col gap-3"
      >
        <label htmlFor={inputId} className="text-center font-serif text-[1.25rem] text-[#2a1b13]">
          {config.prompt ?? tp.prompt}
        </label>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            id={inputId}
            value={guess}
            onChange={(event) => setGuess(event.target.value)}
            maxLength={LIMITS.answer}
            autoComplete="off"
            aria-invalid={misses > 0}
            aria-describedby={`${inputId}-feedback`}
            placeholder={tp.placeholder}
            className={cn(
              "min-h-12 flex-1 rounded-[2px] bg-[#fffaf0] px-4 text-body text-[#2a1b13] ring-1 ring-[#2a1b13]/20 outline-none placeholder:text-[#6b5847]/70 focus:ring-2 focus:ring-[#b8893b]",
              misses > 0 && "ring-[#6e1f2c]/50",
            )}
          />
          <PlayButton type="submit" disabled={checking || !guess.trim()}>
            {checking ? tp.checking : tp.submit}
          </PlayButton>
        </div>
        <div id={`${inputId}-feedback`} aria-live="polite" className="min-h-5">
          {misses > 0 ? (
            <Caption className="text-[#6e1f2c]">
              {misses === 1 ? tp.wrong : interpolate(tp.wrongAgain, { count: misses })}
              {more ? ` ${tp.tryClue}` : ""}
            </Caption>
          ) : null}
        </div>
      </form>
    </div>
  );
}
