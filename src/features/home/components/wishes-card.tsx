"use client";

/**
 * What would help: from each person's latest check-in, what they want, need
 * or would like, cut short. Their mood beside their name. Leads to Check In,
 * where the whole of it is. Kept current by the mood card's subscription
 * (one per page): a new check-in re-reads Home.
 */
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { NEEDS } from "@/features/together/constants";
import { MoodIcon } from "@/features/together/components/mood-icon";
import { inkText, type People, type Person } from "@/features/together/components/people";
import type { CheckIn } from "@/features/together/types";
import { togetherPath } from "../paths";
import { CardTitle, LinkCard } from "./dashboard-card";

const wishOf = (entry: CheckIn, kind: (typeof NEEDS)[number]) =>
  kind === "want" ? entry.want : kind === "need" ? entry.need : entry.wouldLike;

export function WishesCard({ mine, partner, people }: { mine: CheckIn | null; partner: CheckIn | null; people: People }) {
  const { t, locale } = useI18n();
  const tw = t.home.wishes;
  const sides = [
    { person: people.me, entry: mine },
    ...(people.partner ? [{ person: people.partner, entry: partner }] : []),
  ];

  return (
    <LinkCard href={togetherPath(locale, "check-in")} label={tw.open} labelledBy="home-wishes" className="h-full">
      <div className="flex flex-col gap-2">
        <CardTitle id="home-wishes">{tw.title}</CardTitle>
        <p className="text-small text-ink-soft @max-xs:hidden">{tw.intro}</p>
      </div>
      {!mine && !partner ? (
        <p className="text-ink-soft italic">{tw.nobody}</p>
      ) : (
        <div className="flex flex-col gap-5 @xl:grid @xl:grid-cols-2 @xl:gap-8">
          {sides.map(({ person, entry }) => (
            <Wishes key={person.id} person={person} entry={entry} />
          ))}
        </div>
      )}
    </LinkCard>
  );
}

function Wishes({ person, entry }: { person: Person; entry: CheckIn | null }) {
  const { t } = useI18n();
  const wishes = entry ? NEEDS.flatMap((kind) => (wishOf(entry, kind) ? [kind] : [])) : [];
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className={cn("flex items-center gap-2 type-label", inkText[person.ink])}>
        {entry ? <MoodIcon mood={entry.mood} className="size-4" /> : null}
        {person.name}
        {entry ? <span className="sr-only">: {t.together.moods.labels[entry.mood]}</span> : null}
      </p>
      {entry && wishes.length ? (
        <dl className="flex flex-col gap-1.5">
          {wishes.map((kind) => (
            <div key={kind} className="flex min-w-0 items-baseline gap-3 @max-xs:flex-col @max-xs:gap-0">
              <dt className="w-24 shrink-0 text-caption text-ink-soft @max-xs:w-auto">{t.together.checkIn.needs[kind].short}</dt>
              <dd className="max-w-full min-w-0 truncate font-serif text-ink">{wishOf(entry, kind)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-small text-ink-soft italic">{entry ? t.home.wishes.none : "—"}</p>
      )}
    </div>
  );
}
