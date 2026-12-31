"use server";

/**
 * Registers the iPhone the person is using, for notifications. Whose it is
 * comes from the session; the database writes the row (register_push_device).
 */
import { getMemberContext } from "@/features/auth/context";
import { logError } from "@/lib/log";
import { phoneSchema, type PhoneInput } from "./schemas";
import { rememberPhone } from "./server/phone";

export async function registerPhone(input: PhoneInput): Promise<{ ok: boolean }> {
  const ctx = await getMemberContext();
  const parsed = phoneSchema.safeParse(input);
  if (!ctx || !parsed.success) return { ok: false };
  const { token, environment, timeZone } = parsed.data;
  const { error } = await ctx.supabase.rpc("register_push_device", { p_token: token, p_environment: environment, p_timezone: timeZone });
  if (error) {
    logError("push.registerPhone", error);
    return { ok: false };
  }
  await rememberPhone(token);
  return { ok: true };
}
