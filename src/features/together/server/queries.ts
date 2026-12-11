import "server-only";

/**
 * Reads for Together, always as the signed-in member under RLS:
 * - moods: your own (shared or private) and your partner's shared ones;
 * - bucket list: every item of your space;
 * - location: your own row only; your partner's city and the distance come
 *   from get_together_distance(), and only while you both share.
 */
import type { Member } from "@/features/auth/session";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { isBucketStatus, isMood, type MoodRange } from "../constants";
import type { BucketItem, DistanceView, MoodEntry } from "../types";

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const DAY_MS = 86_400_000;
const MOOD_LIMIT = 500;

/** Moods of the last `days` days, newest first, with the moment the range ends (for the chart's axis). */
export async function listMoods(
  supabase: Supabase,
  member: Member,
  days: MoodRange,
): Promise<{ entries: MoodEntry[]; until: number }> {
  const until = Date.now();
  const since = new Date(until - days * DAY_MS).toISOString();
  const { data, error } = await supabase
    .from("mood_checkins")
    .select("id, user_id, mood, note, visibility, created_at")
    .eq("space_id", member.spaceId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(MOOD_LIMIT);
  if (error) throw error;
  const entries = (data ?? []).flatMap((row) =>
    isMood(row.mood)
      ? [
          {
            id: row.id,
            userId: row.user_id,
            mine: row.user_id === member.id,
            mood: row.mood,
            note: row.note,
            visibility: row.visibility === "private" ? "private" : "shared",
            createdAt: row.created_at,
          } satisfies MoodEntry,
        ]
      : [],
  );
  return { entries, until };
}

export async function listBucket(supabase: Supabase, member: Member): Promise<BucketItem[]> {
  const { data, error } = await supabase
    .from("bucket_list_items")
    .select("id, title, description, status, target_date, completed_at, created_by, created_at")
    .eq("space_id", member.spaceId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).flatMap((row) =>
    isBucketStatus(row.status)
      ? [
          {
            id: row.id,
            title: row.title,
            description: row.description,
            status: row.status,
            targetDate: row.target_date,
            completedAt: row.completed_at,
            createdBy: row.created_by,
            mine: row.created_by === member.id,
            createdAt: row.created_at,
          } satisfies BucketItem,
        ]
      : [],
  );
}

export async function getDistance(supabase: Supabase, member: Member): Promise<DistanceView> {
  const [own, pair] = await Promise.all([
    supabase
      .from("member_locations")
      .select("location_label, timezone, share_distance")
      .eq("user_id", member.id)
      .maybeSingle(),
    supabase.rpc("get_together_distance"),
  ]);
  if (own.error) throw own.error;
  if (pair.error) throw pair.error;
  const partner = pair.data?.[0];
  return {
    mine: own.data
      ? { label: own.data.location_label, timezone: own.data.timezone, sharing: own.data.share_distance }
      : null,
    partner: partner
      ? {
          sharing: partner.partner_shares,
          label: partner.partner_label ?? null,
          timezone: partner.partner_timezone ?? null,
          km: partner.distance_km ?? null,
        }
      : null,
  };
}
