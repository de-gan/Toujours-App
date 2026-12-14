"use server";

/**
 * Saving and restoring the viewer's own Home layout. The user comes from the
 * verified session; RLS (home_layouts, owner-only) makes sure it can only
 * ever be their own row, and the database checks the shape again
 * (home_layout_valid). Removing a widget only changes this list: the
 * content it showed is never touched.
 */
import { getMemberContext } from "@/features/auth/context";
import { logError } from "@/lib/log";
import type { Json } from "@/lib/supabase/database.types";
import type { ActionResult, HomeError } from "./types";
import { DEFAULT_LAYOUT, layoutSchema, normalizeLayout, type HomeLayout } from "./widgets/layout";

const fail = (error: HomeError, cause?: unknown) => {
  logError("home", cause);
  return { ok: false as const, error };
};

/** Saves the layout as given (after checking it); returns when it was saved. */
export async function saveHomeLayout(input: HomeLayout): Promise<ActionResult<{ updatedAt: string }>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = layoutSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  // Arrived as JSON (a server action's arguments are serialized), so it is JSON.
  const widgets = normalizeLayout(parsed.data) as unknown as Json;
  const { data, error } = await ctx.supabase.rpc("save_home_layout", { p_widgets: widgets });
  if (error || !data) return fail("failed", error);
  return { ok: true, data: { updatedAt: data } };
}

/** Back to the default: their saved layout is removed (only theirs, by RLS). */
export async function restoreHomeLayout(): Promise<ActionResult<{ layout: HomeLayout }>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { error } = await ctx.supabase.from("home_layouts").delete().eq("user_id", ctx.member.id);
  if (error) return fail("failed", error);
  return { ok: true, data: { layout: DEFAULT_LAYOUT } };
}
