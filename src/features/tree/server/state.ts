import "server-only";

/**
 * Calls the tree's functions as the signed-in member. The space comes from
 * the session inside the database (my_space_id()): nothing here names one.
 */
import { cache } from "react";
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";
import { TREE_REFUSALS, type Look, type TreeError } from "../constants";
import { parseTreeState, type TreeState } from "../model";
import type { TreeResult } from "../types";

type TreeFunction = "tree_state" | "tree_summary" | "tree_plant" | "tree_water";
type Answer = { data: unknown; error: { message: string; code?: string } | null };

function refusalOf(error: { message?: string }): TreeError {
  const code = error.message?.startsWith("tree:") ? error.message.slice("tree:".length) : null;
  return TREE_REFUSALS.find((known) => known === code) ?? "failed";
}

export async function callTree(supabase: Supabase, fn: TreeFunction): Promise<{ result: TreeResult; raw: unknown }> {
  return answerOf(fn, await supabase.rpc(fn));
}

/** Your own character: whose it is comes from the session, like everything else. */
export async function saveLook(supabase: Supabase, look: Look): Promise<TreeResult> {
  const answer = await supabase.rpc("tree_save_character", {
    p_gender: look.gender, p_hair: look.hair, p_hair_colour: look.hairColour, p_skin: look.skin,
    p_outfit: look.outfit, p_sleeves: look.sleeves, p_top: look.top, p_bottom: look.bottom,
  });
  return answerOf("tree_save_character", answer).result;
}

function answerOf(fn: string, { data, error }: Answer): { result: TreeResult; raw: unknown } {
  if (error) {
    const reason = refusalOf(error);
    if (reason === "failed") logError("tree", error);
    return { result: { ok: false, error: reason }, raw: null };
  }
  const state = parseTreeState(data);
  if (!state) {
    logError("tree", { code: "parse", message: `${fn} did not parse` });
    return { result: { ok: false, error: "failed" }, raw: null };
  }
  return { result: { ok: true, data: state }, raw: data };
}

export const loadTreeState = async (supabase: Supabase): Promise<TreeResult> => (await callTree(supabase, "tree_state")).result;

/** For Home: read without touching anything; null when it can't be read. */
export const loadTreeSummary = cache(async (supabase: Supabase): Promise<TreeState | null> => {
  const { result } = await callTree(supabase, "tree_summary");
  return result.ok ? result.data : null;
});
