import "server-only";

import type { Member } from "@/features/auth/session";
import { removeMediaIfUnused } from "@/features/media/server/assets";
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";

/**
 * For someone leaving Toujours whose other things stay: deletes the photo
 * pages they never shared, then the photos nothing shows any more. The
 * database deletes those pages too (delete_my_account), but only the app can
 * delete files, and only while they are still a member. False: nothing more
 * should be deleted.
 */
export async function removePrivateColorings(supabase: Supabase, member: Member): Promise<boolean> {
  const works = await supabase
    .from("coloring_works")
    .select("page_id")
    .eq("space_id", member.spaceId)
    .eq("created_by", member.id)
    .eq("shared", false)
    .not("page_id", "is", null);
  const pages = (works.data ?? []).flatMap((work) => work.page_id ?? []);
  const removed = works.error || pages.length === 0 ? works : await supabase.from("coloring_pages").delete().in("id", pages).eq("created_by", member.id);
  const photos = await supabase
    .from("media_assets")
    .select("id, storage_path, metadata, uploaded_by")
    .eq("space_id", member.spaceId)
    .eq("uploaded_by", member.id)
    .eq("metadata->>source", "coloring");
  const error = works.error ?? removed.error ?? photos.error;
  if (error) {
    logError("coloring.leave", error);
    return false;
  }
  // One a shared coloring still shows is in use, and stays.
  for (const photo of photos.data ?? []) await removeMediaIfUnused(supabase, member, photo);
  return true;
}
