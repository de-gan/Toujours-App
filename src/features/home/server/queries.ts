import "server-only";

/**
 * Reads for Home, always as the signed-in member under RLS, each limited to
 * what one screen shows. Nothing here widens what the viewer may see:
 * - events: the creator also sees their drafts, so Home asks only for dates
 *   both of you can see (scheduled or published, publish_at passed);
 * - letters: sealed ones to the viewer as envelopes (list_sealed_letters),
 *   never their words; the viewer's own letters on their way;
 * - presents: their tag and unlock time only (list_wrapped_presents).
 */
import type { SpacePerson } from "@/features/auth/people";
import type { Member } from "@/features/auth/session";
import { COUNTDOWN_FIELDS, toCountdown } from "@/features/countdowns/server/queries";
import { countdownPhase } from "@/features/countdowns/time";
import type { CountdownView } from "@/features/countdowns/types";
import { isDistanceUnit, type DistanceUnit } from "@/features/settings/constants";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { COMING_UP, isEventType } from "../constants";
import { nextAnniversary, withoutDuplicates } from "../coming-up";
import { isAllDay, isTimeZone, nextOccurrence } from "../time";
import type { ComingItem, EventView } from "../types";

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type People = { me: SpacePerson; partner: SpacePerson | null };

const LIVE = ["scheduled", "published"];
const EVENT_FIELDS = "id, event_type, title, start_at, end_at, timezone, repeats_yearly";

type EventRow = {
  id: string;
  event_type: string;
  title: string;
  start_at: string;
  end_at: string | null;
  timezone: string;
  repeats_yearly: boolean;
};

/** A date as shown at `now`: a yearly one at its next occurrence. */
function toEvent(row: EventRow, now: number): EventView | null {
  if (!isEventType(row.event_type)) return null;
  const when = row.repeats_yearly
    ? nextOccurrence({ startAt: row.start_at, endAt: row.end_at, timeZone: row.timezone }, now)
    : { startAt: row.start_at, endAt: row.end_at };
  return {
    id: row.id,
    type: row.event_type,
    title: row.title,
    startAt: when.startAt,
    endAt: when.endAt,
    timeZone: row.timezone,
    allDay: isAllDay(row.start_at, row.timezone),
    repeatsYearly: row.repeats_yearly,
  };
}

/** Not over yet: starts later, or has started and not ended; or comes back every year. */
const ahead = (nowIso: string) => `start_at.gt."${nowIso}",end_at.gt."${nowIso}",repeats_yearly.is.true`;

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

/* ---------------------------------------------------------------- coming up */

/**
 * What lies ahead that the viewer may know about, soonest first: the
 * countdowns still to come, dates (yearly ones at their next occurrence),
 * your anniversary, sealed letters to the viewer, their own letters on their
 * way, and presents that unlock. One entry per occasion.
 */
export async function loadComingUp(
  supabase: Supabase,
  member: Member,
  people: People,
  space: SpaceBasics,
): Promise<{ items: ComingItem[]; checkedAt: number }> {
  const checkedAt = Date.now();
  const nowIso = new Date(checkedAt).toISOString();
  const shared = (fields: string) =>
    supabase
      .from("events")
      .select(fields)
      .eq("space_id", member.spaceId)
      .in("status", LIVE)
      .lte("publish_at", nowIso)
      .or(ahead(nowIso))
      .order("start_at", { ascending: true })
      .limit(60);

  const [datesResult, countdownsResult, sealedResult, outgoingResult, presentsResult] = await Promise.all([
    shared(EVENT_FIELDS).eq("show_countdown", false).overrideTypes<EventRow[], { merge: false }>(),
    shared(COUNTDOWN_FIELDS)
      .eq("show_countdown", true)
      .overrideTypes<Parameters<typeof toCountdown>[0][], { merge: false }>(),
    supabase.rpc("list_sealed_letters"),
    supabase
      .from("letters")
      .select("id, recipient_id, publish_at")
      .eq("space_id", member.spaceId)
      .eq("author_id", member.id)
      .in("status", LIVE)
      .gt("publish_at", nowIso)
      .order("publish_at", { ascending: true })
      .limit(COMING_UP),
    supabase.rpc("list_wrapped_presents"),
  ]);
  for (const result of [datesResult, countdownsResult, sealedResult, outgoingResult, presentsResult]) {
    if (result.error) throw new Error(`coming up: ${result.error.message}`);
  }

  const countdowns = (countdownsResult.data ?? []).flatMap((row): CountdownView[] => {
    const countdown = toCountdown(row, checkedAt);
    return countdown && countdownPhase(countdown, checkedAt) !== "past" ? [countdown] : [];
  });
  const anniversary = space.togetherSince ? nextAnniversary(space.togetherSince, space.dayZone, checkedAt) : null;

  const items: ComingItem[] = [
    ...countdowns.map((countdown) => ({ kind: "countdown" as const, at: countdown.startAt, countdown })),
    ...(datesResult.data ?? []).flatMap((row) => {
      const event = toEvent(row, checkedAt);
      return event ? [{ kind: "event" as const, at: event.startAt, event }] : [];
    }),
    ...(anniversary
      ? [{ kind: "anniversary" as const, at: anniversary.at, years: anniversary.years, zone: space.dayZone }]
      : []),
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
  return { items: withoutDuplicates(items).slice(0, COMING_UP), checkedAt };
}
