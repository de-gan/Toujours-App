"use server";

/**
 * Together: every mutation, plus the city search.
 *
 * - Who and which space come from the verified session, never from
 *   arguments, which are validated with zod.
 * - Writes run as the member under RLS:
 *   moods: each person writes and deletes only their own;
 *   bucket list: both add and both complete; only the creator edits or
 *     deletes (a trigger and the delete policy enforce it);
 *   location: each person writes only their own row.
 *   The ownership checks here only give the interface a clear answer.
 * - The other person's screen updates through Realtime (moods, bucket list).
 */
import { logError } from "@/lib/log";
import { getMemberContext } from "@/features/memories/server/context";
import { isLocale } from "@/i18n/config";
import {
  bucketItemSchema,
  completionSchema,
  dayToTimestamp,
  idSchema,
  locationSchema,
  moodSchema,
  placeQuerySchema,
  type BucketItemInput,
  type CompletionInput,
  type LocationInput,
  type MoodInput,
} from "./schemas";
import { searchPlaces as geocode } from "./server/geocode";
import type { ActionResult, Place, TogetherError } from "./types";

/** A failure for the UI; `cause` (a Supabase or thrown error) is logged, never shown. */
const fail = (error: TogetherError, cause?: unknown) => {
  logError("together", cause);
  return { ok: false as const, error };
};
const done = { ok: true as const, data: null };

/* ----------------------------------------------------------------- moods */

export async function recordMood(input: MoodInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = moodSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { error } = await ctx.supabase.from("mood_checkins").insert({
    space_id: ctx.member.spaceId,
    user_id: ctx.member.id,
    mood: parsed.data.mood,
    note: parsed.data.note,
    visibility: parsed.data.visibility,
  });
  return error ? fail("failed", error) : done;
}

export async function deleteMood(id: string): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(id).success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("mood_checkins")
    .delete()
    .eq("id", id)
    .eq("user_id", ctx.member.id)
    .select("id");
  if (error) return fail("failed", error);
  return data?.length ? done : fail("notFound");
}

/* ----------------------------------------------------------- bucket list */

export async function addBucketItem(input: BucketItemInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = bucketItemSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { error } = await ctx.supabase.from("bucket_list_items").insert({
    space_id: ctx.member.spaceId,
    created_by: ctx.member.id,
    title: parsed.data.title,
    description: parsed.data.description,
    target_date: parsed.data.targetDate,
  });
  return error ? fail("failed", error) : done;
}

export async function updateBucketItem(id: string, input: BucketItemInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = bucketItemSchema.safeParse(input);
  if (!idSchema.safeParse(id).success || !parsed.success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("bucket_list_items")
    .update({ title: parsed.data.title, description: parsed.data.description, target_date: parsed.data.targetDate })
    .eq("id", id)
    .eq("space_id", ctx.member.spaceId)
    .eq("created_by", ctx.member.id)
    .select("id");
  if (error) return fail(error.code === "42501" ? "notAllowed" : "failed");
  return data?.length ? done : fail("notAllowed");
}

/** Done (on a day), under way, or not started. Either of you may change it. */
export async function setBucketCompletion(input: CompletionInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = completionSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { id, completedOn, started } = parsed.data;
  const { data, error } = await ctx.supabase
    .from("bucket_list_items")
    .update(
      completedOn
        ? { status: "completed", completed_at: dayToTimestamp(completedOn) }
        : { status: started ? "in_progress" : "planned", completed_at: null },
    )
    .eq("id", id)
    .eq("space_id", ctx.member.spaceId)
    .select("id");
  if (error) return fail("failed", error);
  return data?.length ? done : fail("notFound");
}

export async function deleteBucketItem(id: string): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(id).success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("bucket_list_items")
    .delete()
    .eq("id", id)
    .eq("created_by", ctx.member.id)
    .select("id");
  if (error) return fail("failed", error);
  return data?.length ? done : fail("notAllowed");
}

/* -------------------------------------------------------------- location */

export async function findPlaces(query: string, locale: string): Promise<ActionResult<Place[]>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = placeQuerySchema.safeParse(query);
  if (!parsed.success || !isLocale(locale)) return fail("invalidInput");
  const places = await geocode(parsed.data, locale);
  return places ? { ok: true, data: places } : fail("searchFailed");
}

export async function saveLocation(input: LocationInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { label, latitude, longitude, timezone, sharing } = parsed.data;
  const { error } = await ctx.supabase.from("member_locations").upsert(
    {
      space_id: ctx.member.spaceId,
      user_id: ctx.member.id,
      location_label: label,
      // Never more precise than a city centre needs.
      latitude: Math.round(latitude * 100) / 100,
      longitude: Math.round(longitude * 100) / 100,
      timezone,
      share_distance: sharing,
    },
    { onConflict: "space_id,user_id" },
  );
  return error ? fail("failed", error) : done;
}

export async function setLocationSharing(sharing: boolean): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (typeof sharing !== "boolean") return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("member_locations")
    .update({ share_distance: sharing })
    .eq("user_id", ctx.member.id)
    .select("id");
  if (error) return fail("failed", error);
  return data?.length ? done : fail("notFound");
}

export async function removeLocation(): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { error } = await ctx.supabase.from("member_locations").delete().eq("user_id", ctx.member.id);
  return error ? fail("failed", error) : done;
}
