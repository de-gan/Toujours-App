import "server-only";

import { cache } from "react";
import type { Member } from "@/features/auth/session";
import { readDisplayPreferences } from "@/features/settings/server/display-preferences";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WELCOME_KEY } from "../constants";

/**
 * Whether this person still has to be welcomed. Read as the member under RLS.
 * If the read fails, they are treated as welcomed: better to miss the letter
 * than to show it again on every page.
 */
export const needsWelcome = cache(async (member: Member): Promise<boolean> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_preferences")
    .select("display_preferences")
    .eq("user_id", member.id)
    .maybeSingle();
  if (error) return false;
  return !readDisplayPreferences(data?.display_preferences)[WELCOME_KEY];
});
