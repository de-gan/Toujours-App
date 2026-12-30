import "server-only";

/**
 * Private media delivery and checks. Everything here runs with the member's
 * own session, so Storage policies decide what can be signed or read.
 */
import { parseMediaMetadata } from "@/components/media/types";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  MEDIA_BUCKET,
  SIGNED_URL_TTL_SECONDS,
  isAudioMime,
  isImageMime,
  isVideoMime,
  type MemoryMediaKind,
  type UploadKind,
} from "../constants";
import { sameFamily, sniffMime } from "../sniff";
import type { MediaUrls } from "../types";

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type AssetRow = {
  id: string;
  storage_path: string;
  media_type: string;
  metadata: unknown;
};

export function memoryKind(value: string): MemoryMediaKind {
  return value === "video" || value === "drawing" ? value : "photo";
}

/** Storage paths of an asset: the original plus any derivatives recorded in metadata. */
export function assetPaths(asset: Pick<AssetRow, "storage_path" | "metadata">): string[] {
  const meta = parseMediaMetadata(asset.metadata);
  return [asset.storage_path, meta.thumb_path, meta.display_path, meta.poster_path].filter(
    (path): path is string => typeof path === "string",
  );
}

/**
 * Signs every path the views need in one request. URLs are per request and
 * per member; nothing here is cached across users.
 */
export async function signAssets(
  supabase: Supabase,
  assets: readonly AssetRow[],
): Promise<{ urls: Map<string, MediaUrls>; expiresAt: number }> {
  const expiresAt = Date.now() + SIGNED_URL_TTL_SECONDS * 1000;
  const urls = new Map<string, MediaUrls>();
  if (assets.length === 0) return { urls, expiresAt };

  const paths = [...new Set(assets.flatMap(assetPaths))];
  const { data } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
  const signed = new Map<string, string>();
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl && !entry.error) signed.set(entry.path, entry.signedUrl);
  }

  for (const asset of assets) {
    const meta = parseMediaMetadata(asset.metadata);
    const original = signed.get(asset.storage_path);
    const isVideo = asset.media_type === "video";
    const poster = meta.poster_path ? signed.get(meta.poster_path) : undefined;
    const thumb = meta.thumb_path ? signed.get(meta.thumb_path) : undefined;
    const display = meta.display_path ? signed.get(meta.display_path) : undefined;
    urls.set(asset.id, {
      original,
      poster,
      thumb: thumb ?? (isVideo ? poster : display ?? original),
      display: isVideo ? poster : display ?? original,
    });
  }
  return { urls, expiresAt };
}

/** Reads the first bytes of a stored object through a one-minute signed URL. */
export async function verifySignature(supabase: Supabase, path: string, declared: string): Promise<boolean> {
  const { data } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, 60);
  if (!data?.signedUrl) return false;
  try {
    const response = await fetch(data.signedUrl, { headers: { Range: "bytes=0-63" }, cache: "no-store" });
    if (!response.ok) return false;
    const bytes = new Uint8Array(await response.arrayBuffer()).subarray(0, 64);
    const sniffed = sniffMime(bytes);
    return sniffed !== null && sameFamily(declared, sniffed);
  } catch {
    return false;
  }
}

export function mimeMatchesKind(mime: string, kind: UploadKind): boolean {
  if (kind === "audio") return isAudioMime(mime);
  return kind === "video" ? isVideoMime(mime) : isImageMime(mime);
}

/**
 * Is this media used anywhere (a memory, a board element, a cover, a present, a bucket-list item)? Deleting a
 * media row would silently clear those references (ON DELETE SET NULL).
 * Album covers are the exception: clearing a cover is the expected outcome.
 */
export async function mediaInUseElsewhere(supabase: Supabase, mediaId: string): Promise<boolean> {
  const checks = await Promise.all([
    supabase.from("memories").select("id", { count: "exact", head: true }).eq("media_asset_id", mediaId),
    supabase.from("board_items").select("id", { count: "exact", head: true }).eq("media_asset_id", mediaId),
    supabase.from("events").select("id", { count: "exact", head: true }).eq("cover_media_id", mediaId),
    supabase.from("surprises").select("id", { count: "exact", head: true }).eq("cover_media_id", mediaId),
    supabase.from("surprise_items").select("id", { count: "exact", head: true }).eq("media_asset_id", mediaId),
    supabase.from("home_updates").select("id", { count: "exact", head: true }).eq("media_asset_id", mediaId),
    supabase.from("bucket_list_items").select("id", { count: "exact", head: true }).eq("media_asset_id", mediaId),
    supabase.from("world_stars").select("id", { count: "exact", head: true }).eq("image_media_id", mediaId),
    supabase.from("coloring_pages").select("id", { count: "exact", head: true }).eq("source_media_id", mediaId),
  ]);
  // Any failed check counts as "in use": keeping a file is the safe mistake.
  return checks.some((result) => result.error !== null || (result.count ?? 0) > 0);
}
