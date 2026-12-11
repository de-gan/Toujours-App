import "server-only";

import type { PartnerInk } from "@/components/brand/partner-ink";
import { isLocale, type Locale } from "@/i18n/config";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Member } from "./session";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type SpacePerson = {
  id: string;
  name: string | null;
  /** Owner writes in ink 1, partner in ink 2 (authorship only, no hierarchy). */
  ink: PartnerInk;
  language: Locale | null;
};

/**
 * The two people of the member's space, read under RLS. `partner` is null
 * while the space has one member. Ids come from space_memberships, never
 * from the request.
 */
export async function getSpacePeople(
  supabase: Supabase,
  member: Member,
): Promise<{ me: SpacePerson; partner: SpacePerson | null }> {
  const { data: memberships } = await supabase
    .from("space_memberships")
    .select("user_id, role")
    .eq("space_id", member.spaceId);
  const rows = memberships ?? [];
  const ids = rows.map((row) => row.user_id);
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("user_id, display_name, preferred_language").in("user_id", ids)
    : { data: [] };
  const byId = new Map((profiles ?? []).map((row) => [row.user_id, row]));

  const person = (userId: string, role: string): SpacePerson => {
    const profile = byId.get(userId);
    return {
      id: userId,
      name: profile?.display_name ?? null,
      ink: role === "owner" ? 1 : 2,
      language: isLocale(profile?.preferred_language) ? profile.preferred_language : null,
    };
  };

  const mine = rows.find((row) => row.user_id === member.id);
  const other = rows.find((row) => row.user_id !== member.id);
  return {
    me: mine
      ? person(mine.user_id, mine.role)
      : {
          id: member.id,
          name: member.displayName,
          ink: member.role === "owner" ? 1 : 2,
          language: member.preferredLanguage,
        },
    partner: other ? person(other.user_id, other.role) : null,
  };
}
