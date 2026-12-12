"use server";

/**
 * Board actions that need the server: verifying an uploaded photo before it
 * is pinned, and signing photo links. Everything else (moving, editing,
 * deleting elements) is written from the browser as the member, under RLS.
 *
 * Who and which space come from the verified session, never from arguments;
 * arguments are validated with zod.
 */
import { after } from "next/server";
import { z } from "zod";
import { getMemberContext } from "@/features/auth/context";
import { registerUploadedAsset } from "@/features/media/server/assets";
import { sweepOrphanedUploads } from "@/features/media/server/cleanup";
import { logError } from "@/lib/log";
import type { MediaEntry } from "./client/store";
import { ITEM_COLUMNS, placementSchema, type ItemRow, type Placement } from "./model";
import { sweepUnusedBoardMedia } from "./server/cleanup";
import { boardFor, signBoardAssets } from "./server/queries";
import type { BoardActionError, BoardActionResult, PinnedPhoto } from "./types";

const fail = (error: BoardActionError, cause?: unknown) => {
  logError("board", cause);
  return { ok: false as const, error };
};

const derivativeExt = z.enum(["webp", "jpg"]).nullable().optional();

const pinPhotoSchema = z.object({
  upload: z.object({
    path: z.string().min(1).max(300),
    derivatives: z.object({ thumb: derivativeExt, display: derivativeExt }),
    metadata: z.object({
      width: z.number().int().positive().max(100_000).optional(),
      height: z.number().int().positive().max(100_000).optional(),
    }),
  }),
  placement: placementSchema,
});

export type PinPhotoInput = { upload: z.infer<typeof pinPhotoSchema>["upload"]; placement: Placement };

/** Checks an upload the browser just made, records it, and pins it to the board. */
export async function pinPhoto(input: PinPhotoInput): Promise<BoardActionResult<PinnedPhoto>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { supabase, member } = ctx;
  const parsed = pinPhotoSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { upload, placement } = parsed.data;

  let boardId: string;
  try {
    boardId = (await boardFor(supabase, member)).id;
  } catch (error) {
    return fail("failed", error);
  }

  const registered = await registerUploadedAsset(
    supabase,
    member,
    { path: upload.path, kind: "photo", derivatives: upload.derivatives, metadata: upload.metadata },
    { visibility: "shared", source: "board" },
  );
  if (!registered.ok) return fail(registered.error);
  const asset = registered.asset;

  const { data: row, error } = await supabase
    .from("board_items")
    .insert({
      id: placement.id,
      board_id: boardId,
      space_id: member.spaceId,
      kind: "photo",
      media_asset_id: asset.id,
      created_by: member.id,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
      rotation: placement.rotation,
      z: placement.z,
      content: placement.content,
    })
    .select(ITEM_COLUMNS)
    .single();
  if (error || !row) {
    await asset.discard();
    return fail("failed", error);
  }

  const media = await signBoardAssets(supabase, member, [asset.id]).catch(() => ({}) as Record<string, MediaEntry>);
  after(async () => {
    await sweepOrphanedUploads(supabase, member).catch(() => 0);
    await sweepUnusedBoardMedia(supabase, member).catch(() => undefined);
  });
  return {
    ok: true,
    data: {
      row: row as ItemRow,
      assetId: asset.id,
      media: media[asset.id] ?? { urls: {}, expiresAt: Date.now() },
    },
  };
}

const idsSchema = z.array(z.uuid()).min(1).max(500);

/** Fresh signed links for photos on the board (they last an hour). */
export async function signBoardMedia(ids: string[]): Promise<BoardActionResult<Record<string, MediaEntry>>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return fail("invalidInput");
  try {
    return { ok: true, data: await signBoardAssets(ctx.supabase, ctx.member, parsed.data) };
  } catch (error) {
    return fail("failed", error);
  }
}
