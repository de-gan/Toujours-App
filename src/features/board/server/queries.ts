import "server-only";

/**
 * Reads for the board, as the signed-in member under RLS: the space's board
 * (created on first visit if the space has none yet), its elements, and
 * signed links for its photos. Links are per request and per member.
 */
import type { Member } from "@/features/auth/session";
import { signAssets, type AssetRow, type Supabase } from "@/features/media/server/media";
import type { MediaEntry } from "../client/store";
import { isBackground } from "../model";
import { ITEM_COLUMNS, itemFromRow, type BoardItem, type ItemRow } from "../model";
import type { BoardData } from "../types";

/** More than any board will hold; keeps a single read bounded. */
const ITEM_LIMIT = 4000;

export async function boardFor(supabase: Supabase, member: Member): Promise<{ id: string; background: string }> {
  const read = () =>
    supabase.from("boards").select("id, background").eq("space_id", member.spaceId).maybeSingle();
  const { data, error } = await read();
  if (error) throw new Error(`board: ${error.message}`);
  if (data) return data;

  // The migration made one for every space; a space created later gets one here.
  // The insert returns the row itself: a second identical read would be
  // deduplicated within the render and return the first (empty) answer.
  const { data: created, error: insertError } = await supabase
    .from("boards")
    .insert({ space_id: member.spaceId, created_by: member.id })
    .select("id, background")
    .single();
  if (created) return created;
  if (insertError && insertError.code !== "23505") throw new Error(`board: ${insertError.message}`);
  // Someone else created it a moment ago: read it with a differently shaped request.
  const { data: existing, error: again } = await supabase
    .from("boards")
    .select("id, background")
    .eq("space_id", member.spaceId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (again || !existing) throw new Error(`board: ${again?.message ?? "missing"}`);
  return existing;
}

export async function signBoardAssets(
  supabase: Supabase,
  member: Member,
  assetIds: readonly string[],
): Promise<Record<string, MediaEntry>> {
  if (assetIds.length === 0) return {};
  const { data, error } = await supabase
    .from("media_assets")
    .select("id, storage_path, media_type, metadata")
    .eq("space_id", member.spaceId)
    .in("id", [...new Set(assetIds)]);
  if (error) throw new Error(`board media: ${error.message}`);
  const assets = (data ?? []) as AssetRow[];
  const { urls, expiresAt } = await signAssets(supabase, assets);
  return Object.fromEntries(assets.map((asset) => [asset.id, { urls: urls.get(asset.id) ?? {}, expiresAt }]));
}

export async function loadBoardItems(supabase: Supabase, boardId: string): Promise<BoardItem[]> {
  const { data, error } = await supabase
    .from("board_items")
    .select(ITEM_COLUMNS)
    .eq("board_id", boardId)
    .order("z", { ascending: true })
    .limit(ITEM_LIMIT);
  if (error) throw new Error(`board items: ${error.message}`);
  return ((data ?? []) as ItemRow[]).flatMap((row) => {
    const item = itemFromRow(row);
    return item ? [item] : [];
  });
}

export async function loadBoard(supabase: Supabase, member: Member): Promise<BoardData> {
  const board = await boardFor(supabase, member);
  const items = await loadBoardItems(supabase, board.id);
  const assetIds = items.flatMap((item) => (item.kind === "photo" ? [item.mediaAssetId] : []));
  const media = await signBoardAssets(supabase, member, assetIds);
  return {
    boardId: board.id,
    spaceId: member.spaceId,
    background: isBackground(board.background) ? board.background : "cork",
    items,
    media,
  };
}
