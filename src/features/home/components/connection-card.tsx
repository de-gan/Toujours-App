"use client";

/**
 * Today's Daily Connection, in brief: what kind it is, its prompt, and where
 * each of you stands (not started, your turn, waiting, both done). It is the
 * same activity as on Together: daily_connection() picks it once per day for
 * the space. Leads to the activity. Nothing of an answer is shown here.
 *
 * Kept current: an answer by either of you (the together:{space} broadcast)
 * or the turn of the day re-reads Home.
 */
import { Check, Circle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { useTogetherSignal } from "@/features/together/client/use-together-live";
import { inkText, type People, type Person } from "@/features/together/components/people";
import type { ConnectionDay } from "@/features/together/types";
import { connectionStatus } from "../connection-status";
import { togetherPath } from "../paths";
import { CardTitle, LinkCard, Pill } from "./dashboard-card";

export function ConnectionCard({ day, people, spaceId }: { day: ConnectionDay | null; people: People; spaceId: string }) {
  const { t, locale } = useI18n();
  const tc = t.home.connection;
  const router = useRouter();
  useTogetherSignal(spaceId, "connection", () => router.refresh());
  const refresh = useEffectEvent(() => router.refresh());

  // A new activity when the day turns over where the space keeps its calendar.
  const changeAt = day?.nextChangeAt ?? null;
  useEffect(() => {
    if (!changeAt) return;
    const wait = Date.parse(changeAt) - Date.now();
    if (wait > 2_147_000_000) return;
    const timer = window.setTimeout(() => refresh(), Math.max(1000, wait + 1000));
    return () => window.clearTimeout(timer);
  }, [changeAt]);

  const partnerName = people.partner?.name ?? t.together.someone;
  const status = day ? connectionStatus(day) : null;
  const done = day?.activity.response === "done";
  const statusText =
    status === "complete"
      ? done
        ? tc.status.completeDone
        : tc.status.complete
      : status
        ? interpolate(tc.status[status], { name: partnerName })
        : null;

  return (
    <LinkCard href={togetherPath(locale, "connection")} label={tc.open} labelledBy="home-connection" className="h-full">
      <CardTitle id="home-connection" eyebrow={day ? t.together.connection.kinds[day.activity.kind] : null}>
        {tc.title}
      </CardTitle>
      {day ? (
        <>
          <p id="home-connection-prompt" lang={locale} className="line-clamp-4 font-serif text-[clamp(1.375rem,1.2rem+0.7vw,1.75rem)] leading-snug text-balance text-ink">
            {day.activity.prompt[locale]}
          </p>
          <div className="mt-auto flex flex-col gap-4">
            {statusText ? (
              <p>
                <Pill tone={status === "complete" ? "done" : status === "yourTurn" ? "warm" : "quiet"}>{statusText}</Pill>
              </p>
            ) : null}
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              <Participant person={people.me} took={day.mine !== null} done={done} />
              {people.partner ? <Participant person={people.partner} took={day.partner !== null} done={done} /> : null}
            </ul>
          </div>
        </>
      ) : (
        <p className="text-ink-soft italic">{tc.unavailable}</p>
      )}
    </LinkCard>
  );
}

function Participant({ person, took, done }: { person: Person; took: boolean; done: boolean }) {
  const { t } = useI18n();
  const tc = t.home.connection;
  return (
    <li className="flex items-center gap-2 text-small">
      {took ? (
        <Check aria-hidden strokeWidth={2} className={cn("size-4", inkText[person.ink])} />
      ) : (
        <Circle aria-hidden strokeWidth={1.5} className="size-4 text-stone" />
      )}
      <span className="text-ink">{person.name}</span>
      <span className="text-ink-soft">{took ? (done ? tc.did : tc.answered) : tc.notYet}</span>
    </li>
  );
}
