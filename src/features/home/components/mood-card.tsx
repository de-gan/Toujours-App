"use client";

/**
 * How you both are: each person's latest check-in (mood, its note, when),
 * side by side in their own ink. Leads to Check In on Together. Nothing is
 * assumed: someone who hasn't checked in is shown as such.
 *
 * Kept current while open: a check-in by either of you re-reads Home
 * (Realtime on mood_checkins, which the database filters by RLS).
 */
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { cn } from "@/lib/utils";
import { useTogetherTable } from "@/features/together/client/use-together-live";
import { checkInTime } from "@/features/together/components/check-in";
import { MoodIcon } from "@/features/together/components/mood-icon";
import { inkText, type People, type Person } from "@/features/together/components/people";
import type { CheckIn } from "@/features/together/types";
import { togetherPath } from "../paths";
import { CardTitle, LinkCard } from "./dashboard-card";

export function MoodCard({
  mine,
  partner,
  people,
  spaceId,
  timeZone,
}: {
  mine: CheckIn | null;
  partner: CheckIn | null;
  people: People;
  spaceId: string;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tm = t.home.moods;
  useTogetherTable("checkins", spaceId, "mood_checkins", [mine?.id, partner?.id].filter((id): id is string => !!id));

  return (
    <LinkCard href={togetherPath(locale, "check-in")} label={tm.open} labelledBy="home-moods" className="h-full">
      <CardTitle id="home-moods">{tm.title}</CardTitle>
      <div className="grid gap-6 sm:grid-cols-2 sm:gap-8">
        <Side person={people.me} entry={mine} empty={tm.notYet} timeZone={timeZone} />
        {people.partner ? (
          <Side
            person={people.partner}
            entry={partner}
            empty={interpolate(tm.partnerNotYet, { name: people.partner.name })}
            timeZone={timeZone}
          />
        ) : null}
      </div>
      <p className="mt-auto text-small font-semibold text-brand">{mine ? tm.again : tm.checkIn}</p>
    </LinkCard>
  );
}

function Side({
  person,
  entry,
  empty,
  timeZone,
}: {
  person: Person;
  entry: CheckIn | null;
  empty: string;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const zone = useTimeZone(timeZone);
  return (
    <div className="flex min-w-0 flex-col gap-2 border-l border-line pl-4">
      <p className={cn("type-label", inkText[person.ink])}>{person.name}</p>
      {entry ? (
        <>
          <p className="flex items-center gap-2.5 font-serif text-[1.75rem] leading-tight text-ink">
            <MoodIcon mood={entry.mood} className={cn("size-6 shrink-0", inkText[person.ink])} />
            {t.together.moods.labels[entry.mood]}
          </p>
          {entry.note ? <p className="line-clamp-2 text-small break-words text-ink-soft">{entry.note}</p> : null}
          <p className="text-caption text-ink-soft" suppressHydrationWarning>
            {checkInTime(entry.createdAt, locale, zone)}
          </p>
        </>
      ) : (
        <>
          <p className="text-ink-soft italic">{empty}</p>
        </>
      )}
    </div>
  );
}
