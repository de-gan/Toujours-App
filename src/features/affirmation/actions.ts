"use server";

/**
 * Turning the affirmation card, for both of you. Each call runs as the
 * member; the security-definer functions are the only writers of
 * affirmation_days, and they act on the caller's own space.
 */
import { getMemberContext } from "@/features/auth/context";
import { logError } from "@/lib/log";
import { affirmationIdSchema, readAffirmationDay } from "./schemas";
import type { AffirmationError, AffirmationResult } from "./types";

const fail = (error: AffirmationError, cause?: unknown): AffirmationResult => {
  if (cause) logError("affirmation", cause);
  return { ok: false, error };
};

const answer = (data: unknown, error: unknown): AffirmationResult => {
  if (error) return fail("failed", error);
  const day = readAffirmationDay(data);
  return day ? { ok: true, data: day } : fail("empty");
};

/** Another affirmation for both of you. `from` is the one on screen: if it already changed, nothing moves. */
export async function revealAnother(from: string): Promise<AffirmationResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  if (!affirmationIdSchema.safeParse(from).success) return fail("failed");
  const { data, error } = await ctx.supabase.rpc("another_affirmation", { p_from: from });
  return answer(data, error);
}

/** Back to today's own affirmation, for both of you. */
export async function showDaily(): Promise<AffirmationResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { data, error } = await ctx.supabase.rpc("show_daily_affirmation");
  return answer(data, error);
}

/** What both of you see now (after a change by the other, or a new day). */
export async function affirmationNow(): Promise<AffirmationResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { data, error } = await ctx.supabase.rpc("daily_affirmation");
  return answer(data, error);
}
