"use server";

/**
 * The colouring book: starting a colouring, saving what is filled, sharing,
 * starting over, and turning a converted photo into a page.
 *
 * - Who and which space come from the verified session. Arguments are
 *   validated with zod.
 * - Colourings change only through the coloring_* functions, which check the
 *   caller again and join the fills of two people. Photo pages are written
 *   under RLS, by their author only.
 * - The photo itself is kept only if the person leaves that box ticked, as
 *   hidden media: their partner sees it only once a shared coloring is finished.
 */
import { after } from "next/server";
import { getMemberContext } from "@/features/auth/context";
import { getSpacePeople } from "@/features/auth/people";
import { registerUploadedAsset, removeMediaIfUnused, sweepUnusedMedia, type RegisteredAsset } from "@/features/media/server/assets";
import { sweepOrphanedUploads } from "@/features/media/server/cleanup";
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";
import type { Database } from "@/lib/supabase/database.types";
import { ILLUSTRATIONS } from "./illustrations";
import { fillSchema, illustrationSchema, savePageSchema, stateSchema, workIdSchema, type FillInput, type SavePageInput } from "./schemas";
import { loadWorkState } from "./server/queries";
import type { ColoringError, ColoringResult, SavedPage, WorkState } from "./types";

const fail = (error: ColoringError, cause?: unknown): { ok: false; error: ColoringError } => {
  if (cause) logError("coloring", cause);
  return { ok: false, error };
};

/** The functions' refusals, as error codes. */
function refusal(error: { message: string }) {
  if (error.message.includes("coloring:not_found")) return fail("notFound");
  if (error.message.includes("coloring:exists")) return fail("alreadyShared");
  if (error.message.includes("coloring:invalid")) return fail("invalidInput");
  return fail("failed", error);
}

function state(data: unknown): ColoringResult<WorkState> {
  const parsed = stateSchema.safeParse(data);
  return parsed.success ? { ok: true, data: parsed.data } : fail("failed", parsed.error);
}

type StartArgs = Database["public"]["Functions"]["coloring_start"]["Args"];
/** An illustration or a page. Generated argument types can't say that a parameter accepts null. */
const start = (supabase: Supabase, args: { [K in keyof StartArgs]: StartArgs[K] | null }) => supabase.rpc("coloring_start", args as StartArgs);

/**
 * A colouring of an illustration: the one already started (ours before mine,
 * and left as it is), or a new one, shared with my partner from the start.
 */
export async function startIllustration(id: string): Promise<ColoringResult<string>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = illustrationSchema.safeParse(id);
  if (!parsed.success) return fail("invalidInput");
  const { supabase, member } = ctx;

  // RLS shows my own and the shared one, never a private one of my partner's.
  const existing = () =>
    supabase
      .from("coloring_works")
      .select("id")
      .eq("space_id", member.spaceId)
      .eq("illustration_id", parsed.data)
      .order("shared", { ascending: false })
      .limit(1)
      .maybeSingle();
  const [{ data: found, error: findError }, { partner }] = await Promise.all([existing(), getSpacePeople(supabase, member)]);
  if (findError) return fail("failed", findError);
  if (found) return { ok: true, data: found.id };

  const { data: work, error } = await start(supabase, { p_illustration: parsed.data, p_page: null, p_regions: ILLUSTRATIONS[parsed.data].regions });
  if (error) return refusal(error);
  if (!partner) return { ok: true, data: work };

  const { error: shareError } = await supabase.rpc("coloring_share", { p_work: work, p_shared: true });
  if (!shareError) return { ok: true, data: work };
  // Not shared after all: the empty one goes. If my partner started the same
  // picture a moment before me, theirs is the one we colour.
  const { error: removeError } = await supabase.rpc("coloring_remove", { p_work: work });
  if (removeError) logError("coloring.startIllustration", removeError);
  if (shareError.message.includes("coloring:exists")) {
    const { data: ours } = await existing();
    if (ours) return { ok: true, data: ours.id };
  }
  return refusal(shareError);
}

export async function saveFills(input: FillInput): Promise<ColoringResult<WorkState>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = fillSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { id, round, add, remove } = parsed.data;
  const { data, error } = await ctx.supabase.rpc("coloring_fill", { p_work: id, p_round: round, p_add: add, p_remove: remove });
  return error ? refusal(error) : state(data);
}

export async function readWork(id: string): Promise<ColoringResult<WorkState>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!workIdSchema.safeParse(id).success) return fail("invalidInput");
  try {
    const work = await loadWorkState(ctx.supabase, ctx.member, id);
    return work ? { ok: true, data: work } : fail("notFound");
  } catch (error) {
    return fail("failed", error);
  }
}

export async function startOver(id: string): Promise<ColoringResult<WorkState>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!workIdSchema.safeParse(id).success) return fail("invalidInput");
  const { data, error } = await ctx.supabase.rpc("coloring_reset", { p_work: id });
  return error ? refusal(error) : state(data);
}

/** Colour it together, or keep it to myself again. Only its owner may. */
export async function shareWork(id: string, shared: boolean): Promise<ColoringResult<WorkState>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!workIdSchema.safeParse(id).success || typeof shared !== "boolean") return fail("invalidInput");
  const { data, error } = await ctx.supabase.rpc("coloring_share", { p_work: id, p_shared: shared });
  return error ? refusal(error) : state(data);
}

/**
 * Saves a converted photo as a page and starts colouring it, shared if they
 * chose so. If only the sharing fails the page is kept, private, and
 * `shared` says so.
 */
export async function savePhotoPage(input: SavePageInput): Promise<ColoringResult<SavedPage>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = savePageSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { supabase, member } = ctx;
  const { title, preset, page, thumb, share, photo } = parsed.data;

  let asset: RegisteredAsset | null = null;
  if (photo) {
    const registered = await registerUploadedAsset(supabase, member, { ...photo, kind: "photo" }, { visibility: "hidden", source: "coloring" });
    if (!registered.ok) return fail(registered.error);
    asset = registered.asset;
  }

  const { data: row, error } = await supabase
    .from("coloring_pages")
    .insert({
      space_id: member.spaceId,
      created_by: member.id,
      title,
      preset,
      geometry: page,
      region_count: page.regions.length,
      color_count: page.palette.length,
      thumb,
      source_media_id: asset?.id ?? null,
    })
    .select("id")
    .single();
  if (error || !row) {
    await asset?.discard();
    return fail("failed", error);
  }

  const { data: work, error: startError } = await start(supabase, { p_illustration: null, p_page: row.id, p_regions: null });
  if (startError) {
    await supabase.from("coloring_pages").delete().eq("id", row.id);
    await asset?.discard();
    return refusal(startError);
  }

  let shared = false;
  if (share) {
    const { error: shareError } = await supabase.rpc("coloring_share", { p_work: work, p_shared: true });
    if (shareError) logError("coloring.savePhotoPage", shareError);
    shared = !shareError;
  }

  after(async () => {
    await sweepOrphanedUploads(supabase, member).catch(() => 0);
    await sweepUnusedMedia(supabase, member, "coloring").catch(() => undefined);
  });
  return { ok: true, data: { id: work, shared } };
}

/** Removes a colouring of mine. A photo page goes with it, and the photo kept beside it. */
export async function removeWork(id: string): Promise<ColoringResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!workIdSchema.safeParse(id).success) return fail("invalidInput");
  const { supabase, member } = ctx;

  const { data: work, error } = await supabase
    .from("coloring_works")
    .select("page_id")
    .eq("id", id)
    .eq("created_by", member.id)
    .maybeSingle();
  if (error) return fail("failed", error);
  if (!work) return fail("notFound");

  if (!work.page_id) {
    const { error: removeError } = await supabase.rpc("coloring_remove", { p_work: id });
    return removeError ? refusal(removeError) : { ok: true, data: null };
  }

  const { data: page, error: pageError } = await supabase
    .from("coloring_pages")
    .delete()
    .eq("id", work.page_id)
    .eq("created_by", member.id)
    .select("source_media_id")
    .maybeSingle();
  if (pageError) return fail("failed", pageError);
  if (!page) return fail("notFound");
  if (page.source_media_id) {
    const { data: media } = await supabase
      .from("media_assets")
      .select("id, storage_path, metadata, uploaded_by")
      .eq("id", page.source_media_id)
      .maybeSingle();
    if (media) await removeMediaIfUnused(supabase, member, media).catch((cause) => logError("coloring.removeWork", cause));
  }
  return { ok: true, data: null };
}
