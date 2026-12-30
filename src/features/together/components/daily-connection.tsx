"use client";

/**
 * Daily Connection: one activity a day, the same for both of you (chosen by
 * the database in the space's calendar). Each of you answers on your own;
 * your partner's answer opens once you have shared yours. It refreshes
 * itself when your partner answers and when the day changes.
 *
 * `ConnectionCard` also renders the earlier days in the history.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useEffectEvent, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { ornamentBackdrop, tintedSurface } from "@/components/brand/character";
import { cn } from "@/lib/utils";
import { answerConnection, connectionNow } from "../actions";
import { useTogetherSignal } from "../client/use-together-live";
import { ANSWER_MAX } from "../constants";
import type { ConnectionAnswer, ConnectionDay } from "../types";
import { inkText, pick, type People } from "./people";

/** setTimeout's ceiling (about 24 days). */
const MAX_DELAY = 2_147_000_000;

export function DailyConnection({
  initial,
  spaceId,
  people,
}: {
  initial: ConnectionDay | null;
  spaceId: string;
  people: People;
}) {
  const { t, locale } = useI18n();
  const tc = t.together.connection;
  const [day, setDay] = useState(initial);
  // A new render from the server (a refresh, another account) wins.
  const [fromServer, setFromServer] = useState(initial);
  if (initial !== fromServer) {
    setFromServer(initial);
    setDay(initial);
  }

  const reload = () =>
    void connectionNow().then((result) => {
      if (result.ok) setDay(result.data);
    });
  useTogetherSignal(spaceId, "connection", reload);

  // A new day where the space keeps its calendar: a new activity.
  const onNewDay = useEffectEvent(reload);
  const nextChangeAt = day?.nextChangeAt;
  useEffect(() => {
    if (!nextChangeAt) return;
    const delay = Date.parse(nextChangeAt) - Date.now() + 1000;
    if (!Number.isFinite(delay)) return;
    const timer = window.setTimeout(() => onNewDay(), Math.min(Math.max(delay, 1000), MAX_DELAY));
    return () => window.clearTimeout(timer);
  }, [nextChangeAt]);

  if (!day) {
    return <p className="max-w-measure text-ink-soft">{tc.unavailable}</p>;
  }

  return (
    <ConnectionCard
      day={day}
      people={people}
      onChange={setDay}
      featured
      footer={
        <>
          <p className="text-caption text-ink-soft">{tc.nextOne}</p>
          <Button asChild variant="quiet" size="sm" className="-mx-1">
            <Link href={`/${locale}/together/connection`}>
              {tc.historyLink}
              <ArrowRight aria-hidden strokeWidth={1.5} />
            </Link>
          </Button>
        </>
      }
    />
  );
}

/** One day's activity, with both answers as far as the viewer may see them. */
export function ConnectionCard({
  day,
  people,
  onChange,
  featured = false,
  footer,
}: {
  day: ConnectionDay;
  people: People;
  onChange: (day: ConnectionDay) => void;
  featured?: boolean;
  /** What belongs to the card as a whole: when the next one comes, the earlier ones. */
  footer?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const tc = t.together.connection;
  const reduce = useReducedMotion();
  const { activity, mine, partner } = day;
  const [editing, setEditing] = useState(false);
  const answering = !mine || editing;
  const partnerName = people.partner?.name ?? t.together.someone;
  const prompt = activity.response === "choice" ? tc.wouldYouRather : pick(activity.prompt, locale);
  const headingId = `connection-${day.day}`;

  return (
    <motion.article
      aria-labelledby={headingId}
      initial={featured && !reduce ? { opacity: 0, y: 14, rotateX: -6 } : false}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={{ duration: duration.reveal, ease: ease.outSoft }}
      className={cn(
        "relative flex flex-col gap-8 rounded-media [transform-origin:top]",
        // Today's, on Together: tinted by its part, with the part's ornament behind it.
        featured ? cn(tintedSurface, ornamentBackdrop) : "bg-ivory",
        featured
          ? "px-6 py-10 shadow-[0_1px_2px_rgb(60_40_30/0.08),0_24px_60px_-30px_rgb(60_40_30/0.45)] sm:px-10 sm:py-10"
          : "px-5 py-7 shadow-[inset_0_0_0_1px_var(--color-line)] sm:px-8",
      )}
    >
      {/* A stamp in the corner: the kind of day it is. */}
      <header className="flex flex-col gap-4">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 type-label">
          <span className="text-brand">{tc.kinds[activity.kind]}</span>
          <span aria-hidden className="text-ink-faint">
            ·
          </span>
          <span className="text-ink-soft">
            {featured ? tc.eyebrow : formatDate(`${day.day}T12:00:00Z`, locale, "long", "UTC")}
          </span>
        </p>
        <h3
          id={headingId}
          className={cn("max-w-[34ch] text-balance text-ink", featured ? "type-title" : "type-heading")}
        >
          {prompt}
        </h3>
      </header>

      {activity.response === "choice" && activity.options ? (
        <ChoiceAnswer
          day={day}
          people={people}
          answering={answering}
          onSaved={(next) => {
            setEditing(false);
            onChange(next);
          }}
        />
      ) : answering ? (
        <AnswerForm
          day={day}
          onSaved={(next) => {
            setEditing(false);
            onChange(next);
          }}
          onCancel={mine ? () => setEditing(false) : undefined}
        />
      ) : (
        <Answer label={tc.yours} answer={mine!} done={activity.response === "done"} ink={people.me.ink} />
      )}

      {mine && !editing && activity.response !== "choice" ? (
        <Button variant="quiet" size="sm" className="-mt-4 self-start" onClick={() => setEditing(true)}>
          {tc.change}
        </Button>
      ) : null}

      {/* Your partner's side. */}
      <div aria-live="polite" className="border-t border-line pt-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={partner ? (partner.revealed ? "revealed" : "waiting") : "none"}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.slow, ease: ease.outSoft }}
          >
            {!partner ? (
              <p className="text-small text-ink-soft italic">
                {interpolate(activity.response === "done" ? tc.waitingDone : tc.waiting, { name: partnerName })}
              </p>
            ) : !partner.revealed ? (
              <div className="flex items-center gap-4">
                <SealedLines />
                <p className="text-small text-ink">{interpolate(tc.answerToSee, { name: partnerName })}</p>
              </div>
            ) : activity.response === "choice" ? (
              <p className="text-small text-ink-soft">
                {mine?.choice === partner.choice ? tc.bothChose : tc.differentChoices}
              </p>
            ) : (
              <Answer
                label={interpolate(tc.theirAnswer, { name: partnerName })}
                answer={partner}
                done={activity.response === "done"}
                doneText={interpolate(tc.theyDidIt, { name: partnerName })}
                ink={people.partner?.ink ?? 2}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {footer ? (
        <footer className="-mt-2 -mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line pt-4">{footer}</footer>
      ) : null}
    </motion.article>
  );
}

/** Two short lines under a fold: an answer that is there but not yet yours to read. */
function SealedLines() {
  return (
    <span aria-hidden className="flex w-16 shrink-0 flex-col gap-1.5 rounded-media bg-plate px-2.5 py-2.5">
      <span className="h-1 w-full rounded-full bg-stone" />
      <span className="h-1 w-2/3 rounded-full bg-stone" />
    </span>
  );
}

function Answer({
  label,
  answer,
  done,
  doneText,
  ink,
}: {
  label: string;
  answer: ConnectionAnswer;
  done: boolean;
  doneText?: string;
  ink: 1 | 2;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <p className={cn("type-label", inkText[ink])}>{label}</p>
      {done ? (
        <p className="flex items-center gap-2 text-ink">
          <Check aria-hidden strokeWidth={1.75} className={cn("size-4", inkText[ink])} />
          {doneText ?? t.together.connection.done}
        </p>
      ) : null}
      {answer.answer ? (
        <p className="max-w-measure font-serif text-subheading whitespace-pre-line text-ink">{answer.answer}</p>
      ) : null}
    </div>
  );
}

function AnswerForm({
  day,
  onSaved,
  onCancel,
}: {
  day: ConnectionDay;
  onSaved: (day: ConnectionDay) => void;
  onCancel?: () => void;
}) {
  const { t } = useI18n();
  const tc = t.together.connection;
  const isDone = day.activity.response === "done";
  const [text, setText] = useState(day.mine?.answer ?? "");
  const [missing, setMissing] = useState(false);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    if (!isDone && !text.trim()) {
      setMissing(true);
      return;
    }
    startTransition(async () => {
      const result = await answerConnection({ day: day.day, answer: text, choice: null, done: isDone });
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      onSaved(result.data);
    });
  };

  const id = `answer-${day.day}`;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor={id} className="type-label text-ink-soft">
        {isDone ? tc.noteLabel : tc.yourAnswer}
      </label>
      <Textarea
        id={id}
        value={text}
        maxLength={ANSWER_MAX}
        placeholder={isDone ? undefined : tc.answerPlaceholder}
        aria-invalid={missing || undefined}
        aria-describedby={missing ? `${id}-error` : undefined}
        className={cn("bg-paper", isDone ? "min-h-20" : "min-h-28")}
        onChange={(event) => {
          setMissing(false);
          setText(event.target.value);
        }}
      />
      {missing ? (
        <p id={`${id}-error`} role="alert" className="text-small text-danger">
          {tc.answerRequired}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {isDone ? (
            <>
              <Check aria-hidden strokeWidth={1.75} />
              {tc.didIt}
            </>
          ) : (
            tc.share
          )}
        </Button>
        {onCancel ? (
          <Button type="button" variant="quiet" onClick={onCancel}>
            {tc.cancel}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

/** "Would you rather": two choices side by side; both are marked once you've both chosen. */
function ChoiceAnswer({
  day,
  people,
  answering,
  onSaved,
}: {
  day: ConnectionDay;
  people: People;
  answering: boolean;
  onSaved: (day: ConnectionDay) => void;
}) {
  const { t, locale } = useI18n();
  const tc = t.together.connection;
  const reduce = useReducedMotion();
  const [pending, startTransition] = useTransition();
  const options = day.activity.options!;
  const mine = day.mine?.choice ?? null;
  const theirs = day.partner?.revealed ? day.partner.choice : null;
  const partnerName = people.partner?.name ?? t.together.someone;

  const choose = (choice: 0 | 1) => {
    if (pending || choice === mine) return;
    startTransition(async () => {
      const result = await answerConnection({ day: day.day, answer: null, choice, done: false });
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      onSaved(result.data);
    });
  };

  return (
    <div role="group" aria-label={tc.wouldYouRather} className="grid items-stretch gap-3 sm:grid-cols-[1fr_auto_1fr]">
      {options.map((option, index) => {
        const choice = index as 0 | 1;
        const isMine = mine === choice;
        const isTheirs = theirs === choice;
        return (
          <div key={index} className="contents">
            {index === 1 ? (
              <span aria-hidden className="self-center justify-self-center font-serif text-subheading text-ink-faint italic">
                {tc.or}
              </span>
            ) : null}
            <motion.button
              type="button"
              aria-pressed={isMine}
              disabled={pending || (!answering && isMine)}
              onClick={() => choose(choice)}
              whileTap={reduce ? undefined : { scale: 0.98 }}
              className={cn(
                "flex min-h-28 cursor-pointer flex-col justify-between gap-4 rounded-media px-5 py-5 text-left transition-[background-color,box-shadow] duration-200",
                isMine
                  ? "bg-paper shadow-[inset_0_0_0_1.5px_var(--color-brand)]"
                  : "bg-paper/60 shadow-[inset_0_0_0_1px_var(--color-stone)] hover:bg-paper",
              )}
            >
              <span className="font-serif text-subheading text-ink">{pick(option, locale)}</span>
              <span className="flex flex-wrap gap-x-3 gap-y-1 text-caption">
                {isMine ? <span className={inkText[people.me.ink]}>{tc.chosen}</span> : null}
                {isTheirs ? <span className={inkText[people.partner?.ink ?? 2]}>{partnerName}</span> : null}
                {!isMine && mine === null ? <span className="text-ink-soft">{tc.choose}</span> : null}
              </span>
            </motion.button>
          </div>
        );
      })}
    </div>
  );
}
