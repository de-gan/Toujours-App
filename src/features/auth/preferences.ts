"use server";

/**
 * Saves the signed-in person's interface language to their own profile
 * (profiles.preferred_language). The user id comes from the verified session
 * and RLS only allows updating one's own row, so one partner's choice never
 * changes the other's. Signed out, this does nothing: the locale cookie set
 * by the proxy already remembers the choice on this device.
 */
import { isLocale } from "@/i18n/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "./session";

export async function savePreferredLanguage(locale: unknown): Promise<{ ok: boolean }> {
  if (!isLocale(locale)) return { ok: false };
  const user = await getSessionUser();
  if (!user) return { ok: false };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ preferred_language: locale })
    .eq("user_id", user.id)
    .select("user_id");
  return { ok: !error && (data?.length ?? 0) > 0 };
}
