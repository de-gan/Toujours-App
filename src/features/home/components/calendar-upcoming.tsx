"use client";

/**
 * Upcoming: the next few things on the calendar, soonest first, nothing
 * that is over. Each opens (onOpen): its day on the calendar, or the date
 * itself (UpcomingWidget decides); one that can't be opened is only shown.
 */
import { Repeat } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { People } from "@/features/together/components/people";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { Occurrence } from "../calendar";
import { UPCOMING_SHOWN } from "../constants";
import { useCalendarText } from "./calendar-text";

export function CalendarUpcoming({
  items,
  now,
  people,
  onOpen,
  canOpen = () => true,
}: {
  items: Occurrence[];
  now: number;
  people: People;
  onOpen: (occurrence: Occurrence) => void;
  canOpen?: (occurrence: Occurrence) => boolean;
}) {
  const { t } = useI18n();
  const tc = t.home.calendar;
  const text = useCalendarText(people);
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, UPCOMING_SHOWN);

  return (
    <div className="flex flex-col gap-3">
      {items.length === 0 ? (
        <p className="text-small text-ink-soft italic">{tc.upcomingEmpty}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {shown.map((o) => {
            const title = text.title(o);
            const yearly = o.item.kind === "anniversary" || (o.item.kind === "event" && o.item.event.repeatsYearly);
            return (
              <li key={o.key}>
                <Row
                  open={canOpen(o) ? () => onOpen(o) : null}
                  label={interpolate(tc.show, { title })}
                >
                  <span aria-hidden className="flex flex-col items-start">
                    <span className="type-numeral text-[1.75rem] leading-none text-ink">
                      {text.formatDay(o.firstDay, { day: "2-digit" })}
                    </span>
                    <span className="text-caption text-ink-soft">{text.formatDay(o.firstDay, { month: "short" })}</span>
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: o.color }} />
                      <span className="truncate font-serif text-body text-ink">{title}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-x-1.5 text-caption text-ink-soft">
                      <span className="font-semibold">{text.relative(o, now)}</span>
                      <span>· {text.kind(o)}</span>
                      {text.when(o) && text.when(o) !== tc.allDay ? <span>· {text.when(o)}</span> : null}
                      {yearly ? <Repeat aria-label={tc.yearly} strokeWidth={1.5} className="size-3" /> : null}
                    </span>
                  </span>
                </Row>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > UPCOMING_SHOWN ? (
        <Button variant="quiet" size="sm" onClick={() => setAll(!all)} className="self-start">
          {all ? tc.showLess : tc.showMore}
        </Button>
      ) : null}
    </div>
  );
}

const rowClass = "grid w-full grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-3.5 px-1 py-3 text-left";

/** A date: a button when it can be opened, otherwise just shown. */
function Row({ open, label, children }: { open: (() => void) | null; label: string; children: ReactNode }) {
  if (!open) return <div className={rowClass}>{children}</div>;
  return (
    <button
      type="button"
      onClick={open}
      aria-label={label}
      className={cn(
        rowClass,
        "cursor-pointer transition-colors duration-200 hover:bg-ivory/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink",
      )}
    >
      {children}
    </button>
  );
}
