import "server-only";

/**
 * Removes abandoned uploads: objects in the member's own folder that are more
 * than a day old and that no media_assets row describes (an upload whose tab
 * closed before it was saved, or a delete whose Storage step failed).
 *
 * Runs as the member, so it can only ever see and delete their own folder.
 * Rows are matched by exact path, including hidden media for other features.
 */
import type { Member } from "@/features/auth/session";
import { MEDIA_BUCKET, ORPHAN_AGE_MS } from "../constants";
import type { Supabase } from "./media";

const DERIVATIVE = /\.(thumb|display|poster)\.(webp|jpg)$/;

export async function sweepOrphanedUploads(supabase: Supabase, member: Member): Promise<number> {
  const folder = `${member.spaceId}/${member.id}`;
  const { data: objects, error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .list(folder, { limit: 500, sortBy: { column: "created_at", order: "asc" } });
  if (error || !objects) return 0;

  const cutoff = Date.now() - ORPHAN_AGE_MS;
  const stale = objects
    .filter((object) => object.id && object.created_at && new Date(object.created_at).getTime() < cutoff)
    .map((object) => `${folder}/${object.name}`);
  if (stale.length === 0) return 0;

  const originals = [...new Set(stale.map((path) => path.replace(DERIVATIVE, "")))];
  const { data: rows, error: rowsError } = await supabase
    .from("media_assets")
    .select("storage_path")
    .in("storage_path", originals);
  if (rowsError) return 0; // unsure: delete nothing

  const described = new Set((rows ?? []).map((row) => row.storage_path));
  const orphans = stale.filter((path) => !described.has(path.replace(DERIVATIVE, ""))).slice(0, 100);
  if (orphans.length === 0) return 0;

  const { error: removeError } = await supabase.storage.from(MEDIA_BUCKET).remove(orphans);
  return removeError ? 0 : orphans.length;
}
