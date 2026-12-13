import "server-only";

/**
 * Photos taken off the board. Deleting an element never deletes its file
 * straight away: undo may bring it back, and the partner may have pinned a
 * copy. A day after upload, the uploader's board photos that nothing points
 * to any more are removed, with their own session (only their own files).
 */
import type { Member } from "@/features/auth/session";
import { sweepUnusedMedia } from "@/features/media/server/assets";
import type { Supabase } from "@/features/media/server/media";

export async function sweepUnusedBoardMedia(supabase: Supabase, member: Member): Promise<void> {
  await sweepUnusedMedia(supabase, member, "board");
}
