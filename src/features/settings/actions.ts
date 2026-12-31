"use server";

/**
 * Settings: saving one's own preferences, the space's shared settings, the
 * password, and leaving Toujours.
 *
 * - Who and which space come from the verified session, never from
 *   arguments, which are validated with zod.
 * - Writes run as the member under RLS: profiles and user_preferences are
 *   self-only; couple_spaces is owner-only, and its column grants (M-28)
 *   allow only the name, "together since" and the distance unit.
 * - The password is checked before it is changed, and before the account is
 *   deleted, so an unlocked device alone is not enough for either.
 */
import { logError } from "@/lib/log";
import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { signInPath } from "@/features/auth/paths";
import { getMemberContext } from "@/features/auth/context";
import { assetPaths } from "@/features/media/server/media";
import { MEDIA_BUCKET } from "@/features/media/constants";
import { defaultLocale, isLocale } from "@/i18n/config";
import { requireSupabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";
import { removePrivateColorings } from "@/features/coloring/server/leave";
import { forgetPhone } from "@/features/push/server/phone";
import { cancelWidgetKey } from "@/features/widgets/server/key";
import { readDisplayPreferences, saveDisplayPreferences } from "./server/display-preferences";
import { rememberTheme } from "./server/theme";
import {
  deleteAccountSchema,
  displayNameSchema,
  notificationsSchema,
  passwordChangeSchema,
  reminderTimeSchema,
  spaceSettingsSchema,
  themeSchema,
  type DeleteAccountInput,
  type PasswordChangeInput,
  type SpaceSettingsInput,
} from "./schemas";
import type { ActionResult, SettingsError } from "./types";

/** A failure for the UI; `cause` (a Supabase or thrown error) is logged, never shown. */
const fail = (error: SettingsError, cause?: unknown) => {
  logError("settings", cause);
  return { ok: false as const, error };
};
const done = { ok: true as const, data: null };

/** The first issue's code, if it is one the UI knows; otherwise "invalidInput". */
function issueCode(issues: { message: string }[], known: readonly SettingsError[]): SettingsError {
  const code = issues[0]?.message as SettingsError | undefined;
  return code && known.includes(code) ? code : "invalidInput";
}

/**
 * Checks a password by signing in on a separate, throwaway client (nothing
 * is stored, so the device's own session is untouched), then ends that
 * extra session at once.
 */
async function checkPassword(email: string | null, password: string): Promise<"ok" | SettingsError> {
  if (!email) return "failed";
  const { url, publishableKey } = requireSupabaseEnv();
  const probe = createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status === 429 || error.code === "over_request_rate_limit") return "tooManyAttempts";
    if (error.code === "invalid_credentials") return "wrongPassword";
    logError("settings", error);
    return "failed";
  }
  await probe.auth.signOut({ scope: "local" });
  return "ok";
}

export async function saveDisplayName(input: unknown): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = displayNameSchema.safeParse(input);
  if (!parsed.success) return fail(issueCode(parsed.error.issues, ["nameTooLong"]));
  const { data, error } = await ctx.supabase
    .from("profiles")
    .update({ display_name: parsed.data })
    .eq("user_id", ctx.member.id)
    .select("user_id");
  return error || !data?.length ? fail("failed", error) : done;
}

export async function saveTheme(input: unknown): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = themeSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  // Merged, not replaced: display_preferences also remembers the welcome letter.
  const saved = await saveDisplayPreferences(ctx.supabase, ctx.member.id, { theme: parsed.data });
  if (!saved.ok) return fail("failed", saved.error);
  await rememberTheme(parsed.data);
  return done;
}

export async function saveNotifications(input: unknown): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = notificationsSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { member, supabase } = ctx;
  // Merged, not replaced: older choices nothing sends any more stay as they were.
  const current = await supabase.from("user_preferences").select("notification_preferences").eq("user_id", member.id).maybeSingle();
  if (current.error) return fail("failed", current.error);
  const { data, error } = await supabase
    .from("user_preferences")
    .update({ notification_preferences: { ...readDisplayPreferences(current.data?.notification_preferences), ...parsed.data } })
    .eq("user_id", member.id)
    .select("user_id");
  return error || !data?.length ? fail("failed", error) : done;
}

export async function saveReminderTime(input: unknown): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = reminderTimeSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("user_preferences")
    .update({ reminder_time: parsed.data })
    .eq("user_id", ctx.member.id)
    .select("user_id");
  return error || !data?.length ? fail("failed", error) : done;
}

export async function saveSpaceSettings(input: SpaceSettingsInput): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  // A friendly answer for the partner; the database refuses them anyway.
  if (ctx.member.role !== "owner") return fail("notOwner");
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const parsed = spaceSettingsSchema(tomorrow).safeParse(input);
  if (!parsed.success) {
    return fail(issueCode(parsed.error.issues, ["nameRequired", "nameTooLong", "badDate", "badTimeZone"]));
  }
  const { data, error } = await ctx.supabase
    .from("couple_spaces")
    .update({
      name: parsed.data.name,
      together_since: parsed.data.togetherSince,
      distance_unit: parsed.data.distanceUnit,
      day_timezone: parsed.data.dayTimeZone,
    })
    .eq("id", ctx.member.spaceId)
    .select("id");
  if (error) return fail("failed", error);
  return data?.length ? done : fail("notOwner");
}

export async function changePassword(input: PasswordChangeInput): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      issueCode(parsed.error.issues, [
        "currentRequired",
        "passwordTooShort",
        "passwordTooLong",
        "passwordsDiffer",
        "passwordUnchanged",
      ]),
    );
  }
  const checked = await checkPassword(ctx.member.email, parsed.data.current);
  if (checked !== "ok") return fail(checked);
  const { error } = await ctx.supabase.auth.updateUser({ password: parsed.data.next });
  if (!error) return done;
  if (error.code === "weak_password") return fail("weakPassword");
  if (error.code === "same_password") return fail("passwordUnchanged");
  if (error.status === 429) return fail("tooManyAttempts");
  return fail("failed", error);
}

/**
 * Leaving Toujours. Personal data always goes; what they made stays in the
 * space unless `deleteContent`. Their files go first, while they are still a
 * member and Storage still lets them delete their own folder; then
 * delete_my_account (M-28) does the rest in one transaction and makes the
 * sign-in unusable. On success this redirects to sign-in.
 */
export async function deleteAccount(input: DeleteAccountInput, locale: unknown): Promise<ActionResult> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = deleteAccountSchema.safeParse(input);
  if (!parsed.success) return fail(issueCode(parsed.error.issues, ["currentRequired"]));
  const checked = await checkPassword(ctx.member.email, parsed.data.password);
  if (checked !== "ok") return fail(checked);

  const { member, supabase } = ctx;
  // Alone in the space, everything goes with it (delete_my_account removes an empty space).
  const { count: members, error: membersError } = await supabase
    .from("space_memberships")
    .select("user_id", { count: "exact", head: true })
    .eq("space_id", member.spaceId);
  if (membersError) return fail("failed", membersError);
  const deleteContent = parsed.data.deleteContent || (members ?? 0) <= 1;

  if (deleteContent) {
    const folder = `${member.spaceId}/${member.id}`;
    const [{ data: assets, error: assetsError }, { data: listed, error: listError }] = await Promise.all([
      supabase
        .from("media_assets")
        .select("storage_path, metadata")
        .eq("space_id", member.spaceId)
        .eq("uploaded_by", member.id),
      supabase.storage.from(MEDIA_BUCKET).list(folder, { limit: 1000 }),
    ]);
    if (assetsError || listError) return fail("failed", assetsError ?? listError);
    const paths = new Set([
      ...(assets ?? []).flatMap(assetPaths),
      ...(listed ?? []).filter((file) => file.id).map((file) => `${folder}/${file.name}`),
    ]);
    const all = [...paths].filter((path) => path.startsWith(`${folder}/`));
    for (let start = 0; start < all.length; start += 100) {
      const { error } = await supabase.storage.from(MEDIA_BUCKET).remove(all.slice(start, start + 100));
      if (error) return fail("failed", error);
    }
  }

  // Colorings kept private always go, and so do the photos kept with them.
  if (!deleteContent && !(await removePrivateColorings(supabase, member))) return fail("failed");

  await forgetPhone(supabase);
  await cancelWidgetKey(supabase);
  const { error } = await supabase.rpc("delete_my_account", { p_delete_content: deleteContent });
  if (error) return fail("failed", error);

  // The sessions are already gone in the database; this clears this device's cookies.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  await rememberTheme(null);
  redirect(`${signInPath(isLocale(locale) ? locale : defaultLocale)}?reason=account-deleted`);
}
