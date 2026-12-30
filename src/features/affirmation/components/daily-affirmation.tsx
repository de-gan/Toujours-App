"use client";

/**
 * Today's affirmation, on a card. The same for both of you: it changes at
 * midnight where the space keeps its calendar.
 *
 * Tapping the card turns it over to reveal another, for both of you: the
 * other screen turns too (useAffirmationLive). None comes back the same day,
 * and "Back to today's" returns you both to the day's own.
 */
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Ornament, Sparkle } from "@/components/brand/ornament";
import type { Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { affirmationNow, revealAnother, showDaily } from "../actions";
import { useAffirmationLive } from "../client/use-affirmation-live";
import type { AffirmationDay, AffirmationResult, AffirmationText } from "../types";

/** The text in the reader's language, or the other one if that's all there is. */
function textFor(entry: AffirmationText, locale: Locale): { text: string; lang: Locale } | null {
  const other: Locale = locale === "fr" ? "en" : "fr";
  const own = entry[locale];
  if (own) return { text: own, lang: locale };
  const fallback = entry[other];
  return fallback ? { text: fallback, lang: other } : null;
}

export function DailyAffirmation({
  initial,
  spaceId,
  meId,
  partnerName,
}: {
  initial: AffirmationDay;
  spaceId: string;
  meId: string;
  partnerName: string | null;
}) {
  const { t, locale } = useI18n();
  const ta = t.affirmation;
  const reduce = useReducedMotion();
  const [day, setDay] = useState(initial);
  // A new render from the server (a refresh, the other account) wins.
  const [fromServer, setFromServer] = useState(initial);
  if (initial !== fromServer) {
    setFromServer(initial);
    setDay(initial);
  }
  const [pending, startTransition] = useTransition();

  const apply = (result: AffirmationResult, quiet = false) => {
    if (result.ok) setDay(result.data);
    else if (!quiet) toast.error(ta.failed);
  };

  useAffirmationLive(spaceId, day.nextChangeAt, () => {
    void affirmationNow().then((result) => apply(result, true));
  });

  const turn = () => {
    if (pending) return;
    startTransition(async () => apply(await revealAnother(day.current.id)));
  };
  const back = () => {
    startTransition(async () => apply(await showDaily()));
  };

  const shown = textFor(day.current, locale);
  if (!shown) return null;
  const isDaily = day.current.id === day.daily.id;
  const turnedBy =
    !isDaily && day.changedBy
      ? day.changedBy === meId
        ? ta.turnedByYou
        : interpolate(ta.turnedBy, { name: partnerName ?? t.together.someone })
      : null;

  // Everything about the affirmation is on the card. The button that turns it
  // lies under the content, which lets taps through except on "Back".
  return (
    <div className="group relative h-full w-full [perspective:1400px]">
      <button
        type="button"
        onClick={turn}
        aria-label={ta.another}
        aria-describedby="home-affirmation-text"
        aria-busy={pending}
        className="absolute inset-0 cursor-pointer rounded-media focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={day.current.id}
          initial={reduce ? { opacity: 0 } : { rotateY: -90, opacity: 0.4 }}
          animate={reduce ? { opacity: 1 } : { rotateY: 0, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { rotateY: 90, opacity: 0.4 }}
          transition={{ duration: reduce ? duration.base : 0.32, ease: ease.outSoft }}
          // Velvet: the one deep surface on Home, with a brass sun in its corner.
          className="pointer-events-none relative isolate flex h-full min-h-[clamp(9rem,48cqi,15rem)] flex-col gap-[clamp(0.75rem,5cqi,1.5rem)] overflow-hidden rounded-media bg-velvet p-[clamp(1rem,6cqi,2rem)] text-on-velvet shadow-[0_1px_2px_rgb(60_40_30/0.1),0_18px_40px_-20px_rgb(76_26_38/0.55)] transition-shadow duration-300 [backface-visibility:hidden] group-hover:shadow-[0_1px_2px_rgb(60_40_30/0.12),0_24px_50px_-20px_rgb(76_26_38/0.6)]"
        >
          <Ornament
            name="sun"
            className="absolute -top-[24cqi] -right-[22cqi] -z-10 size-[clamp(9rem,58cqi,19rem)] text-velvet-accent opacity-20 transition-[rotate,opacity] duration-1000 ease-out-soft group-hover:rotate-[15deg] group-hover:opacity-35 motion-reduce:group-hover:rotate-0"
          />
          <h2 id="home-affirmation" className="type-label text-velvet-accent">
            {isDaily ? ta.title : ta.revealed}
          </h2>
          <div className="flex flex-1 flex-col justify-center gap-[clamp(0.75rem,4cqi,1.25rem)]">
            <blockquote
              id="home-affirmation-text"
              lang={shown.lang}
              className="type-quote text-balance text-on-velvet"
              // Sized by the widget it sits in, from a small square to a wide card.
              style={{ fontSize: "clamp(1.125rem, 6.5cqi, 2.25rem)" }}
            >
              {shown.text}
            </blockquote>
            <span aria-hidden className="flex items-center gap-2 text-caption text-velvet-accent @max-xs:hidden">
              <Sparkle className="size-2.5" />
              {ta.hint}
            </span>
          </div>
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-x-4 border-t border-on-velvet/15 pt-2",
              // A small widget keeps the note for screen readers only: no empty line for it.
              isDaily && "@max-xs:border-0 @max-xs:pt-0",
            )}
          >
            <p className={cn("text-caption text-on-velvet/80 @max-xs:sr-only", isDaily && "pt-1")}>{turnedBy ?? ta.note}</p>
            {isDaily ? null : (
              <button
                type="button"
                onClick={back}
                disabled={pending}
                className="pointer-events-auto -mr-2 min-h-11 cursor-pointer rounded-control px-2 text-left text-small font-semibold text-on-velvet underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-on-velvet disabled:opacity-60 @max-xs:-ml-2"
              >
                {ta.back}
              </button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
      <p className="sr-only" aria-live="polite">
        {shown.text}
      </p>
    </div>
  );
}
