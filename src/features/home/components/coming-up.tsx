"use client";

/**
 * Coming up: the dates ahead (shown where they happen), sealed letters to
 * you, your letters on their way, and presents that unlock, soonest first.
 * Only what you are allowed to know reaches this list: a sealed letter is an
 * envelope and a date, a wrapped present its tag and a date.
 */
import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { letterPath } from "@/features/letters/paths";
import { surprisesPath } from "@/features/surprises/paths";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { zoneCity } from "../time";
import type { ComingItem, EventView } from "../types";
import { EventDialog } from "./event-dialog";

/** A small date set as type: the day large, the month beside it. */
function DateBlock({ at, zone }: { at: string; zone: string }) {
  const { locale } = useI18n();
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(intlLocale[locale], { ...options, timeZone: zone }).format(new Date(at));
  return (
    <time dateTime={at} className="flex w-16 flex-col items-start gap-1" aria-hidden>
      <span className="type-numeral text-[2.75rem] text-ink">{part({ day: "2-digit" })}</span>
      <span className="type-label text-ink-soft">{part({ month: "short" })}</span>
    </time>
  );
}

export function ComingUp({
  items,
  checkedAt,
  timeZone,
}: {
  items: ComingItem[];
  /** When the list was read (ms): a date that started by then is under way. */
  checkedAt: number;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tc = t.home.coming;
  const zone = useTimeZone(timeZone);
  const someone = t.surprises.partner;
  const [dialog, setDialog] = useState<{ key: number; event: EventView | null }>({ key: 0, event: null });
  const [open, setOpen] = useState(false);
  const edit = (event: EventView | null) => {
    setDialog((current) => ({ key: current.key + 1, event }));
    setOpen(true);
  };

  const whenText = (at: string, itemZone: string, allDay = false) =>
    [
      formatDate(at, locale, "day", itemZone),
      allDay
        ? tc.allDay
        : interpolate(t.home.reunion.inCity, {
            time: formatDate(at, locale, "time", itemZone),
            city: zoneCity(itemZone),
          }),
    ].join(" · ");

  const row = (item: ComingItem) => {
    switch (item.kind) {
      case "event": {
        const event = item.event;
        const ongoing = Date.parse(event.startAt) <= checkedAt && event.endAt;
        const title = event.type === "reunion" ? t.home.types.reunion : event.title;
        return {
          zone: event.timeZone,
          title,
          meta: [
            event.type === "reunion" || event.type === "custom" ? null : t.home.types[event.type],
            ongoing && event.endAt
              ? interpolate(tc.ongoing, { date: formatDate(event.endAt, locale, "day", event.timeZone) })
              : whenText(event.startAt, event.timeZone, event.allDay),
          ]
            .filter(Boolean)
            .join(" · "),
          action: (
            <Button variant="quiet" size="sm" onClick={() => edit(event)} aria-label={`${tc.change}: ${title}`}>
              {tc.change}
            </Button>
          ),
        };
      }
      case "sealedLetter":
        return {
          zone,
          title: interpolate(tc.sealedLetter, { name: item.authorName ?? someone }),
          meta: whenText(item.at, zone),
          href: letterPath(locale, item.id),
        };
      case "letterOut":
        return {
          zone,
          title: interpolate(tc.letterOut, { name: item.recipientName ?? someone }),
          meta: whenText(item.at, zone),
          href: letterPath(locale, item.id),
        };
      case "present":
        return {
          zone,
          title: item.label ? interpolate(tc.presentNamed, { label: item.label }) : tc.present,
          meta: whenText(item.at, zone),
          href: surprisesPath(locale),
        };
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {items.length === 0 ? (
        <p className="font-serif text-subheading text-ink-soft italic">{tc.empty}</p>
      ) : (
        <ul className="max-w-content divide-y divide-line border-y border-line">
          {items.map((item) => {
            const view = row(item);
            const text = (
              <span className="flex min-w-0 flex-col gap-1">
                <span className="font-serif text-subheading text-ink">{view.title}</span>
                <span className="text-small text-ink-soft">{view.meta}</span>
              </span>
            );
            return (
              <li
                key={`${item.kind}-${item.kind === "event" ? item.event.id : item.id}`}
                className="grid grid-cols-[auto_1fr_auto] items-center gap-x-6 py-5"
              >
                <DateBlock at={item.at} zone={view.zone} />
                {"href" in view && view.href ? (
                  <Link href={view.href} className="hover:underline hover:underline-offset-[6px]">
                    {text}
                  </Link>
                ) : (
                  text
                )}
                {"action" in view ? view.action : <span />}
              </li>
            );
          })}
        </ul>
      )}
      <Button variant="secondary" size="sm" onClick={() => edit(null)} className="self-start">
        <Plus aria-hidden />
        {tc.add}
      </Button>
      <EventDialog
        key={dialog.key}
        open={open}
        onOpenChange={setOpen}
        reunion={dialog.event?.type === "reunion"}
        event={dialog.event}
        defaultZone={zone}
      />
    </div>
  );
}
