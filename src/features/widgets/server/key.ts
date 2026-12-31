import "server-only";

/**
 * The Home Screen widgets' own key (supabase/migrations/20270110120000_widgets.sql).
 * This iPhone's key is known here by its id only, in a cookie only the server
 * reads, so that signing out can cancel it while the session still allows it.
 */
import { cookies } from "next/headers";
import { z } from "zod";
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";

const WIDGET_COOKIE = "toujours-widget";
const keySchema = z.object({ id: z.uuid(), key: z.string().regex(/^[0-9a-f]{64}$/) });

/** A new key, in place of the one this iPhone had. */
export async function createWidgetKey(supabase: Supabase): Promise<string | null> {
  await cancelWidgetKey(supabase);
  const { data, error } = await supabase.rpc("create_widget_key");
  const made = keySchema.safeParse(data);
  if (error || !made.success) {
    logError("widgets.createKey", error);
    return null;
  }
  (await cookies()).set(WIDGET_COOKIE, made.data.id, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 400,
  });
  return made.data.key;
}

/** Before the session ends. Never stops someone from leaving. */
export async function cancelWidgetKey(supabase: Supabase) {
  const store = await cookies();
  const id = store.get(WIDGET_COOKIE)?.value;
  if (!id) return;
  if (z.uuid().safeParse(id).success) {
    try {
      const { error } = await supabase.rpc("cancel_widget_key", { p_id: id });
      if (error) logError("widgets.cancelKey", error);
    } catch (error) {
      logError("widgets.cancelKey", error);
    }
  }
  store.delete(WIDGET_COOKIE);
}
