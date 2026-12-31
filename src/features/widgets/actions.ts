"use server";

import { getMemberContext } from "@/features/auth/context";
import { createWidgetKey } from "./server/key";

/** The key goes straight into the iPhone's Keychain (src/lib/native/widgets.ts). Whose it is comes from the session. */
export async function makeWidgetKey(): Promise<{ ok: true; data: { key: string } } | { ok: false }> {
  const ctx = await getMemberContext();
  const key = ctx && (await createWidgetKey(ctx.supabase));
  return key ? { ok: true, data: { key } } : { ok: false };
}
