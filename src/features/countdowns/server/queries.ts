import "server-only";

/**
 * Countdowns for the space, read as the member under RLS: events marked
 * show_countdown that both of you can see (scheduled or published, publish_at
 * passed; a creator's drafts are left out). Past ones stay a little while;
 * yearly ones are always there, at their next occurrence.
 */
import type { Member } from "@/features/auth/session";
import { isEventType } from "@/features/home/constants";
import type { Supabase } from "@/features/home/server/queries";
import { isAllDay, nextOccurrence } from "@/features/home/time";
import { COUNTDOWN_LIMIT, PAST_DAYS_SHOWN, isCountdownIcon } from "../constants";
import { byCountdownOrder } from "../time";
import type { CountdownView } from "../types";

export const COUNTDOWN_FIELDS =
  "id, event_type, title, description, start_at, end_at, timezone, icon, accent, created_by, repeats_yearly, is_main";

type CountdownRow = {
  id: string;
  event_type: string;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string | null;
  timezone: string;
  icon: string | null;
  accent: string | null;
  created_by: string;
  repeats_yearly: boolean;
  is_main: boolean;
};

/** A countdown as shown at `now`: a yearly one at its next occurrence. */
export function toCountdown(row: CountdownRow, now = Date.now()): CountdownView | null {
  if (!isEventType(row.event_type)) return null;
  const when = row.repeats_yearly
    ? nextOccurrence({ startAt: row.start_at, endAt: row.end_at, timeZone: row.timezone }, now)
    : { startAt: row.start_at, endAt: row.end_at };
  return {
    id: row.id,
    category: row.event_type,
    title: row.title,
    description: row.description,
    startAt: when.startAt,
    endAt: when.endAt,
    timeZone: row.timezone,
    allDay: isAllDay(row.start_at, row.timezone),
    icon: isCountdownIcon(row.icon) ? row.icon : null,
    accent: row.accent,
    createdBy: row.created_by,
    repeatsYearly: row.repeats_yearly,
    main: row.is_main,
  };
}

/** Every current countdown, coming first, then the recently past; with the moment it was read. */
export async function loadCountdowns(
  supabase: Supabase,
  member: Member,
): Promise<{ countdowns: CountdownView[]; checkedAt: number }> {
  const checkedAt = Date.now();
  const nowIso = new Date(checkedAt).toISOString();
  // A day early, so "today" anywhere on Earth is still included.
  const since = new Date(checkedAt - (PAST_DAYS_SHOWN + 1) * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from("events")
    .select(COUNTDOWN_FIELDS)
    .eq("space_id", member.spaceId)
    .eq("show_countdown", true)
    .in("status", ["scheduled", "published"])
    .lte("publish_at", nowIso)
    .or(`start_at.gte."${since}",end_at.gte."${since}",repeats_yearly.is.true`)
    .order("start_at", { ascending: true })
    .limit(COUNTDOWN_LIMIT);
  if (error) throw new Error(`countdowns: ${error.message}`);
  const countdowns = (data ?? [])
    .flatMap((row) => {
      const countdown = toCountdown(row, checkedAt);
      return countdown ? [countdown] : [];
    })
    .sort(byCountdownOrder(checkedAt));
  return { countdowns, checkedAt };
}
