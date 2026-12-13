"use client";

/**
 * Keeps Together current while it is open: moods and the bucket list
 * (useLiveRefresh). A partner's private mood never arrives (RLS).
 * Locations aren't published (the partner can't read the row), so the
 * distance refreshes when the tab comes back into view instead.
 */
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";

const TABLES = ["mood_checkins", "bucket_list_items"] as const;

export function useTogetherLive(spaceId: string, knownIds: readonly string[]) {
  useLiveRefresh("together", spaceId, TABLES, knownIds);
}
