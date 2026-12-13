"use client";

/**
 * Earlier days of Daily Connection, newest first. Each day reads as it did:
 * both answers when you have both answered, and a missed day can still be
 * answered (your partner's answer then opens, as on the day).
 */
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { connectionHistory } from "../actions";
import { HISTORY_PAGE } from "../constants";
import type { ConnectionDay } from "../types";
import { ConnectionCard } from "./daily-connection";
import type { People } from "./people";

export function ConnectionHistory({ initial, people }: { initial: ConnectionDay[]; people: People }) {
  const { t } = useI18n();
  const tc = t.together.connection;
  const [days, setDays] = useState(initial);
  const [fromServer, setFromServer] = useState(initial);
  if (initial !== fromServer) {
    setFromServer(initial);
    setDays(initial);
  }
  const [more, setMore] = useState(initial.length >= HISTORY_PAGE);
  const [pending, startTransition] = useTransition();

  if (days.length === 0) return <EmptyState title={tc.historyEmpty} />;

  const loadMore = () =>
    startTransition(async () => {
      const last = days.at(-1);
      if (!last) return;
      const result = await connectionHistory(last.day);
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      setDays((current) => [...current, ...result.data]);
      setMore(result.data.length >= HISTORY_PAGE);
    });

  return (
    <div className="flex flex-col gap-8">
      <ol className="flex max-w-3xl flex-col gap-6">
        {days.map((day) => (
          <li key={day.day}>
            <ConnectionCard
              day={day}
              people={people}
              onChange={(next) => setDays((current) => current.map((entry) => (entry.day === next.day ? next : entry)))}
            />
          </li>
        ))}
      </ol>
      {more ? (
        <Button variant="secondary" className="self-start" disabled={pending} onClick={loadMore}>
          {tc.loadMore}
        </Button>
      ) : null}
    </div>
  );
}
