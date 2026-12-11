"use client";

/**
 * The reunion countdown: days large, then hours, minutes and seconds. It
 * counts to an instant, so both of you see the same numbers wherever you
 * are; the date is written where the reunion happens (its time zone), with
 * the viewer's own time beside it when that differs.
 *
 * Time moves on the client. The server's check time is the first snapshot,
 * so the markup hydrates without a mismatch and then ticks every second.
 * Once the reunion starts, the same component shows "Together" (until the
 * last day, if one is set), then the invitation to set the next one.
 */
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate, plural } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { countdown, reunionPhase, zoneCity } from "../time";
import type { EventView } from "../types";
import { EventDialog } from "./event-dialog";

const SECOND = 1000;
const subscribe = (onChange: () => void) => {
  const id = window.setInterval(onChange, SECOND);
  return () => window.clearInterval(id);
};
const currentSecond = () => Math.floor(Date.now() / SECOND) * SECOND;

const pad = (value: number) => String(value).padStart(2, "0");

export function ReunionCountdown({
  reunion,
  checkedAt,
  timeZone,
}: {
  reunion: EventView | null;
  checkedAt: number;
  /** The viewer's saved zone, until the browser's is known. */
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tr = t.home.reunion;
  const viewerZone = useTimeZone(timeZone);
  const now = useSyncExternalStore(subscribe, currentSecond, () => checkedAt);
  const [dialog, setDialog] = useState(0);
  const [open, setOpen] = useState(false);
  const edit = () => {
    setDialog((n) => n + 1);
    setOpen(true);
  };

  const phase = reunion ? reunionPhase(reunion, now) : "past";
  const dialogElement = (
    <EventDialog
      key={dialog}
      open={open}
      onOpenChange={setOpen}
      reunion
      event={phase === "past" ? null : reunion}
      defaultZone={viewerZone}
    />
  );

  if (!reunion || phase === "past") {
    return (
      <div className="flex max-w-measure flex-col items-start gap-3">
        <h2 className="type-display text-ink">{tr.emptyTitle}</h2>
        <p className="text-ink-soft">{tr.emptyBody}</p>
        <div className="pt-4">
          <Button onClick={edit}>{tr.set}</Button>
        </div>
        {dialogElement}
      </div>
    );
  }

  const zone = reunion.timeZone;
  const day = formatDate(reunion.startAt, locale, "day", zone);
  const time = formatDate(reunion.startAt, locale, "time", zone);
  const where = reunion.allDay
    ? day
    : `${interpolate(tr.when, { date: day, time: interpolate(tr.inCity, { time, city: zoneCity(zone) }) })}`;
  const sameClock =
    reunion.allDay ||
    (formatDate(reunion.startAt, locale, "time", viewerZone) === time &&
      formatDate(reunion.startAt, locale, "day", viewerZone) === day);
  const yours = sameClock
    ? null
    : interpolate(tr.forYou, {
        time:
          formatDate(reunion.startAt, locale, "day", viewerZone) === day
            ? formatDate(reunion.startAt, locale, "time", viewerZone)
            : `${formatDate(reunion.startAt, locale, "short", viewerZone)}, ${formatDate(reunion.startAt, locale, "time", viewerZone)}`,
      });
  const details = [where, reunion.place, yours].filter(Boolean).join(" · ");

  if (phase === "together") {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="type-numeral text-[clamp(4.5rem,3rem+7vw,9rem)] text-ink italic">{tr.together}</p>
        {reunion.endAt ? (
          <p className="type-standfirst text-ink-soft">
            {interpolate(tr.togetherUntil, { date: formatDate(reunion.endAt, locale, "day", zone) })}
          </p>
        ) : null}
        {reunion.place ? <p className="text-small text-ink-soft">{reunion.place}</p> : null}
        <Button variant="quiet" size="sm" onClick={edit}>
          {tr.change}
        </Button>
        {dialogElement}
      </div>
    );
  }

  const left = countdown(Date.parse(reunion.startAt), now);
  // Screen readers get a sentence that changes once a minute, not every second.
  const spoken = interpolate(tr.timer, {
    days: plural(tr.count.days, left.days, locale),
    hours: plural(tr.count.hours, left.hours, locale),
    minutes: plural(tr.count.minutes, left.minutes, locale),
  });
  const unit = (forms: { one: string; other: string }, value: number) =>
    new Intl.PluralRules(intlLocale[locale]).select(value) === "one" ? forms.one : forms.other;

  return (
    <div className="flex flex-col items-start gap-5">
      <div role="timer" aria-live="off" aria-label={spoken} className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <p aria-hidden className="flex items-end gap-3">
          <span className="type-numeral text-[clamp(6.5rem,4rem+11vw,13rem)] text-ink">{left.days}</span>
          <span className="pb-[0.6em] font-serif text-subheading text-ink-soft italic">
            {unit(tr.units.days, left.days)}
          </span>
        </p>
        <p aria-hidden className="flex items-end gap-5 pb-[0.55em] numerals-tabular">
          {(
            [
              [left.hours, tr.units.hours],
              [left.minutes, tr.units.minutes],
              [left.seconds, tr.units.seconds],
            ] as const
          ).map(([value, forms], index) => (
            <span key={index} className="flex flex-col items-start gap-1">
              <span className="type-numeral text-[clamp(2.25rem,1.8rem+1.8vw,3.25rem)] text-ink">{pad(value)}</span>
              <span className="type-label text-ink-soft">{unit(forms, value)}</span>
            </span>
          ))}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <p className="type-standfirst text-ink">{tr.until}</p>
        <p className="text-small text-ink-soft">{details}</p>
      </div>
      <Button variant="quiet" size="sm" onClick={edit} className="-ml-1">
        {tr.change}
      </Button>
      {dialogElement}
    </div>
  );
}
