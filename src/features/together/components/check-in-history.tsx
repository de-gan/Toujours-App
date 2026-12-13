"use client";

/**
 * Every check-in, newest first, in each person's ink. Each of you can delete
 * your own (the database allows nothing else).
 */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { useTimeZone } from "@/lib/use-time-zone";
import { deleteCheckIn, earlierCheckIns } from "../actions";
import { useTogetherTable } from "../client/use-together-live";
import { CHECK_IN_PAGE } from "../constants";
import type { CheckIn } from "../types";
import { CheckInCard } from "./check-in";
import { nameOf, type People } from "./people";

export function CheckInHistory({
  initial,
  people,
  spaceId,
  timeZone: fallbackZone,
}: {
  initial: CheckIn[];
  people: People;
  spaceId: string;
  timeZone: string | null;
}) {
  const { t } = useI18n();
  const tc = t.together.checkIn;
  const router = useRouter();
  const zone = useTimeZone(fallbackZone);
  const [entries, setEntries] = useState(initial);
  const [fromServer, setFromServer] = useState(initial);
  if (initial !== fromServer) {
    setFromServer(initial);
    setEntries(initial);
  }
  const [more, setMore] = useState(initial.length >= CHECK_IN_PAGE);
  const [removing, setRemoving] = useState<CheckIn | null>(null);
  const [pending, startTransition] = useTransition();
  useTogetherTable("checkins", spaceId, "mood_checkins", entries.map((entry) => entry.id));

  if (entries.length === 0) return <EmptyState title={tc.historyEmpty} />;

  const loadMore = () =>
    startTransition(async () => {
      const last = entries.at(-1);
      if (!last) return;
      const result = await earlierCheckIns(last.createdAt);
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      setEntries((current) => [...current, ...result.data]);
      setMore(result.data.length >= CHECK_IN_PAGE);
    });

  const remove = () => {
    const entry = removing;
    if (!entry) return;
    startTransition(async () => {
      const result = await deleteCheckIn(entry.id);
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      setRemoving(null);
      setEntries((current) => current.filter((item) => item.id !== entry.id));
      toast(tc.deleted);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-8">
      <ol className="grid gap-4 md:grid-cols-2">
        {entries.map((entry) => {
          const person = entry.mine ? people.me : people.partner;
          return (
            <li key={entry.id} className="flex">
              <CheckInCard
                entry={entry}
                person={person}
                heading={entry.mine ? t.together.you : nameOf(people, entry.userId, t.common.formerMember)}
                zone={zone}
                className="w-full"
                action={
                  entry.mine ? (
                    <Button variant="quiet" size="sm" aria-label={tc.deleteLabel} onClick={() => setRemoving(entry)}>
                      {tc.delete}
                    </Button>
                  ) : undefined
                }
              />
            </li>
          );
        })}
      </ol>
      {more ? (
        <Button variant="secondary" className="self-start" disabled={pending} onClick={loadMore}>
          {tc.loadMore}
        </Button>
      ) : null}

      <Dialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent title={tc.deleteTitle} description={tc.deleteBody}>
          <DialogActions>
            <Button variant="quiet" onClick={() => setRemoving(null)}>
              {tc.keep}
            </Button>
            <Button variant="danger" disabled={pending} onClick={remove}>
              {tc.deleteConfirm}
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
}
