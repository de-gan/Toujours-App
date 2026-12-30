import "server-only";

/**
 * Reads for Home, always as the signed-in member under RLS. Nothing here
 * widens what the viewer may see:
 * - events: the creator also sees their drafts, so Home asks only for
 *   events both of you can see (scheduled or published, publish_at passed);
 * - letters: sealed ones to the viewer as envelopes (list_sealed_letters),
 *   never their words; the viewer's own letters on their way;
 * - presents: their tag and unlock time only (list_wrapped_presents), and
 *   not read at all where Surprises is left out (the iOS app).
 */
import type { SpacePerson } from "@/features/auth/people";
import type { Member } from "@/features/auth/session";
import { COUNTDOWN_FIELDS, toCountdown } from "@/features/countdowns/server/queries";
import { isDistanceUnit, type DistanceUnit } from "@/features/settings/constants";
import { getShellCapabilities } from "@/lib/native/server";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { CALENDAR_LIMIT, UPCOMING_MAX, isEventType } from "../constants";
import { isAllDay, isTimeZone } from "../time";
import type { CalendarData, EventView, ScheduledItem } from "../types";

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type People = { me: SpacePerson; partner: SpacePerson | null };

const LIVE = ["scheduled", "published"];
const EVENT_FIELDS = `${COUNTDOWN_FIELDS}, location, show_countdown`;

type EventRow = Parameters<typeof toCountdown>[0] & { location: string | null; show_countdown: boolean };

/** An event as the calendar holds it: as stored (yearly ones are placed on each year by calendar.ts). */
function toEvent(row: EventRow, now: number): EventView | null {
  if (!isEventType(row.event_type)) return null;
  return {
    id: row.id,
    type: row.event_type,
    title: row.title,
    description: row.description,
    location: row.location,
    startAt: row.start_at,
    endAt: row.end_at,
    timeZone: row.timezone,
    allDay: isAllDay(row.start_at, row.timezone),
    repeatsYearly: row.repeats_yearly,
    accent: row.accent,
    createdBy: row.created_by,
    countdown: row.show_countdown ? toCountdown(row, now) : null,
  };
}

const nameOf = (people: People, id: string) =>
  id === people.me.id ? people.me.name : people.partner?.id === id ? people.partner.name : null;

/* -------------------------------------------------------------------- space */

export type SpaceBasics = {
  /** couple_spaces.together_since: the day you count from, if set. */
  togetherSince: string | null;
  distanceUnit: DistanceUnit;
  /** The zone that decides "today" for both of you. */
  dayZone: string;
};

export async function loadSpaceBasics(supabase: Supabase, member: Member): Promise<SpaceBasics> {
  const { data, error } = await supabase
    .from("couple_spaces")
    .select("together_since, distance_unit, day_timezone")
    .eq("id", member.spaceId)
    .maybeSingle();
  if (error) throw new Error(`space: ${error.message}`);
  return {
    togetherSince: data?.together_since ?? null,
    distanceUnit: isDistanceUnit(data?.distance_unit) ? data.distance_unit : "km",
    dayZone: data?.day_timezone && isTimeZone(data.day_timezone) ? data.day_timezone : "UTC",
  };
}

/* ---------------------------------------------------------------- calendar */

/**
 * The shared calendar: every event both of you can see (countdowns
 * included), and what else has a day: sealed letters to the viewer, their
 * own letters on their way, and presents that unlock. Read whole, so months
 * change without a round trip; a couple's calendar stays small, and
 * CALENDAR_LIMIT keeps the newest if it ever grows past it.
 */
export async function loadCalendar(
  supabase: Supabase,
  member: Member,
  people: People,
  space: SpaceBasics,
): Promise<CalendarData> {
  const checkedAt = Date.now();
  const nowIso = new Date(checkedAt).toISOString();
  const { surprises } = await getShellCapabilities();

  const [eventsResult, sealedResult, outgoingResult, presentsResult] = await Promise.all([
    supabase
      .from("events")
      .select(EVENT_FIELDS)
      .eq("space_id", member.spaceId)
      .in("status", LIVE)
      .lte("publish_at", nowIso)
      .order("start_at", { ascending: false })
      .limit(CALENDAR_LIMIT)
      .overrideTypes<EventRow[], { merge: false }>(),
    supabase.rpc("list_sealed_letters"),
    supabase
      .from("letters")
      .select("id, recipient_id, publish_at")
      .eq("space_id", member.spaceId)
      .eq("author_id", member.id)
      .in("status", LIVE)
      .gt("publish_at", nowIso)
      .order("publish_at", { ascending: true })
      .limit(UPCOMING_MAX),
    surprises ? supabase.rpc("list_wrapped_presents") : { data: null, error: null },
  ]);
  for (const result of [eventsResult, sealedResult, outgoingResult, presentsResult]) {
    if (result.error) throw new Error(`calendar: ${result.error.message}`);
  }

  const scheduled: ScheduledItem[] = [
    ...(sealedResult.data ?? []).map((row) => ({
      kind: "sealedLetter" as const,
      at: row.unlock_at,
      id: row.id,
      authorName: nameOf(people, row.author_id),
    })),
    ...(outgoingResult.data ?? []).map((row) => ({
      kind: "letterOut" as const,
      at: row.publish_at,
      id: row.id,
      recipientName: nameOf(people, row.recipient_id),
    })),
    ...(presentsResult.data ?? []).map((row) => ({
      kind: "present" as const,
      at: row.reveal_at,
      id: row.id,
      label: row.label,
    })),
  ];

  return {
    events: (eventsResult.data ?? []).flatMap((row) => toEvent(row, checkedAt) ?? []).reverse(),
    scheduled,
    togetherSince: space.togetherSince,
    dayZone: space.dayZone,
    checkedAt,
  };
}
