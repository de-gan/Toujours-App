"use server";

/**
 * Surprises: every mutation.
 *
 * - Who and which space come from the verified session, never from
 *   arguments; arguments are validated with zod.
 * - Writes run as the member under RLS, where only the space owner may
 *   create, change or delete surprises and their contents. The owner check
 *   here only turns a silent no-op into a clear answer.
 * - Photos and videos are uploaded by the browser to the owner's own folder
 *   and registered as *hidden* media: neither the row nor the file can be
 *   read by the partner until the present is open (is_media_revealed).
 */
import { logError } from "@/lib/log";
import type { Member } from "@/features/auth/session";
import { registerUploadedAsset, removeMediaIfUnused } from "@/features/memories/server/assets";
import { getMemberContext } from "@/features/memories/server/context";
import type { Supabase } from "@/features/memories/server/media";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/server";
import { ITEM_TYPE, MAX_ITEMS, MAX_PRESENTS, isOccasion, type Occasion } from "./constants";
import {
  experienceSchema,
  idSchema,
  localeSchema,
  moveSchema,
  presentSchema,
  presentUploadSchema,
  textItemSchema,
  type ExperienceInput,
  type PresentInput,
  type PresentUploadInput,
  type TextItemInput,
} from "./schemas";
import { AVAILABLE_OCCASIONS, isWrappingFor, nextWrapping } from "./themes/catalog";
import type { ActionResult, SurprisesError } from "./types";

/** A failure for the UI; `cause` (a Supabase or thrown error) is logged, never shown. */
const fail = (error: SurprisesError, cause?: unknown) => {
  logError("surprises", cause);
  return { ok: false as const, error };
};
const done = { ok: true as const, data: undefined };

type OwnerContext = { member: Member; supabase: Supabase };

async function ownerContext(): Promise<OwnerContext | SurprisesError> {
  const ctx = await getMemberContext();
  if (!ctx) return "notSignedIn";
  if (ctx.member.role !== "owner") return "notOwner";
  return ctx;
}

/** A present of this space, with what the checks need. */
async function findPresent(ctx: OwnerContext, id: string) {
  const { data } = await ctx.supabase
    .from("surprises")
    .select("id, parent_id, surprise_type, publish_at")
    .eq("id", id)
    .eq("space_id", ctx.member.spaceId)
    .not("parent_id", "is", null)
    .maybeSingle();
  return data && isOccasion(data.surprise_type) ? { ...data, occasion: data.surprise_type as Occasion } : null;
}

/* ---------------------------------------------------------- experiences */

/** Starts preparing an occasion, as a draft only the owner sees. */
export async function createExperience(input: {
  occasion: string;
  locale: Locale;
}): Promise<ActionResult<{ id: string }>> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const locale = localeSchema.safeParse(input.locale);
  const occasion = AVAILABLE_OCCASIONS.find((entry) => entry === input.occasion);
  if (!locale.success || !occasion) return fail("invalidInput");

  const t = await getDictionary(locale.data);
  const copy = t.surprises.themes[occasion as keyof typeof t.surprises.themes];
  const { data, error } = await ctx.supabase
    .from("surprises")
    .insert({
      space_id: ctx.member.spaceId,
      created_by: ctx.member.id,
      surprise_type: occasion,
      title: copy.defaultTitle,
      description: copy.defaultIntro,
      status: "draft",
      publish_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) return fail("failed", error);
  return { ok: true, data: { id: data.id } };
}

export async function updateExperience(input: ExperienceInput): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const parsed = experienceSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { id, title, description, ready, publishAt } = parsed.data;

  const { data, error } = await ctx.supabase
    .from("surprises")
    .update({ title, description, status: ready ? "published" : "draft", publish_at: publishAt })
    .eq("id", id)
    .eq("space_id", ctx.member.spaceId)
    .is("parent_id", null)
    .select("id");
  if (error) return fail("failed", error);
  return data && data.length > 0 ? done : fail("notFound");
}

/* -------------------------------------------------------------- presents */

/** Adds a wrapped draft present under the tree; the owner then fills it. */
export async function createPresent(input: {
  experienceId: string;
  locale: Locale;
}): Promise<ActionResult<{ id: string }>> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const experienceId = idSchema.safeParse(input.experienceId);
  const locale = localeSchema.safeParse(input.locale);
  if (!experienceId.success || !locale.success) return fail("invalidInput");

  const { data: experience } = await ctx.supabase
    .from("surprises")
    .select("id, surprise_type")
    .eq("id", experienceId.data)
    .eq("space_id", ctx.member.spaceId)
    .is("parent_id", null)
    .maybeSingle();
  if (!experience || !isOccasion(experience.surprise_type)) return fail("notFound");

  const { data: siblings } = await ctx.supabase.from("surprises").select("position").eq("parent_id", experience.id);
  const count = siblings?.length ?? 0;
  if (count >= MAX_PRESENTS) return fail("tooMany");
  const position = Math.max(-1, ...(siblings ?? []).map((row) => row.position)) + 1;

  const t = await getDictionary(locale.data);
  const { data, error } = await ctx.supabase
    .from("surprises")
    .insert({
      space_id: ctx.member.spaceId,
      created_by: ctx.member.id,
      parent_id: experience.id,
      surprise_type: experience.surprise_type,
      title: t.surprises.editor.defaultTitle,
      wrapping: nextWrapping(experience.surprise_type, count),
      position,
      status: "draft",
      publish_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) return fail("failed", error);
  return { ok: true, data: { id: data.id } };
}

export async function updatePresent(input: PresentInput): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const parsed = presentSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { id, title, label, wrapping, ready, appearAt, unlockAt } = parsed.data;

  const present = await findPresent(ctx, id);
  if (!present) return fail("notFound");
  if (!isWrappingFor(present.occasion, wrapping)) return fail("invalidInput");

  const { data, error } = await ctx.supabase
    .from("surprises")
    .update({
      title,
      label,
      wrapping,
      status: ready ? "published" : "draft",
      // "As soon as it's ready": the moment it was made ready, kept when edited later.
      publish_at: appearAt ?? (ready ? minIso(present.publish_at, new Date().toISOString()) : new Date().toISOString()),
      reveal_at: unlockAt,
    })
    .eq("id", id)
    .select("id");
  if (error) return fail("failed", error);
  return data && data.length > 0 ? done : fail("notFound");
}

const minIso = (a: string, b: string) => (Date.parse(a) <= Date.parse(b) ? a : b);

/** Swaps a present with its neighbour under the tree. */
export async function movePresent(input: { id: string; direction: "up" | "down" }): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const present = await findPresent(ctx, parsed.data.id);
  if (!present) return fail("notFound");

  const { data: siblings } = await ctx.supabase
    .from("surprises")
    .select("id, position, created_at")
    .eq("parent_id", present.parent_id!);
  return reorder(ctx, "surprises", siblings ?? [], parsed.data.id, parsed.data.direction);
}

/** Deletes a present, what it holds, and its now-unused photos and videos. */
export async function deletePresent(id: string): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  if (!idSchema.safeParse(id).success) return fail("invalidInput");
  const present = await findPresent(ctx, id);
  if (!present) return fail("notFound");

  const media = await itemMedia(ctx, { presentId: id });
  const { data, error } = await ctx.supabase.from("surprises").delete().eq("id", id).select("id");
  if (error) return fail("failed", error);
  if (!data || data.length === 0) return fail("notFound");
  for (const asset of media) await removeMediaIfUnused(ctx.supabase, ctx.member, asset);
  return done;
}

/* -------------------------------------------------------------- contents */

async function itemCount(ctx: OwnerContext, presentId: string) {
  const { data } = await ctx.supabase.from("surprise_items").select("position").eq("surprise_id", presentId);
  const rows = data ?? [];
  return { count: rows.length, next: Math.max(-1, ...rows.map((row) => row.position)) + 1 };
}

export async function addTextItem(presentId: string, input: TextItemInput): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const parsed = textItemSchema.safeParse(input);
  if (!idSchema.safeParse(presentId).success || !parsed.success) return fail("invalidInput");
  if (!(await findPresent(ctx, presentId))) return fail("notFound");
  const { count, next } = await itemCount(ctx, presentId);
  if (count >= MAX_ITEMS) return fail("tooMany");

  const { error } = await ctx.supabase.from("surprise_items").insert({
    surprise_id: presentId,
    item_type: ITEM_TYPE[parsed.data.kind],
    content: parsed.data.text,
    position: next,
    status: "published",
  });
  return error ? fail("failed", error) : done;
}

export async function updateTextItem(id: string, input: TextItemInput): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const parsed = textItemSchema.safeParse(input);
  if (!idSchema.safeParse(id).success || !parsed.success) return fail("invalidInput");

  const { data, error } = await ctx.supabase
    .from("surprise_items")
    .update({ content: parsed.data.text })
    .eq("id", id)
    .eq("item_type", ITEM_TYPE[parsed.data.kind])
    .select("id");
  if (error) return fail("failed", error);
  return data && data.length > 0 ? done : fail("notFound");
}

export async function moveItem(input: { id: string; direction: "up" | "down" }): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { data: item } = await ctx.supabase
    .from("surprise_items")
    .select("surprise_id")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!item) return fail("notFound");
  const { data: siblings } = await ctx.supabase
    .from("surprise_items")
    .select("id, position, created_at")
    .eq("surprise_id", item.surprise_id);
  return reorder(ctx, "surprise_items", siblings ?? [], parsed.data.id, parsed.data.direction);
}

export async function deleteItem(id: string): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  if (!idSchema.safeParse(id).success) return fail("invalidInput");
  const media = await itemMedia(ctx, { itemId: id });
  const { data, error } = await ctx.supabase.from("surprise_items").delete().eq("id", id).select("id");
  if (error) return fail("failed", error);
  if (!data || data.length === 0) return fail("notFound");
  for (const asset of media) await removeMediaIfUnused(ctx.supabase, ctx.member, asset);
  return done;
}

/** Saves an uploaded photo or video into a present, as hidden media. */
export async function addMediaItem(input: PresentUploadInput): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const parsed = presentUploadSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { presentId, ...upload } = parsed.data;
  if (!(await findPresent(ctx, presentId))) return fail("notFound");
  const { count, next } = await itemCount(ctx, presentId);
  if (count >= MAX_ITEMS) return fail("tooMany");

  const registered = await registerUploadedAsset(ctx.supabase, ctx.member, upload, {
    visibility: "hidden",
    source: "surprises",
  });
  if (!registered.ok) return fail(registered.error);

  const { error } = await ctx.supabase.from("surprise_items").insert({
    surprise_id: presentId,
    item_type: ITEM_TYPE[upload.kind],
    media_asset_id: registered.asset.id,
    position: next,
    status: "published",
  });
  if (error) {
    await registered.asset.discard();
    return fail("failed", error);
  }
  return done;
}

/* ---------------------------------------------------------------- opening */

/** Records the partner's first opening of a present. Allowed only once it is open (RLS). */
export async function markPresentOpened(id: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(id).success) return fail("invalidInput");
  if (ctx.member.role === "owner") return done; // previews are not openings
  const { error } = await ctx.supabase
    .from("surprise_openings")
    .upsert({ surprise_id: id, user_id: ctx.member.id }, { onConflict: "surprise_id,user_id", ignoreDuplicates: true });
  return error ? fail("notAllowed") : done;
}

/* ---------------------------------------------------------------- helpers */

async function itemMedia(ctx: OwnerContext, where: { presentId: string } | { itemId: string }) {
  let query = ctx.supabase
    .from("surprise_items")
    .select("media:media_assets!surprise_items_media_asset_id_fkey(id, storage_path, metadata, uploaded_by)");
  query = "presentId" in where ? query.eq("surprise_id", where.presentId) : query.eq("id", where.itemId);
  const { data } = await query;
  return (data ?? []).flatMap((row) => {
    const media = row.media as { id: string; storage_path: string; metadata: unknown; uploaded_by: string } | null;
    return media ? [media] : [];
  });
}

/** Moves one row a step within its siblings, renumbering them 0..n so positions stay unique. */
async function reorder(
  ctx: OwnerContext,
  table: "surprises" | "surprise_items",
  siblings: { id: string; position: number; created_at: string }[],
  id: string,
  direction: "up" | "down",
): Promise<ActionResult> {
  const ordered = siblings
    .slice()
    .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
    .map((row) => row.id);
  const from = ordered.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0) return fail("notFound");
  if (to < 0 || to >= ordered.length) return done;
  [ordered[from], ordered[to]] = [ordered[to], ordered[from]];

  const results = await Promise.all(
    ordered.map((rowId, position) => ctx.supabase.from(table).update({ position }).eq("id", rowId)),
  );
  const failed = results.find((result) => result.error);
  return failed ? fail("failed", failed.error) : done;
}
