import "server-only";

/**
 * Photos taken off the board. Deleting an element never deletes its file
 * straight away: undo may bring it back, and the partner may have pinned a
 * copy. A day after upload, the uploader's board photos that nothing points
 * to any more are removed, with their own session (only their own files).
 */
import type { Member } from "@/features/auth/session";
import { removeMediaIfUnused } from "@/features/media/server/assets";
import type { Supabase } from "@/features/media/server/media";

const GRACE_MS = 24 * 60 * 60 * 1000;

export async function sweepUnusedBoardMedia(supabase: Supabase, member: Member): Promise<void> {
  const { data, error } = await supabase
    .from("media_assets")
    .select("id, storage_path, metadata, uploaded_by")
    .eq("space_id", member.spaceId)
    .eq("uploaded_by", member.id)
    .eq("metadata->>source", "board")
    .lt("created_at", new Date(Date.now() - GRACE_MS).toISOString())
    .limit(50);
  if (error || !data) return;
  for (const media of data) {
    await removeMediaIfUnused(supabase, member, media);
  }
}
