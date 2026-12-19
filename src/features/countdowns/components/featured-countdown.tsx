"use client";

/**
 * The countdown Home features, as a large card in its own colour: the days
 * set large, hours, minutes and seconds ticking beside them, then what it is
 * and when. On its day, under way or past, it says so in words instead.
 *
 * The whole card opens it for changing (a pointer anywhere on it); the
 * "Change" button is the way in for keyboards and screen readers, and
 * "New countdown" sits beside it.
 *
 * Sized by its widget (container units and queries): a small one keeps the
 * days, the title and "Change"; the hours, minutes and seconds, the note
 * and "New countdown" need a medium or large one.
 *
 * Its character: a fine crescent moon and stars in its colour in the upper
 * corner. The days, hours and minutes roll as they change (the seconds just
 * tick, so the card isn't always moving). In its last week the moon
 * brightens and a brass rule sets off the days; on the day itself the moon
 * gives way to a sun.
 */
import { Pencil, Plus, Repeat } from "lucide-react";
import { Ornament } from "@/components/brand/ornament";
import { RollingNumber } from "@/components/motion/rolling-number";
import { Button } from "@/components/ui/button";
import { countdown as remaining } from "@/features/home/time";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { CATEGORY_ICON } from "../constants";
import { countdownPhase } from "../time";
import type { CountdownView } from "../types";
import { accentStyle, relativeDay, whenText } from "./countdown-card";
import { CountdownIcon } from "./countdown-icon";

const pad = (value: number) => String(value).padStart(2, "0");

export function FeaturedCountdown({
  countdown,
  now,
  viewerZone,
  onEdit,
  onAdd,
}: {
  countdown: CountdownView;
  now: number;
  viewerZone: string;
  onEdit: () => void;
  onAdd: () => void;
}) {
  const { t, locale } = useI18n();
  const tc = t.countdowns;
  const phase = countdownPhase(countdown, now);
  const icon = countdown.icon ?? CATEGORY_ICON[countdown.category];
  const when = whenText(countdown, t, locale, viewerZone);
  const unit = (forms: { one: string; other: string }, value: number) =>
    new Intl.PluralRules(intlLocale[locale]).select(value) === "one" ? forms.one : forms.other;
  const left = remaining(Date.parse(countdown.startAt), now);
  const near = phase === "upcoming" && left.days < 7;
  const spoken = interpolate(tc.timer, {
    days: plural(tc.count.days, left.days, locale),
    hours: plural(tc.count.hours, left.hours, locale),
    minutes: plural(tc.count.minutes, left.minutes, locale),
    title: countdown.title,
  });

  return (
    <article
      style={accentStyle(countdown.accent)}
      data-countdown={countdown.id}
      data-phase={phase}
      data-near={near || undefined}
      onClick={onEdit}
      className={cn(
        "group relative isolate flex h-full cursor-pointer flex-col gap-[clamp(1rem,5cqi,1.5rem)] overflow-hidden rounded-media p-[clamp(1rem,6cqi,2rem)]",
        "bg-[color-mix(in_oklab,var(--accent)_9%,var(--color-ivory))]",
        "shadow-[0_1px_2px_rgb(60_40_30/0.06),0_18px_40px_-26px_rgb(60_40_30/0.5)] transition-shadow duration-300 hover:shadow-[0_1px_2px_rgb(60_40_30/0.08),0_26px_52px_-26px_rgb(60_40_30/0.55)]",
      )}
    >
      {/* A large faint drawing of the occasion, in the corner: decorative. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-6 -bottom-8 text-[var(--accent)] opacity-[0.08] [&_svg]:size-[clamp(8rem,45cqi,18rem)]"
      >
        <CountdownIcon icon={icon} />
      </span>
      <Ornament
        name={phase === "upcoming" ? "moon" : "sun"}
        className={cn(
          "absolute top-[clamp(0.5rem,3cqi,1.25rem)] right-[clamp(0.5rem,3cqi,1.25rem)] -z-10 size-[clamp(4.5rem,24cqi,9rem)] text-[var(--accent-ink)]",
          "transition-[rotate,opacity] duration-700 ease-out-soft group-hover:-rotate-6 motion-reduce:group-hover:rotate-0",
          near || phase !== "upcoming" ? "opacity-45" : "opacity-20 group-hover:opacity-30",
        )}
      />

      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--accent-ink)]">
        <CountdownIcon icon={icon} />
        <span className="type-label">{t.home.types[countdown.category]}</span>
        {countdown.main ? <span className="type-label text-ink-soft">· {t.home.mainBadge}</span> : null}
        {countdown.repeatsYearly ? (
          <span className="flex items-center gap-1 type-label text-ink-soft">
            <Repeat aria-hidden strokeWidth={1.5} className="size-3.5" />
            {tc.form.yearly}
          </span>
        ) : null}
      </p>

      {phase === "upcoming" ? (
        <div role="timer" aria-live="off" aria-label={spoken} className="flex flex-wrap items-end gap-x-7 gap-y-3">
          <p aria-hidden className="flex items-end gap-3">
            <span
              className={cn(
                "type-numeral text-[clamp(3.5rem,26cqi,10rem)] leading-none text-ink",
                near && "border-b border-gold pb-[0.06em]",
              )}
            >
              <RollingNumber value={left.days} />
            </span>
            <span className="pb-[0.2em] font-serif text-subheading text-ink-soft italic">
              {unit(tc.units.days, left.days)}
            </span>
          </p>
          <p aria-hidden className="flex items-end gap-4 pb-1 numerals-tabular @max-xs:hidden">
            {(
              [
                [left.hours, tc.units.hours, true],
                [left.minutes, tc.units.minutes, true],
                [left.seconds, tc.units.seconds, false],
              ] as const
            ).map(([value, forms, rolls], index) => (
              <span key={index} className="flex flex-col items-start gap-1">
                <span className="type-numeral text-[clamp(1.5rem,6cqi,2.5rem)] leading-none text-ink">
                  {rolls ? <RollingNumber value={value} minDigits={2} /> : pad(value)}
                </span>
                <span className="type-label text-ink-soft">{unit(forms, value)}</span>
              </span>
            ))}
          </p>
        </div>
      ) : (
        <p className="type-numeral text-[clamp(2.25rem,14cqi,6rem)] leading-none text-ink italic">
          {relativeDay(countdown, phase, now, t, locale)}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="type-standfirst text-ink">
          {phase === "upcoming" ? interpolate(tc.until, { title: countdown.title }) : countdown.title}
        </h2>
        <p className="text-small text-ink-soft">{when}</p>
        {countdown.description ? (
          <p className="line-clamp-3 max-w-measure text-small text-ink-soft @max-xs:hidden">{countdown.description}</p>
        ) : null}
      </div>

      <div className="relative mt-auto flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          aria-label={interpolate(tc.editLabel, { title: countdown.title })}
          onClick={(event) => {
            event.stopPropagation();
            onEdit();
          }}
        >
          <Pencil aria-hidden strokeWidth={1.5} />
          {tc.edit}
        </Button>
        <Button
          variant="quiet"
          size="sm"
          className="@max-xs:hidden"
          onClick={(event) => {
            event.stopPropagation();
            onAdd();
          }}
        >
          <Plus aria-hidden />
          {tc.add}
        </Button>
      </div>
    </article>
  );
}
