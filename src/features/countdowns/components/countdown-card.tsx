"use client";

/**
 * One countdown, in two sizes, for use anywhere in the app:
 * - "feature": the days set large with hours, minutes and seconds ticking,
 *   for the countdown that comes next;
 * - "card": compact, for the others.
 *
 * Its day is the calendar day where it happens (its time zone), so both of
 * you read the same "in 3 days" or "today"; the ticking counts to the same
 * instant everywhere. When it is today, under way or past, it says so in
 * words instead of counting.
 *
 * `now` comes from the parent's clock (useNow), so every card agrees.
 */
import { Pencil } from "lucide-react";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { countdown as remaining, zoneCity } from "@/features/home/time";
import { intlLocale, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { formatDate, interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { CATEGORY_ICON } from "../constants";
import { countdownPhase, daysToGo, daysUntil, type CountdownPhase } from "../time";
import type { CountdownView } from "../types";
import { CountdownIcon } from "./countdown-icon";

const pad = (value: number) => String(value).padStart(2, "0");

/** "Tomorrow", "12 days to go", "Today", "Happening now, until …", "3 days ago". */
export function relativeDay(
  countdown: CountdownView,
  phase: CountdownPhase,
  now: number,
  t: Dictionary,
  locale: Locale,
): string {
  const tc = t.countdowns;
  const days = daysUntil(countdown.startAt, countdown.timeZone, now);
  switch (phase) {
    case "upcoming":
      return days === 1 ? tc.tomorrow : plural(tc.daysLeft, daysToGo(countdown.startAt, now), locale);
    case "today":
      return tc.today;
    case "ongoing":
      return countdown.endAt
        ? interpolate(tc.ongoingUntil, { date: formatDate(countdown.endAt, locale, "day", countdown.timeZone) })
        : tc.ongoing;
    case "past":
      return days === -1 ? tc.yesterday : plural(tc.daysAgo, -days, locale);
  }
}

/** Its day (and time, in its city) where it happens, and the viewer's own time when that differs. */
export function whenText(countdown: CountdownView, t: Dictionary, locale: Locale, viewerZone: string): string {
  const tc = t.countdowns;
  const zone = countdown.timeZone;
  const day = formatDate(countdown.startAt, locale, "day", zone);
  if (countdown.allDay) return day;
  const time = formatDate(countdown.startAt, locale, "time", zone);
  const where = interpolate(tc.when, { date: day, time: interpolate(tc.inCity, { time, city: zoneCity(zone) }) });
  const viewerDay = formatDate(countdown.startAt, locale, "day", viewerZone);
  const viewerTime = formatDate(countdown.startAt, locale, "time", viewerZone);
  if (viewerDay === day && viewerTime === time) return where;
  const yours = viewerDay === day ? viewerTime : `${formatDate(countdown.startAt, locale, "short", viewerZone)}, ${viewerTime}`;
  return `${where} · ${interpolate(tc.forYou, { time: yours })}`;
}

/** The accent as CSS variables; theme-aware mixes keep text readable in both themes. */
export function accentStyle(accent: string | null): CSSProperties {
  const base = accent ?? "var(--color-brand)";
  return {
    "--accent": base,
    "--accent-ink": `color-mix(in oklab, ${base} 72%, var(--color-ink))`,
    "--accent-wash": `color-mix(in oklab, ${base} 14%, transparent)`,
  } as CSSProperties;
}

export function CountdownCard({
  countdown,
  now,
  viewerZone,
  variant = "card",
  onEdit,
  headingLevel = 3,
  className,
}: {
  countdown: CountdownView;
  now: number;
  viewerZone: string;
  variant?: "feature" | "card";
  onEdit?: () => void;
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const tc = t.countdowns;
  const phase = countdownPhase(countdown, now);
  const icon = countdown.icon ?? CATEGORY_ICON[countdown.category];
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const when = whenText(countdown, t, locale, viewerZone);
  const relative = relativeDay(countdown, phase, now, t, locale);
  const edit = onEdit ? (
    <Button
      variant="quiet"
      size={variant === "feature" ? "sm" : "icon"}
      onClick={(event) => {
        event.stopPropagation();
        onEdit();
      }}
      aria-label={interpolate(tc.editLabel, { title: countdown.title })}
      className={variant === "feature" ? "-ml-1" : "-mr-2"}
    >
      <Pencil aria-hidden strokeWidth={1.5} />
      {variant === "feature" ? tc.edit : null}
    </Button>
  ) : null;

  if (variant === "card") {
    return (
      <article
        style={accentStyle(countdown.accent)}
        className={cn(
          "relative flex h-full flex-col gap-3 rounded-media bg-ivory p-5 pl-6 shadow-[inset_3px_0_0_var(--accent)]",
          onEdit &&
            "cursor-pointer transition-[box-shadow,translate] duration-300 ease-out-soft hover:-translate-y-0.5 hover:shadow-[inset_3px_0_0_var(--accent),0_18px_36px_-26px_rgb(60_40_30/0.5)] motion-reduce:hover:translate-y-0",
          phase === "past" && "opacity-70",
          className,
        )}
        data-countdown={countdown.id}
        data-phase={phase}
        // The whole card opens it for a pointer; the button is the way in for keyboards and screen readers.
        onClick={onEdit}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--accent-wash)] text-[var(--accent-ink)]">
            <CountdownIcon icon={icon} />
          </span>
          {edit}
        </div>
        <Heading className="font-serif text-subheading text-ink">{countdown.title}</Heading>
        <p className="text-small font-semibold text-[var(--accent-ink)]">{relative}</p>
        <p className="text-caption text-ink-soft">{when}</p>
        {countdown.description ? <p className="line-clamp-2 text-small text-ink-soft">{countdown.description}</p> : null}
      </article>
    );
  }

  // feature
  const heading = (
    <Heading className="type-standfirst text-ink">
      {phase === "upcoming" ? interpolate(tc.until, { title: countdown.title }) : countdown.title}
    </Heading>
  );
  const details = (
    <div className="flex flex-col gap-1.5">
      <p className="text-small text-ink-soft">{when}</p>
      {countdown.description ? <p className="max-w-measure text-small text-ink-soft">{countdown.description}</p> : null}
    </div>
  );
  const mark = (
    <span className="flex items-center gap-2 text-[var(--accent-ink)]">
      <CountdownIcon icon={icon} />
      <span className="type-label">{t.home.types[countdown.category]}</span>
    </span>
  );

  if (phase !== "upcoming") {
    return (
      <article
        style={accentStyle(countdown.accent)}
        className={cn("flex flex-col items-start gap-4", className)}
        data-countdown={countdown.id}
        data-phase={phase}
      >
        {mark}
        <p className="type-numeral text-[clamp(4rem,2.8rem+6vw,8rem)] text-ink italic">{relative}</p>
        {heading}
        {details}
        {phase === "past" ? <p className="text-caption text-ink-soft">{tc.pastNote}</p> : null}
        {edit}
      </article>
    );
  }

  const left = remaining(Date.parse(countdown.startAt), now);
  // Screen readers get a sentence that changes once a minute, not every second.
  const spoken = interpolate(tc.timer, {
    days: plural(tc.count.days, left.days, locale),
    hours: plural(tc.count.hours, left.hours, locale),
    minutes: plural(tc.count.minutes, left.minutes, locale),
    title: countdown.title,
  });
  const unit = (forms: { one: string; other: string }, value: number) =>
    new Intl.PluralRules(intlLocale[locale]).select(value) === "one" ? forms.one : forms.other;

  return (
    <article
      style={accentStyle(countdown.accent)}
      className={cn("flex flex-col items-start gap-5", className)}
      data-countdown={countdown.id}
      data-phase={phase}
    >
      {mark}
      <div role="timer" aria-live="off" aria-label={spoken} className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <p aria-hidden className="flex items-end gap-3">
          <span className="type-numeral text-[clamp(6.5rem,4rem+11vw,13rem)] text-ink">{left.days}</span>
          <span className="pb-[0.6em] font-serif text-subheading text-ink-soft italic">
            {unit(tc.units.days, left.days)}
          </span>
        </p>
        <p aria-hidden className="flex items-end gap-5 pb-[0.55em] numerals-tabular">
          {(
            [
              [left.hours, tc.units.hours],
              [left.minutes, tc.units.minutes],
              [left.seconds, tc.units.seconds],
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
        {heading}
        {details}
      </div>
      {edit}
    </article>
  );
}
