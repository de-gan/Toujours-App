"use client";

/**
 * How you both are: each person's latest check-in (mood, its note, when),
 * side by side in their own ink. Your half is a button: it opens the quick
 * check-in (a mood and a few words) and shows the new mood at once. Your
 * partner's half is theirs to change, so it only shows. The arrow leads to
 * Check In on Together, with the history and what would help.
 *
 * Moods start afresh each day (on the viewer's calendar day): once the day
 * has turned, a half says no mood yet today and shows the last one, small,
 * with its date.
 *
 * In a small widget only your half shows (container query).
 *
 * Kept current while open: a check-in by either of you re-reads Home
 * (Realtime on mood_checkins, which the database filters by RLS). Each of
 * you can only record your own (RLS on insert), so neither overwrites the
 * other.
 */
import { ArrowUpRight, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { cn } from "@/lib/utils";
import { useTogetherTable } from "@/features/together/client/use-together-live";
import {
  CheckInDialog,
  LastMood,
  checkInTime,
  useCheckedInToday,
  useLatestCheckIn,
} from "@/features/together/components/check-in";
import { MoodIcon } from "@/features/together/components/mood-icon";
import { inkText, type People, type Person } from "@/features/together/components/people";
import type { CheckIn } from "@/features/together/types";
import { togetherPath } from "../paths";
import { CardTitle, cardSurface } from "./dashboard-card";

export function MoodCard({
  mine,
  partner,
  people,
  spaceId,
  timeZone,
  checkedAt,
}: {
  mine: CheckIn | null;
  partner: CheckIn | null;
  people: People;
  spaceId: string;
  timeZone: string | null;
  /** When the server read the page (ms): the first frame of the day check. */
  checkedAt: number;
}) {
  const { t, locale } = useI18n();
  const tm = t.home.moods;
  const zone = useTimeZone(timeZone);
  const [latest, setSaved] = useLatestCheckIn(mine);
  const [open, setOpen] = useState(false);
  useTogetherTable("checkins", spaceId, "mood_checkins", [latest?.id, partner?.id].filter((id): id is string => !!id));
  const mineToday = useCheckedInToday(latest, zone, checkedAt);
  const partnerToday = useCheckedInToday(partner, zone, checkedAt);
  const moodName = mineToday && latest ? t.together.moods.labels[latest.mood] : null;

  return (
    <section aria-labelledby="home-moods" className={cn(cardSurface, "group h-full")}>
      <CardTitle id="home-moods">{tm.title}</CardTitle>
      <Link
        href={togetherPath(locale, "check-in")}
        aria-label={tm.open}
        className="absolute top-[calc(var(--card-pad)-0.75rem)] right-[calc(var(--card-pad)-0.75rem)] grid size-11 place-items-center rounded-full text-ink-soft transition-[color,translate] duration-300 hover:translate-x-0.5 hover:-translate-y-0.5 hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
      >
        <ArrowUpRight aria-hidden strokeWidth={1.5} className="size-5" />
      </Link>
      <div className="grid gap-6 @md:grid-cols-2 @md:gap-8">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label={moodName ? interpolate(tm.changeLabel, { mood: moodName }) : tm.chooseLabel}
          className="group/mine relative -my-2 -mr-2 cursor-pointer rounded-r-media py-2 pr-2 text-left transition-colors duration-200 hover:bg-paper/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Side
            person={people.me}
            entry={latest}
            today={mineToday}
            empty={latest ? tm.notToday : tm.notYet}
            zone={zone}
          >
            <span className="mt-1 inline-flex items-center gap-1.5 text-small font-semibold text-brand">
              {mineToday ? (
                <Pencil aria-hidden strokeWidth={1.75} className="size-3.5" />
              ) : (
                <Plus aria-hidden strokeWidth={1.75} className="size-4" />
              )}
              <span className="underline-offset-4 group-hover/mine:underline">{mineToday ? tm.change : tm.choose}</span>
            </span>
          </Side>
        </button>
        {people.partner ? (
          // A small widget has room for yours only.
          <Side
            className="@max-xs:hidden"
            person={people.partner}
            entry={partner}
            today={partnerToday}
            empty={interpolate(partner ? tm.partnerNotToday : tm.partnerNotYet, { name: people.partner.name })}
            zone={zone}
          />
        ) : null}
      </div>
      <CheckInDialog
        open={open}
        onOpenChange={setOpen}
        partnerName={people.partner?.name ?? t.together.someone}
        onSaved={setSaved}
        quick
      />
    </section>
  );
}

/** One person's half: today's mood, or (once the day has turned) the last one, small. */
function Side({
  person,
  entry,
  today,
  empty,
  zone,
  className,
  children,
}: {
  person: Person;
  entry: CheckIn | null;
  today: boolean;
  empty: string;
  zone: string;
  className?: string;
  children?: ReactNode;
}) {
  const { t, locale } = useI18n();
  return (
    <span className={cn("flex min-w-0 flex-col gap-2 border-l border-line pl-4", className)}>
      <span className={cn("type-label", inkText[person.ink])}>{person.name}</span>
      {entry && today ? (
        <>
          <span className="flex items-center gap-2.5 font-serif text-[clamp(1.375rem,8cqi,1.75rem)] leading-tight text-ink">
            <MoodMark id={entry.id} className={inkText[person.ink]}>
              <MoodIcon mood={entry.mood} className="size-6" />
            </MoodMark>
            {t.together.moods.labels[entry.mood]}
          </span>
          {entry.note ? <span className="line-clamp-2 text-small break-words text-ink-soft">{entry.note}</span> : null}
          <time dateTime={entry.createdAt} className="text-caption text-ink-soft" suppressHydrationWarning>
            {checkInTime(entry.createdAt, locale, zone)}
          </time>
        </>
      ) : (
        <>
          <span className="text-ink-soft italic">{empty}</span>
          {entry ? <LastMood entry={entry} zone={zone} ink={person.ink} /> : null}
        </>
      )}
      {children}
    </span>
  );
}

/**
 * A new mood arrives with a small, warm turn: the mark grows in from a tilt
 * and settles (only when it changes, never on first show; a plain fade with
 * reduced motion).
 */
function MoodMark({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <span className={cn("grid size-6 shrink-0 place-items-center", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={id}
          className="col-start-1 row-start-1 inline-grid"
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -24 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: reduce ? 1 : 0.6 }}
          transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 340, damping: 17, mass: 0.8 }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
