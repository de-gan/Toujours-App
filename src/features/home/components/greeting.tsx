"use client";

/**
 * Home's opener: a greeting for the time of day where the viewer is, today's
 * date, and how long you have been together (from Settings), when that is
 * set: "52 days together with Marrya", or without the name if there is none.
 * On phones it is set smaller than other section openers, so the widgets
 * start sooner.
 */
import { TodayDate } from "@/components/layout/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { useNow } from "@/lib/use-now";
import { useTimeZone } from "@/lib/use-time-zone";
import { instantToZoned } from "../time";

const DAY_MS = 86_400_000;

function hourIn(zone: string, now: number): number {
  return Number(instantToZoned(new Date(now).toISOString(), zone).time.slice(0, 2));
}

export function Greeting({
  name,
  partnerName,
  timeZone,
  checkedAt,
  togetherSince,
  dayZone,
}: {
  name: string | null;
  partnerName: string | null;
  /** The viewer's saved zone, until the browser's is known. */
  timeZone: string | null;
  /** When the page was read (ms): the first frame, so the markup hydrates. */
  checkedAt: number;
  togetherSince: string | null;
  /** The space's calendar zone: "day N" turns over there. */
  dayZone: string;
}) {
  const { t, locale } = useI18n();
  const th = t.home;
  const zone = useTimeZone(timeZone);
  const now = useNow(60_000, checkedAt);

  const hour = hourIn(zone, now);
  const part = hour < 5 ? "night" : hour < 12 ? "morning" : hour < 18 ? "afternoon" : hour < 23 ? "evening" : "night";
  const text = interpolate(th.greeting[part], { name: name ?? "" }).replace(/,\s*( ?[?!])?$/, "$1");
  // "Good evening, Dennis" → two staggered lines; without a name, one.
  const comma = text.indexOf(", ");
  const title = name && comma > 0 ? [text.slice(0, comma + 1), text.slice(comma + 2)] : text;

  let standfirst: string | undefined;
  if (togetherSince) {
    const today = instantToZoned(new Date(now).toISOString(), dayZone).date;
    const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${togetherSince}T00:00:00Z`)) / DAY_MS) + 1;
    if (days >= 1)
      standfirst = partnerName
        ? interpolate(plural(th.daysTogetherWith, days, locale), { name: partnerName })
        : plural(th.daysTogether, days, locale);
  }

  return (
    <PageHeader
      context={<TodayDate style="long" className="min-w-0 text-left" />}
      contextClassName="lg:hidden"
      title={title}
      standfirst={standfirst}
      className="max-lg:gap-y-3 lg:gap-y-5"
      titleClassName="max-lg:text-[clamp(1.75rem,0.5rem+5.5vw,2.5rem)] max-lg:leading-[0.95] lg:text-[clamp(3.5rem,1rem+4.5vw,6rem)]"
    />
  );
}
