"use server";

/**
 * Surprises: every mutation.
 *
 * - Who and which space come from the verified session, never from
 *   arguments; arguments are validated with zod.
 * - Writes run as the member under RLS, where only the space owner may
 *   create, change or delete surprises and their contents. The owner check
 *   here only turns a silent no-op into a clear answer.
 * - Photos, films and recordings are uploaded by the browser to the owner's
 *   own folder and registered as *hidden* media: neither the row nor the
 *   file can be read by the partner until the present is open
 *   (is_media_revealed).
 * - A present holds one experience (experiences/schemas.ts): its public
 *   config in surprise_items.config, its answers (quiz, mystery) in
 *   surprise_item_secrets, which only the owner can read. The partner's
 *   guesses are checked by check_present_answer().
 */
import { logError } from "@/lib/log";
import type { Member } from "@/features/auth/session";
import { registerUploadedAsset, removeMediaIfUnused } from "@/features/media/server/assets";
import { getMemberContext } from "@/features/auth/context";
import type { Supabase } from "@/features/media/server/media";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/server";
import { MAX_PRESENTS, isOccasion, type Occasion } from "./constants";
import { contentSchema, itemTypeFor, mediaRule, type ContentInput } from "./experiences/schemas";
import type { MediaView, MysteryCheck, PresentContentsView, QuizCheck } from "./experiences/types";
import {
  answerSchema,
  experienceSchema,
  idSchema,
  localeSchema,
  mediaChangeSchema,
  moveSchema,
  presentSchema,
  type AnswerInput,
  type ExperienceInput,
  type MediaChange,
  type PresentInput,
} from "./schemas";
import { loadItemMedia, loadPresentContents as readPresentContents } from "./server/queries";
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

type StoredMedia = { id: string; storage_path: string; metadata: unknown; uploaded_by: string; media_type: string };

/**
 * Saves what a present holds: its type, its content, its answers and its
 * photo, film or recording. A new upload is verified and recorded as hidden
 * media first; a replaced or no longer needed one is removed once nothing
 * uses it. Anything left from the old list of items is folded away.
 */
export async function savePresentContent(input: {
  presentId: string;
  content: ContentInput;
  media: MediaChange;
}): Promise<ActionResult> {
  const ctx = await ownerContext();
  if (typeof ctx === "string") return fail(ctx);
  const presentId = idSchema.safeParse(input.presentId);
  const parsed = contentSchema.safeParse(input.content);
  const change = mediaChangeSchema.safeParse(input.media);
  if (!presentId.success || !change.success) return fail("invalidInput");
  // The editor checks each field first; this is the line that holds.
  if (!parsed.success) return fail("invalidInput");
  const content = parsed.data;
  if (!(await findPresent(ctx, presentId.data))) return fail("notFound");

  const { data: items, error: itemsError } = await ctx.supabase
    .from("surprise_items")
    .select(
      "id, position, created_at, media:media_assets!surprise_items_media_asset_id_fkey(id, storage_path, metadata, uploaded_by, media_type)",
    )
    .eq("surprise_id", presentId.data)
    .overrideTypes<{ id: string; position: number; created_at: string; media: StoredMedia | null }[], { merge: false }>();
  if (itemsError) return fail("failed", itemsError);
  const ordered = (items ?? []).slice().sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  const main = ordered[0] ?? null;

  // Which media the present keeps.
  const rule = mediaRule(content);
  const upload = change.data.action === "upload" ? change.data : null;
  if (upload && (!rule || upload.kind !== rule.kind)) return fail("invalidInput");
  let mediaId: string | null = null;
  let discardUpload: (() => Promise<void>) | null = null;
  if (upload) {
    const object = { path: upload.path, kind: upload.kind, derivatives: upload.derivatives, metadata: upload.metadata };
    const registered = await registerUploadedAsset(ctx.supabase, ctx.member, object, {
      visibility: "hidden",
      source: "surprises",
    });
    if (!registered.ok) return fail(registered.error);
    mediaId = registered.asset.id;
    discardUpload = registered.asset.discard;
  } else if (change.data.action === "keep" && rule && main?.media?.media_type === rule.kind) {
    mediaId = main.media.id;
  }
  if (rule?.required && !mediaId) return fail("mediaRequired");

  const fields = {
    item_type: itemTypeFor(content),
    config: content.config,
    content: null,
    media_asset_id: mediaId,
    position: 0,
    status: "published",
  };
  let itemId = main?.id ?? null;
  if (itemId) {
    const { error } = await ctx.supabase.from("surprise_items").update(fields).eq("id", itemId);
    if (error) {
      await discardUpload?.();
      return fail("failed", error);
    }
  } else {
    const { data, error } = await ctx.supabase
      .from("surprise_items")
      .insert({ ...fields, surprise_id: presentId.data })
      .select("id")
      .single();
    if (error || !data) {
      await discardUpload?.();
      return fail("failed", error);
    }
    itemId = data.id;
  }

  // The answers, kept apart (owner only).
  const secret = "secret" in content ? content.secret : null;
  const secretResult = secret
    ? await ctx.supabase.from("surprise_item_secrets").upsert({ item_id: itemId, secret }, { onConflict: "item_id" })
    : await ctx.supabase.from("surprise_item_secrets").delete().eq("item_id", itemId);
  if (secretResult.error) return fail("failed", secretResult.error);

  const { error: typeError } = await ctx.supabase
    .from("surprises")
    .update({ present_type: content.type })
    .eq("id", presentId.data);
  if (typeError) return fail("failed", typeError);

  // What is no longer used: older items, and a replaced or dropped file.
  const leftovers = ordered.slice(1);
  if (leftovers.length > 0) {
    await ctx.supabase
      .from("surprise_items")
      .delete()
      .in(
        "id",
        leftovers.map((item) => item.id),
      );
  }
  const released = [...(main?.media && main.media.id !== mediaId ? [main.media] : []), ...leftovers.flatMap((item) => (item.media ? [item.media] : []))];
  for (const media of released) await removeMediaIfUnused(ctx.supabase, ctx.member, media);
  return done;
}

/**
 * An opened present's contents, for the stage: only what the viewer may
 * see (RLS), fetched when it is opened, never before.
 */
export async function loadPresentContents(presentId: string): Promise<ActionResult<PresentContentsView>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(presentId).success) return fail("invalidInput");
  try {
    const contents = await readPresentContents(ctx.supabase, ctx.member, presentId);
    return contents ? { ok: true, data: contents } : fail("notAllowed");
  } catch (error) {
    return fail("failed", error);
  }
}

/**
 * A guess at a quiz or lesson question, or a mystery, checked by the database against
 * the owner's answers (check_present_answer): the answers never reach the
 * browser. A solved mystery brings its reveal and photo.
 */
export async function checkPresentAnswer(input: AnswerInput): Promise<ActionResult<QuizCheck | MysteryCheck>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const value = parsed.data;
  const { data, error } = await ctx.supabase.rpc("check_present_answer", {
    p_item: value.itemId,
    p_step: value.type === "mystery" ? 0 : value.question,
    p_answer: value.type === "quiz" ? String(value.option) : value.answer,
  });
  if (error) return fail("failed", error);
  const result = (data ?? null) as Record<string, unknown> | null;
  if (!result || typeof result.correct !== "boolean") return fail("notAllowed");

  if (value.type !== "mystery") {
    return {
      ok: true,
      data: {
        correct: result.correct,
        answer: typeof result.answer === "number" ? result.answer : -1,
        expected: typeof result.expected === "string" ? result.expected : null,
        explanation: typeof result.explanation === "string" ? result.explanation : null,
      },
    };
  }
  let media: MediaView | null = null;
  if (result.correct) media = await loadItemMedia(ctx.supabase, value.itemId);
  return {
    ok: true,
    data: { correct: result.correct, reveal: typeof result.reveal === "string" ? result.reveal : null, media },
  };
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
