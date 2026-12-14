"use client";

/**
 * The month: a Sunday-to-Saturday grid of days. Today is marked, the chosen
 * day is outlined, and a day with something on it is tinted and carries
 * small marks: dots on phones, the first titles on wider screens. One Tab
 * stop: the arrow keys move between days (Page Up/Down change month).
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { addDays, addMonths, monthOf, type Occurrence } from "../calendar";
import { CELL_LABELS } from "../constants";
import { dayAsDate, useCalendarText } from "./calendar-text";
import type { People } from "@/features/together/components/people";

/** A Sunday, to name the days of the week from. */
const SUNDAY = "2023-01-01";
const DOTS = 3;

export function CalendarMonth({
  month,
  days,
  byDay,
  today,
  selected,
  people,
  onMonth,
  onSelect,
  onPick,
}: {
  /** "YYYY-MM" shown. */
  month: string;
  /** The grid's days, whole weeks. */
  days: string[];
  byDay: Map<string, Occurrence[]>;
  today: string;
  selected: string;
  people: People;
  onMonth: (month: string) => void;
  /** Move the choice to a day (keys, or a day with events). */
  onSelect: (day: string) => void;
  /** A day clicked: chooses it, and offers to add an event if it is empty. */
  onPick: (day: string) => void;
}) {
  const { t, locale } = useI18n();
  const tc = t.home.calendar;
  const { title, formatDay } = useCalendarText(people);
  const reduce = useReducedMotion();
  const gridRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // After a key moves the choice, keep the focus on the chosen day.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${selected}"]`)?.focus();
  }, [selected, month]);

  const heading = formatDay(`${month}-01`, { month: "long", year: "numeric" });
  const isCurrent = month === monthOf(today);
  // Focusable: the chosen day if it is on this grid, else the 1st.
  const focusable = days.includes(selected) ? selected : `${month}-01`;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const from = focusable;
    let next: string | null = null;
    if (event.key in steps) next = addDays(from, steps[event.key]);
    else if (event.key === "Home") next = addDays(from, -dayAsDate(from).getUTCDay());
    else if (event.key === "End") next = addDays(from, 6 - dayAsDate(from).getUTCDay());
    else if (event.key === "PageUp" || event.key === "PageDown") {
      const target = addMonths(monthOf(from), event.key === "PageUp" ? -1 : 1);
      const day = Math.min(Number(from.slice(8)), new Date(Date.UTC(+target.slice(0, 4), +target.slice(5), 0)).getUTCDate());
      next = `${target}-${String(day).padStart(2, "0")}`;
    }
    if (!next) return;
    event.preventDefault();
    moved.current = true;
    if (monthOf(next) !== month) onMonth(monthOf(next));
    onSelect(next);
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div className="flex items-center justify-between gap-2 pl-1 sm:gap-4 sm:pl-0">
        <h3 aria-live="polite" className="min-w-0 truncate font-serif text-subheading text-ink first-letter:uppercase sm:text-[1.5rem]">
          {heading}
        </h3>
        <div className="flex shrink-0 items-center sm:gap-1">
          <Button
            variant="quiet"
            size="sm"
            onClick={() => {
              onMonth(monthOf(today));
              onSelect(today);
            }}
            disabled={isCurrent && selected === today}
            className="sm:mr-2"
          >
            {tc.today}
          </Button>
          <Button variant="quiet" size="icon" aria-label={tc.previous} onClick={() => onMonth(addMonths(month, -1))}>
            <ChevronLeft aria-hidden strokeWidth={1.5} />
          </Button>
          <Button variant="quiet" size="icon" aria-label={tc.next} onClick={() => onMonth(addMonths(month, 1))}>
            <ChevronRight aria-hidden strokeWidth={1.5} />
          </Button>
        </div>
      </div>

      <div aria-hidden className="grid grid-cols-7 text-center">
        {Array.from({ length: 7 }, (_, index) => {
          const day = addDays(SUNDAY, index);
          return (
            <span key={day} className="type-label text-ink-soft">
              <span className="sm:hidden">{formatDay(day, { weekday: "narrow" })}</span>
              <span className="hidden sm:inline">{formatDay(day, { weekday: "short" })}</span>
            </span>
          );
        })}
      </div>

      <motion.div
        key={month}
        ref={gridRef}
        role="group"
        aria-label={heading}
        onKeyDown={onKeyDown}
        initial={reduce ? false : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration.base, ease: ease.outSoft }}
        className="grid grid-cols-7 gap-0.5 sm:gap-1"
      >
        {days.map((day) => {
          const items = byDay.get(day) ?? [];
          const inMonth = monthOf(day) === month;
          const isToday = day === today;
          const isSelected = day === selected;
          const date = formatDay(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              tabIndex={day === focusable ? 0 : -1}
              aria-label={interpolate(items.length ? plural(tc.day, items.length, locale) : tc.dayEmpty, { date })}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              onClick={() => onPick(day)}
              className={cn(
                "group relative flex h-12 min-w-0 cursor-pointer flex-col items-center gap-1 rounded-control px-0.5 pt-1 text-left transition-[background-color,box-shadow] duration-200 ease-out-soft sm:h-[5.25rem] sm:items-stretch sm:px-1.5 sm:pt-1.5",
                "hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink",
                items.length > 0 && "bg-paper/55",
                isSelected && "bg-paper shadow-[inset_0_0_0_1.5px_var(--color-ink)]",
                !inMonth && "opacity-45",
              )}
            >
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full text-small numerals-tabular",
                  isToday ? "bg-primary font-semibold text-on-primary" : inMonth ? "text-ink" : "text-ink-soft",
                )}
              >
                {Number(day.slice(8))}
              </span>

              {items.length > 0 ? (
                <>
                  <span aria-hidden className="flex gap-0.5 sm:hidden">
                    {items.slice(0, DOTS).map((o) => (
                      <span key={o.key} className="size-1.5 rounded-full" style={{ background: o.color }} />
                    ))}
                  </span>
                  <span aria-hidden className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                    {items.slice(0, CELL_LABELS).map((o) => (
                      <span
                        key={o.key}
                        className="truncate rounded-[2px] border-l-2 px-1 py-px text-[0.6875rem] leading-snug text-ink"
                        style={{
                          borderColor: o.color,
                          background: `color-mix(in oklab, ${o.color} 14%, transparent)`,
                        }}
                      >
                        {title(o)}
                      </span>
                    ))}
                    {items.length > CELL_LABELS ? (
                      <span className="px-1 text-[0.6875rem] leading-snug text-ink-soft">
                        {interpolate(tc.more, { count: items.length - CELL_LABELS })}
                      </span>
                    ) : null}
                  </span>
                </>
              ) : null}
            </button>
          );
        })}
      </motion.div>
    </div>
  );
}
