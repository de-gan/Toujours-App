import "server-only";

/**
 * Data access layer for identity. Every server-side read of "who is this and
 * which space are they in" goes through here.
 *
 * - The user id comes only from the verified session (getClaims() checks the
 *   JWT signature). Nothing from the request body, URL or form is trusted.
 * - The space comes from `space_memberships`, read under RLS as that user:
 *   a person can only ever see memberships of spaces they belong to.
 * - Results are memoised per request with React `cache`.
 *
 * Callers must render inside <Suspense> (this reads cookies).
 */
import { cache } from "react";
import { redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signInPath } from "./paths";

export type SessionUser = { id: string; email: string | null };

export type SpaceRole = "owner" | "partner";

export type Member = SessionUser & {
  spaceId: string;
  role: SpaceRole;
  displayName: string | null;
  preferredLanguage: Locale | null;
};

/** The signed-in user, or null. Verifies the JWT; does not touch the database. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims.sub) return null;
  return { id: data.claims.sub, email: typeof data.claims.email === "string" ? data.claims.email : null };
});

/**
 * The signed-in user with their space, or null if signed out or not a member
 * of any space. The schema allows one space per user (unique index).
 */
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const user = await getSessionUser();
  if (!user) return null;

  const supabase = await createSupabaseServerClient();
  const [membership, profile] = await Promise.all([
    supabase.from("space_memberships").select("space_id, role").eq("user_id", user.id).maybeSingle(),
    supabase.from("profiles").select("display_name, preferred_language").eq("user_id", user.id).maybeSingle(),
  ]);

  if (membership.error || !membership.data) return null;
  const role = membership.data.role;
  if (role !== "owner" && role !== "partner") return null;

  const language = profile.data?.preferred_language;
  return {
    ...user,
    spaceId: membership.data.space_id,
    role,
    displayName: profile.data?.display_name ?? null,
    preferredLanguage: isLocale(language) ? language : null,
  };
});

/**
 * For pages and server actions that need a member. Redirects otherwise:
 * signed out → sign-in; signed in without a space → sign-in with a notice.
 */
export async function requireMember(locale: Locale): Promise<Member> {
  const member = await getCurrentMember();
  if (member) return member;
  const user = await getSessionUser();
  redirect(user ? `${signInPath(locale)}?reason=no-access` : signInPath(locale));
}
