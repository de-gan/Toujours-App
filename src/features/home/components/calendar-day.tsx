"use client";

/**
 * The chosen day: everything on it, each with its details (kind, time and
 * place, description, who added it) and a way to change it: an event opens
 * its form, a letter or the presents open where they live, the anniversary
 * opens Settings. "Add event" adds one on this day.
 */
import Link from "next/link";
import { Clock, MapPin, Pencil, Plus, Repeat } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { letterPath } from "@/features/letters/paths";
import { surprisesPath } from "@/features/surprises/paths";
import type { People } from "@/features/together/components/people";
import { useI18n } from "@/i18n/client";
import type { Locale } from "@/i18n/config";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { Occurrence } from "../calendar";
import { settingsPath } from "../paths";
import type { EventView } from "../types";
import { useCalendarText } from "./calendar-text";

/** Where an item that isn't an event is opened: its letter, the presents, or the space's settings. */
export function occurrenceHref(o: Occurrence, locale: Locale): string | null {
  if (o.item.kind === "sealedLetter" || o.item.kind === "letterOut") return letterPath(locale, o.item.id);
  if (o.item.kind === "present") return surprisesPath(locale);
  if (o.item.kind === "anniversary") return `${settingsPath(locale)}#settings-space`;
  return null;
}

export function CalendarDay({
  ref,
  day,
  items,
  focused,
  people,
  onAdd,
  onEdit,
}: {
  ref?: Ref<HTMLElement>;
  day: string;
  items: Occurrence[];
  /** The occurrence to draw the eye to (chosen from Upcoming). */
  focused: string | null;
  people: People;
  onAdd: () => void;
  onEdit: (event: EventView) => void;
}) {
  const { t, locale } = useI18n();
  const tc = t.home.calendar;
  const text = useCalendarText(people);
  const heading = text.formatDay(day, { weekday: "long", day: "numeric", month: "long" });

  return (
    <section ref={ref} tabIndex={-1} aria-labelledby="calendar-day" className="flex scroll-mt-24 flex-col gap-4 outline-none">
      <div className="flex items-center justify-between gap-4">
        <h3 id="calendar-day" className="font-serif text-subheading text-ink first-letter:uppercase">
          {heading}
        </h3>
        <Button variant="secondary" size="sm" onClick={onAdd} aria-label={interpolate(tc.addOn, { date: heading })}>
          <Plus aria-hidden />
          {tc.add}
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="text-small text-ink-soft italic">{tc.selectedEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((o) => {
            const event = o.item.kind === "event" ? o.item.event : null;
            const href = occurrenceHref(o, locale);
            const link = href
              ? {
                  href,
                  label:
                    o.item.kind === "present"
                      ? tc.openPresents
                      : o.item.kind === "anniversary"
                        ? tc.openSettings
                        : tc.openLetter,
                }
              : null;
            const when = text.when(o);
            return (
              <li
                key={o.key}
                data-occurrence={o.key}
                className={cn(
                  "relative flex gap-3.5 rounded-media bg-paper/70 p-4 transition-shadow duration-500",
                  focused === o.key && "shadow-[inset_0_0_0_1.5px_var(--color-ink)]",
                )}
              >
                <span aria-hidden className="w-1 shrink-0 self-stretch rounded-full" style={{ background: o.color }} />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <p className="type-label text-ink-soft">{text.kind(o)}</p>
                  <h4 className="font-serif text-[1.125rem] leading-snug text-ink break-words">{text.title(o)}</h4>
                  <div className="flex flex-col gap-1 text-small text-ink-soft">
                    {when ? (
                      <span className="flex items-start gap-1.5">
                        <Clock aria-hidden strokeWidth={1.5} className="mt-0.5 size-3.5 shrink-0" />
                        {when}
                      </span>
                    ) : null}
                    {event?.location ? (
                      <span className="flex items-start gap-1.5 break-words">
                        <MapPin aria-hidden strokeWidth={1.5} className="mt-0.5 size-3.5 shrink-0" />
                        {event.location}
                      </span>
                    ) : null}
                    {event?.repeatsYearly ? (
                      <span className="flex items-center gap-1.5">
                        <Repeat aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0" />
                        {tc.yearly}
                      </span>
                    ) : null}
                  </div>
                  {event?.description ? (
                    <p className="text-small whitespace-pre-line break-words text-ink">{event.description}</p>
                  ) : null}
                  {event ? <p className="text-caption text-ink-soft">{text.addedBy(event.createdBy)}</p> : null}
                  {link ? (
                    <Link
                      href={link.href}
                      className="self-start text-small text-ink underline decoration-1 underline-offset-4 hover:text-brand"
                    >
                      {link.label}
                    </Link>
                  ) : null}
                </div>
                {event ? (
                  <Button
                    variant="quiet"
                    size="icon"
                    onClick={() => onEdit(event)}
                    aria-label={interpolate(tc.editLabel, { title: event.title })}
                    title={tc.edit}
                    className="-mt-2 -mr-2"
                  >
                    <Pencil aria-hidden strokeWidth={1.5} />
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
