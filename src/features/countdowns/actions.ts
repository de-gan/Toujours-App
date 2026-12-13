"use server";

/**
 * Countdowns: creating, changing and removing them.
 *
 * - Who and which space come from the verified session; input is validated
 *   with zod.
 * - Writes run as the member under RLS: both of you create countdowns,
 *   change any you can both see, and remove them (D-5). The database also
 *   checks the title, the time zone, the icon and the accent.
 * - A day and time are written as they are where it happens; they are
 *   stored as an instant plus that zone.
 */
import { getMemberContext } from "@/features/auth/context";
import { zonedToInstant } from "@/features/home/time";
import { logError } from "@/lib/log";
import { countdownIdSchema, countdownSchema, type CountdownInput } from "./schemas";
import { COUNTDOWN_FIELDS, toCountdown } from "./server/queries";
import type { CountdownError, CountdownResult, CountdownView } from "./types";

const fail = (error: CountdownError, cause?: unknown) => {
  logError("countdowns", cause);
  return { ok: false as const, error };
};

const FIELD_ERRORS: readonly CountdownError[] = ["titleRequired", "endBeforeStart", "badTimeZone"];

export async function saveCountdown(input: CountdownInput): Promise<CountdownResult<CountdownView>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = countdownSchema.safeParse(input);
  if (!parsed.success) {
    const code = parsed.error.issues[0]?.message as CountdownError | undefined;
    return fail(code && FIELD_ERRORS.includes(code) ? code : "invalidInput");
  }
  const value = parsed.data;
  const startAt = zonedToInstant(value.date, value.time ?? "00:00", value.timeZone);
  // An occasion that lasts runs through the end of its last day.
  const endAt = value.endDate ? zonedToInstant(value.endDate, "23:59", value.timeZone) : null;
  if (endAt && endAt < startAt) return fail("endBeforeStart");

  const fields = {
    event_type: value.category,
    title: value.title,
    description: value.description,
    start_at: startAt,
    end_at: endAt,
    timezone: value.timeZone,
    icon: value.icon,
    accent: value.accent,
    show_countdown: true,
    repeats_yearly: value.repeatsYearly,
  };

  const query = value.id
    ? ctx.supabase.from("events").update(fields).eq("id", value.id).eq("space_id", ctx.member.spaceId)
    : ctx.supabase.from("events").insert({
        ...fields,
        space_id: ctx.member.spaceId,
        created_by: ctx.member.id,
        status: "published",
        // publish_at is left to the database's now(): shared from the moment
        // it's saved, whatever the app server's clock says.
      });
  const { data, error } = await query.select(COUNTDOWN_FIELDS);
  if (error) return fail("failed", error);
  const countdown = data?.[0] ? toCountdown(data[0]) : null;
  if (!countdown) return fail("notFound");
  if (countdown.main !== value.main) {
    // One main countdown per space: the function moves the pin in one step, under RLS.
    const pinned = await ctx.supabase.rpc("set_main_countdown", { p_event: countdown.id, p_main: value.main });
    if (pinned.error) return fail("failed", pinned.error);
    return { ok: true, data: { ...countdown, main: value.main } };
  }
  return { ok: true, data: countdown };
}

export async function deleteCountdown(id: string): Promise<CountdownResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!countdownIdSchema.safeParse(id).success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("events")
    .delete()
    .eq("id", id)
    .eq("space_id", ctx.member.spaceId)
    .select("id");
  if (error) return fail("failed", error);
  return data?.length ? { ok: true, data: null } : fail("notFound");
}
