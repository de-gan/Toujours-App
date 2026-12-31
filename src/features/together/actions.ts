"use server";

/**
 * Together: every mutation, plus the city search.
 *
 * - Who and which space come from the verified session, never from
 *   arguments, which are validated with zod.
 * - Writes run as the member under RLS:
 *   check-ins: each person writes and deletes only their own;
 *   bucket list: either of you adds, changes, completes or removes any item;
 *     a photo can only be attached by the person who uploaded it (trigger);
 *   Daily Connection and conversation cards: only through their functions,
 *     which apply the reveal rule and keep both of you on the same card;
 *   location: each person writes only their own row.
 * - The other person's screen updates through Realtime.
 */
import type { z } from "zod";
import { getMemberContext } from "@/features/auth/context";
import { registerUploadedAsset, removeMediaIfUnused, sweepUnusedMedia } from "@/features/media/server/assets";
import { isLocale } from "@/i18n/config";
import { logError } from "@/lib/log";
import { CHECK_IN_PAGE, HISTORY_PAGE } from "./constants";
import { EMPTY_CARDS, readCardsState, readConnectionDay, readConnectionDays } from "./parse";
import {
  anyDay,
  answerSchema,
  bucketItemSchema,
  checkInSchema,
  citySchema,
  completionSchema,
  dayToTimestamp,
  drawSchema,
  idSchema,
  locationSchema,
  placeQuerySchema,
  type AnswerInput,
  type BucketItemInput,
  type CheckInInput,
  type CityInput,
  type CompletionInput,
  type DrawInput,
  type LocationInput,
} from "./schemas";
import { searchPlaces as geocode } from "./server/geocode";
import { CHECK_IN_FIELDS, listCheckIns, toCheckIn, type CheckInRow } from "./server/queries";
import type { ActionResult, CardsState, CheckIn, ConnectionDay, Place, TogetherError } from "./types";

/** A failure for the UI; `cause` (a Supabase or thrown error) is logged, never shown. */
const fail = (error: TogetherError, cause?: unknown) => {
  logError("together", cause);
  return { ok: false as const, error };
};
const done = { ok: true as const, data: null };

/**
 * The database functions take null for "none" (no words, no choice, any
 * category, an empty table); the generated types only know their base type.
 */
const orNull = <T>(value: T | null) => value as T;

/* -------------------------------------------------------------- check in */

/** Records a check-in as the signed-in member (RLS: only as themselves) and returns it as saved. */
export async function recordCheckIn(input: CheckInInput): Promise<ActionResult<CheckIn>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = checkInSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { mood, note, want, need, wouldLike } = parsed.data;
  const { data, error } = await ctx.supabase
    .from("mood_checkins")
    .insert({
      space_id: ctx.member.spaceId,
      user_id: ctx.member.id,
      mood,
      note,
      want,
      need,
      would_like: wouldLike,
      visibility: "shared",
    })
    .select(CHECK_IN_FIELDS)
    .single<CheckInRow>();
  if (error) return fail("failed", error);
  const entry = toCheckIn(data, ctx.member);
  return entry ? { ok: true, data: entry } : fail("failed");
}

export async function deleteCheckIn(id: string): Promise<ActionResult<null>> {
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

/** Check-ins older than `before` (an ISO time), newest first. */
export async function earlierCheckIns(before: string): Promise<ActionResult<CheckIn[]>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (typeof before !== "string" || Number.isNaN(Date.parse(before))) return fail("invalidInput");
  try {
    return { ok: true, data: await listCheckIns(ctx.supabase, ctx.member, { limit: CHECK_IN_PAGE, before }) };
  } catch (error) {
    return fail("failed", error);
  }
}

/* ----------------------------------------------------------- bucket list */

/** Adds an item, or changes one (`id`), with its photo kept, removed or replaced. */
export async function saveBucketItem(id: string | null, input: BucketItemInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { supabase, member } = ctx;
  const parsed = bucketItemSchema.safeParse(input);
  if (!parsed.success || (id !== null && !idSchema.safeParse(id).success)) return fail("invalidInput");
  const { title, description, category, targetDate, photo } = parsed.data;

  // The photo it had, to let go of if it changes.
  let previous: { id: string; storage_path: string; metadata: unknown; uploaded_by: string } | null = null;
  if (id !== null) {
    const { data, error } = await supabase
      .from("bucket_list_items")
      .select("media:media_assets(id, storage_path, metadata, uploaded_by)")
      .eq("id", id)
      .eq("space_id", member.spaceId)
      .maybeSingle();
    if (error) return fail("failed", error);
    if (!data) return fail("notFound");
    previous = data.media;
  }

  let asset: Awaited<ReturnType<typeof registerUploadedAsset>> | null = null;
  if (typeof photo === "object") {
    asset = await registerUploadedAsset(
      supabase,
      member,
      { path: photo.path, kind: "photo", derivatives: photo.derivatives, metadata: photo.metadata },
      { visibility: "shared", source: "bucket" },
    );
    if (!asset.ok) return fail(asset.error);
  }

  const fields = {
    title,
    description,
    category,
    target_date: targetDate,
    ...(asset?.ok ? { media_asset_id: asset.asset.id } : photo === "remove" ? { media_asset_id: null } : {}),
  };
  const { data, error } =
    id === null
      ? await supabase
          .from("bucket_list_items")
          .insert({ ...fields, space_id: member.spaceId, created_by: member.id })
          .select("id")
      : await supabase.from("bucket_list_items").update(fields).eq("id", id).eq("space_id", member.spaceId).select("id");
  if (error || !data?.length) {
    if (asset?.ok) await asset.asset.discard();
    return error ? fail("failed", error) : fail("notFound");
  }

  // The old photo goes now if it was yours; your partner's is swept from their side later.
  if (previous && photo !== "keep") await removeMediaIfUnused(supabase, member, previous);
  await sweepUnusedMedia(supabase, member, "bucket").catch(() => undefined);
  return done;
}

/** Done on a day, or back to planned. Either of you may change it. */
export async function setBucketCompletion(input: CompletionInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = completionSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { id, completedOn } = parsed.data;
  const { data, error } = await ctx.supabase
    .from("bucket_list_items")
    .update(
      completedOn
        ? { status: "completed", completed_at: dayToTimestamp(completedOn) }
        : { status: "planned", completed_at: null },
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
  const { supabase, member } = ctx;
  if (!idSchema.safeParse(id).success) return fail("invalidInput");
  const { data, error } = await supabase
    .from("bucket_list_items")
    .delete()
    .eq("id", id)
    .eq("space_id", member.spaceId)
    .select("media:media_assets(id, storage_path, metadata, uploaded_by)");
  if (error) return fail("failed", error);
  if (!data?.length) return fail("notFound");
  const media = data[0].media;
  if (media) await removeMediaIfUnused(supabase, member, media);
  return done;
}

/* ------------------------------------------------------ daily connection */

export async function answerConnection(input: AnswerInput): Promise<ActionResult<ConnectionDay>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { day, answer, choice, done: isDone } = parsed.data;
  const { data, error } = await ctx.supabase.rpc("answer_connection", {
    p_day: day,
    p_answer: orNull(answer),
    p_choice: orNull(choice),
    p_done: isDone,
  });
  if (error) return fail(error.code === "23514" ? "invalidInput" : error.code === "P0002" ? "notFound" : "failed", error);
  const state = readConnectionDay(data);
  return state ? { ok: true, data: state } : fail("failed");
}

/** Today's activity as it is now (after the other partner answered, or a new day). */
export async function connectionNow(): Promise<ActionResult<ConnectionDay | null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { data, error } = await ctx.supabase.rpc("daily_connection");
  if (error) return fail("failed", error);
  return { ok: true, data: readConnectionDay(data) };
}

/** Earlier days before `before` (YYYY-MM-DD), newest first. */
export async function connectionHistory(before: string): Promise<ActionResult<ConnectionDay[]>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!anyDay.safeParse(before).success) return fail("invalidInput");
  const { data, error } = await ctx.supabase.rpc("connection_history", { p_before: before, p_limit: HISTORY_PAGE });
  if (error) return fail("failed", error);
  return { ok: true, data: readConnectionDays(data) };
}

/* ---------------------------------------------------- conversation cards */

const cardsResult = (data: unknown, error: unknown): ActionResult<CardsState> => {
  if (error) return fail("failed", error);
  return { ok: true, data: readCardsState(data) ?? EMPTY_CARDS };
};

export async function drawCard(input: DrawInput): Promise<ActionResult<CardsState>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = drawSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { data, error } = await ctx.supabase.rpc("draw_conversation_card", {
    p_category: orNull(parsed.data.category),
    p_from: orNull(parsed.data.from),
  });
  return cardsResult(data, error);
}

export async function flipCard(cardId: string): Promise<ActionResult<CardsState>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(cardId).success) return fail("invalidInput");
  const { data, error } = await ctx.supabase.rpc("flip_conversation_card", { p_card: cardId });
  return cardsResult(data, error);
}

export async function saveCard(cardId: string, saved: boolean): Promise<ActionResult<CardsState>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(cardId).success || typeof saved !== "boolean") return fail("invalidInput");
  const { data, error } = await ctx.supabase.rpc("save_conversation_card", { p_card: cardId, p_saved: saved });
  return cardsResult(data, error);
}

export async function cardsNow(): Promise<ActionResult<CardsState>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { data, error } = await ctx.supabase.rpc("conversation_state");
  return cardsResult(data, error);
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

const cityColumns = ({ label, latitude, longitude, timezone }: z.output<typeof citySchema>) => ({
  location_label: label,
  // Never more precise than a city centre needs.
  latitude: Math.round(latitude * 100) / 100,
  longitude: Math.round(longitude * 100) / 100,
  timezone,
});

/** The iPhone is in another city. Only for someone who still has one set; sharing stays as it was. */
export async function keepCity(input: CityInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = citySchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("member_locations")
    .update(cityColumns(parsed.data))
    .eq("user_id", ctx.member.id)
    .select("id");
  if (error) return fail("failed", error);
  return data?.length ? done : fail("notFound");
}

export async function saveLocation(input: LocationInput): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { sharing } = parsed.data;
  const { error } = await ctx.supabase.from("member_locations").upsert(
    {
      space_id: ctx.member.spaceId,
      user_id: ctx.member.id,
      ...cityColumns(parsed.data),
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
