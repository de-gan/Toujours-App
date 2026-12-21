"use server";

/**
 * Records that the signed-in person has read the welcome letter. The user
 * comes from the verified session; there are no arguments to trust.
 */
import { getMemberContext } from "@/features/auth/context";
import { saveDisplayPreferences } from "@/features/settings/server/display-preferences";
import { logError } from "@/lib/log";
import { WELCOME_KEY } from "./constants";

export async function markWelcomed(): Promise<{ ok: boolean }> {
  const ctx = await getMemberContext();
  if (!ctx) return { ok: false };
  const saved = await saveDisplayPreferences(ctx.supabase, ctx.member.id, { [WELCOME_KEY]: new Date().toISOString() });
  if (!saved.ok) logError("welcome.markWelcomed", saved.error);
  return { ok: saved.ok };
}
