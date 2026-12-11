"use client";

/**
 * Mood history: one lane for each of you (small multiples), time across,
 * brighter moods higher. The lanes carry identity — each is named — so the
 * partner inks only echo it (they are too close to tell apart by colour
 * alone). Every entry is also listed as text below the chart.
 *
 * Marks: a 2px line through the entries, 8px dots with a 2px surface ring;
 * a private entry (yours only) is a hollow dot. Hover or focus a dot for
 * the mood, the time and the note.
 */
import { useState } from "react";
import type { PartnerInk } from "@/components/brand/partner-ink";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { MOOD_LIFT } from "../constants";
import type { MoodEntry } from "../types";

const DAY_MS = 86_400_000;
const inkVar: Record<PartnerInk, string> = { 1: "var(--color-ink-1)", 2: "var(--color-ink-2)" };

export type Lane = { id: string; name: string; ink: PartnerInk };

export function MoodChart({
  entries,
  lanes,
  days,
  until,
  timeZone,
}: {
  entries: MoodEntry[];
  lanes: Lane[];
  days: number;
  until: number;
  timeZone: string;
}) {
  const { t, locale } = useI18n();
  const tm = t.together.moods;
  const from = until - days * DAY_MS;
  const [active, setActive] = useState<string | null>(null);

  const x = (iso: string) => Math.min(100, Math.max(0, ((Date.parse(iso) - from) / (until - from)) * 100));
  const y = (entry: MoodEntry) => (1 - MOOD_LIFT[entry.mood]) * 100;
  const ticks = [from, from + (until - from) / 2, until];

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="sr-only">{interpolate(tm.chartLabel, { days })}</figcaption>
      <div className="flex flex-col gap-5">
        {lanes.map((lane) => {
          const points = entries
            .filter((entry) => entry.userId === lane.id)
            .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
          return (
            <div key={lane.id} className="grid grid-cols-[5.5rem_1fr] items-stretch gap-3 sm:grid-cols-[7rem_1fr]">
              <div className="flex flex-col justify-between py-0.5">
                <span className="truncate text-small font-medium text-ink">{lane.name}</span>
                <span aria-hidden className="flex flex-col text-[0.6875rem] leading-tight text-ink-soft">
                  <span>{tm.brighter}</span>
                  <span>{tm.heavier}</span>
                </span>
              </div>
              <div className="relative h-24 rounded-control bg-ivory">
                {/* Recessive midline. */}
                <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
                {points.length > 1 ? (
                  <svg
                    aria-hidden
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-2 size-[calc(100%-1rem)] overflow-visible"
                  >
                    <polyline
                      points={points.map((entry) => `${x(entry.createdAt)},${y(entry)}`).join(" ")}
                      fill="none"
                      stroke={inkVar[lane.ink]}
                      strokeOpacity={0.55}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                ) : null}
                <div className="absolute inset-2">
                  {points.map((entry) => {
                    const label = `${t.together.moods.labels[entry.mood]}, ${formatDate(entry.createdAt, locale, "short", timeZone)} ${formatDate(entry.createdAt, locale, "time", timeZone)}`;
                    const isActive = active === entry.id;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        aria-label={label}
                        onMouseEnter={() => setActive(entry.id)}
                        onMouseLeave={() => setActive((value) => (value === entry.id ? null : value))}
                        onFocus={() => setActive(entry.id)}
                        onBlur={() => setActive((value) => (value === entry.id ? null : value))}
                        style={{ left: `${x(entry.createdAt)}%`, top: `${y(entry)}%` }}
                        // 24px hit target around an 8px mark.
                        className="group absolute grid size-6 -translate-x-1/2 -translate-y-1/2 cursor-default place-items-center rounded-full focus-visible:outline-none"
                      >
                        <span
                          className={cn(
                            "block size-2.5 rounded-full ring-2 ring-ivory transition-transform duration-200 group-focus-visible:scale-150 group-hover:scale-150",
                          )}
                          style={
                            entry.visibility === "private"
                              ? {
                                  backgroundColor: "var(--color-ivory)",
                                  boxShadow: `inset 0 0 0 2px ${inkVar[lane.ink]}`,
                                }
                              : { backgroundColor: inkVar[lane.ink] }
                          }
                        />
                        {isActive ? (
                          <span
                            role="tooltip"
                            className={cn(
                              "pointer-events-none absolute bottom-full z-10 mb-2 flex w-max max-w-56 flex-col gap-0.5 rounded-control bg-ink px-3 py-2 text-left text-caption text-paper shadow-float",
                              x(entry.createdAt) > 70
                                ? "right-0"
                                : x(entry.createdAt) < 30
                                  ? "left-0"
                                  : "left-1/2 -translate-x-1/2",
                            )}
                          >
                            <span className="font-semibold">{t.together.moods.labels[entry.mood]}</span>
                            <span className="text-paper/80 numerals-tabular">
                              {formatDate(entry.createdAt, locale, "short", timeZone)},{" "}
                              {formatDate(entry.createdAt, locale, "time", timeZone)}
                            </span>
                            {entry.note ? <span className="line-clamp-3 text-paper/90">{entry.note}</span> : null}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div
        aria-hidden
        className="ml-[calc(5.5rem+0.75rem)] flex justify-between text-caption text-ink-soft numerals-tabular sm:ml-[calc(7rem+0.75rem)]"
      >
        {ticks.map((tick) => (
          <span key={tick}>{formatDate(new Date(tick), locale, "short", timeZone)}</span>
        ))}
      </div>
    </figure>
  );
}
