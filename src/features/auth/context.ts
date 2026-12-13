import "server-only";

import { getCurrentMember, type Member } from "@/features/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Supabase } from "@/features/media/server/media";

/**
 * The member and their Supabase client, for server actions. The space and
 * user come from the verified session, never from the action's arguments.
 */
export async function getMemberContext(): Promise<{ member: Member; supabase: Supabase } | null> {
  const member = await getCurrentMember();
  if (!member) return null;
  return { member, supabase: await createSupabaseServerClient() };
}
