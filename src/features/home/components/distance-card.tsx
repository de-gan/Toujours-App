"use client";

/**
 * The distance between you, on Home: the number (in the space's unit, the
 * other beside it), and an arc from one city to the other, each in its
 * person's ink with the time there. A city is a centre, set by
 * hand or by the iPhone (IphoneCity), here, on Together or in Settings; the partner's city and
 * the distance arrive only while you both share (get_together_distance).
 * Nothing is shown that either of you hasn't set.
 *
 * In a small widget: the number and the time between you only (container
 * query); the cities and changing yours are in the medium size and Together.
 */
import { MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { DistanceUnit } from "@/features/settings/constants";
import { useMinute } from "@/features/together/client/use-minute";
import { CityDialog, KM_TO_MI, clock, offsetMinutes } from "@/features/together/components/distance-strip";
import { inkText, inkVar, type People, type Person } from "@/features/together/components/people";
import type { DistanceView } from "@/features/together/types";
import { useI18n } from "@/i18n/client";
import { formatNumber, interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { CardTitle, cardSurface } from "./dashboard-card";

export function DistanceCard({ distance, people, unit }: { distance: DistanceView; people: People; unit: DistanceUnit }) {
  const { t, locale } = useI18n();
  const td = t.together.distance;
  const th = t.home.distance;
  const router = useRouter();
  const now = useMinute();
  const [open, setOpen] = useState(false);

  const partner: Person = people.partner ?? { id: "", name: t.together.someone, ink: 2 };
  const mine = distance.mine;
  const theirs = distance.partner;
  const km = mine?.sharing && theirs?.sharing && theirs.label && theirs.km !== null ? theirs.km : null;

  const km_ = (value: number) => interpolate(td.km, { value: formatNumber(value, locale) });
  const mi = (value: number) => interpolate(td.mi, { value: formatNumber(Math.round(value * KM_TO_MI), locale) });
  const main = km === null ? null : unit === "mi" ? mi(km) : km_(km);
  const other = km === null ? null : interpolate(th.other, { value: unit === "mi" ? km_(km) : mi(km) });

  let gap: string | null = null;
  if (km !== null && now !== null && mine?.timezone && theirs?.timezone) {
    const a = offsetMinutes(mine.timezone, now);
    const b = offsetMinutes(theirs.timezone, now);
    if (a !== null && b !== null) {
      const diff = b - a;
      gap =
        diff === 0
          ? td.timeApart.same
          : interpolate(diff > 0 ? td.timeApart.ahead : td.timeApart.behind, {
              name: partner.name,
              hours: `${formatNumber(Math.abs(diff) / 60, locale)} h`,
            });
    }
  }

  return (
    <section aria-labelledby="home-distance" className={cn(cardSurface, "h-full")}>
      <CardTitle id="home-distance">{th.title}</CardTitle>

      {km !== null && mine && theirs ? (
        <>
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="type-numeral text-[clamp(2.25rem,14cqi,3.75rem)] leading-none text-ink">{main}</span>
            <span className="text-caption text-ink-soft">{other}</span>
          </p>
          {/* The arc between you, a dot at each end in each person's ink: decorative. */}
          <svg aria-hidden viewBox="0 0 300 64" preserveAspectRatio="none" className="h-14 w-full overflow-visible @max-xs:hidden">
            <path
              d="M 8 56 Q 150 -28 292 56"
              fill="none"
              stroke="var(--color-stone)"
              strokeWidth="1.5"
              strokeDasharray="3 6"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <circle cx="8" cy="56" r="5" fill={inkVar[people.me.ink]} />
            <circle cx="292" cy="56" r="5" fill={inkVar[partner.ink]} />
          </svg>
          <div className="-mt-3 grid grid-cols-2 gap-4 @max-xs:hidden">
            <End person={people.me} label={mine.label} zone={mine.timezone} now={now} />
            <End person={partner} label={theirs.label ?? ""} zone={theirs.timezone} now={now} align="end" />
          </div>
          <p className="text-caption text-ink-soft">{km < 25 ? td.near : gap}</p>
        </>
      ) : (
        <p className="flex max-w-measure items-start gap-3 text-ink-soft">
          <MapPin aria-hidden strokeWidth={1.5} className="mt-1 size-4 shrink-0" />
          {!mine ? th.setup : !mine.sharing ? td.notSharing : interpolate(td.waitingPartner, { name: partner.name })}
        </p>
      )}

      <Button
        variant={mine ? "quiet" : "secondary"}
        size="sm"
        className={cn("mt-auto max-w-full self-start @max-xs:h-auto @max-xs:min-h-10 @max-xs:px-2 @max-xs:whitespace-normal @max-xs:[&_svg]:hidden", mine && "-ml-1 @max-xs:hidden")}
        onClick={() => setOpen(true)}
      >
        <MapPin aria-hidden strokeWidth={1.5} />
        {mine ? th.open : td.set}
      </Button>

      <CityDialog
        open={open}
        onOpenChange={setOpen}
        mine={mine}
        partnerName={partner.name}
        onChanged={(message) => {
          if (message) toast(message);
          router.refresh();
        }}
      />
    </section>
  );
}

/** One end of the arc: whose it is, the city, and the time there. */
function End({
  person,
  label,
  zone,
  now,
  align = "start",
}: {
  person: Person;
  label: string;
  zone: string | null;
  now: number | null;
  align?: "start" | "end";
}) {
  const { locale } = useI18n();
  const time = now !== null ? clock(zone, now, locale) : null;
  return (
    <p className={cn("flex min-w-0 flex-col gap-0.5", align === "end" && "items-end text-right")}>
      <span className={cn("type-label", inkText[person.ink])}>{person.name}</span>
      <span className="font-serif text-ink break-words">{label}</span>
      {time ? <span className="text-caption text-ink-soft numerals-tabular">{time}</span> : null}
    </p>
  );
}
