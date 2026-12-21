import "server-only";

import type { Supabase } from "@/features/media/server/media";
import type { Json } from "@/lib/supabase/database.types";

/** user_preferences.display_preferences as a plain object (anything else counts as empty). */
export const readDisplayPreferences = (value: unknown): Record<string, Json> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, Json>) : {};

/**
 * Sets some keys of the person's display_preferences, keeping the others
 * (the theme and the welcome letter share this column, so neither may
 * overwrite the other). Runs as the member under RLS: own row only.
 * Returns false if it could not be saved.
 */
export async function saveDisplayPreferences(
  supabase: Supabase,
  userId: string,
  patch: Record<string, Json>,
): Promise<{ ok: true } | { ok: false; error: unknown }> {
  const current = await supabase
    .from("user_preferences")
    .select("display_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (current.error) return { ok: false, error: current.error };
  const { error } = await supabase
    .from("user_preferences")
    .upsert(
      { user_id: userId, display_preferences: { ...readDisplayPreferences(current.data?.display_preferences), ...patch } },
      { onConflict: "user_id" },
    );
  return error ? { ok: false, error } : { ok: true };
}
