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
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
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

  return (
    <div className="flex h-full flex-col items-start gap-[clamp(0.75rem,4cqi,1.25rem)]">
      <h2 id="home-affirmation" className="type-label text-gold-text">
        {isDaily ? ta.title : ta.revealed}
      </h2>
      <div className="w-full flex-1 [perspective:1400px]">
        <button
          type="button"
          onClick={turn}
          aria-label={ta.another}
          aria-describedby="home-affirmation-text"
          aria-busy={pending}
          className="group block h-full w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={day.current.id}
              initial={reduce ? { opacity: 0 } : { rotateY: -90, opacity: 0.4 }}
              animate={reduce ? { opacity: 1 } : { rotateY: 0, opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { rotateY: 90, opacity: 0.4 }}
              transition={{ duration: reduce ? duration.base : 0.32, ease: ease.outSoft }}
              // Velvet: the one deep surface on Home, with a brass sun in its corner.
              className="relative isolate flex h-full min-h-[clamp(7rem,40cqi,12rem)] flex-col justify-center gap-[clamp(0.75rem,5cqi,1.5rem)] overflow-hidden rounded-media bg-velvet p-[clamp(1rem,8cqi,2.5rem)] text-on-velvet shadow-[0_1px_2px_rgb(60_40_30/0.1),0_18px_40px_-20px_rgb(76_26_38/0.55)] transition-shadow duration-300 [backface-visibility:hidden] group-hover:shadow-[0_1px_2px_rgb(60_40_30/0.12),0_24px_50px_-20px_rgb(76_26_38/0.6)]"
            >
              <Ornament
                name="sun"
                className="absolute -top-[24cqi] -right-[22cqi] -z-10 size-[clamp(9rem,58cqi,19rem)] text-velvet-accent opacity-20 transition-[rotate,opacity] duration-1000 ease-out-soft group-hover:rotate-[15deg] group-hover:opacity-35 motion-reduce:group-hover:rotate-0"
              />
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
            </motion.div>
          </AnimatePresence>
        </button>
      </div>
      <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-1">
        <p className="text-caption text-ink-soft @max-xs:sr-only" aria-live="polite">
          {turnedBy ?? ta.note}
        </p>
        {isDaily ? null : (
          <Button variant="quiet" size="sm" onClick={back} disabled={pending} className="-ml-1">
            {ta.back}
          </Button>
        )}
      </div>
    </div>
  );
}
