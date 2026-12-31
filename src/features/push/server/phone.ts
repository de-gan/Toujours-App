import "server-only";

/**
 * Which iPhone this session is on, kept in a cookie only the server reads, so
 * that signing out can take it off the list while the session still allows it.
 */
import { cookies } from "next/headers";
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";

const PHONE_COOKIE = "toujours-phone";

export async function rememberPhone(token: string) {
  const store = await cookies();
  // Setting a cookie in an action makes Next load the page again.
  if (store.get(PHONE_COOKIE)?.value === token) return;
  store.set(PHONE_COOKIE, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 400,
  });
}

/** Before the session ends. Never stops someone from leaving. */
export async function forgetPhone(supabase: Supabase) {
  const store = await cookies();
  const token = store.get(PHONE_COOKIE)?.value;
  if (!token) return;
  try {
    const { error } = await supabase.rpc("unregister_push_device", { p_token: token });
    if (error) logError("push.forgetPhone", error);
  } catch (error) {
    logError("push.forgetPhone", error);
  }
  store.delete(PHONE_COOKIE);
}
