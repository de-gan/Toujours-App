"use client";

/**
 * Home's countdowns, as two widgets:
 * - FeaturedCountdownWidget: the featured one (the pinned one, else the next
 *   reunion, else the soonest), large, or the way to add the first;
 * - CountdownListWidget: the others, as cards in a grid that opens up as
 *   the widget widens (container queries).
 * Tapping any card opens it to change or delete.
 *
 * Each is shown from the server's data, which is re-read whenever either of
 * you creates, changes or deletes one (useLiveRefresh on events), so both
 * screens stay the same without a reload.
 */
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
/** Cards shown before "Show more". */
const SHOWN = 3;

type Props = {
  countdowns: CountdownView[];
  /** When they were read (ms): the first frame, so the markup hydrates. */
  checkedAt: number;
  spaceId: string;
  /** The viewer's saved zone, until the browser's is known. */
  timeZone: string | null;
};

/** What both widgets share: the clock, live updates, and the dialog to add or change one. */
function useCountdowns({ countdowns, checkedAt, spaceId, timeZone }: Props, channel: string) {
  const router = useRouter();
  const viewerZone = useTimeZone(timeZone);
  const now = useNow(1000, checkedAt);
  const [dialog, setDialog] = useState<{ key: number; countdown: CountdownView | null }>({ key: 0, countdown: null });
  const [open, setOpen] = useState(false);
  useLiveRefresh(
    channel,
    spaceId,
    TABLES,
    countdowns.map((countdown) => countdown.id),
  );

  const edit = (countdown: CountdownView | null) => {
    setDialog((current) => ({ key: current.key + 1, countdown }));
    setOpen(true);
  };

  const dialogElement = (
    <CountdownDialog
      key={dialog.key}
      open={open}
      onOpenChange={setOpen}
      countdown={dialog.countdown}
      defaultZone={viewerZone}
      defaultCategory={countdowns.some((countdown) => countdown.category === "reunion") ? "custom" : "reunion"}
      onSaved={() => router.refresh()}
    />
  );

  return { now, viewerZone, edit, dialog: dialogElement, featured: featuredCountdown(countdowns, now) };
}

export function FeaturedCountdownWidget(props: Props) {
  const { t } = useI18n();
  const tc = t.countdowns;
  const { now, viewerZone, edit, dialog, featured } = useCountdowns(props, "countdown-featured");

  return (
    <>
      {featured ? (
        <FeaturedCountdown
          countdown={featured}
          now={now}
          viewerZone={viewerZone}
          onEdit={() => edit(featured)}
          onAdd={() => edit(null)}
        />
      ) : (
        <div className="flex h-full min-h-56 flex-col justify-center rounded-media border border-dashed border-stone bg-ivory/50 p-[clamp(1rem,6cqi,2rem)]">
          <EmptyState
            title={tc.empty.title}
            body={tc.empty.body}
            action={<Button onClick={() => edit(null)}>{tc.empty.action}</Button>}
          />
        </div>
      )}
      {dialog}
    </>
  );
}

export function CountdownListWidget(props: Props) {
  const { t, locale } = useI18n();
  const tc = t.countdowns;
  const { now, viewerZone, edit, dialog, featured } = useCountdowns(props, "countdown-list");
  const [all, setAll] = useState(false);
  const others = props.countdowns.filter((countdown) => countdown !== featured);
  const hidden = others.length - SHOWN;

  return (
    <section aria-labelledby="home-countdowns" className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="home-countdowns" className="type-label text-ink-soft">
          {tc.title}
        </h2>
        <Button variant="quiet" size="sm" onClick={() => edit(null)}>
          <Plus aria-hidden />
          {tc.add}
        </Button>
      </div>
      {others.length ? (
        <>
          <ul aria-labelledby="home-countdowns" className="grid gap-4 @lg:grid-cols-2 @4xl:grid-cols-3">
            {others.map((countdown, index) => (
              <li key={countdown.id} className={cn(!all && index >= SHOWN && "hidden")}>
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
            <Button variant="quiet" size="sm" className="self-start" onClick={() => setAll(!all)}>
              {all ? t.home.countdownsFewer : plural(t.home.countdownsMore, hidden, locale)}
            </Button>
          ) : null}
        </>
      ) : (
        <p className="flex flex-1 items-center rounded-media border border-dashed border-stone p-[clamp(1rem,6cqi,2rem)] text-small text-ink-soft italic">
          {tc.othersEmpty}
        </p>
      )}
      {dialog}
    </section>
  );
}
