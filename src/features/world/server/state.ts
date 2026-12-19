import "server-only";

/**
 * Reads the member's world through world_state(): the space comes from the
 * session inside the database (my_space_id()), never from here. The first
 * call for a space creates its world; every call settles growth and opens
 * the day's and the week's records, so this is the one way the world is read.
 */
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";
import { isWorldRefusal } from "../constants";
import { parseWorldState, type WorldState } from "../model";
import type { WorldError, WorldResult } from "../types";

/** The database's refusal code (`world:<code>`), or "failed". */
export function worldErrorOf(error: { message?: string } | null): WorldError {
  const code = error?.message?.startsWith("world:") ? error.message.slice("world:".length) : null;
  return isWorldRefusal(code) ? code : "failed";
}

/** Maps an RPC's answer to a result, logging what isn't a plain refusal. */
export function toWorldResult(
  data: unknown,
  error: { message?: string; code?: string } | null,
): WorldResult<WorldState> {
  if (error) {
    const reason = worldErrorOf(error);
    if (reason === "failed") logError("world", error);
    return { ok: false, error: reason };
  }
  const state = parseWorldState(data);
  if (!state) {
    logError("world", { code: "parse", message: "world state did not parse" });
    return { ok: false, error: "failed" };
  }
  return { ok: true, data: state };
}

export async function loadWorldState(supabase: Supabase): Promise<WorldResult<WorldState>> {
  const { data, error } = await supabase.rpc("world_state");
  return toWorldResult(data, error);
}
