"use client";

/**
 * The countdowns of the space: the next one large, the others as cards
 * (recently past ones last, marked as past), and a way to add more.
 *
 * Shown from the server's data, which is re-read whenever either of you
 * creates, changes or deletes one (useLiveRefresh on events), so both
 * screens stay the same without a reload.
 */
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { useNow } from "@/lib/use-now";
import { useTimeZone } from "@/lib/use-time-zone";
import { countdownPhase } from "../time";
import type { CountdownView } from "../types";
import { CountdownCard } from "./countdown-card";
import { CountdownDialog } from "./countdown-dialog";

const TABLES = ["events"] as const;

export function Countdowns({
  countdowns,
  checkedAt,
  spaceId,
  timeZone,
}: {
  countdowns: CountdownView[];
  /** When they were read (ms): the first frame, so the markup hydrates. */
  checkedAt: number;
  spaceId: string;
  /** The viewer's saved zone, until the browser's is known. */
  timeZone: string | null;
}) {
  const { t } = useI18n();
  const tc = t.countdowns;
  const router = useRouter();
  const viewerZone = useTimeZone(timeZone);
  const now = useNow(1000, checkedAt);
  const [dialog, setDialog] = useState<{ key: number; countdown: CountdownView | null }>({ key: 0, countdown: null });
  const [open, setOpen] = useState(false);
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

  const featured = countdowns.find((countdown) => countdownPhase(countdown, now) !== "past") ?? null;
  const others = countdowns.filter((countdown) => countdown !== featured);

  return (
    <div className="flex flex-col gap-12">
      {featured ? (
        <CountdownCard
          countdown={featured}
          now={now}
          viewerZone={viewerZone}
          variant="feature"
          headingLevel={2}
          onEdit={() => edit(featured)}
        />
      ) : (
        <EmptyState
          title={tc.empty.title}
          body={tc.empty.body}
          action={<Button onClick={() => edit(null)}>{tc.empty.action}</Button>}
        />
      )}

      {others.length ? (
        <ul aria-label={tc.title} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((countdown) => (
            <li key={countdown.id}>
              <CountdownCard countdown={countdown} now={now} viewerZone={viewerZone} onEdit={() => edit(countdown)} />
            </li>
          ))}
        </ul>
      ) : null}

      {featured ? (
        <Button variant="secondary" size="sm" onClick={() => edit(null)} className="self-start">
          <Plus aria-hidden />
          {tc.add}
        </Button>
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
