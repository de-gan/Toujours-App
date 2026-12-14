import "server-only";

/**
 * Reads the viewer's own Home layout (home_layouts, owner-only RLS). No row,
 * or a row that can't be read, gives the default: Home always shows.
 */
import type { Member } from "@/features/auth/session";
import { logError } from "@/lib/log";
import { DEFAULT_LAYOUT, normalizeLayout, type HomeLayout } from "../widgets/layout";
import type { Supabase } from "./queries";

export type SavedLayout = {
  layout: HomeLayout;
  /** False while they use the default (no row). */
  custom: boolean;
  /** When it was last saved; null for the default. */
  updatedAt: string | null;
};

export async function loadHomeLayout(supabase: Supabase, member: Member): Promise<SavedLayout> {
  const { data, error } = await supabase
    .from("home_layouts")
    .select("widgets, updated_at")
    .eq("user_id", member.id)
    .maybeSingle();
  if (error) logError("home", error);
  if (!data) return { layout: DEFAULT_LAYOUT, custom: false, updatedAt: null };
  return { layout: normalizeLayout(data.widgets), custom: true, updatedAt: data.updated_at };
}
