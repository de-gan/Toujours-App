"use server";

/**
 * Home: saving and removing dates on the shared calendar ("Coming up").
 * Countdowns, the reunion among them, are features/countdowns.
 *
 * - Who and which space come from the verified session, never from
 *   arguments, which are validated with zod.
 * - Writes run as the member under RLS (M-16): both of you add dates and
 *   edit and remove any date you can both see (D-5). The database also
 *   checks the title and the time zone (M-27).
 * - A date is stored as an instant plus the zone it happens in, worked out
 *   here from the day and time as written in that zone.
 */
import { logError } from "@/lib/log";
import { getMemberContext } from "@/features/auth/context";
import { eventSchema, idSchema, type EventInput } from "./schemas";
import { zonedToInstant } from "./time";
import type { ActionResult, HomeError } from "./types";

/** A failure for the UI; `cause` (a Supabase or thrown error) is logged, never shown. */
const fail = (error: HomeError, cause?: unknown) => {
  logError("home", cause);
  return { ok: false as const, error };
};
const done = { ok: true as const, data: null };

export async function saveEvent(input: EventInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) {
    const code = parsed.error.issues[0]?.message;
    return fail(code === "titleRequired" || code === "badTimeZone" ? code : "invalidInput");
  }
  const value = parsed.data;
  const fields = {
    event_type: value.type,
    title: value.title ?? "",
    start_at: zonedToInstant(value.date, value.time ?? "00:00", value.timeZone),
    timezone: value.timeZone,
    repeats_yearly: value.repeatsYearly,
  };

  if (value.id) {
    const { data, error } = await ctx.supabase
      .from("events")
      .update(fields)
      .eq("id", value.id)
      .eq("space_id", ctx.member.spaceId)
      .select("id");
    if (error) return fail("failed", error);
    return data?.length ? done : fail("notFound");
  }

  const { error } = await ctx.supabase.from("events").insert({
    ...fields,
    space_id: ctx.member.spaceId,
    created_by: ctx.member.id,
    status: "published",
  });
  return error ? fail("failed", error) : done;
}

export async function deleteEvent(id: string): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(id).success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("events")
    .delete()
    .eq("id", id)
    .eq("space_id", ctx.member.spaceId)
    .select("id");
  if (error) return fail("failed", error);
  return data?.length ? done : fail("notFound");
}
