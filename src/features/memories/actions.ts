"use server";

/**
 * Memories and albums: every mutation and incremental read.
 *
 * - Who and which space come from the verified session (getMemberContext),
 *   never from arguments. Arguments are validated with zod.
 * - All database and Storage calls run as the member, under RLS and the
 *   Storage policies. Ownership is also checked here so the UI gets a clear
 *   answer instead of a silent no-op.
 * - Uploads go straight from the browser to the member's own Storage folder;
 *   `finalizeUpload` then verifies the object (path, size, type, signature)
 *   before any row points at it.
 */
import { logError } from "@/lib/log";
import { after } from "next/server";
import {
  albumDetailsSchema,
  finalizeUploadSchema,
  idListSchema,
  idSchema,
  listQuerySchema,
  translateRequestSchema,
  updateMemorySchema,
  type AlbumDetailsInput,
  type FinalizeUploadInput,
  type ListQuery,
  type TranslateRequest,
} from "./schemas";
import { registerUploadedAsset, removeMediaIfUnused } from "./server/assets";
import { sweepOrphanedUploads } from "./server/cleanup";
import { getMemberContext } from "./server/context";
import { getMemories, listMemories } from "./server/queries";
import { fillMemoryTranslations, prepareMemoryTranslation } from "./server/translations";
import type { ActionResult, MemoriesError, MemoryTranslation, MemoryView, Page } from "./types";

/** A failure for the UI; `cause` (a Supabase or thrown error) is logged, never shown. */
const fail = (error: MemoriesError, cause?: unknown) => {
  logError("memories", cause);
  return { ok: false as const, error };
};

/* ---------------------------------------------------------------- reads */

export async function loadMemories(query: ListQuery): Promise<ActionResult<Page<MemoryView>>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = listQuerySchema.safeParse(query);
  if (!parsed.success) return fail("invalidInput");
  try {
    return { ok: true, data: await listMemories(ctx.supabase, ctx.member, parsed.data) };
  } catch (error) {
    return fail("failed", error);
  }
}

/** Fresh signed URLs for memories whose links have lapsed or are about to. */
export async function refreshMemories(ids: string[]): Promise<ActionResult<MemoryView[]>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = idListSchema.safeParse(ids);
  if (!parsed.success) return fail("invalidInput");
  try {
    return { ok: true, data: await getMemories(ctx.supabase, ctx.member, parsed.data) };
  } catch (error) {
    return fail("failed", error);
  }
}

/**
 * Titles and captions in the reader's language for memories that have no
 * current translation yet. Each is generated once on the server, stored, and
 * reused by later readers. Failures simply return fewer entries: the reader
 * keeps seeing the original.
 */
export async function translateMemories(
  request: TranslateRequest,
): Promise<ActionResult<Record<string, MemoryTranslation>>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = translateRequestSchema.safeParse(request);
  if (!parsed.success) return fail("invalidInput");
  try {
    return {
      ok: true,
      data: await fillMemoryTranslations(ctx.supabase, ctx.member, parsed.data.ids, parsed.data.locale),
    };
  } catch (error) {
    return fail("failed", error);
  }
}

/* --------------------------------------------------------------- upload */

export async function finalizeUpload(input: FinalizeUploadInput): Promise<ActionResult<MemoryView>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { supabase, member } = ctx;

  const parsed = finalizeUploadSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { path, kind, derivatives, metadata, details, albumIds } = parsed.data;

  const registered = await registerUploadedAsset(
    supabase,
    member,
    { path, kind, derivatives, metadata },
    { visibility: "shared", source: "memories" },
  );
  if (!registered.ok) return fail(registered.error);
  const asset = registered.asset;

  const { data: memory, error: memoryError } = await supabase
    .from("memories")
    .insert({
      space_id: member.spaceId,
      created_by: member.id,
      media_asset_id: asset.id,
      title: details.title,
      caption: details.caption,
      event_date: details.eventDate,
    })
    .select("id")
    .single();
  if (memoryError || !memory) {
    await asset.discard();
    return fail("failed", memoryError);
  }

  if (albumIds.length > 0) {
    // Album assignment is best effort: the memory itself is saved either way.
    await supabase.from("memory_albums").upsert(
      albumIds.map((albumId) => ({ album_id: albumId, memory_id: memory.id })),
      { onConflict: "album_id,memory_id", ignoreDuplicates: true },
    );
  }

  after(async () => {
    await prepareMemoryTranslation(supabase, member, memory.id).catch(() => undefined);
    await sweepOrphanedUploads(supabase, member).catch(() => 0);
  });

  const [view] = await getMemories(supabase, member, [memory.id]);
  return view ? { ok: true, data: view } : fail("failed");
}

/* ------------------------------------------------------- edit and delete */

async function syncAlbums(
  ctx: NonNullable<Awaited<ReturnType<typeof getMemberContext>>>,
  memoryId: string,
  albumIds: readonly string[],
) {
  const { data: current } = await ctx.supabase.from("memory_albums").select("album_id").eq("memory_id", memoryId);
  const have = new Set((current ?? []).map((row) => row.album_id));
  const want = new Set(albumIds);
  const add = [...want].filter((id) => !have.has(id));
  const remove = [...have].filter((id) => !want.has(id));
  if (add.length > 0) {
    await ctx.supabase.from("memory_albums").upsert(
      add.map((albumId) => ({ album_id: albumId, memory_id: memoryId })),
      { onConflict: "album_id,memory_id", ignoreDuplicates: true },
    );
  }
  if (remove.length > 0) {
    await ctx.supabase.from("memory_albums").delete().eq("memory_id", memoryId).in("album_id", remove);
  }
}

export async function updateMemory(input: {
  id: string;
  details: unknown;
  albumIds: string[];
}): Promise<ActionResult<MemoryView>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = updateMemorySchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { id, details, albumIds } = parsed.data;

  const { data, error } = await ctx.supabase
    .from("memories")
    .update({
      title: details.title,
      caption: details.caption,
      event_date: details.eventDate,
    })
    .eq("id", id)
    .eq("space_id", ctx.member.spaceId)
    .eq("created_by", ctx.member.id)
    .select("id");
  if (error) return fail("failed", error);
  if (!data || data.length === 0) return fail("notAllowed");

  await syncAlbums(ctx, id, albumIds);
  // An edited original makes old translations stale (fingerprint mismatch);
  // prepare the new one after responding.
  after(() => prepareMemoryTranslation(ctx.supabase, ctx.member, id).catch(() => undefined));
  const [view] = await getMemories(ctx.supabase, ctx.member, [id]);
  return view ? { ok: true, data: view } : fail("failed");
}

/**
 * Deletes a memory the member created, then its media row and files when
 * nothing else uses them. Order matters: memory → media row → Storage.
 * A Storage failure leaves only unreferenced files, which the sweep removes.
 */
export async function deleteMemory(id: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(id).success) return fail("invalidInput");
  const { supabase, member } = ctx;

  const { data: memory } = await supabase
    .from("memories")
    .select("id, created_by, media:media_assets!memories_media_asset_id_fkey(id, storage_path, metadata, uploaded_by)")
    .eq("id", id)
    .eq("space_id", member.spaceId)
    .maybeSingle();
  if (!memory) return fail("notFound");
  if (memory.created_by !== member.id) return fail("notAllowed");

  const { data: deleted, error } = await supabase
    .from("memories")
    .delete()
    .eq("id", id)
    .eq("created_by", member.id)
    .select("id");
  if (error) return fail("failed", error);
  if (!deleted || deleted.length === 0) return fail("notAllowed");

  const media = memory.media as { id: string; storage_path: string; metadata: unknown; uploaded_by: string } | null;
  if (media) await removeMediaIfUnused(supabase, member, media);
  return { ok: true };
}

/* --------------------------------------------------------------- albums */

export async function createAlbum(input: AlbumDetailsInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = albumDetailsSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("albums")
    .insert({
      space_id: ctx.member.spaceId,
      created_by: ctx.member.id,
      title: parsed.data.title,
      description: parsed.data.description,
    })
    .select("id")
    .single();
  return error || !data ? fail("failed", error) : { ok: true, data: { id: data.id } };
}

/** Both members may edit any album in their space (shared albums). */
export async function updateAlbum(id: string, input: AlbumDetailsInput): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = albumDetailsSchema.safeParse(input);
  if (!idSchema.safeParse(id).success || !parsed.success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("albums")
    .update({ title: parsed.data.title, description: parsed.data.description })
    .eq("id", id)
    .eq("space_id", ctx.member.spaceId)
    .select("id");
  if (error) return fail("failed", error);
  return data && data.length > 0 ? { ok: true } : fail("notFound");
}

/** The cover must be media of a memory in this album (and so in this space). */
export async function setAlbumCover(albumId: string, mediaId: string | null): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(albumId).success || (mediaId !== null && !idSchema.safeParse(mediaId).success)) {
    return fail("invalidInput");
  }
  if (mediaId) {
    const { count } = await ctx.supabase
      .from("memories")
      .select("id, memory_albums!inner(album_id)", { count: "exact", head: true })
      .eq("space_id", ctx.member.spaceId)
      .eq("media_asset_id", mediaId)
      .eq("memory_albums.album_id", albumId);
    if (!count) return fail("notAllowed");
  }
  const { data, error } = await ctx.supabase
    .from("albums")
    .update({ cover_media_id: mediaId })
    .eq("id", albumId)
    .eq("space_id", ctx.member.spaceId)
    .select("id");
  if (error) return fail("failed", error);
  return data && data.length > 0 ? { ok: true } : fail("notFound");
}

/** Creator or space owner (the delete policy). Memories in it are kept. */
export async function deleteAlbum(id: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(id).success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("albums")
    .delete()
    .eq("id", id)
    .eq("space_id", ctx.member.spaceId)
    .select("id");
  if (error) return fail("failed", error);
  return data && data.length > 0 ? { ok: true } : fail("notAllowed");
}

export async function addToAlbum(albumId: string, memoryIds: string[]): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(albumId).success || !idListSchema.safeParse(memoryIds).success) return fail("invalidInput");
  const { error } = await ctx.supabase.from("memory_albums").upsert(
    memoryIds.map((memoryId) => ({ album_id: albumId, memory_id: memoryId })),
    { onConflict: "album_id,memory_id", ignoreDuplicates: true },
  );
  return error ? fail("failed", error) : { ok: true };
}

export async function removeFromAlbum(albumId: string, memoryId: string): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!idSchema.safeParse(albumId).success || !idSchema.safeParse(memoryId).success) return fail("invalidInput");

  // A cover that leaves the album is cleared, so covers always come from the album.
  const { data: memory } = await ctx.supabase
    .from("memories")
    .select("media_asset_id")
    .eq("id", memoryId)
    .maybeSingle();
  const { error } = await ctx.supabase.from("memory_albums").delete().eq("album_id", albumId).eq("memory_id", memoryId);
  if (error) return fail("failed", error);
  if (memory) {
    await ctx.supabase
      .from("albums")
      .update({ cover_media_id: null })
      .eq("id", albumId)
      .eq("cover_media_id", memory.media_asset_id);
  }
  return { ok: true };
}
