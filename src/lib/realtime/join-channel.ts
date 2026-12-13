"use client";

/**
 * Joins a Realtime channel as the signed-in member.
 *
 * The browser client hands its session to Realtime only when the auth state
 * changes, so a channel joined straight after page load can carry the
 * anonymous key: RLS then hides every insert and update from it (deletes,
 * which skip RLS, still arrive). Setting the token first makes the join
 * carry the member's claims.
 *
 * `onResumed` runs when the channel comes back after dropping, so the
 * caller can re-read whatever it may have missed. Returns a cleanup.
 */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function joinChannel(
  build: (supabase: ReturnType<typeof getSupabaseBrowserClient>) => RealtimeChannel,
  onResumed: () => void,
): () => void {
  const supabase = getSupabaseBrowserClient();
  let disposed = false;
  let dropped = false;
  let channel: RealtimeChannel | null = null;

  void (async () => {
    await supabase.realtime.setAuth();
    if (disposed) return;
    channel = build(supabase).subscribe((status) => {
      if (status === "SUBSCRIBED" && dropped) {
        dropped = false;
        onResumed();
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") dropped = true;
    });
  })();

  return () => {
    disposed = true;
    if (channel) void supabase.removeChannel(channel);
  };
}
