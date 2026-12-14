import "server-only";

/**
 * Reads for Together, always as the signed-in member under RLS:
 * - check-ins: every check-in of yours and your partner's shared ones;
 * - bucket list: every item of your space, with its photo signed for you;
 * - Daily Connection and conversation cards: from their functions, which
 *   apply the reveal rule (your partner's answer once you have answered);
 * - location: your own row only; your partner's city and the distance come
 *   from get_together_distance(), and only while you both share.
 */
import type { Member } from "@/features/auth/session";
import { signAssets } from "@/features/media/server/media";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { CHECK_IN_RECENT, HISTORY_PAGE, isBucketCategory, isBucketStatus, isMood } from "../constants";
import { EMPTY_CARDS, readCardsState, readConnectionDay, readConnectionDays } from "../parse";
import type { BucketItem, CardsState, CheckIn, ConnectionDay, DistanceView } from "../types";

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export const CHECK_IN_FIELDS = "id, user_id, mood, note, want, need, would_like, created_at";

export type CheckInRow = {
  id: string;
  user_id: string;
  mood: string;
  note: string | null;
  want: string | null;
  need: string | null;
  would_like: string | null;
  created_at: string;
};

export const toCheckIn = (row: CheckInRow, member: Member): CheckIn | null =>
  isMood(row.mood)
    ? {
        id: row.id,
        userId: row.user_id,
        mine: row.user_id === member.id,
        mood: row.mood,
        note: row.note,
        want: row.want,
        need: row.need,
        wouldLike: row.would_like,
        createdAt: row.created_at,
      }
    : null;

/** Check-ins, newest first: `limit` of them, or those before `before` (for the history). */
export async function listCheckIns(
  supabase: Supabase,
  member: Member,
  { limit = CHECK_IN_RECENT, before }: { limit?: number; before?: string } = {},
): Promise<CheckIn[]> {
  let query = supabase
    .from("mood_checkins")
    .select(CHECK_IN_FIELDS)
    .eq("space_id", member.spaceId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (before) query = query.lt("created_at", before);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).flatMap((row) => toCheckIn(row, member) ?? []);
}

/** The latest check-in of each of you (your partner's only if shared). */
export async function latestCheckIns(supabase: Supabase, member: Member) {
  const recent = await listCheckIns(supabase, member, { limit: CHECK_IN_RECENT });
  return {
    mine: recent.find((entry) => entry.mine) ?? null,
    partner: recent.find((entry) => !entry.mine) ?? null,
  };
}

export async function listBucket(supabase: Supabase, member: Member): Promise<BucketItem[]> {
  const { data, error } = await supabase
    .from("bucket_list_items")
    .select(
      "id, title, description, category, status, target_date, completed_at, created_by, created_at, media:media_assets(id, storage_path, media_type, metadata)",
    )
    .eq("space_id", member.spaceId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const rows = data ?? [];
  const assets = rows.flatMap((row) => (row.media ? [row.media] : []));
  const { urls } = await signAssets(supabase, assets);
  return rows.flatMap((row) => {
    if (!isBucketStatus(row.status)) return [];
    const signed = row.media ? urls.get(row.media.id) : undefined;
    return [
      {
        id: row.id,
        title: row.title,
        description: row.description,
        category: isBucketCategory(row.category) ? row.category : null,
        status: row.status,
        targetDate: row.target_date,
        completedAt: row.completed_at,
        createdBy: row.created_by,
        createdAt: row.created_at,
        photo: row.media && signed?.display ? { id: row.media.id, urls: signed } : null,
      } satisfies BucketItem,
    ];
  });
}

/** Today's activity (chosen on the first read of the day, the same for both of you). */
export async function loadConnection(supabase: Supabase): Promise<ConnectionDay | null> {
  const { data, error } = await supabase.rpc("daily_connection");
  if (error) throw error;
  return readConnectionDay(data);
}

/** Earlier days, newest first. */
export async function loadConnectionHistory(
  supabase: Supabase,
  before: string | null = null,
  limit = HISTORY_PAGE,
): Promise<ConnectionDay[]> {
  const { data, error } = await supabase.rpc("connection_history", {
    p_before: before ?? undefined,
    p_limit: limit,
  });
  if (error) throw error;
  return readConnectionDays(data);
}

export async function loadCards(supabase: Supabase): Promise<CardsState> {
  const { data, error } = await supabase.rpc("conversation_state");
  if (error) throw error;
  return readCardsState(data) ?? EMPTY_CARDS;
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
