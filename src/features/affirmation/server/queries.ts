import "server-only";

/**
 * Today's affirmation for the member's space (daily_affirmation()). The
 * function chooses it on the first call of the day, so both of you get the
 * same one; it only ever returns affirmations both of you can read.
 */
import type { Supabase } from "@/features/home/server/queries";
import { readAffirmationDay } from "../schemas";
import type { AffirmationDay } from "../types";

export async function loadAffirmationDay(supabase: Supabase): Promise<AffirmationDay | null> {
  const { data, error } = await supabase.rpc("daily_affirmation");
  if (error) throw new Error(`affirmation: ${error.message}`);
  return data === null ? null : readAffirmationDay(data);
}
