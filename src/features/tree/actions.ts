"use server";

/**
 * The tree's three actions. None takes an argument: who, which tree, which
 * day, what it earns and how it grows are all the database's to decide.
 */
import { getMemberContext } from "@/features/auth/context";
import { callTree, loadTreeState } from "./server/state";
import type { TreeResult, WaterResult } from "./types";

export async function readTree(): Promise<TreeResult> {
  const context = await getMemberContext();
  if (!context) return { ok: false, error: "not_member" };
  return loadTreeState(context.supabase);
}

export async function plantTree(): Promise<TreeResult> {
  const context = await getMemberContext();
  if (!context) return { ok: false, error: "not_member" };
  return (await callTree(context.supabase, "tree_plant")).result;
}

export async function waterTree(): Promise<WaterResult> {
  const context = await getMemberContext();
  if (!context) return { ok: false, error: "not_member" };
  const { result, raw } = await callTree(context.supabase, "tree_water");
  if (!result.ok) return result;
  return { ...result, granted: (raw as { granted?: unknown }).granted === true };
}
