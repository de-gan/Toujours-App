"use client";

/**
 * Home's countdowns: the featured one large (the pinned one, else the next
 * reunion, else the soonest), with `aside` beside it (today's affirmation),
 * then the others as cards: a row you swipe on a phone, a grid that opens
 * up on wider screens. Tapping any card opens it to change or delete.
 *
 * Shown from the server's data, which is re-read whenever either of you
 * creates, changes or deletes one (useLiveRefresh on events), so both
 * screens stay the same without a reload.
 */
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { plural } from "@/i18n/format";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { useNow } from "@/lib/use-now";
import { useTimeZone } from "@/lib/use-time-zone";
import { cn } from "@/lib/utils";
import { featuredCountdown } from "../time";
import type { CountdownView } from "../types";
import { CountdownCard } from "./countdown-card";
import { CountdownDialog } from "./countdown-dialog";
import { FeaturedCountdown } from "./featured-countdown";

const TABLES = ["events"] as const;
/** Cards shown before "Show more" on wider screens (a phone swipes through all). */
const SHOWN = 3;

export function Countdowns({
  countdowns,
  checkedAt,
  spaceId,
  timeZone,
  aside,
}: {
  countdowns: CountdownView[];
  /** When they were read (ms): the first frame, so the markup hydrates. */
  checkedAt: number;
  spaceId: string;
  /** The viewer's saved zone, until the browser's is known. */
  timeZone: string | null;
  /** Shown beside the featured countdown. */
  aside?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const tc = t.countdowns;
  const router = useRouter();
  const viewerZone = useTimeZone(timeZone);
  const now = useNow(1000, checkedAt);
  const [dialog, setDialog] = useState<{ key: number; countdown: CountdownView | null }>({ key: 0, countdown: null });
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  useLiveRefresh(
    "countdowns",
    spaceId,
    TABLES,
    countdowns.map((countdown) => countdown.id),
  );

  const edit = (countdown: CountdownView | null) => {
    setDialog((current) => ({ key: current.key + 1, countdown }));
    setOpen(true);
  };

  const featured = featuredCountdown(countdowns, now);
  const others = countdowns.filter((countdown) => countdown !== featured);
  const hidden = others.length - SHOWN;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-7">
          {featured ? (
            <FeaturedCountdown
              countdown={featured}
              now={now}
              viewerZone={viewerZone}
              onEdit={() => edit(featured)}
              onAdd={() => edit(null)}
            />
          ) : (
            <div className="flex h-full min-h-72 flex-col justify-center rounded-media border border-dashed border-stone bg-ivory/50 p-6 sm:p-10">
              <EmptyState
                title={tc.empty.title}
                body={tc.empty.body}
                action={<Button onClick={() => edit(null)}>{tc.empty.action}</Button>}
              />
            </div>
          )}
        </div>
        {aside ? <div className="lg:col-span-5">{aside}</div> : null}
      </div>

      {others.length ? (
        <div className="flex flex-col gap-4">
          <ul
            aria-label={tc.title}
            className="-mx-gutter flex snap-x snap-mandatory gap-4 overflow-x-auto px-gutter pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3"
          >
            {others.map((countdown, index) => (
              <li
                key={countdown.id}
                className={cn("w-[78%] shrink-0 snap-start sm:w-auto", !all && index >= SHOWN && "sm:hidden")}
              >
                <CountdownCard
                  countdown={countdown}
                  now={now}
                  viewerZone={viewerZone}
                  onEdit={() => edit(countdown)}
                  className="h-full"
                />
              </li>
            ))}
          </ul>
          {hidden > 0 ? (
            <Button variant="quiet" size="sm" className="hidden self-start sm:inline-flex" onClick={() => setAll(!all)}>
              {all ? t.home.countdownsFewer : plural(t.home.countdownsMore, hidden, locale)}
            </Button>
          ) : null}
        </div>
      ) : null}

      <CountdownDialog
        key={dialog.key}
        open={open}
        onOpenChange={setOpen}
        countdown={dialog.countdown}
        defaultZone={viewerZone}
        defaultCategory={countdowns.some((countdown) => countdown.category === "reunion") ? "custom" : "reunion"}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}
