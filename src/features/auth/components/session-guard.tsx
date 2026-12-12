"use client";

/**
 * Keeps a tab honest about who is signed in.
 *
 * A browser holds one session for all its tabs. Signing in as the other
 * partner in a second tab (or signing out there) silently changes who every
 * other open tab acts as, while those tabs still show the previous person's
 * page: notes would be written as the wrong person, and the jars would look
 * swapped. So each page of the space announces its user to the other tabs,
 * and a tab that learns its session now belongs to someone else (or to no
 * one) reloads, to be rendered again for whoever is actually signed in.
 *
 * This only refreshes what's on screen; the server and RLS still decide
 * every read and write.
 */
import { useEffect } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const CHANNEL = "toujours:session";

export function SessionGuard({ userId }: { userId: string }) {
  useEffect(() => {
    let reloading = false;
    const reload = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };

    // Another tab has just rendered the space for someone else.
    const channel = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;
    channel?.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (typeof event.data === "string" && event.data !== userId) reload();
    });
    channel?.postMessage(userId);

    // Coming back to this tab: is the session still this person's?
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await getSupabaseBrowserClient().auth.getSession();
      if (data.session?.user.id !== userId) reload();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);

    return () => {
      channel?.close();
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [userId]);

  return null;
}
