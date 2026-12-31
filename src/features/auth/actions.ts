"use server";

/**
 * Authentication server actions. They run on the server with the request's
 * own cookies; the browser never handles tokens directly.
 *
 * There is deliberately no sign-up action: Toujours is private to the two
 * existing accounts.
 */
import { logError } from "@/lib/log";
import { redirect } from "next/navigation";
import { readTheme, rememberTheme } from "@/features/settings/server/theme";
import { defaultLocale, isLocale, switchLocalePath, type Locale } from "@/i18n/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { forgetPhone } from "@/features/push/server/phone";
import { cancelWidgetKey } from "@/features/widgets/server/key";
import { safeNextPath, signInPath } from "./paths";
import { signInSchema, type SignInFailure, type SignInState } from "./schemas";

function readLocale(formData: FormData): Locale {
  const value = formData.get("locale");
  return isLocale(value) ? value : defaultLocale;
}

function failure(error: SignInFailure): SignInState {
  return { error };
}

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const locale = readLocale(formData);

  // Re-validate on the server: the client check is a convenience only.
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return failure("invalidInput");

  let supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    return failure("unavailable"); // Supabase not configured
  }

  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error || !data.user) {
    switch (error?.code) {
      case "invalid_credentials":
        return failure("invalidCredentials");
      case "email_not_confirmed":
        return failure("emailNotConfirmed");
      case "over_request_rate_limit":
        return failure("rateLimited");
      case "user_banned":
        return failure("noAccess");
      default:
        // Unexpected: logged (code and status only) for the operator.
        logError("auth.signIn", error);
        // Same message for anything else, so responses don't reveal account details.
        return error?.status === 429 ? failure("rateLimited") : failure(error?.status ? "invalidCredentials" : "unavailable");
    }
  }

  // Signed in, but only members of a space may enter. The id is the one
  // Supabase just authenticated, never a value from the form.
  const { data: membership } = await supabase
    .from("space_memberships")
    .select("space_id")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (!membership) {
    await supabase.auth.signOut({ scope: "local" });
    return failure("noAccess");
  }

  // This device takes the theme this person chose in Settings.
  const { data: prefs } = await supabase
    .from("user_preferences")
    .select("display_preferences")
    .eq("user_id", data.user.id)
    .maybeSingle();
  await rememberTheme(readTheme(prefs?.display_preferences));

  // Open Toujours in the language this person chose (their own profile),
  // whichever language the sign-in page was shown in.
  const { data: profile } = await supabase
    .from("profiles")
    .select("preferred_language")
    .eq("user_id", data.user.id)
    .maybeSingle();
  const preferred = isLocale(profile?.preferred_language) ? profile.preferred_language : locale;
  const destination = safeNextPath(formData.get("next"), locale);
  redirect(preferred === locale ? destination : switchLocalePath(destination, preferred));
}

/**
 * Signs out this device only. (Supabase's default scope is "global", which
 * would also sign the person out on their other devices.)
 */
export async function signOut(formData: FormData): Promise<void> {
  const locale = readLocale(formData);
  try {
    const supabase = await createSupabaseServerClient();
    await forgetPhone(supabase);
    await cancelWidgetKey(supabase);
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Not configured or offline: the session cookie is cleared either way below.
  }
  redirect(`${signInPath(locale)}?reason=signed-out`);
}
