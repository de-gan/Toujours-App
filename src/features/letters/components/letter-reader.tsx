"use client";

/**
 * Reading a letter.
 *
 * - For the recipient, a letter that hasn't been opened arrives as an
 *   envelope: the seal lifts, the flap folds back and the letter rises.
 *   Opening records a read (letter_reads), which RLS accepts only once the
 *   letter is readable.
 * - A letter still locked for the recipient shows only its envelope: the
 *   server never sent its words (list_sealed_letters returns none). The page
 *   refreshes itself when the lock time comes, if it is within a day.
 * - The original is always shown first; a translation its author checked is
 *   one tap away, labelled as such.
 * - The author sees where the letter is (draft, on its way, sealed, opened)
 *   and can edit or delete it. RLS enforces both.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowLeft, Languages } from "lucide-react";
import { Seal } from "@/components/brand/seal";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import type { SpacePerson } from "@/features/auth/people";
import { useI18n } from "@/i18n/client";
import { formatRelativeDays, interpolate } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { deleteLetter, markLetterOpened } from "../actions";
import { useTimeZone } from "@/lib/use-time-zone";
import { categoryLabel, formatDay, formatMoment, letterLabel } from "../format";
import { editLetterPath, lettersPath } from "../paths";
import type { LetterDetail, LetterSummary } from "../types";
import { Envelope } from "./envelope";
import { LetterText } from "./letter-text";

type People = { me: SpacePerson; partner: SpacePerson | null };
type Lookup =
  | { kind: "detail"; letter: LetterDetail; checkedAt: number }
  | { kind: "sealed"; letter: LetterSummary; checkedAt: number };

const DAY_MS = 24 * 60 * 60 * 1000;

export function LetterReader({
  lookup,
  people,
  timeZone: fallbackZone,
}: {
  lookup: Lookup;
  people: People;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tl = t.letters;
  const letter = lookup.letter;
  const author = letter.mine ? people.me : people.partner;
  // No partner now: the letter was written by someone who has left.
  const authorName = author ? (author.name ?? tl.state.someone) : t.common.formerMember;

  return (
    <article className="mx-auto flex w-full max-w-content flex-col gap-10">
      <Link
        href={lettersPath(locale, letter.mine ? (letter.phase === "draft" ? "drafts" : "sent") : "received")}
        className="inline-flex min-h-11 items-center gap-2 self-start text-small font-semibold text-ink-soft transition-colors duration-200 hover:text-ink"
      >
        <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" />
        {tl.reader.back}
      </Link>

      {lookup.kind === "sealed" ? (
        <SealedLetter
          letter={lookup.letter}
          checkedAt={lookup.checkedAt}
          authorName={authorName}
          people={people}
          fallbackZone={fallbackZone}
        />
      ) : letter.mine ? (
        <AuthorView letter={lookup.letter} people={people} fallbackZone={fallbackZone} />
      ) : (
        <RecipientView letter={lookup.letter} people={people} fallbackZone={fallbackZone} />
      )}
    </article>
  );
}

/* ------------------------------------------------------------ locked */

function SealedLetter({
  letter,
  checkedAt,
  authorName,
  people,
  fallbackZone,
}: {
  letter: LetterSummary;
  /** When the server checked the lock; the countdown is counted from it. */
  checkedAt: number;
  authorName: string;
  people: People;
  fallbackZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tl = t.letters;
  const router = useRouter();
  const timeZone = useTimeZone(fallbackZone);
  const unlockAt = letter.unlockAt ?? letter.publishAt;

  // When the lock lifts within a day, bring the letter in without a reload.
  useEffect(() => {
    const wait = Date.parse(unlockAt) - Date.now();
    if (wait <= 0 || wait > DAY_MS) return;
    const timer = window.setTimeout(() => router.refresh(), wait + 1500);
    return () => window.clearTimeout(timer);
  }, [unlockAt, router]);

  const days = Math.ceil((Date.parse(unlockAt) - checkedAt) / DAY_MS);
  return (
    <div className="flex flex-col gap-8">
      <Envelope
        size="lg"
        from={interpolate(tl.state.from, { name: authorName })}
        ink={people.partner?.ink ?? 2}
        title={categoryLabel(tl, letter.type, letter.category) ?? tl.reader.lockedTitle}
        status={interpolate(tl.state.opens, { date: formatDay(unlockAt, locale, timeZone) })}
        sealLabel={tl.state.sealed}
        className="max-w-[40rem]"
      />
      <div className="flex max-w-measure flex-col gap-2">
        <h1 className="type-heading text-ink">{tl.reader.lockedTitle}</h1>
        <p className="text-ink-soft">
          {interpolate(tl.reader.lockedBody, { name: authorName, date: formatMoment(unlockAt, locale, timeZone) })}
        </p>
        {days >= 1 && days <= 30 ? (
          <p className="type-label text-gold-text">
            {interpolate(tl.reader.lockedSoon, { relative: formatRelativeDays(days, locale) })}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/* --------------------------------------------------------- recipient */

function RecipientView({
  letter,
  people,
  fallbackZone,
}: {
  letter: LetterDetail;
  people: People;
  fallbackZone: string | null;
}) {
  const { t } = useI18n();
  const tl = t.letters;
  const reduce = useReducedMotion();
  const [stage, setStage] = useState<"sealed" | "opening" | "open">(letter.readAt ? "open" : "sealed");
  const authorName = people.partner ? (people.partner.name ?? tl.state.someone) : t.common.formerMember;
  const occasion = categoryLabel(tl, letter.type, letter.category);

  const open = () => {
    // Recorded once; RLS accepts it only for a readable letter. A failure
    // doesn't stop the reading.
    void markLetterOpened(letter.id);
    setStage(reduce ? "open" : "opening");
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {stage === "open" ? (
        <motion.div
          key="letter"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 28, clipPath: "inset(14% 0% 0% 0%)" }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, clipPath: "inset(0% 0% 0% 0%)" }}
          transition={{ duration: duration.reveal, ease: ease.outSoft }}
        >
          <LetterPaper letter={letter} people={people} fallbackZone={fallbackZone} />
        </motion.div>
      ) : (
        <motion.div
          key="envelope"
          className="flex flex-col gap-8"
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
          transition={{ duration: duration.slow, ease: ease.inOutSoft }}
        >
          <div className="max-w-[40rem] [perspective:1400px]">
            <Envelope
              size="lg"
              from={interpolate(tl.state.from, { name: authorName })}
              ink={people.partner?.ink ?? 2}
              title={letter.type === "open_when" ? (occasion ?? tl.types.open_when) : letterLabel(tl, letter)}
              variant="plain"
              flap={
                <motion.svg
                  aria-hidden
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 -z-10 size-full origin-top"
                  animate={stage === "opening" ? { rotateX: 180, opacity: 0.35 } : { rotateX: 0, opacity: 1 }}
                  transition={{ duration: duration.reveal, ease: ease.inOutSoft, delay: 0.18 }}
                >
                  <polyline
                    points="0,0 50,46 100,0"
                    fill="var(--color-paper)"
                    fillOpacity={0.55}
                    stroke="var(--color-stone)"
                    strokeWidth="0.6"
                    vectorEffect="non-scaling-stroke"
                  />
                </motion.svg>
              }
              seal={
                <motion.div
                  className="absolute top-[46%] left-1/2 -translate-x-1/2 -translate-y-1/2"
                  animate={
                    stage === "opening" ? { scale: 1.14, rotate: -16, opacity: 0 } : { scale: 1, rotate: 0, opacity: 1 }
                  }
                  transition={{ duration: duration.slow, ease: ease.inOutSoft }}
                  onAnimationComplete={() => {
                    if (stage === "opening") window.setTimeout(() => setStage("open"), 520);
                  }}
                >
                  <Seal size={76} label={tl.state.sealed} />
                </motion.div>
              }
            />
          </div>
          <div className="flex max-w-measure flex-col items-start gap-5">
            <p className="type-standfirst text-ink-soft">
              {interpolate(letter.type === "open_when" ? tl.reader.openWhenBody : tl.reader.unreadBody, {
                name: authorName,
              })}
            </p>
            <Button onClick={open} disabled={stage === "opening"}>
              {letter.type === "open_when" ? tl.reader.openWhen : tl.reader.open}
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------ author */

function AuthorView({
  letter,
  people,
  fallbackZone,
}: {
  letter: LetterDetail;
  people: People;
  fallbackZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tl = t.letters;
  const router = useRouter();
  const timeZone = useTimeZone(fallbackZone);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const partnerName = people.partner?.name ?? tl.state.someone;

  const status = (() => {
    switch (letter.phase) {
      case "draft":
      case "archived":
        return tl.reader.authorDraft;
      case "scheduled":
        return interpolate(tl.reader.authorScheduled, {
          name: partnerName,
          date: formatMoment(letter.publishAt, locale, timeZone),
        });
      case "locked":
        return interpolate(tl.reader.authorLocked, {
          name: partnerName,
          date: formatMoment(letter.unlockAt ?? letter.publishAt, locale, timeZone),
        });
      case "open":
        if (letter.readAt)
          return interpolate(tl.reader.authorOpened, {
            name: partnerName,
            date: formatDay(letter.readAt, locale, timeZone),
          });
        return letter.type === "open_when"
          ? interpolate(tl.reader.authorOpenWhen, { name: partnerName })
          : interpolate(tl.reader.authorNotOpened, { name: partnerName });
    }
  })();

  const remove = () =>
    startTransition(async () => {
      const result = await deleteLetter(letter.id);
      if (!result.ok) {
        toast.error(tl.errors[result.error]);
        return;
      }
      setConfirming(false);
      toast(tl.delete.done);
      router.push(lettersPath(locale, letter.phase === "draft" ? "drafts" : "sent"));
    });

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-5 border-l-2 border-stone pl-5 sm:flex-row sm:items-center sm:justify-between">
        <p className={cn("max-w-measure text-small", letter.phase === "draft" ? "text-ink-soft italic" : "text-ink")}>
          {status}
        </p>
        <div className="flex shrink-0 gap-3">
          <Button asChild variant="secondary" size="sm">
            <Link href={editLetterPath(locale, letter.id)}>{tl.reader.edit}</Link>
          </Button>
          <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>
            {tl.reader.delete}
          </Button>
        </div>
      </div>

      {letter.translation && !letter.translation.current ? (
        <p role="note" className="max-w-measure text-small text-danger">
          {interpolate(tl.reader.translationStale, { name: partnerName })}
        </p>
      ) : null}

      <LetterPaper letter={letter} people={people} fallbackZone={fallbackZone} />

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent title={tl.delete.title} description={tl.delete.body}>
          <DialogActions>
            <Button variant="quiet" onClick={() => setConfirming(false)}>
              {tl.delete.cancel}
            </Button>
            <Button variant="danger" onClick={remove} disabled={pending}>
              {tl.delete.confirm}
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ------------------------------------------------------------- paper */

function LetterPaper({
  letter,
  people,
  fallbackZone,
}: {
  letter: LetterDetail;
  people: People;
  fallbackZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tl = t.letters;
  const reduce = useReducedMotion();
  const timeZone = useTimeZone(fallbackZone);
  const [translated, setTranslated] = useState(false);
  const author = letter.mine ? people.me : people.partner;
  // No partner now: the letter was written by someone who has left.
  const authorName = author ? (author.name ?? tl.state.someone) : t.common.formerMember;
  const recipient = letter.mine ? people.partner : people.me;

  // The recipient only ever receives current translations; the author sees
  // a stale one only as a warning above, not as something to read.
  const translation = letter.translation?.current ? letter.translation : null;
  const showing = translated && translation ? translation : letter.original;
  const lang = translated && translation ? translation.locale : letter.sourceLocale;
  const occasion = categoryLabel(tl, letter.type, letter.category);

  return (
    <div className="flex flex-col gap-8 rounded-media bg-ivory px-6 py-10 shadow-[inset_0_0_0_1px_var(--color-line)] sm:px-12 sm:py-14 lg:px-16">
      <header className="flex flex-col gap-4">
        <p className="flex flex-wrap gap-x-4 gap-y-1 type-label text-ink-soft numerals-tabular">
          <span>{occasion ?? tl.types[letter.type]}</span>
          {letter.phase !== "draft" ? (
            <time dateTime={letter.publishAt}>{formatDay(letter.publishAt, locale, timeZone)}</time>
          ) : null}
          {letter.edited ? <span>{tl.state.edited}</span> : null}
        </p>
        {recipient ? (
          <p className="font-serif text-subheading text-ink-soft italic">
            {interpolate(tl.state.to, { name: recipient.name ?? tl.state.someone })}
          </p>
        ) : null}
        {translation ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              variant="quiet"
              size="sm"
              aria-pressed={translated}
              onClick={() => setTranslated((value) => !value)}
              className="min-h-11"
            >
              <Languages aria-hidden strokeWidth={1.5} />
              {translated ? tl.reader.readOriginal : tl.reader.readIn[translation.locale]}
            </Button>
            {translated ? (
              <span className="text-caption text-ink-soft">
                {interpolate(
                  translation.origin === "machine" ? tl.reader.translationChecked : tl.reader.translationByAuthor,
                  {
                    name: authorName,
                  },
                )}
              </span>
            ) : null}
          </div>
        ) : null}
      </header>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={lang}
          className="flex flex-col gap-8"
          initial={{ opacity: 0, y: reduce ? 0 : 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: duration.slow, ease: ease.outSoft }}
        >
          {showing.title ? (
            <h1 lang={lang} className="type-title text-ink">
              {showing.title}
            </h1>
          ) : null}
          <LetterText
            body={showing.body}
            lang={lang}
            signature={authorName}
            ink={author?.ink ?? 1}
            dropCap={letter.type !== "note"}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
