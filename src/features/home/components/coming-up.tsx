"use client";

/**
 * Coming up: what lies ahead, soonest first, one entry per occasion. The
 * countdowns, the dates you've set (yearly ones at their next occurrence),
 * your anniversary from "Together since", sealed letters to you, your letters
 * on their way, and presents that unlock. Each row opens what it stands for:
 * a countdown or a date to change it, a letter, the presents, or Settings
 * for the anniversary. Only what you are allowed to know reaches this list.
 *
 * Re-read when either of you changes a date (Realtime on events).
 */
import Link from "next/link";
import { Plus, Repeat } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CountdownDialog } from "@/features/countdowns/components/countdown-dialog";
import { daysUntil } from "@/features/countdowns/time";
import type { CountdownView } from "@/features/countdowns/types";
import { letterPath } from "@/features/letters/paths";
import { surprisesPath } from "@/features/surprises/paths";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate, plural } from "@/i18n/format";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { useNow } from "@/lib/use-now";
import { useTimeZone } from "@/lib/use-time-zone";
import { cn } from "@/lib/utils";
import { COMING_UP_SHOWN } from "../constants";
import { settingsPath } from "../paths";
import { zoneCity } from "../time";
import type { ComingItem, EventView } from "../types";
import { EventDialog } from "./event-dialog";

const TABLES = ["events"] as const;

/** A small date set as type: the day large, the month beside it. */
function DateBlock({ at, zone }: { at: string; zone: string }) {
  const { locale } = useI18n();
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(intlLocale[locale], { ...options, timeZone: zone }).format(new Date(at));
  return (
    <time dateTime={at} className="flex w-14 flex-col items-start gap-1 sm:w-16" aria-hidden>
      <span className="type-numeral text-[2.5rem] leading-none text-ink sm:text-[2.75rem]">{part({ day: "2-digit" })}</span>
      <span className="type-label text-ink-soft">{part({ month: "short" })}</span>
    </time>
  );
}

type Row = {
  key: string;
  at: string;
  zone: string;
  title: string;
  meta: string;
  yearly?: boolean;
  open: { href: string } | { onOpen: () => void; label: string };
};

export function ComingUp({
  items,
  checkedAt,
  timeZone,
  spaceId,
}: {
  items: ComingItem[];
  /** When the list was read (ms): the first frame, so the markup hydrates. */
  checkedAt: number;
  timeZone: string | null;
  spaceId: string;
}) {
  const { t, locale } = useI18n();
  const tc = t.home.coming;
  const router = useRouter();
  const zone = useTimeZone(timeZone);
  const now = useNow(60_000, checkedAt);
  const someone = t.surprises.partner;
  const [all, setAll] = useState(false);
  const [dialog, setDialog] = useState<
    { key: number; kind: "event"; event: EventView | null } | { key: number; kind: "countdown"; countdown: CountdownView }
  >({ key: 0, kind: "event", event: null });
  const [open, setOpen] = useState(false);
  useLiveRefresh(
    "coming-up",
    spaceId,
    TABLES,
    items.flatMap((item) =>
      item.kind === "event" ? [item.event.id] : item.kind === "countdown" ? [item.countdown.id] : [],
    ),
  );

  const editEvent = (event: EventView | null) => {
    setDialog((current) => ({ key: current.key + 1, kind: "event", event }));
    setOpen(true);
  };
  const editCountdown = (countdown: CountdownView) => {
    setDialog((current) => ({ key: current.key + 1, kind: "countdown", countdown }));
    setOpen(true);
  };

  const when = (at: string, itemZone: string, allDay = false) =>
    [
      formatDate(at, locale, "day", itemZone),
      allDay
        ? null
        : interpolate(t.countdowns.inCity, { time: formatDate(at, locale, "time", itemZone), city: zoneCity(itemZone) }),
    ]
      .filter(Boolean)
      .join(" · ");

  const rowOf = (item: ComingItem): Row => {
    switch (item.kind) {
      case "countdown": {
        const c = item.countdown;
        return {
          key: `countdown-${c.id}`,
          at: c.startAt,
          zone: c.timeZone,
          title: c.title,
          meta: [tc.countdown, when(c.startAt, c.timeZone, c.allDay)].join(" · "),
          yearly: c.repeatsYearly,
          open: { onOpen: () => editCountdown(c), label: `${tc.change}: ${c.title}` },
        };
      }
      case "event": {
        const e = item.event;
        const ongoing = Date.parse(e.startAt) <= now && e.endAt;
        return {
          key: `event-${e.id}`,
          at: e.startAt,
          zone: e.timeZone,
          title: e.title,
          meta: [
            e.type === "custom" ? null : t.home.types[e.type],
            ongoing && e.endAt
              ? interpolate(tc.ongoing, { date: formatDate(e.endAt, locale, "day", e.timeZone) })
              : when(e.startAt, e.timeZone, e.allDay),
          ]
            .filter(Boolean)
            .join(" · "),
          yearly: e.repeatsYearly,
          open: { onOpen: () => editEvent(e), label: `${tc.change}: ${e.title}` },
        };
      }
      case "anniversary":
        return {
          key: "anniversary",
          at: item.at,
          zone: item.zone,
          title: tc.anniversary,
          meta: [plural(tc.anniversaryYears, item.years, locale), formatDate(item.at, locale, "day", item.zone)].join(" · "),
          yearly: true,
          open: { href: `${settingsPath(locale)}#settings-space` },
        };
      case "sealedLetter":
        return {
          key: `sealed-${item.id}`,
          at: item.at,
          zone,
          title: interpolate(tc.sealedLetter, { name: item.authorName ?? someone }),
          meta: when(item.at, zone),
          open: { href: letterPath(locale, item.id) },
        };
      case "letterOut":
        return {
          key: `out-${item.id}`,
          at: item.at,
          zone,
          title: interpolate(tc.letterOut, { name: item.recipientName ?? someone }),
          meta: when(item.at, zone),
          open: { href: letterPath(locale, item.id) },
        };
      case "present":
        return {
          key: `present-${item.id}`,
          at: item.at,
          zone,
          title: item.label ? interpolate(tc.presentNamed, { label: item.label }) : tc.present,
          meta: when(item.at, zone),
          open: { href: surprisesPath(locale) },
        };
    }
  };

  const relative = (row: Row) => {
    const days = daysUntil(row.at, row.zone, now);
    if (days <= 0) return t.countdowns.today;
    if (days === 1) return t.countdowns.tomorrow;
    return plural(t.countdowns.daysLeft, days, locale);
  };

  const rows = items.map(rowOf);
  const shown = all ? rows : rows.slice(0, COMING_UP_SHOWN);

  return (
    <div className="flex flex-col gap-6">
      {rows.length === 0 ? (
        <p className="font-serif text-subheading text-ink-soft italic">{tc.empty}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {shown.map((row) => {
            const text = (
              <span className="flex min-w-0 flex-col gap-1">
                <span className="font-serif text-subheading text-ink">{row.title}</span>
                <span className="flex flex-wrap items-center gap-x-2 text-small text-ink-soft">
                  <span className="font-semibold text-ink-soft sm:hidden">{relative(row)} ·</span>
                  {row.meta}
                  {row.yearly ? (
                    <span className="inline-flex items-center gap-1">
                      · <Repeat aria-hidden strokeWidth={1.5} className="size-3.5" />
                      {tc.yearly}
                    </span>
                  ) : null}
                </span>
              </span>
            );
            const stretch =
              "text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-control focus-visible:after:outline-2 focus-visible:after:outline-ink";
            return (
              <li
                key={row.key}
                className="group relative grid grid-cols-[auto_minmax(0,1fr)] items-center sm:grid-cols-[auto_minmax(0,1fr)_auto] gap-x-5 py-5 transition-colors duration-200 hover:bg-ivory/60 sm:gap-x-8 sm:px-3"
              >
                <DateBlock at={row.at} zone={row.zone} />
                {"href" in row.open ? (
                  <Link href={row.open.href} className={stretch}>
                    {text}
                  </Link>
                ) : (
                  <button type="button" onClick={row.open.onOpen} aria-label={row.open.label} className={cn(stretch, "cursor-pointer")}>
                    {text}
                  </button>
                )}
                <span className="hidden text-right text-caption text-ink-soft sm:block">{relative(row)}</span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        {rows.length > COMING_UP_SHOWN ? (
          <Button variant="quiet" size="sm" onClick={() => setAll(!all)}>
            {all ? tc.showLess : tc.showMore}
          </Button>
        ) : null}
        <Button variant="secondary" size="sm" onClick={() => editEvent(null)}>
          <Plus aria-hidden />
          {tc.add}
        </Button>
      </div>
      {dialog.kind === "event" ? (
        <EventDialog key={dialog.key} open={open} onOpenChange={setOpen} event={dialog.event} defaultZone={zone} />
      ) : (
        <CountdownDialog
          key={dialog.key}
          open={open}
          onOpenChange={setOpen}
          countdown={dialog.countdown}
          defaultZone={zone}
          onSaved={() => router.refresh()}
        />
      )}
    </div>
  );
}
